import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const COOKIE_NAME = "nexahr_session";
export const SESSION_COOKIE = COOKIE_NAME;

export type AppRole = "super_admin" | "system_admin" | "hr_director" | "hr_admin" | "employee" | "accountant" | "head_of_sales" | "stock_manager";

/** Hierarchy order, highest first — matches the org chart in the spec.
 *  Used only where "this tier or above" is the right check; several
 *  permissions (e.g. who can edit employee records) are NOT a clean
 *  superset relationship, so most call sites still list roles explicitly. */
export const ROLE_HIERARCHY: AppRole[] = ["super_admin", "system_admin", "hr_director", "hr_admin", "accountant", "head_of_sales", "stock_manager", "employee"];

export function roleRank(role: AppRole): number {
  return ROLE_HIERARCHY.length - ROLE_HIERARCHY.indexOf(role);
}

export function roleAtLeast(session: SessionPayload | null, minRole: AppRole): boolean {
  if (!session) return false;
  return roleRank(session.role) >= roleRank(minRole);
}

/** Claims embedded in the JWT we sign. `role: "authenticated"` is the
 *  reserved claim Supabase/PostgREST reads to pick a Postgres role for RLS;
 *  our own admin/hr/employee role lives in `app_role` to avoid colliding
 *  with it. */
type JwtClaims = {
  sub: string;
  role: "authenticated";
  app_role: AppRole;
  name: string;
  email: string;
  /** Tenant this user belongs to. Null for a platform-level Super Admin,
   *  who sits above the company tier and isn't a member of any one org. */
  company_id: string | null;
};

export type SessionPayload = {
  sub: string;
  role: AppRole;
  name: string;
  email: string;
  companyId: string | null;
  /** Derived, not stored: true when role is super_admin AND companyId is
   *  null — the platform-level Super Admin who can create new tenant
   *  companies. A super_admin WITH a company is just that company's own
   *  top-tier admin. See supabase/migrations/0030_*.sql. */
  isPlatformAdmin: boolean;
  /** Raw JWT — pass to supabaseForToken() to get an RLS-scoped client. */
  token: string;
};

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

import crypto from "crypto";

// Derive a 256-bit AES encryption key from JWT_SECRET
const ENCRYPTION_KEY = crypto.createHash("sha256").update(JWT_SECRET).digest();

/**
 * Encrypts a session token using AES-256-GCM authenticated encryption.
 * Output format: enc_<iv_base64url>.<ciphertext_base64url>.<tag_base64url>
 */
export function encryptToken(plainText: string): string {
  const iv = crypto.randomBytes(12); // 96-bit IV for GCM
  const cipher = crypto.createCipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `enc_${iv.toString("base64url")}.${encrypted.toString("base64url")}.${tag.toString("base64url")}`;
}

/**
 * Decrypts an AES-256-GCM encrypted session token.
 * Gracefully falls back to plain string if legacy unencrypted.
 */
export function decryptToken(token: string): string {
  if (!token || !token.startsWith("enc_")) return token;

  try {
    const parts = token.slice(4).split(".");
    if (parts.length !== 3) return "";

    const iv = Buffer.from(parts[0], "base64url");
    const encrypted = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");

    const decipher = crypto.createDecipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
    decipher.setAuthTag(tag);

    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return "";
  }
}

export function signSession(payload: {
  sub: string;
  role: AppRole;
  name: string;
  email: string;
  companyId: string | null;
}) {
  const claims: JwtClaims = {
    sub: payload.sub,
    role: "authenticated",
    app_role: payload.role,
    name: payload.name,
    email: payload.email,
    company_id: payload.companyId,
  };
  const rawJwt = jwt.sign(claims, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "7d",
    jwtid: crypto.randomUUID(),
  });

  // Seal with AES-256-GCM encryption so zero user metadata is visible
  return encryptToken(rawJwt);
}

function decodeToken(token: string): (JwtClaims & { token: string }) | null {
  if (!token || typeof token !== "string") return null;
  const rawJwt = decryptToken(token);
  if (!rawJwt) return null;

  try {
    const claims = jwt.verify(rawJwt, JWT_SECRET, {
      algorithms: ["HS256"],
    }) as JwtClaims;
    return { ...claims, token: rawJwt };
  } catch {
    return null;
  }
}

function toSession(decoded: (JwtClaims & { token: string }) | null): SessionPayload | null {
  if (!decoded) return null;
  return {
    sub: decoded.sub,
    role: decoded.app_role,
    name: decoded.name,
    email: decoded.email,
    companyId: decoded.company_id,
    isPlatformAdmin: decoded.app_role === "super_admin" && !decoded.company_id,
    token: decoded.token,
  };
}

/**
 * Read + verify the session from the cookie store, AND confirm the account
 * is still `active` (blocks pending/rejected/offboarded accounts even if
 * they're holding a still-valid signed JWT). This is the authoritative
 * check — use this inside route handlers and Server Components, not just
 * the lightweight signature check in proxy.ts.
 */
export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const session = toSession(decodeToken(token));
  if (!session) return null;

  const { data } = await supabaseAdmin
    .from("users")
    .select("account_status, deleted_at, company_id, login_enabled")
    .eq("id", session.sub)
    .single();
  if (!data || data.login_enabled === false || data.account_status === "disabled" || data.account_status === "offboarded" || data.deleted_at) {
    return null;
  }

  // A tenant can be suspended/cancelled from the platform Companies console
  // at any time — a company-scoped user with an already-valid session must
  // be cut off on their very next request, not just blocked at their next
  // login. Platform Super Admins (data.company_id is null) are exempt —
  // they aren't a member of any one tenant, so no plan can suspend them.
  if (data.company_id) {
    const { data: company } = await supabaseAdmin
      .from("companies")
      .select("plan")
      .eq("id", data.company_id)
      .single();
    if (company && (company.plan === "suspended" || company.plan === "cancelled")) return null;
  }

  // Trust the DB over a possibly-stale JWT for company_id, in case a user
  // is moved between companies after their token was issued — same
  // reasoning as the account_status check above. isPlatformAdmin is
  // re-derived from that fresh company_id (role is assumed stable within
  // a session's 7-day life, same as before).
  return {
    ...session,
    companyId: data.company_id,
    isPlatformAdmin: session.role === "super_admin" && !data.company_id,
  };
}

/** Lightweight signature-only check for proxy.ts — no DB round trip on
 *  every request. Route handlers still do the authoritative check above. */
export function getSessionFromRequest(req: NextRequest): SessionPayload | null {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return toSession(decodeToken(token));
}

export function requireRole(session: SessionPayload | null, roles: AppRole[]) {
  if (!session) return false;
  return roles.includes(session.role);
}

/** True for the platform-level Super Admin (role super_admin, no company) —
 *  see supabase/migrations/0030_merge_platform_admin_into_super_admin.sql.
 *  Use this guard for company-management pages/routes (creating new tenant
 *  companies) instead of requireRole(), which only checks company-scoped
 *  roles and would also admit a company's own super_admin. */
export function requirePlatformAdmin(session: SessionPayload | null) {
  return !!session && session.isPlatformAdmin;
}
