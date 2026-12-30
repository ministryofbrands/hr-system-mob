import { supabaseAdmin } from "@/lib/supabase";

export type AuditLogEntry = {
  requestId: string;
  requestType: string;
  createdById?: string | null;
  assignedApproverId?: string | null;
  whatsappMessageId?: string | null;
  whatsappDeliveryStatus?: string | null;
  linkCreatedAt?: string | null;
  linkAccessedAt?: string | null;
  actionTakenAt?: string | null;
  actorId?: string | null;
  action: string;
  reasonOrComment?: string | null;
  previousStatus?: string | null;
  newStatus?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  companyId?: string | null;
};

/**
 * Inserts an immutable record into `approval_audit_logs`.
 */
export async function recordApprovalAuditLog(entry: AuditLogEntry) {
  const payload = {
    request_id: entry.requestId,
    request_type: entry.requestType,
    created_by_id: entry.createdById || null,
    assigned_approver_id: entry.assignedApproverId || null,
    whatsapp_message_id: entry.whatsappMessageId || null,
    whatsapp_delivery_status: entry.whatsappDeliveryStatus || null,
    link_created_at: entry.linkCreatedAt || null,
    link_accessed_at: entry.linkAccessedAt || null,
    action_taken_at: entry.actionTakenAt || new Date().toISOString(),
    actor_id: entry.actorId || null,
    action: entry.action,
    reason_or_comment: entry.reasonOrComment || null,
    previous_status: entry.previousStatus || null,
    new_status: entry.newStatus || null,
    ip_address: entry.ipAddress || null,
    user_agent: entry.userAgent || null,
    company_id: entry.companyId || null,
  };

  const { data, error } = await supabaseAdmin.from("approval_audit_logs").insert(payload).select().single();
  if (error) {
    console.error("Failed to record approval audit log:", error.message);
  }
  return data;
}

/**
 * Retrieves audit history for an approval request.
 */
export async function getApprovalAuditTrail(requestId: string) {
  const { data, error } = await supabaseAdmin
    .from("approval_audit_logs")
    .select("*, actor:users!actor_id(id, name, role, email)")
    .eq("request_id", requestId)
    .order("created_at", { ascending: false });

  if (error) return [];
  return data;
}
