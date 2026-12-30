import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseForToken } from "@/lib/supabase";

// GET ?range=week|month — own records only (RLS also permits HR/Admin to
// see everyone's, but this endpoint is the personal history view).
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const range = req.nextUrl.searchParams.get("range") || "week";
  const yearParam = req.nextUrl.searchParams.get("year");
  const monthParam = req.nextUrl.searchParams.get("month");
  const dateParam = req.nextUrl.searchParams.get("date");

  // Automatically evaluate and execute 5:15 PM auto-checkout if past cutoff
  const { performAutoCheckout } = await import("@/lib/autoCheckout");
  await performAutoCheckout().catch(() => {});

  const { calculateHoursWorked, getColomboDate, getColomboTime } = await import("@/lib/time");
  const today = getColomboDate();
  const currentTime = getColomboTime();

  const db = supabaseForToken(session.token);
  let query = db
    .from("attendance")
    .select("*")
    .eq("user_id", session.sub)
    .order("date", { ascending: false });

  if (dateParam) {
    query = query.eq("date", dateParam);
  } else if (range === "today" || range === "date") {
    query = query.eq("date", today);
  } else if (range === "year" || yearParam) {
    const y = yearParam || today.slice(0, 4);
    query = query.gte("date", `${y}-01-01`).lte("date", `${y}-12-31`).limit(366);
  } else if (range === "month" || monthParam) {
    const m = monthParam || today.slice(0, 7);
    query = query.gte("date", `${m}-01`).lte("date", `${m}-31`);
  } else if (range === "all") {
    query = query.limit(365);
  } else {
    // default 7 days / week
    const days = 7;
    const since = new Date();
    since.setDate(since.getDate() - days);
    const sinceStr = since.toISOString().slice(0, 10);
    query = query.gte("date", sinceStr);
  }

  const { data: records, error } = await query;

  if (error) return NextResponse.json({ error: "Could not load attendance" }, { status: 500 });

  const enrichedRecords = (records || []).map((r: any) => {
    let hours = Number(r.hours) || 0;
    if (hours === 0 && r.check_in && r.check_out) {
      hours = calculateHoursWorked(r.check_in, r.check_out);
    } else if (hours === 0 && r.check_in && !r.check_out && r.date === today) {
      hours = calculateHoursWorked(r.check_in, currentTime);
    }
    return {
      ...r,
      hours,
    };
  });

  return NextResponse.json({ records: enrichedRecords });
}
