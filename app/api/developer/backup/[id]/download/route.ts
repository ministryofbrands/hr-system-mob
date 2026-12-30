import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

const BUCKET = "developer-backups";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const { data: backup, error } = await supabaseAdmin.from("db_backups").select("storage_path").eq("id", id).single();
  if (error || !backup) return NextResponse.json({ error: "Backup not found" }, { status: 404 });

  const { data: signed, error: signError } = await supabaseAdmin.storage
    .from(BUCKET)
    .createSignedUrl(backup.storage_path, 60);
  if (signError || !signed) return NextResponse.json({ error: "Could not generate download link" }, { status: 500 });

  return NextResponse.json({ url: signed.signedUrl });
}
