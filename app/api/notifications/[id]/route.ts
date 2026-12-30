import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseForToken } from "@/lib/supabase";

export async function PATCH(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const db = supabaseForToken(session.token);
  const { data: notification, error } = await db
    .from("notifications")
    .update({ read: true })
    .eq("id", id)
    .eq("user_id", session.sub)
    .select()
    .single();
  if (error || !notification) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ notification });
}
