import { NextRequest, NextResponse } from "next/server";
import { getSession, requirePlatformAdmin } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { logError, logInfo } from "@/lib/dev-logger";
import { BACKUP_TABLES } from "@/lib/backup-tables";

const BUCKET = "developer-backups";

// Composite/non-"id" primary keys, for the tables where upsert needs an
// explicit conflict target.
const CONFLICT_KEYS: Partial<Record<(typeof BACKUP_TABLES)[number], string>> = {
  company_profile: "id", // singleton boolean PK — still just "id"
  app_settings: "key",
  role_permissions: "company_id,role,permission",
};

// Restores configuration/reference data from a snapshot (see
// lib/backup-tables.ts). Upserts row-by-row per table — never deletes
// rows that exist now but aren't in the snapshot, so this can't silently
// wipe config added after the backup was taken.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requirePlatformAdmin(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const { data: backup, error: backupError } = await supabaseAdmin.from("db_backups").select("*").eq("id", id).single();
  if (backupError || !backup) return NextResponse.json({ error: "Backup not found" }, { status: 404 });

  const { data: file, error: downloadError } = await supabaseAdmin.storage.from(BUCKET).download(backup.storage_path);
  if (downloadError || !file) {
    await logError("restore", `Could not download backup "${backup.filename}"`, { actor: session!.name });
    return NextResponse.json({ error: "Could not read backup file" }, { status: 500 });
  }

  let parsed: { data: Record<string, unknown[]> };
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    return NextResponse.json({ error: "Backup file is corrupt" }, { status: 500 });
  }

  const restored: Record<string, number> = {};
  for (const table of BACKUP_TABLES) {
    const rows = parsed.data?.[table];
    if (!Array.isArray(rows) || rows.length === 0) continue;
    const { error } = await supabaseAdmin.from(table).upsert(rows, { onConflict: CONFLICT_KEYS[table] || "id" });
    if (error) {
      await logError("restore", `Restore failed on table "${table}"`, { actor: session!.name, error: error.message });
      return NextResponse.json({ error: `Failed restoring table "${table}": ${error.message}`, restored }, { status: 500 });
    }
    restored[table] = rows.length;
  }

  await logInfo("restore", `Restored from backup "${backup.filename}"`, { actor: session!.name, restored });
  return NextResponse.json({ ok: true, restored });
}
