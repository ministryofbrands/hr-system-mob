import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate, getColomboTime, calculateHoursWorked, AUTO_CHECKOUT_TIME } from "@/lib/time";

export type AutoCheckoutResult = {
  ok: boolean;
  count: number;
  date: string;
  cutoffTime: string;
  skippedReason?: string;
  error?: string;
};

/**
 * Automatically checks out all employees who are still checked in
 * at or after 5:15 PM (17:15) Colombo time.
 *
 * Can be called automatically by server endpoints, background syncs,
 * or scheduled tasks.
 */
export async function performAutoCheckout(
  targetDate = getColomboDate(),
  companyId?: string,
  force = false
): Promise<AutoCheckoutResult> {
  try {
    const today = getColomboDate();
    const currentTime = getColomboTime();

    // If running for today and current time is before 5:15 PM (and not forced), skip
    if (!force && targetDate === today && currentTime < AUTO_CHECKOUT_TIME) {
      return {
        ok: true,
        count: 0,
        date: targetDate,
        cutoffTime: AUTO_CHECKOUT_TIME,
        skippedReason: `Current time (${currentTime}) is before auto-checkout cutoff (${AUTO_CHECKOUT_TIME})`,
      };
    }

    // Find all attendance records for targetDate (and any past unclosed dates) where check_in IS NOT NULL and check_out IS NULL
    let query = supabaseAdmin
      .from("attendance")
      .select("id, user_id, date, check_in, check_out, status, wfh_mode")
      .lte("date", targetDate)
      .not("check_in", "is", null)
      .is("check_out", null);

    const { data: openRecords, error: fetchErr } = await query;
    if (fetchErr) {
      console.error("Auto-checkout fetch error:", fetchErr);
      return { ok: false, count: 0, date: targetDate, cutoffTime: AUTO_CHECKOUT_TIME, error: fetchErr.message };
    }

    if (!openRecords || openRecords.length === 0) {
      return { ok: true, count: 0, date: targetDate, cutoffTime: AUTO_CHECKOUT_TIME };
    }

    let updatedCount = 0;
    const notificationsToInsert: any[] = [];

    for (const rec of openRecords) {
      const checkInTime = rec.check_in || "09:00";
      const hours = calculateHoursWorked(checkInTime, AUTO_CHECKOUT_TIME);

      // Update attendance record with auto checkout time (17:15) and total hours
      const { error: updateErr } = await supabaseAdmin
        .from("attendance")
        .update({
          check_out: AUTO_CHECKOUT_TIME,
          hours,
        })
        .eq("id", rec.id);

      if (!updateErr) {
        updatedCount++;
        notificationsToInsert.push({
          user_id: rec.user_id,
          type: "attendance_auto_checkout",
          title: "🕒 Automatic Shift Checkout (05:15 PM)",
          body: `Your attendance checkout for ${rec.date} was automatically completed at 05:15 PM (${hours} hrs worked).`,
          link: "/attendance",
        });
      }
    }

    // Insert user notifications in bulk
    if (notificationsToInsert.length > 0) {
      try {
        await supabaseAdmin.from("notifications").insert(notificationsToInsert);
      } catch (notifErr) {
        console.warn("Auto-checkout notification insert warning:", notifErr);
      }
    }

    return {
      ok: true,
      count: updatedCount,
      date: targetDate,
      cutoffTime: AUTO_CHECKOUT_TIME,
    };
  } catch (err: any) {
    console.error("Auto-checkout unexpected error:", err);
    return {
      ok: false,
      count: 0,
      date: targetDate,
      cutoffTime: AUTO_CHECKOUT_TIME,
      error: err?.message || "Unknown error during auto checkout",
    };
  }
}
