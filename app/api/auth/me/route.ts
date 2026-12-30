import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ user: null }, { status: 401 });

  const { data: user } = await supabaseAdmin
    .from("users")
    .select(
      "id, name, email, role, department, title, phone, passport_number, nic_number, date_of_birth, avatar_color, avatar_url, leave_annual, leave_casual, leave_medical, mfa_enabled, education_qualification, base_salary, pref_email_notifications, pref_leave_approval_alerts, pref_payroll_alerts, pref_weekly_digest, company_id, first_login_at, offer_letter_acknowledged, date_of_joining, offer_letter_number, probation_period_months"
    )
    .eq("id", session.sub)
    .single();

  if (!user) return NextResponse.json({ user: null }, { status: 401 });

  let isFirstLogin = false;
  if (!user.first_login_at) {
    isFirstLogin = true;
    const now = new Date().toISOString();
    const offerNum = user.offer_letter_number || `HR/OFF/2026/${Math.floor(100 + Math.random() * 900)}`;
    await supabaseAdmin
      .from("users")
      .update({
        first_login_at: now,
        offer_letter_number: offerNum,
      })
      .eq("id", session.sub);
  }

  // null for a platform-level Super Admin (no company_id) — the header
  // falls back to the generic NexaHR brand for them.
  let company: { name: string; logoUrl: string | null; brandColor: string; activeModules: Record<string, boolean> } | null = null;
  if (user.company_id) {
    const { data: c } = await supabaseAdmin
      .from("companies")
      .select("name, logo_url, brand_color, active_modules")
      .eq("id", user.company_id)
      .maybeSingle();
    if (c) {
      company = {
        name: c.name,
        logoUrl: c.logo_url || null,
        brandColor: c.brand_color || "#2563EB",
        activeModules: {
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
          ...((c.active_modules as Record<string, boolean>) || {}),
        },
      };
    }
  }

  return NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      title: user.title,
      phone: user.phone,
      passportNumber: user.passport_number,
      nicNumber: user.nic_number,
      dateOfBirth: user.date_of_birth,
      avatarColor: user.avatar_color,
      avatarUrl: user.avatar_url,
      mfaEnabled: user.mfa_enabled,
      educationQualification: user.education_qualification,
      baseSalary: user.base_salary,
      leaveBalance: { annual: user.leave_annual, casual: user.leave_casual, medical: user.leave_medical },
      company,
      isFirstLogin,
      offerLetterAcknowledged: !!user.offer_letter_acknowledged,
      dateOfJoining: user.date_of_joining,
      offerLetterNumber: user.offer_letter_number || `HR/OFF/2026/${Math.floor(100 + Math.random() * 900)}`,
      probationPeriodMonths: user.probation_period_months || 6,
      preferences: {
        emailNotifications: user.pref_email_notifications,
        leaveApprovalAlerts: user.pref_leave_approval_alerts,
        payrollAlerts: user.pref_payroll_alerts,
        weeklyDigest: user.pref_weekly_digest,
      },
    },
  });
}
