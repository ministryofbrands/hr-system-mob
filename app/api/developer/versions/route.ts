import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { logInfo } from "@/lib/dev-logger";
import pkg from "@/package.json";

export async function GET() {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { data, error } = await supabaseAdmin.from("app_versions").select("*").order("released_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load version history" }, { status: 500 });

  return NextResponse.json({ runningVersion: pkg.version, history: data });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const version = String(body.version || "").trim();
  if (!version) return NextResponse.json({ error: "version is required" }, { status: 400 });

  const { data, error } = await supabaseAdmin
    .from("app_versions")
    .insert({ version, notes: String(body.notes || ""), created_by: session!.sub })
    .select()
    .single();
  if (error) return NextResponse.json({ error: "Could not record version" }, { status: 500 });

  await logInfo("versions", `Logged release ${version}`, { actor: session!.name });
  return NextResponse.json({ entry: data }, { status: 201 });
}
