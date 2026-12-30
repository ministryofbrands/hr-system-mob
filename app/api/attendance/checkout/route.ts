import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate, getColomboTime } from "@/lib/time";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { customTime } = await req.json().catch(() => ({}));

  const date = getColomboDate();
  const time = customTime || getColomboTime(); // "HH:mm"

  // Checkout unlocked anytime (24/7)
  const isHalfDayWindow = time >= "12:00" && time < "17:00";
  const isEveningWindow = time >= "17:00";
  const isEarlyCheckout = time < "12:00";

  // Fetch current attendance record for today using admin client to prevent RLS read blocks
  const { data: record, error: findErr } = await supabaseAdmin
    .from("attendance")
    .select("*")
    .eq("user_id", session.sub)
    .eq("date", date)
    .maybeSingle();

  if (findErr || !record) {
    return NextResponse.json({ error: "No check-in record found for today. You must check in before checking out." }, { status: 400 });
  }

  if (!record.check_in) {
    return NextResponse.json({ error: "No check-in timestamp found for today. Please check in first." }, { status: 400 });
  }

  if (record.check_out) {
    return NextResponse.json({ error: "Already checked out for today at " + record.check_out }, { status: 400 });
  }

  // Calculate hours worked
  const [inH, inM] = String(record.check_in).split(":").map(Number);
  const [outH, outM] = String(time).split(":").map(Number);
  const hours = Math.max(0, Math.round(((outH * 60 + outM - (inH * 60 + inM)) / 60) * 100) / 100);

  // Desired status
  let desiredStatus = record.status || "Present";
  if (isHalfDayWindow) {
    desiredStatus = (record.wfh_mode || String(record.status).includes("WFH")) ? "Half Day (WFH)" : "Half Day";
  } else if (isEveningWindow && !String(record.status).includes("Late")) {
    desiredStatus = (record.wfh_mode || String(record.status).includes("WFH")) ? "Present (WFH)" : "Present";
  }

  // Try update with admin client and desiredStatus
  let updatePayload: Record<string, any> = {
    check_out: time,
    hours,
    status: desiredStatus,
    updated_at: new Date().toISOString(),
  };

  let { data: updated, error: updateErr } = await supabaseAdmin
    .from("attendance")
    .update(updatePayload)
    .eq("id", record.id)
    .select()
    .single();

  // Fallback 1: If database constraint rejects 'Half Day' string, try with 'Present' status while keeping check_out & hours
  if (updateErr) {
    console.warn("Primary attendance checkout update failed:", updateErr.message, "Trying fallback status...");
    
    updatePayload.status = record.status || "Present";
    updatePayload.notes = record.notes 
      ? `${record.notes} [Half Day Checkout at ${time}]` 
      : `[Half Day Checkout at ${time}]`;

    const fallbackRes = await supabaseAdmin
      .from("attendance")
      .update(updatePayload)
      .eq("id", record.id)
      .select()
      .single();

    if (fallbackRes.error) {
      console.error("Secondary attendance checkout update failed:", fallbackRes.error.message);
      
      // Fallback 2: Try minimal payload (only check_out & hours)
      const minimalRes = await supabaseAdmin
        .from("attendance")
        .update({ check_out: time, hours })
        .eq("id", record.id)
        .select()
        .single();

      if (minimalRes.error) {
        return NextResponse.json(
          { error: "Could not record check-out: " + minimalRes.error.message },
          { status: 500 }
        );
      }
      updated = minimalRes.data;
    } else {
      updated = fallbackRes.data;
    }
  }

  return NextResponse.json({
    success: true,
    message: `Successfully checked out at ${time}`,
    record: updated,
  });
}
