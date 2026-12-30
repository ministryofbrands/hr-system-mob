import { supabaseAdmin } from "@/lib/supabase";
import { notify } from "@/lib/notify";
import { createApprovalToken, invalidateApprovalToken } from "@/lib/token-service";
import { sendWhatsAppApprovalNotification } from "@/lib/whatsapp-service";
import { recordApprovalAuditLog } from "@/lib/audit-service";
import { verifyPassword } from "@/lib/auth";

export const HIGH_RISK_REQUEST_TYPES = [
  "payroll_approval",
  "salary_change",
  "bank_account_change",
  "employee_termination",
  "tax_information",
];

export type CreateApprovalInput = {
  requestType: string;
  title: string;
  description?: string;
  amount?: number | null;
  employeeId?: string | null;
  createdById: string;
  assignedApproverId: string;
  supportingDocs?: any[];
  metadata?: any;
  companyId?: string | null;
  originUrl?: string;
};

/**
 * Generate a unique sequential request number: REQ-YYYY-XXXXX
 */
export async function generateRequestNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const { count } = await supabaseAdmin
    .from("approval_requests")
    .select("id", { count: "exact", head: true });

  const nextSeq = ((count || 0) + 1).toString().padStart(5, "0");
  return `REQ-${year}-${nextSeq}`;
}

/**
 * Create an Approval Request and automatically trigger WhatsApp notification.
 */
export async function createApprovalRequest(input: CreateApprovalInput) {
  const isHighRisk = HIGH_RISK_REQUEST_TYPES.includes(input.requestType) || (input.amount && input.amount > 500000);
  const requestNumber = await generateRequestNumber();

  const { data: request, error } = await supabaseAdmin
    .from("approval_requests")
    .insert({
      request_number: requestNumber,
      request_type: input.requestType,
      title: input.title,
      description: input.description || null,
      amount: input.amount || null,
      high_risk: !!isHighRisk,
      employee_id: input.employeeId || null,
      created_by_id: input.createdById,
      assigned_approver_id: input.assignedApproverId,
      status: "Pending",
      whatsapp_delivery_status: "pending",
      supporting_docs: input.supportingDocs || [],
      metadata: input.metadata || {},
      company_id: input.companyId || null,
    })
    .select("*, created_by:users!created_by_id(name), assigned_approver:users!assigned_approver_id(name, phone_number, email), employee:users!employee_id(name)")
    .single();

  if (error || !request) {
    throw new Error(`Failed to create approval request: ${error?.message || "Unknown error"}`);
  }

  // Generate single-use token
  const { rawToken, token: tokenObj } = await createApprovalToken(request.id);
  const baseUrl = input.originUrl || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const approvalUrl = `${baseUrl}/approvals/${rawToken}`;

  // Record audit entry for creation
  await recordApprovalAuditLog({
    requestId: request.id,
    requestType: request.requestType,
    createdById: request.created_by_id,
    assignedApproverId: request.assigned_approver_id,
    linkCreatedAt: tokenObj.created_at,
    actorId: input.createdById,
    action: "created",
    newStatus: "Pending",
    companyId: input.companyId || null,
  });

  // Notify Approver in-app
  await notify(
    request.assigned_approver_id,
    `Approval Required: ${request.title}`,
    `You have a new approval request (${request.request_number}) requiring your review.`,
    input.companyId
  );

  // Send WhatsApp message if phone number exists
  const approverPhone = request.assigned_approver?.phone_number;
  if (approverPhone) {
    const waResult = await sendWhatsAppApprovalNotification({
      requestId: request.id,
      requestNumber: request.request_number,
      requestType: request.request_type,
      employeeName: request.employee?.name || "N/A",
      approverName: request.assigned_approver?.name || "Administrator",
      approverPhone,
      submittedByName: request.created_by?.name || "HR Director",
      submissionDate: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      approvalUrl,
      companyId: input.companyId,
    });

    if (waResult.success) {
      await recordApprovalAuditLog({
        requestId: request.id,
        requestType: request.requestType,
        whatsappMessageId: waResult.messageId,
        whatsappDeliveryStatus: "sent",
        actorId: input.createdById,
        action: "whatsapp_sent",
        previousStatus: "Pending",
        newStatus: "WhatsApp Sent",
        companyId: input.companyId || null,
      });
    }
  }

  return { request, rawToken, approvalUrl };
}

export type PerformActionInput = {
  requestId: string;
  actorId: string;
  action: "approve" | "reject" | "request_changes" | "cancel";
  reasonOrComment?: string;
  verificationPassword?: string;
  ipAddress?: string;
  userAgent?: string;
  tokenIdToInvalidate?: string;
};

/**
 * Execute an approval action (Approve, Reject, Request Changes, Cancel) with strict server-side state validation,
 * idempotency, high-risk authentication check, token invalidation, and audit logging.
 */
export async function executeApprovalAction(input: PerformActionInput) {
  // Fetch current request status
  const { data: request, error } = await supabaseAdmin
    .from("approval_requests")
    .select("*, created_by:users!created_by_id(id, name, email), assigned_approver:users!assigned_approver_id(id, name, email, password_hash)")
    .eq("id", input.requestId)
    .single();

  if (error || !request) {
    return { success: false, code: 404, message: "Approval request not found" };
  }

  // Terminal state check (Idempotency check)
  if (request.status === "Approved" || request.status === "Rejected" || request.status === "Cancelled") {
    return {
      success: false,
      code: 409,
      message: `Request has already been ${request.status.toLowerCase()} and cannot be modified.`,
    };
  }

  // High-Risk Authentication Verification if high_risk is set and action is approve
  if (request.high_risk && input.action === "approve") {
    if (!input.verificationPassword) {
      return {
        success: false,
        code: 401,
        message: "High-risk approvals require administrator password verification.",
        requiresPassword: true,
      };
    }

    // Verify actor password
    const { data: actor } = await supabaseAdmin
      .from("users")
      .select("password_hash")
      .eq("id", input.actorId)
      .single();

    if (!actor || !actor.password_hash) {
      return { success: false, code: 401, message: "Invalid actor verification credentials." };
    }

    const isValidPassword = await verifyPassword(input.verificationPassword, actor.password_hash);
    if (!isValidPassword) {
      return { success: false, code: 401, message: "Incorrect password. Approval failed security check." };
    }
  }

  // Determine new status
  let newStatus = request.status;
  if (input.action === "approve") newStatus = "Approved";
  if (input.action === "reject") {
    if (!input.reasonOrComment) {
      return { success: false, code: 400, message: "A rejection reason is required." };
    }
    newStatus = "Rejected";
  }
  if (input.action === "request_changes") {
    if (!input.reasonOrComment) {
      return { success: false, code: 400, message: "A comment detailing requested changes is required." };
    }
    newStatus = "Changes Requested";
  }
  if (input.action === "cancel") newStatus = "Cancelled";

  // Atomic conditional DB update enforcing status match (Concurrency lock)
  const { data: updatedRequest, error: updateError } = await supabaseAdmin
    .from("approval_requests")
    .update({
      status: newStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.requestId)
    .neq("status", "Approved")
    .neq("status", "Rejected")
    .neq("status", "Cancelled")
    .select()
    .single();

  if (updateError || !updatedRequest) {
    return {
      success: false,
      code: 409,
      message: "Concurrent approval modification detected. Action aborted.",
    };
  }

  // Record action row
  await supabaseAdmin.from("approval_actions").insert({
    request_id: input.requestId,
    actor_id: input.actorId,
    action: input.action,
    comment: input.reasonOrComment || null,
    ip_address: input.ipAddress || null,
    user_agent: input.userAgent || null,
  });

  // Invalidate token if provided
  if (input.tokenIdToInvalidate) {
    await invalidateApprovalToken(input.tokenIdToInvalidate);
  }

  // Record Audit Trail Entry
  await recordApprovalAuditLog({
    requestId: request.id,
    requestType: request.request_type,
    createdById: request.created_by_id,
    assignedApproverId: request.assigned_approver_id,
    actionTakenAt: new Date().toISOString(),
    actorId: input.actorId,
    action: input.action,
    reasonOrComment: input.reasonOrComment || null,
    previousStatus: request.status,
    newStatus,
    ipAddress: input.ipAddress || null,
    userAgent: input.userAgent || null,
    companyId: request.company_id,
  });

  // Notify original HR Director/Creator in-app
  await notify(
    request.created_by_id,
    `Approval ${newStatus}: ${request.title}`,
    `Your approval request (${request.request_number}) has been updated to "${newStatus}"${input.reasonOrComment ? `: "${input.reasonOrComment}"` : "."}`,
    request.company_id
  );

  return {
    success: true,
    request: updatedRequest,
    newStatus,
  };
}
