import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { computeAPIT } from "@/lib/payroll-tax";

// PATCH /api/payroll/[id] — HR Admin, HR Director, or Super Admin adjusts
// basic salary, commission, allowances, bonus, overtime, advance deductions,
// or unpaid leave deductions on a single employee's payslip.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin", "accountant"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const { data: payslip } = await supabaseAdmin
    .from("payslips")
    .select("*")
    .eq("id", id)
    .single();

  if (!payslip) return NextResponse.json({ error: "Payslip not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && payslip.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Payslip not found" }, { status: 404 });
  }

  // Handle "Send Finalized Invoice to Employee" action
  if (body.send_invoice === true) {
    const { data: finalized, error: finErr } = await supabaseAdmin
      .from("payslips")
      .update({
        status: "Paid",
        approval_status: "finalized",
        approved_by: session!.sub,
        approved_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .single();

    if (finErr || !finalized) {
      return NextResponse.json({ error: "Could not finalize & send invoice" }, { status: 500 });
    }

    // Send in-app notification to employee
    try {
      await supabaseAdmin.from("notifications").insert({
        user_id: payslip.user_id,
        company_id: session!.companyId,
        type: "payroll_invoice",
        title: `Salary Invoice Issued — ${payslip.month} ${payslip.year}`,
        body: `Your official salary invoice for ${payslip.month} ${payslip.year} of LKR ${Number(finalized.net).toLocaleString()} is ready to view & download.`,
        link: `/payroll?id=${payslip.id}`,
      });
    } catch (err) {
      console.error("Notification creation error:", err);
    }

    await supabaseAdmin.from("audit_log").insert({
      actor_id: session!.sub,
      actor_name: session!.name,
      action: "payroll.send_invoice",
      target: payslip.user_id,
      meta: { payslipId: id, month: payslip.month, year: payslip.year, net: finalized.net },
    });

    return NextResponse.json({ ok: true, payslip: finalized, message: "Invoice sent to employee successfully" });
  }

  if (payslip.approval_status === "finalized" && payslip.status === "Paid") {
    return NextResponse.json({ error: "This payslip is already finalized and can't be edited." }, { status: 400 });
  }

  const basic = "basic" in body && typeof body.basic === "number" && body.basic >= 0 ? Number(body.basic) : Number(payslip.basic || 0);
  const allowances = "allowances" in body && typeof body.allowances === "number" && body.allowances >= 0 ? Number(body.allowances) : Number(payslip.allowances || 0);
  const commission = "commission" in body && typeof body.commission === "number" && body.commission >= 0 ? Number(body.commission) : Number(payslip.commission || 0);
  const bonus = "bonus" in body && typeof body.bonus === "number" && body.bonus >= 0 ? Number(body.bonus) : Number(payslip.bonus || 0);
  const perfect_attendance_bonus = "perfect_attendance_bonus" in body && typeof body.perfect_attendance_bonus === "number" && body.perfect_attendance_bonus >= 0 ? Number(body.perfect_attendance_bonus) : Number(payslip.perfect_attendance_bonus || 0);
  const overtime = "overtime" in body && typeof body.overtime === "number" && body.overtime >= 0 ? Number(body.overtime) : Number(payslip.overtime || 0);
  const unpaid_deduction = "unpaid_deduction" in body && typeof body.unpaid_deduction === "number" && body.unpaid_deduction >= 0 ? Number(body.unpaid_deduction) : Number(payslip.unpaid_deduction || 0);
  const advance_deduction = "advance_deduction" in body && typeof body.advance_deduction === "number" && body.advance_deduction >= 0 ? Number(body.advance_deduction) : Number(payslip.advance_deduction || 0);
  const short_deduction = ("short_deduction" in body && typeof body.short_deduction === "number" && body.short_deduction >= 0 ? Number(body.short_deduction) : null) ?? ("shortDeduction" in body && typeof body.shortDeduction === "number" && body.shortDeduction >= 0 ? Number(body.shortDeduction) : Number(payslip.short_deduction || 0));
  const unpaid_days = "unpaid_days" in body && typeof body.unpaid_days === "number" && body.unpaid_days >= 0 ? Number(body.unpaid_days) : Number(payslip.unpaid_days || 0);

  const targetCompanyId = payslip.company_id || (session ? session.companyId : null);
  const { data: compData } = targetCompanyId ? await supabaseAdmin.from("companies").select("active_modules").eq("id", targetCompanyId).maybeSingle() : { data: null };
  const compModules = (compData?.active_modules as Record<string, boolean>) || {};
  const isEpfEtfEnabled = compModules.epf_etf !== false;
  const isApitEnabled = compModules.apit !== false;

  // Recalculate EPF, ETF, APIT, and Net Pay
  const epf = isEpfEtfEnabled ? Math.round(basic * 0.08 * 100) / 100 : 0;
  const etf = isEpfEtfEnabled ? Math.round(basic * 0.03 * 100) / 100 : 0;
  const apit = isApitEnabled ? computeAPIT(basic + allowances + commission + bonus + perfect_attendance_bonus + overtime) : 0;
  const qualificationAllowance = Number(payslip.qualification_allowance) || 0;
  const disciplinaryDeduction = Number(payslip.disciplinary_deduction) || 0;

  const net = Math.round(
    (basic + allowances + commission + bonus + perfect_attendance_bonus + overtime + qualificationAllowance - epf - apit - unpaid_deduction - advance_deduction - disciplinaryDeduction - short_deduction) * 100
  ) / 100;

  const { data: updated, error } = await supabaseAdmin
    .from("payslips")
    .update({
      basic,
      allowances,
      commission,
      bonus,
      perfect_attendance_bonus,
      overtime,
      epf,
      etf,
      apit,
      unpaid_days,
      unpaid_deduction,
      advance_deduction,
      short_deduction,
      net,
    })
    .eq("id", id)
    .select("*, employee:users!user_id(name, department, title)")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: "Could not update employee payslip" }, { status: 500 });
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "payroll.adjust",
    target: payslip.user_id,
    meta: { payslipId: id, basic, allowances, commission, bonus, perfect_attendance_bonus, advance_deduction, unpaid_deduction, epf, apit, net },
  });

  return NextResponse.json({ payslip: updated });
}
