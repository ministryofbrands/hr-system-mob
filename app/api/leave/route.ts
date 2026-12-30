import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseForToken } from "@/lib/supabase";
import { notify, notifyRoles } from "@/lib/notify";

import { validateSriLankanLeaveRequest } from "@/lib/srilanka-leave";

const BALANCE_COLUMN: Record<string, "leave_annual" | "leave_casual" | "leave_medical"> = {
  Annual: "leave_annual",
  Casual: "leave_casual",
  Medical: "leave_medical",
};

// GET: RLS does the filtering for us — employees only see rows where
// user_id = them; HR/Admin see everyone's (see leave_select policy).
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = supabaseForToken(session.token);
  const { data: requests, error } = await db
    .from("leave_requests")
    .select("*, applicant:users!user_id(name, department, avatar_color), confirmedBy:users!hr_confirmed_by(name)")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: "Could not load leave requests" }, { status: 500 });
  return NextResponse.json({ requests });
}

// POST: apply for leave (any authenticated user, for themselves only).
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { type, from, to, days, reason, proofUrl, proofName } = await req.json();
  if (!type || !from || !to || !days || !reason) {
    return NextResponse.json({ error: "All fields are required" }, { status: 400 });
  }
  const column = BALANCE_COLUMN[type];
  if (!column) return NextResponse.json({ error: "Invalid leave type" }, { status: 400 });

  const db = supabaseForToken(session.token);
  const { data: user } = await db
    .from("users")
    .select(`${column}, employment_type, start_date, date_of_joining, created_at`)
    .eq("id", session.sub)
    .single();

  const balance = (user as unknown as Record<string, number>)?.[column] ?? 0;
  const employmentType = user?.employment_type || "permanent";
  const joiningDate = user?.start_date || user?.date_of_joining || user?.created_at;

  const validation = validateSriLankanLeaveRequest({
    leaveType: type,
    daysRequested: Number(days),
    employmentType,
    joiningDate,
    currentBalance: balance,
  });

  const paidDays = validation.paidDays;
  const unpaidDays = validation.unpaidDays;

  const { data: request, error } = await db
    .from("leave_requests")
    .insert({
      user_id: session.sub,
      type,
      from_date: from,
      to_date: to,
      days,
      unpaid_days: unpaidDays,
      escalated: days > 5,
      reason,
      proof_url: proofUrl || null,
      proof_name: proofName || null,
      status: "Pending",
    })
    .select()
    .single();
  if (error || !request) return NextResponse.json({ error: "Could not submit request" }, { status: 500 });

  const newBalance = balance - paidDays;
  await db.from("users").update({ [column]: newBalance }).eq("id", session.sub);

  await notify(
    session.sub,
    "Leave request submitted",
    `Your ${type.toLowerCase()} leave request for ${days} day(s) is now pending approval.${
      unpaidDays > 0 ? ` ${unpaidDays} day(s) exceed your balance and will be unpaid.` : ""
    }`
  );

  await notifyRoles(
    ["hr_admin", "hr_director", "super_admin"],
    "New leave request",
    `${session.name} requested ${days} day(s) of ${type.toLowerCase()} leave.`,
    session.sub,
    session.companyId
  );

  return NextResponse.json({ request }, { status: 201 });
}
