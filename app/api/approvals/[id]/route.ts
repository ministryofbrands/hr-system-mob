import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getApprovalAuditTrail } from "@/lib/audit-service";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const { data: request, error } = await supabaseAdmin
    .from("approval_requests")
    .select("*, created_by:users!created_by_id(name, email, role), assigned_approver:users!assigned_approver_id(name, email, role, phone_number), employee:users!employee_id(name, department, job_title)")
    .eq("id", id)
    .single();

  if (error || !request) {
    return NextResponse.json({ error: "Approval request not found" }, { status: 404 });
  }

  // Tenant scoping check
  if (session.companyId && request.company_id && session.companyId !== request.company_id && !session.isPlatformAdmin) {
    return NextResponse.json({ error: "Forbidden access to tenant resource" }, { status: 403 });
  }

  // Fetch actions history
  const { data: actions } = await supabaseAdmin
    .from("approval_actions")
    .select("*, actor:users!actor_id(name, email, role)")
    .eq("request_id", id)
    .order("created_at", { ascending: true });

  // Fetch WhatsApp messages history
  const { data: whatsappMessages } = await supabaseAdmin
    .from("whatsapp_messages")
    .select("*")
    .eq("request_id", id)
    .order("sent_at", { ascending: false });

  // Fetch audit trail
  const auditLogs = await getApprovalAuditTrail(id);

  return NextResponse.json({
    request,
    actions: actions || [],
    whatsappMessages: whatsappMessages || [],
    auditLogs: auditLogs || [],
  });
}
