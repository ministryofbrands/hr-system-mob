import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { checkPasswordStrength } from "@/lib/password-policy";
import { supabaseAdmin } from "@/lib/supabase";

// GET /api/companies — list every tenant, with a basic headcount, for the
// Companies console (platform-level Super Admin only).
export async function GET() {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { data: companies, error } = await supabaseAdmin
    .from("companies")
    .select("id, name, plan, industry, logo_url, brand_color, active_modules, created_at")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load companies" }, { status: 500 });

  // One extra query for headcounts + admin info, grouped client-side
  const { data: users } = await supabaseAdmin
    .from("users")
    .select("company_id, role, name, email");
  const counts = new Map<string, number>();
  const adminMap = new Map<string, { name: string; email: string }>();
  for (const u of users || []) {
    if (!u.company_id) continue;
    counts.set(u.company_id, (counts.get(u.company_id) || 0) + 1);
    if (u.role === "super_admin" && !adminMap.has(u.company_id)) {
      adminMap.set(u.company_id, { name: u.name, email: u.email });
    }
  }

  return NextResponse.json({
    companies: (companies || []).map((c) => ({
      ...c,
      employee_count: counts.get(c.id) || 0,
      admin: adminMap.get(c.id) || null,
    })),
  });
}

function generatePassword(): string {
  const random = crypto.randomBytes(16).toString("base64").replace(/[+/=]/g, "x");
  const candidate = `Nx${random}9!`;
  return checkPasswordStrength(candidate).ok ? candidate : `Nx${random}Aa9!`;
}

// POST /api/companies — create a new tenant company plus its first
// super_admin account, in one step. Mirrors scripts/create-company.ts for
// use from inside the app itself.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const companyName = String(body?.companyName || "").trim();
  const adminName = String(body?.adminName || "").trim();
  const adminEmail = String(body?.adminEmail || "").toLowerCase().trim();

  if (!companyName || !adminName || !adminEmail) {
    return NextResponse.json({ error: "companyName, adminName, and adminEmail are all required" }, { status: 400 });
  }

  // Optional branding/detail fields — a platform Super Admin can fully set
  // these up front instead of creating a bare-bones tenant and editing it
  // afterwards from /companies/[id]. Logo image upload itself still happens
  // after creation (needs the new company's id), but a plain logo_url is
  // accepted here too.
  const PLAN_VALUES = ["trial", "active", "suspended", "cancelled"] as const;
  const plan = PLAN_VALUES.includes(body?.plan) ? body.plan : "trial";
  const optionalText = (key: string) => (typeof body?.[key] === "string" ? body[key].trim() : "");

  const officeLat = typeof body?.officeLat === "number" ? body.officeLat : Number(body?.officeLat) || 6.9034;
  const officeLng = typeof body?.officeLng === "number" ? body.officeLng : Number(body?.officeLng) || 79.8542;
  const officeName = optionalText("officeName") || optionalText("address") || "Headquarters Office";
  const geofenceRadiusMeters = typeof body?.geofenceRadiusMeters === "number" ? body.geofenceRadiusMeters : Number(body?.geofenceRadiusMeters) || 500;

  const baseModules = body?.activeModules || {
    attendance: true,
    leave: true,
    payroll: true,
    performance: true,
    recruitment: true,
    onboarding: true,
    offboarding: true,
    reports: true,
    salary_tax: true,
    employees: true,
  };

  const details: Record<string, any> = {
    legal_name: optionalText("legalName"),
    registration_number: optionalText("registrationNumber"),
    industry: optionalText("industry"),
    website: optionalText("website"),
    support_email: optionalText("supportEmail"),
    phone: optionalText("phone"),
    address: optionalText("address"),
    logo_url: optionalText("logoUrl"),
    brand_color: optionalText("brandColor") || "#2563EB",
    active_modules: {
      ...baseModules,
      geofence: {
        lat: officeLat,
        lng: officeLng,
        name: officeName,
        radiusMeters: geofenceRadiusMeters,
      },
    },
  };

  const { data: existingCompany } = await supabaseAdmin
    .from("companies")
    .select("id")
    .ilike("name", companyName)
    .maybeSingle();
  if (existingCompany) {
    return NextResponse.json({ error: `A company named "${companyName}" already exists` }, { status: 409 });
  }

  const { data: existingUser } = await supabaseAdmin.from("users").select("id").eq("email", adminEmail).maybeSingle();
  if (existingUser) {
    return NextResponse.json({ error: `An account already exists for ${adminEmail}` }, { status: 409 });
  }

  const { data: company, error: companyErr } = await supabaseAdmin
    .from("companies")
    .insert({ name: companyName, plan, created_by: session!.sub, ...details })
    .select("*")
    .single();
  if (companyErr || !company) return NextResponse.json({ error: "Could not create company" }, { status: 500 });

  const rawPassword = typeof body?.adminPassword === "string" ? body.adminPassword.trim() : "";
  const password = rawPassword || generatePassword();
  const strength = checkPasswordStrength(password);
  if (!strength.ok) {
    return NextResponse.json({ error: strength.message || "Admin password does not meet security policy" }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const { data: adminUser, error: userErr } = await supabaseAdmin
    .from("users")
    .insert({
      name: adminName,
      email: adminEmail,
      password_hash: passwordHash,
      role: "super_admin",
      company_id: company.id,
      department: "Administration",
      title: "Super Admin",
      account_status: "active",
      email_verified: true,
    })
    .select("id, name, email")
    .single();

  if (userErr || !adminUser) {
    // Don't leave an orphaned tenant with no admin if this step fails.
    await supabaseAdmin.from("companies").delete().eq("id", company.id);
    return NextResponse.json({ error: "Could not create the company's admin account" }, { status: 500 });
  }

  // Seed starter departments/leave_types/holidays/work_shifts/role_permissions
  // so the tenant doesn't land with every Company Settings dropdown empty.
  // See supabase/migrations/0033_tenant_provisioning_defaults.sql. Best-effort:
  // a seeding failure shouldn't roll back an otherwise-successful tenant
  // creation, since Company Settings can still fill these in by hand — but
  // it IS logged to audit_log either way so it's visible, not silent.
  const { error: seedErr } = await supabaseAdmin.rpc("seed_company_defaults", {
    p_company_id: company.id,
    p_actor: adminUser.id,
  });

  // Best-effort Supabase Auth mirror — same pattern as
  // lib/supabase-auth-sync.ts / scripts/create-company.ts. Non-fatal if it
  // fails; the app's own session cookie is still the source of truth.
  try {
    const { data: authUser, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: adminEmail,
      password,
      email_confirm: true,
      user_metadata: { name: adminName, role: "super_admin", company_id: company.id },
    });
    if (!authErr && authUser.user) {
      await supabaseAdmin.from("users").update({ auth_user_id: authUser.user.id }).eq("id", adminUser.id);
    }
  } catch {
    // non-fatal — see comment above
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "companies.company_created",
    target: company.id,
    meta: {
      company_name: companyName,
      admin_email: adminEmail,
      defaults_seeded: !seedErr,
      ...(seedErr ? { seed_error: seedErr.message } : {}),
    },
    scope: "platform",
  });

  return NextResponse.json({
    company,
    admin: adminUser,
    // Returned once, same as the create-* scripts — the UI must show this
    // to the platform-level Super Admin immediately and never re-fetch/store it.
    temporaryPassword: password,
    defaultsSeeded: !seedErr,
  });
}
