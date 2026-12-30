import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { logInfo } from "@/lib/dev-logger";

export async function GET() {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { data, error } = await supabaseAdmin.from("feature_flags").select("*").order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: "Could not load feature flags" }, { status: 500 });
  return NextResponse.json({ flags: data });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const key = String(body.key || "").trim().toLowerCase().replace(/\s+/g, "_");
  const name = String(body.name || "").trim();
  if (!key || !name) return NextResponse.json({ error: "key and name are required" }, { status: 400 });

  const { data, error } = await supabaseAdmin
    .from("feature_flags")
    .insert({
      key,
      name,
      description: String(body.description || ""),
      enabled: !!body.enabled,
      updated_by: session!.sub,
    })
    .select()
    .single();

  if (error) {
    const message = error.code === "23505" ? "A flag with that key already exists" : "Could not create flag";
    return NextResponse.json({ error: message }, { status: error.code === "23505" ? 409 : 500 });
  }

  await logInfo("feature-flags", `Created flag "${key}"`, { actor: session!.name });
  return NextResponse.json({ flag: data }, { status: 201 });
}
