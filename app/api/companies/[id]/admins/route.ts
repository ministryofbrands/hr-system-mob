import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { checkPasswordStrength } from "@/lib/password-policy";
import { supabaseAdmin } from "@/lib/supabase";
import type { Role } from "@/lib/store";

const VALID_ROLES: Role[] = ["super_admin", "system_admin", "stock_manager", "accountant", "hr_director", "hr_admin", "employee"];

function generatePassword(): string {
  const random = crypto.randomBytes(16).toString("base64").replace(/[+/=]/g, "x");
  const candidate = `Nx${random}9!`;
  return checkPasswordStrength(candidate).ok ? candidate : `Nx${random}Aa9!`;
}

// POST /api/companies/[id]/admins — add an account (system_admin, stock_manager, accountant, etc.)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const { data: company } = await supabaseAdmin.from("companies").select("id, name").eq("id", id).single();
  if (!company) return NextResponse.json({ error: "Company not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const adminName = String(body?.adminName || "").trim();
  const adminEmail = String(body?.adminEmail || "").toLowerCase().trim();
  const role: Role = VALID_ROLES.includes(body?.role) ? body.role : "super_admin";
  const branchName = String(body?.branchName || "Headquarters").trim();

  if (!adminName || !adminEmail) {
    return NextResponse.json({ error: "adminName and adminEmail are required" }, { status: 400 });
  }

  const { data: existingUser } = await supabaseAdmin.from("users").select("id").eq("email", adminEmail).maybeSingle();
  if (existingUser) return NextResponse.json({ error: `An account already exists for ${adminEmail}` }, { status: 409 });

  const password = generatePassword();
  const passwordHash = await bcrypt.hash(password, 10);

  const roleTitleMap: Record<Role, string> = {
    super_admin: "Super Admin",
    system_admin: "System Administrator",
    stock_manager: "Stock Manager",
    accountant: "Chartered Accountant",
    hr_director: "HR Director",
    hr_admin: "HR Administrator",
    employee: "Team Member",
    head_of_sales: "Head of Sales",
  };

  const { data: adminUser, error: userErr } = await supabaseAdmin
    .from("users")
    .insert({
      name: adminName,
      email: adminEmail,
      password_hash: passwordHash,
      role,
      company_id: id,
      department: role === "stock_manager" ? "Inventory & Logistics" : role === "accountant" ? "Finance & Accounts" : "Administration",
      title: roleTitleMap[role] || "Administrator",
      branch_name: branchName,
      account_status: "active",
      email_verified: true,
    })
    .select("id, name, email, role, branch_name, created_at")
    .single();

  if (userErr || !adminUser) return NextResponse.json({ error: "Could not create user account" }, { status: 500 });

  try {
    const { data: authUser, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: adminEmail,
      password,
      email_confirm: true,
      user_metadata: { name: adminName, role, company_id: id },
    });
    if (!authErr && authUser.user) {
      await supabaseAdmin.from("users").update({ auth_user_id: authUser.user.id }).eq("id", adminUser.id);
    }
  } catch {
    // non-fatal — session cookie is source of truth
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "companies.admin_added",
    target: id,
    meta: { company_name: company.name, admin_email: adminEmail, role, branch: branchName },
  });

  return NextResponse.json({ admin: adminUser, temporaryPassword: password });
}
