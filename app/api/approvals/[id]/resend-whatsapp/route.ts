import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { createApprovalToken } from "@/lib/token-service";
import { sendWhatsAppApprovalNotification } from "@/lib/whatsapp-service";
import { recordApprovalAuditLog } from "@/lib/audit-service";
import { verifyCsrf } from "@/lib/csrf";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin" }, { status: 403 });
  }

  const { id } = await params;
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: request, error } = await supabaseAdmin
    .from("approval_requests")
    .select("*, created_by:users!created_by_id(name), assigned_approver:users!assigned_approver_id(name, phone_number), employee:users!employee_id(name)")
    .eq("id", id)
    .single();

  if (error || !request) {
    return NextResponse.json({ error: "Approval request not found" }, { status: 404 });
  }

  if (request.status === "Approved" || request.status === "Rejected" || request.status === "Cancelled") {
    return NextResponse.json({ error: `Cannot resend notification for ${request.status.toLowerCase()} requests` }, { status: 400 });
  }

  const approverPhone = request.assigned_approver?.phone_number;
  if (!approverPhone) {
    return NextResponse.json({ error: "Approver does not have a phone number configured" }, { status: 400 });
  }

  // Generate a fresh single-use token
  const { rawToken } = await createApprovalToken(request.id);
  const originUrl = req.headers.get("origin") || req.nextUrl.origin;
  const approvalUrl = `${originUrl}/approvals/${rawToken}`;

  const waResult = await sendWhatsAppApprovalNotification({
    requestId: request.id,
    requestNumber: request.request_number,
    requestType: request.request_type,
    employeeName: request.employee?.name || "N/A",
    approverName: request.assigned_approver?.name || "Administrator",
    approverPhone,
    submittedByName: request.created_by?.name || "HR Director",
    submissionDate: new Date(request.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    approvalUrl,
    companyId: request.company_id,
  });

  if (!waResult.success) {
    return NextResponse.json({ error: waResult.error || "Failed to send WhatsApp message" }, { status: 500 });
  }

  await recordApprovalAuditLog({
    requestId: request.id,
    requestType: request.request_type,
    whatsappMessageId: waResult.messageId,
    whatsappDeliveryStatus: "sent",
    actorId: session.sub,
    action: "resent_whatsapp",
    previousStatus: request.status,
    newStatus: "WhatsApp Sent",
    companyId: request.company_id,
  });

  return NextResponse.json({
    success: true,
    message: "WhatsApp notification resent successfully",
    messageId: waResult.messageId,
  });
}
