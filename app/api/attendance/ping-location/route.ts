import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate } from "@/lib/time";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { lat, lng, locationName, accuracy } = await req.json().catch(() => ({}));

  if (typeof lat !== "number" || typeof lng !== "number") {
    return NextResponse.json({ error: "Invalid coordinates" }, { status: 400 });
  }

  // Update today's attendance record with the latest live coordinates if checked in
  const today = getColomboDate();
  await supabaseAdmin
    .from("attendance")
    .update({
      geo_lat: lat,
      geo_lng: lng,
    })
    .eq("user_id", session.sub)
    .eq("date", today);

  // Try saving to users if columns exist
  try {
    await supabaseAdmin
      .from("users")
      .update({
        live_lat: lat,
        live_lng: lng,
        live_location_name: locationName || "Live GPS Location",
        last_location_ping_at: new Date().toISOString(),
      })
      .eq("id", session.sub);
  } catch {
    // Ignore if optional columns are not yet applied
  }

  return NextResponse.json({ ok: true, lat, lng, accuracy });
}
