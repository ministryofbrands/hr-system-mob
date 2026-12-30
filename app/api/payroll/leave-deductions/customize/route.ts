import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notify } from "@/lib/notify";

// GET leave deductions for a specific employee/month
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const url = new URL(req.url);
    const userId = url.searchParams.get("userId");
    const month = url.searchParams.get("month");
    const year = url.searchParams.get("year");

    if (!userId || !month || !year) {
      return NextResponse.json({ error: "userId, month, and year are required" }, { status: 400 });
    }
    if (!session.companyId) return NextResponse.json({ error: "Platform admins don't have leave deductions" }, { status: 400 });

    const { data: deductions, error } = await supabaseAdmin
      .from("leave_deduction_tracking")
      .select("*")
      .eq("company_id", session.companyId)
      .eq("user_id", userId)
      .eq("month", month)
      .eq("year", Number(year));

    if (error) return NextResponse.json({ error: "Could not load deductions" }, { status: 500 });
    return NextResponse.json({ deductions });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

// POST/UPDATE customize leave deduction for employee
export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!session.companyId) {
    return NextResponse.json({ error: "Platform admins cannot customize deductions" }, { status: 400 });
  }

  try {
    const { deductionId, userId, month, year, deduction_amount, notes, leave_type } = await req.json();

    if (deduction_amount === undefined) {
      return NextResponse.json({ error: "deduction_amount is required" }, { status: 400 });
    }

    let targetUserId = userId;
    let targetMonth = month;
    let targetYear = year ? Number(year) : new Date().getFullYear();
    let targetLeaveType = leave_type || "Custom Deduction";

    if (deductionId) {
      const { data: existing, error: fetchError } = await supabaseAdmin
        .from("leave_deduction_tracking")
        .select("id, user_id, month, year, leave_type, days_taken, deduction_type, company_id")
        .eq("id", deductionId)
        .single();

      if (fetchError || !existing) {
        return NextResponse.json({ error: "Deduction record not found" }, { status: 404 });
      }

      targetUserId = existing.user_id;
      targetMonth = existing.month;
      targetYear = existing.year;
      targetLeaveType = existing.leave_type;

      const { data, error } = await supabaseAdmin
        .from("leave_deduction_tracking")
        .update({
          deduction_amount: Number(deduction_amount),
          customized_by: session.sub,
          customized_at: new Date().toISOString(),
          notes: notes || "",
          updated_at: new Date().toISOString(),
        })
        .eq("id", deductionId)
        .select()
        .single();

      if (error) return NextResponse.json({ error: "Could not update deduction" }, { status: 500 });

      // Notify employee
      await notify(
        targetUserId,
        "Salary Deduction Adjusted",
        `Your salary deduction for ${targetLeaveType} in ${targetMonth} ${targetYear} has been adjusted to LKR ${Number(deduction_amount).toLocaleString()}.`
      );

      // Log audit
      await supabaseAdmin.from("audit_log").insert({
        actor_id: session.sub,
        actor_name: session.name,
        action: "payroll.leave_deduction_customize",
        target: targetUserId,
        meta: {
          month: targetMonth,
          year: targetYear,
          leave_type: targetLeaveType,
          customized_amount: Number(deduction_amount),
          notes,
        },
      });

      return NextResponse.json({ deduction: data });
    }

    if (!targetUserId || !targetMonth || !targetYear) {
      return NextResponse.json({ error: "userId, month, and year are required" }, { status: 400 });
    }

    // Verify employee belongs to company
    const { data: emp, error: empError } = await supabaseAdmin
      .from("users")
      .select("id, name, company_id")
      .eq("id", targetUserId)
      .eq("company_id", session.companyId)
      .single();

    if (empError || !emp) {
      return NextResponse.json({ error: "Employee not found in your company" }, { status: 404 });
    }

    // Check if tracking row already exists
    const { data: existingRows } = await supabaseAdmin
      .from("leave_deduction_tracking")
      .select("id")
      .eq("user_id", targetUserId)
      .eq("month", targetMonth)
      .eq("year", targetYear)
      .limit(1);

    let savedData;
    if (existingRows && existingRows.length > 0) {
      const { data, error } = await supabaseAdmin
        .from("leave_deduction_tracking")
        .update({
          deduction_amount: Number(deduction_amount),
          customized_by: session.sub,
          customized_at: new Date().toISOString(),
          notes: notes || "",
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingRows[0].id)
        .select()
        .single();

      if (error) return NextResponse.json({ error: "Could not update deduction" }, { status: 500 });
      savedData = data;
    } else {
      const { data, error } = await supabaseAdmin
        .from("leave_deduction_tracking")
        .insert({
          user_id: targetUserId,
          company_id: session.companyId,
          month: targetMonth,
          year: targetYear,
          leave_type: targetLeaveType,
          days_taken: 1,
          deduction_type: "fixed_amount",
          deduction_amount: Number(deduction_amount),
          customized_by: session.sub,
          customized_at: new Date().toISOString(),
          notes: notes || "",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) return NextResponse.json({ error: "Could not create deduction override" }, { status: 500 });
      savedData = data;
    }

    // Notify employee
    await notify(
      targetUserId,
      "Salary Deduction Adjusted",
      `Your salary deduction for ${targetMonth} ${targetYear} has been set to LKR ${Number(deduction_amount).toLocaleString()}.`
    );

    // Audit log
    await supabaseAdmin.from("audit_log").insert({
      actor_id: session.sub,
      actor_name: session.name,
      action: "payroll.leave_deduction_customize",
      target: targetUserId,
      meta: {
        month: targetMonth,
        year: targetYear,
        leave_type: targetLeaveType,
        customized_amount: Number(deduction_amount),
        notes,
      },
    });

    return NextResponse.json({ deduction: savedData });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
