import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseForToken } from "@/lib/supabase";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = supabaseForToken(session.token);
  const { data: goals, error } = await db.from("goals").select("*").eq("user_id", session.sub).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load goals" }, { status: 500 });
  return NextResponse.json({ goals });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { title } = await req.json();
  if (!title) return NextResponse.json({ error: "Title is required" }, { status: 400 });
  const db = supabaseForToken(session.token);
  const { data: goal, error } = await db.from("goals").insert({ user_id: session.sub, title, progress: 0, done: false }).select().single();
  if (error) return NextResponse.json({ error: "Could not create goal" }, { status: 500 });
  return NextResponse.json({ goal }, { status: 201 });
}
