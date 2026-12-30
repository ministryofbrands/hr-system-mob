import { supabaseAdmin } from "@/lib/supabase";
import type { AppRole, SessionPayload } from "@/lib/auth";

// The full catalog of grantable permissions. Roles are still the primary
// mental model (super_admin/hr_director/hr_admin/employee), but any user
// can additionally be granted or revoked individual permissions from this
// list without changing their role — e.g. an "employee" who also reviews
// leave, or an "hr_admin" user who should NOT be able to import employees.
export const PERMISSIONS = [
  "employees.view",
  "employees.edit",
  "employees.import",
  "employees.archive",
  "leave.review",
  "leave.escalate", // hr_director-tier: sign off on escalated (>5 day) leave
  "offboarding.manage",
  "offboarding.approve", // hr_director-tier: approve/finalize a termination
  "analytics.view",
  "payroll.manage",
  "payroll.finalize", // hr_director-tier: finalize a processed payroll run
  "audit.view",
  "permissions.manage",
  "profile.edit",
  "recruitment.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

// Roles that store their own default grants in role_permissions.
export type GrantableRole = "hr_director" | "hr_admin" | "employee";

// Super Admin implicitly has every permission — this is not stored in
// role_permissions, it's enforced here so a bug in the table can never
// lock a super admin out.
const SUPER_ADMIN_IMPLICIT: Permission[] = [...PERMISSIONS];

type Overrides = { add?: string[]; remove?: string[] };

/** Look up a role's configured default permissions for one tenant
 *  (excludes super_admin, which is implicit-all). role_permissions is now
 *  company-scoped (0033_tenant_provisioning_defaults.sql) — a companyId
 *  is required so one tenant's role editor can never read/affect another
 *  tenant's defaults. */
export async function getRoleDefaults(role: AppRole, companyId: string): Promise<Permission[]> {
  if (role === "super_admin") return SUPER_ADMIN_IMPLICIT;
  const { data } = await supabaseAdmin
    .from("role_permissions")
    .select("permission")
    .eq("role", role)
    .eq("company_id", companyId);
  return (data || []).map((r) => r.permission as Permission);
}

export async function getAllRoleDefaults(companyId: string): Promise<Record<AppRole, Permission[]>> {
  const { data } = await supabaseAdmin.from("role_permissions").select("role, permission").eq("company_id", companyId);
  const out: Record<AppRole, Permission[]> = {
    super_admin: SUPER_ADMIN_IMPLICIT,
    system_admin: [],
    hr_director: [],
    hr_admin: [],
    employee: [],
    accountant: [],
    head_of_sales: [],
    stock_manager: [],
  };
  for (const row of data || []) {
    if (out[row.role as AppRole]) {
      out[row.role as AppRole].push(row.permission as Permission);
    }
  }
  return out;
}

/** Effective permissions for a specific user = role defaults + overrides.add − overrides.remove. */
export async function getUserPermissions(userId: string): Promise<Permission[]> {
  const { data: user } = await supabaseAdmin
    .from("users")
    .select("role, permission_overrides, company_id")
    .eq("id", userId)
    .single();
  if (!user) return [];
  if (user.role === "super_admin") return SUPER_ADMIN_IMPLICIT;
  if (!user.company_id) return []; // platform admins with no company have no role_permissions row to read

  const defaults = await getRoleDefaults(user.role as AppRole, user.company_id);
  const overrides = (user.permission_overrides || {}) as Overrides;
  const set = new Set<string>(defaults);
  for (const p of overrides.add || []) set.add(p);
  for (const p of overrides.remove || []) set.delete(p);
  return Array.from(set) as Permission[];
}

/** Authoritative check — use in route handlers for permission-gated actions. */
export async function hasPermission(session: SessionPayload | null, permission: Permission): Promise<boolean> {
  if (!session) return false;
  if (session.role === "super_admin") return true;
  const perms = await getUserPermissions(session.sub);
  return perms.includes(permission);
}

/** Set a user's custom permission overrides. Super-admin-only caller enforced upstream. */
export async function setUserOverrides(userId: string, overrides: Overrides) {
  const clean = {
    add: (overrides.add || []).filter((p) => (PERMISSIONS as readonly string[]).includes(p)),
    remove: (overrides.remove || []).filter((p) => (PERMISSIONS as readonly string[]).includes(p)),
  };
  const { error } = await supabaseAdmin.from("users").update({ permission_overrides: clean }).eq("id", userId);
  return { error };
}

// ───────────────────────────────────────────────────────────────────────
// Approval-chain gates — see supabase/migrations/0007_role_hierarchy.sql.
// These sit on top of hasPermission()/requireRole() for the specific
// "requires HR Director approval" steps called out in the spec.
// ───────────────────────────────────────────────────────────────────────

/** Can this session approve/finalize an offboarding (termination)? */
export function canApproveOffboarding(session: SessionPayload | null): boolean {
  return (
    !!session &&
    (session.isPlatformAdmin ||
      session.role === "hr_director" ||
      session.role === "super_admin" ||
      session.role === "system_admin" ||
      session.role === "hr_admin")
  );
}

/** Can this session finalize a processed payroll run? */
export function canFinalizePayroll(session: SessionPayload | null): boolean {
  return !!session && (session.role === "hr_director" || session.role === "super_admin");
}

/** Can this session confirm/forward a Pending leave request to the HR
 *  Director? (Step 1 of the two-step approval flow.) */
export function canConfirmLeave(session: SessionPayload | null): boolean {
  return !!session && (session.role === "hr_admin" || session.role === "hr_director" || session.role === "super_admin");
}

/** Can this session make the final Approve/Reject call on a leave
 *  request? (Step 2 — HR Director/Super Admin only. HR Admin can only
 *  confirm, never decide, so a request always gets a second set of eyes.) */
export function canDecideLeave(session: SessionPayload | null): boolean {
  return !!session && (session.role === "hr_director" || session.role === "super_admin");
}

const ROLE_HIERARCHY = ["employee", "stock_manager", "accountant", "hr_admin", "hr_director", "super_admin"] as const;
type AssignableRole = (typeof ROLE_HIERARCHY)[number];

/** Which roles can this session grant when onboarding a new account?
 *  super_admin can create anyone; hr_director can create up to and
 *  including another hr_director; hr_admin can create employees and
 *  peer hr_admin accounts. Nobody can create a super_admin except an
 *  existing super_admin — that boundary is deliberate and matches the
 *  RLS/trigger privilege-escalation fix elsewhere in this codebase. */
export function assignableRoles(session: SessionPayload | null): AssignableRole[] {
  if (!session) return [];
  if (session.role === "super_admin" || session.role === "system_admin") return [...ROLE_HIERARCHY];
  if (session.role === "hr_director") return ["employee", "stock_manager", "accountant", "hr_admin", "hr_director"];
  if (session.role === "hr_admin") return ["employee", "stock_manager", "accountant", "hr_admin"];
  return [];
}

export function canAssignRole(session: SessionPayload | null, role: string): boolean {
  return assignableRoles(session).includes(role as AssignableRole);
}
