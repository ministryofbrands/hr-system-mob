import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin, supabaseForToken } from "@/lib/supabase";

// POST /api/wfh — employee submits a WFH request for a specific date
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const { date, reason, proof_url } = body;

  if (!date || typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "A valid date (YYYY-MM-DD) is required." }, { status: 400 });
  }
  if (!reason || typeof reason !== "string" || !reason.trim()) {
    return NextResponse.json({ error: "A reason for the WFH request is required." }, { status: 400 });
  }

  // Prevent requesting WFH for past dates (allow today and future)
  const today = new Date().toISOString().slice(0, 10);
  if (date < today) {
    return NextResponse.json({ error: "You cannot request WFH for a past date." }, { status: 400 });
  }

  // Check for duplicate
  const db = supabaseForToken(session.token);
  const { data: existing } = await db
    .from("wfh_requests")
    .select("id, status")
    .eq("user_id", session.sub)
    .eq("date", date)
    .maybeSingle();

  if (existing) {
    return NextResponse.json(
      { error: `A WFH request for ${date} already exists (status: ${existing.status}).` },
      { status: 400 }
    );
  }

  const { data: request, error } = await supabaseAdmin
    .from("wfh_requests")
    .insert({
      user_id: session.sub,
      company_id: session.companyId,
      date,
      reason: reason.trim(),
      proof_url: proof_url || null,
      status: "Pending",
    })
    .select("*, requester:users!user_id(name, department, title)")
    .single();

  if (error) {
    console.error("WFH request insert error:", error);
    return NextResponse.json({ error: "Could not submit WFH request: " + error.message }, { status: 500 });
  }

  // Notify HR Directors / HR Admins / Super Admins
  try {
    const { data: hrUsers } = await supabaseAdmin
      .from("users")
      .select("id")
      .eq("company_id", session.companyId)
      .not("company_id", "is", null)
      .in("role", ["hr_director", "hr_admin", "super_admin", "admin", "hr"]);

    if (hrUsers && hrUsers.length > 0) {
      const notifications = hrUsers.map((u) => ({
        user_id: u.id,
        company_id: session.companyId,
        type: "wfh_request",
        title: "WFH Request Submitted",
        body: `${session.name || "An employee"} has requested Work From Home on ${date}: "${reason.slice(0, 60)}"`,
        link: "/wfh",
      }));
      await supabaseAdmin.from("notifications").insert(notifications);
    }
  } catch (err) {
    console.error("WFH notification error:", err);
  }

  return NextResponse.json({ ok: true, request });
}

// GET /api/wfh — list WFH requests
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const isHrOrAdmin = ["hr_director", "hr_admin", "super_admin", "system_admin", "admin", "hr"].includes(session.role);

  let query = supabaseAdmin
    .from("wfh_requests")
    .select("*, requester:users!user_id(name, department, title)")
    .order("date", { ascending: true })
    .order("created_at", { ascending: false });

  if (session.companyId) {
    query = query.eq("company_id", session.companyId);
  }

  if (!isHrOrAdmin) {
    query = query.eq("user_id", session.sub);
  }

  const { data: requests, error } = await query;
  if (error) {
    console.error("GET /api/wfh error:", error);
    return NextResponse.json({ error: "Could not fetch WFH requests: " + error.message }, { status: 500 });
  }

  return NextResponse.json({ requests: requests || [] });
}
