import { supabaseAdmin } from "@/lib/supabase";

/**
 * Sweeps past unapproved leave requests (Pending or Rejected) where the employee
 * did NOT check in on the system, auto-marking them as "Absent" in attendance
 * so that their salary is automatically deducted during payroll calculation.
 */
export async function sweepUnapprovedLeaveAbsences(companyId?: string | null) {
  try {
    const todayStr = new Date().toISOString().slice(0, 10);

    // Fetch leave requests that are Pending or Rejected and started on or before today
    let query = supabaseAdmin
      .from("leave_requests")
      .select("id, user_id, type, status, from_date, to_date, applicant:users!leave_requests_user_id_fkey(company_id, name)")
      .in("status", ["Pending", "Pending Director Approval", "Rejected"])
      .lte("from_date", todayStr);

    if (companyId) {
      query = query.eq("applicant.company_id", companyId);
    }

    const { data: requests, error } = await query;
    if (error || !requests) {
      console.error("Error fetching unapproved leave requests:", error);
      return { count: 0, marked: [] };
    }

    const markedAbsents: Array<{ userId: string; userName: string; date: string; reason: string }> = [];

    for (const req of requests) {
      const startDate = new Date(req.from_date);
      const endDate = new Date(req.to_date < todayStr ? req.to_date : todayStr);

      const curDate = new Date(startDate);
      while (curDate <= endDate) {
        const dateStr = curDate.toISOString().slice(0, 10);

        // Check if attendance record already exists for this user and date
        const { data: existingAtt } = await supabaseAdmin
          .from("attendance")
          .select("id, status")
          .eq("user_id", req.user_id)
          .eq("date", dateStr)
          .maybeSingle();

        // If user checked in (Present, Late, WFH, Half Day), do not mark as absent
        const presentStatuses = ["Present", "Late", "Half Day", "Present (WFH)", "Half Day (WFH)"];
        const isPresent = existingAtt && presentStatuses.includes(existingAtt.status);

        if (!isPresent && (!existingAtt || existingAtt.status !== "Absent")) {
          const reasonNote = `[Unapproved Leave / No-Show] Leave (${req.type}) was ${req.status.toLowerCase()} by HR and no check-in was recorded. Marked as Absent with automatic salary deduction.`;

          if (existingAtt) {
            await supabaseAdmin
              .from("attendance")
              .update({
                status: "Absent",
                notes: reasonNote,
              })
              .eq("id", existingAtt.id);
          } else {
            await supabaseAdmin
              .from("attendance")
              .insert({
                user_id: req.user_id,
                date: dateStr,
                status: "Absent",
                notes: reasonNote,
              });
          }

          markedAbsents.push({
            userId: req.user_id,
            userName: (req.applicant as any)?.name || "Employee",
            date: dateStr,
            reason: reasonNote,
          });
        }

        curDate.setDate(curDate.getDate() + 1);
      }
    }

    return { count: markedAbsents.length, marked: markedAbsents };
  } catch (err: any) {
    console.error("Exception in sweepUnapprovedLeaveAbsences:", err);
    return { count: 0, marked: [] };
  }
}
