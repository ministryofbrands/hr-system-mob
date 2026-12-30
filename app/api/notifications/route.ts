import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseForToken } from "@/lib/supabase";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = supabaseForToken(session.token);
  const { data: notifications, error } = await db
    .from("notifications")
    .select("*")
    .eq("user_id", session.sub)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return NextResponse.json({ error: "Could not load notifications" }, { status: 500 });
  return NextResponse.json({ notifications });
}

// PATCH: mark all as read
export async function PATCH() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = supabaseForToken(session.token);
  await db.from("notifications").update({ read: true }).eq("user_id", session.sub).eq("read", false);
  return NextResponse.json({ ok: true });
}
