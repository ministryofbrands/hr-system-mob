import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase";

/**
 * Generate a cryptographically secure 256-bit random approval token.
 * Returns raw token (for URL string) and its SHA-256 hash (for database storage).
 */
export function generateApprovalToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  return { rawToken, tokenHash };
}

/**
 * Hash a raw token string using SHA-256.
 */
export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Create a new single-use token record in `approval_tokens` for an approval request.
 * Default expiration is 48 hours unless specified.
 */
export async function createApprovalToken(requestId: string, ttlHours: number = 48) {
  const { rawToken, tokenHash } = generateApprovalToken();
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabaseAdmin
    .from("approval_tokens")
    .insert({
      request_id: requestId,
      token_hash: tokenHash,
      raw_token: rawToken,
      expires_at: expiresAt,
      is_invalidated: false,
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Failed to create approval token: ${error?.message || "Unknown error"}`);
  }

  return { token: data, rawToken };
}

/**
 * Validate a raw approval token against `approval_tokens` and `approval_requests`.
 * Verifies expiration, invalidation state, and token usage.
 */
export async function validateApprovalToken(rawToken: string) {
  if (!rawToken || typeof rawToken !== "string") {
    return { valid: false, reason: "Token missing or invalid format" };
  }

  const tokenHash = hashToken(rawToken);

  const { data: tokenRecord, error } = await supabaseAdmin
    .from("approval_tokens")
    .select("*, approval_requests(*, created_by:users!created_by_id(id, name, email, role), assigned_approver:users!assigned_approver_id(id, name, email, role, phone_number), employee:users!employee_id(id, name, department, job_title))")
    .eq("token_hash", tokenHash)
    .single();

  if (error || !tokenRecord) {
    return { valid: false, reason: "Approval token not found or invalid" };
  }

  if (tokenRecord.is_invalidated) {
    return { valid: false, reason: "Approval token has already been invalidated", tokenRecord };
  }

  if (tokenRecord.used_at) {
    return { valid: false, reason: "Approval token has already been used", tokenRecord };
  }

  if (new Date(tokenRecord.expires_at) < new Date()) {
    return { valid: false, reason: "Approval token has expired", tokenRecord };
  }

  const request = tokenRecord.approval_requests;
  if (!request) {
    return { valid: false, reason: "Associated approval request not found" };
  }

  if (request.status === "Cancelled") {
    return { valid: false, reason: "Approval request was cancelled by sender", tokenRecord };
  }

  if (request.status === "Approved" || request.status === "Rejected") {
    return { valid: false, reason: `Approval request is already ${request.status.toLowerCase()}`, tokenRecord };
  }

  return {
    valid: true,
    tokenRecord,
    request,
  };
}

/**
 * Invalidate an approval token once an action (approve/reject) is completed.
 */
export async function invalidateApprovalToken(tokenId: string) {
  await supabaseAdmin
    .from("approval_tokens")
    .update({
      used_at: new Date().toISOString(),
      is_invalidated: true,
    })
    .eq("id", tokenId);
}
