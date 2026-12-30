import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { generateApiKey } from "@/lib/api-keys";
import { logInfo } from "@/lib/dev-logger";

export async function GET() {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { data, error } = await supabaseAdmin
    .from("api_keys")
    .select("id, name, key_prefix, scopes, created_at, last_used_at, revoked_at")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load API keys" }, { status: 500 });
  return NextResponse.json({ keys: data });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const name = String(body.name || "").trim();
  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });
  const scopes: string[] = Array.isArray(body.scopes) ? body.scopes.map(String) : [];

  const { raw, prefix, hash } = generateApiKey();
  const { data, error } = await supabaseAdmin
    .from("api_keys")
    .insert({ name, key_prefix: prefix, key_hash: hash, scopes, created_by: session!.sub })
    .select("id, name, key_prefix, scopes, created_at")
    .single();
  if (error) return NextResponse.json({ error: "Could not create API key" }, { status: 500 });

  await logInfo("api-keys", `Created API key "${name}"`, { actor: session!.name });
  // The raw key is only ever returned here, once.
  return NextResponse.json({ key: data, rawKey: raw }, { status: 201 });
}
