import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notifyRoles } from "@/lib/notify";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const targetId = body.userId || session.sub;
  const now = new Date().toISOString();

  // Primary update: set offer_letter_acknowledged = true
  const { error: updateErr } = await supabaseAdmin
    .from("users")
    .update({
      offer_letter_acknowledged: true,
      offer_letter_acknowledged_at: now,
    })
    .eq("id", targetId);

  if (updateErr) {
    console.error("Offer letter acknowledgment update error:", updateErr.message);
    // Fallback attempt: update offer_letter_acknowledged alone if timestamp column issue
    const { error: fallbackErr } = await supabaseAdmin
      .from("users")
      .update({ offer_letter_acknowledged: true })
      .eq("id", targetId);

    if (fallbackErr) {
      console.error("Fallback update error:", fallbackErr.message);
      return NextResponse.json({ error: updateErr.message || "Could not record acknowledgment" }, { status: 500 });
    }
  }

  // Record audit log entry
  try {
    await supabaseAdmin.from("audit_log").insert({
      actor_id: session.sub,
      actor_name: session.name,
      action: "employee.offer_letter.acknowledged",
      target: targetId,
      company_id: session.companyId,
      meta: {
        employee_id: targetId,
        actor_id: session.sub,
        actor_name: session.name,
        acknowledged_at: now,
      },
    });
  } catch {}

  // Notify HR Directors / Admins
  try {
    await notifyRoles(
      ["hr_director", "hr_admin", "super_admin"],
      "🎉 Employment Offer Letter Accepted!",
      `${session.name} has officially accepted and signed their Employment Offer & Appointment Letter.`,
      session.sub,
      session.companyId
    );
  } catch {}

  return NextResponse.json({ status: "SUCCESS", acknowledged_at: now });
}
