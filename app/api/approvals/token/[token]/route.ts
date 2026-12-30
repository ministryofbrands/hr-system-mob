import { NextRequest, NextResponse } from "next/server";
import { validateApprovalToken } from "@/lib/token-service";
import { recordApprovalAuditLog } from "@/lib/audit-service";
import { supabaseAdmin } from "@/lib/supabase";
import { getClientIp } from "@/lib/rate-limit";

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  const result = await validateApprovalToken(token);

  if (!result.valid || !result.request) {
    return NextResponse.json({
      valid: false,
      reason: result.reason,
      status: result.tokenRecord?.approval_requests?.status || "Expired",
    });
  }

  const request = result.request;
  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent") || undefined;

  // If status is Pending or WhatsApp Sent, update status to Viewed
  if (request.status === "Pending" || request.status === "WhatsApp Sent") {
    await supabaseAdmin
      .from("approval_requests")
      .update({ status: "Viewed", updated_at: new Date().toISOString() })
      .eq("id", request.id);

    await recordApprovalAuditLog({
      requestId: request.id,
      requestType: request.request_type,
      linkAccessedAt: new Date().toISOString(),
      action: "viewed",
      previousStatus: request.status,
      newStatus: "Viewed",
      ipAddress: ip,
      userAgent,
      companyId: request.company_id,
    });
    request.status = "Viewed";
  }

  // Sanitize return payload (do not expose sensitive backend hashes)
  return NextResponse.json({
    valid: true,
    tokenRecordId: result.tokenRecord.id,
    expiresAt: result.tokenRecord.expires_at,
    request: {
      id: request.id,
      requestNumber: request.request_number,
      requestType: request.request_type,
      title: request.title,
      description: request.description,
      amount: request.amount,
      highRisk: request.high_risk,
      status: request.status,
      supportingDocs: request.supporting_docs || [],
      metadata: request.metadata || {},
      createdAt: request.created_at,
      createdBy: request.created_by,
      assignedApprover: request.assigned_approver,
      employee: request.employee,
    },
  });
}
