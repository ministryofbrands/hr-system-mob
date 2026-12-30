import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin, supabaseForToken } from "@/lib/supabase";

const MAX_BYTES = 10 * 1024 * 1024; // 10MB

// GET: own documents, or (with ?userId=) HR/Admin viewing someone else's.
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const targetUserId = req.nextUrl.searchParams.get("userId") || session.sub;
  if (targetUserId !== session.sub && !requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = supabaseForToken(session.token);
  const { data: documents, error } = await db.from("documents").select("*").eq("user_id", targetUserId).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load documents" }, { status: 500 });
  return NextResponse.json({ documents });
}

// POST: HR/Admin upload a document (ID copy, certification, contract) for
// an employee, with an optional expiry date used for renewal reminders.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const form = await req.formData();
  const file = form.get("file");
  const userId = form.get("userId");
  const name = form.get("name");
  const expiresOn = form.get("expiresOn");
  if (!(file instanceof File) || typeof userId !== "string" || typeof name !== "string") {
    return NextResponse.json({ error: "file, userId, and name are required" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "File must be under 10MB" }, { status: 400 });

  const path = `${userId}/${Date.now()}-${file.name}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { error: uploadError } = await supabaseAdmin.storage.from("documents").upload(path, bytes, { contentType: file.type });
  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

  const { data: document, error } = await supabaseAdmin
    .from("documents")
    .insert({
      user_id: userId,
      uploaded_by: session!.sub,
      name,
      storage_path: path,
      expires_on: typeof expiresOn === "string" && expiresOn ? expiresOn : null,
    })
    .select()
    .single();
  if (error) return NextResponse.json({ error: "Could not save document record" }, { status: 500 });

  return NextResponse.json({ document }, { status: 201 });
}
