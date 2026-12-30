import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// GET: a short-lived signed URL to actually download a private document.
// The "documents" bucket is private, so there's no permanent public URL —
// this is generated fresh, on demand, and expires in 60 seconds.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const { data: doc } = await supabaseAdmin.from("documents").select("*").eq("id", id).single();
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (doc.user_id !== session.sub && !requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: signed, error } = await supabaseAdmin.storage.from("documents").createSignedUrl(doc.storage_path, 60);
  if (error || !signed) return NextResponse.json({ error: "Could not generate download link" }, { status: 500 });

  return NextResponse.json({ url: signed.signedUrl, name: doc.name });
}

// DELETE: HR/Admin remove a document record + its file.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;

  const { data: doc } = await supabaseAdmin.from("documents").select("storage_path").eq("id", id).single();
  if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await supabaseAdmin.storage.from("documents").remove([doc.storage_path]);
  await supabaseAdmin.from("documents").delete().eq("id", id);
  return NextResponse.json({ ok: true });
}
