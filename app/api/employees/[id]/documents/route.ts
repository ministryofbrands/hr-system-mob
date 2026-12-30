import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// POST /api/employees/[id]/documents
export async function POST(req: NextRequest, context: { params: { id: string } | Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const resolvedParams = await context.params;
  const isSelf = session.sub === resolvedParams.id;
  const isHrOrAdmin = ["hr_admin", "hr_director", "super_admin", "system_admin"].includes(session.role);

  if (!isSelf && !isHrOrAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { documentName, documentCategory, fileUrl } = await req.json();

  if (!documentName || !fileUrl) {
    return NextResponse.json({ error: "Document name and file URL are required" }, { status: 400 });
  }

  const { data: doc, error } = await supabaseAdmin
    .from("employee_documents")
    .insert({
      user_id: resolvedParams.id,
      document_name: String(documentName).trim(),
      document_category: documentCategory || "Other",
      file_url: String(fileUrl).trim(),
      uploaded_by: session.sub,
    })
    .select("*")
    .single();

  if (error || !doc) {
    return NextResponse.json({ error: "Could not save document" }, { status: 500 });
  }

  return NextResponse.json({ document: doc }, { status: 201 });
}

// DELETE /api/employees/[id]/documents?docId=xyz
export async function DELETE(req: NextRequest, context: { params: { id: string } | Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const resolvedParams = await context.params;
  const isSelf = session.sub === resolvedParams.id;
  const isHrOrAdmin = ["hr_admin", "hr_director", "super_admin", "system_admin"].includes(session.role);

  if (!isSelf && !isHrOrAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const docId = req.nextUrl.searchParams.get("docId");
  if (!docId) {
    return NextResponse.json({ error: "Document ID is required" }, { status: 400 });
  }

  const { error } = await supabaseAdmin
    .from("employee_documents")
    .delete()
    .eq("id", docId)
    .eq("user_id", resolvedParams.id);

  if (error) {
    return NextResponse.json({ error: "Could not delete document" }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
