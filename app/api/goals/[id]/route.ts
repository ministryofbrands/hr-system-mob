import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseForToken } from "@/lib/supabase";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = await req.json();

  const update: Record<string, unknown> = {};
  if (typeof body.done === "boolean") {
    update.done = body.done;
    if (body.done) update.progress = 100;
  }
  if (typeof body.progress === "number") update.progress = body.progress;

  const db = supabaseForToken(session.token);
  const { data: goal, error } = await db.from("goals").update(update).eq("id", id).eq("user_id", session.sub).select().single();
  if (error || !goal) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ goal });
}
