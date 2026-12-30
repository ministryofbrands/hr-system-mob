import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { logError, logInfo } from "@/lib/dev-logger";
import { BACKUP_TABLES } from "@/lib/backup-tables";

const BUCKET = "developer-backups";

export async function GET() {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { data, error } = await supabaseAdmin.from("db_backups").select("*").order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load backups" }, { status: 500 });
  return NextResponse.json({ backups: data });
}

export async function POST() {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const snapshot: Record<string, unknown[]> = {};
  for (const table of BACKUP_TABLES) {
    const { data, error } = await supabaseAdmin.from(table).select("*");
    if (error) {
      await logError("backup", `Backup failed reading table "${table}"`, { actor: session!.name, error: error.message });
      return NextResponse.json({ error: `Could not read table "${table}"` }, { status: 500 });
    }
    snapshot[table] = data || [];
  }

  const payload = JSON.stringify({ createdAt: new Date().toISOString(), tables: BACKUP_TABLES, data: snapshot }, null, 2);
  const filename = `backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  const storagePath = `${filename}`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(storagePath, payload, { contentType: "application/json", upsert: false });
  if (uploadError) {
    await logError("backup", "Backup upload failed", { actor: session!.name, error: uploadError.message });
    return NextResponse.json({ error: "Could not store backup file" }, { status: 500 });
  }

  const { data: row, error: insertError } = await supabaseAdmin
    .from("db_backups")
    .insert({
      filename,
      size_bytes: Buffer.byteLength(payload),
      storage_path: storagePath,
      tables: BACKUP_TABLES,
      status: "completed",
      created_by: session!.sub,
    })
    .select()
    .single();
  if (insertError) return NextResponse.json({ error: "Backup stored but could not save its record" }, { status: 500 });

  await logInfo("backup", `Created backup "${filename}"`, { actor: session!.name, sizeBytes: row.size_bytes });
  return NextResponse.json({ backup: row }, { status: 201 });
}
