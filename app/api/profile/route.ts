import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseForToken } from "@/lib/supabase";

const SELECT =
  "id, name, email, role, department, title, phone, passport_number, nic_number, date_of_birth, avatar_color, avatar_url, leave_annual, leave_casual, leave_medical, mfa_enabled, education_qualification, base_salary, pref_email_notifications, pref_leave_approval_alerts, pref_payroll_alerts, pref_weekly_digest";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = supabaseForToken(session.token);
  const { data: profile, error } = await db.from("users").select(SELECT).eq("id", session.sub).single();
  if (error) return NextResponse.json({ error: "Could not load profile" }, { status: 500 });
  return NextResponse.json({ profile });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();

  const isHrOrAdmin = ["hr_admin", "hr_director", "super_admin", "system_admin"].includes(session.role);

  // Check if non-HR user is attempting to modify governed personal fields
  if (!isHrOrAdmin) {
    const isAttemptingPersonalFields =
      ("name" in body && body.name !== session.name) ||
      ("phone" in body) ||
      ("passportNumber" in body) ||
      ("nicNumber" in body) ||
      ("dateOfBirth" in body);

    if (isAttemptingPersonalFields) {
      return NextResponse.json(
        { error: "Forbidden: Personal details (Name, Phone, DOB, NIC, Passport) can only be edited by HR administrators" },
        { status: 403 }
      );
    }
  }

  const update: Record<string, unknown> = {};
  if (isHrOrAdmin) {
    if (typeof body.name === "string") update.name = body.name;
    if (typeof body.phone === "string") update.phone = body.phone;
    if ("passportNumber" in body) update.passport_number = body.passportNumber ? String(body.passportNumber).trim() : null;
    if ("nicNumber" in body) update.nic_number = body.nicNumber ? String(body.nicNumber).trim() : null;
    if (typeof body.dateOfBirth === "string" && body.dateOfBirth !== "") {
      if (!DATE_ONLY.test(body.dateOfBirth) || new Date(body.dateOfBirth) > new Date()) {
        return NextResponse.json({ error: "Enter a valid past date for date of birth" }, { status: 400 });
      }
      update.date_of_birth = body.dateOfBirth;
    } else if (body.dateOfBirth === null) {
      update.date_of_birth = null;
    }
  }
  if (typeof body.baseSalary === "number" && (["super_admin", "hr_director", "hr_admin"].includes(session.role) || session.isPlatformAdmin)) {
    update.base_salary = body.baseSalary;
  }
  if (body.preferences && typeof body.preferences === "object") {
    const p = body.preferences;
    if (typeof p.emailNotifications === "boolean") update.pref_email_notifications = p.emailNotifications;
    if (typeof p.leaveApprovalAlerts === "boolean") update.pref_leave_approval_alerts = p.leaveApprovalAlerts;
    if (typeof p.payrollAlerts === "boolean") update.pref_payroll_alerts = p.payrollAlerts;
    if (typeof p.weeklyDigest === "boolean") update.pref_weekly_digest = p.weeklyDigest;
  }

  const db = supabaseForToken(session.token);
  const { data: profile, error } = await db.from("users").update(update).eq("id", session.sub).select(SELECT).single();
  if (error) return NextResponse.json({ error: "Could not update profile" }, { status: 500 });
  return NextResponse.json({ profile });
}
