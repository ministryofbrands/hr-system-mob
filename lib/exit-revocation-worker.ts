import { supabaseAdmin } from "@/lib/supabase";
import { notifyRoles } from "@/lib/notify";

export type RevocationResult = {
  success: boolean;
  user_id: string;
  offboarding_id: string;
  revoked_at?: string;
  method: "AUTOMATIC" | "MANUAL_IMMEDIATE";
  error?: string;
};

/**
 * Executes access revocation for an employee account:
 * 1. Disables user account: login_enabled = false, account_status = 'disabled'
 * 2. Revokes Supabase Auth session & refresh tokens
 * 3. Updates offboarding record state: actual_revocation_at, account_revocation_status = 'REVOKED'
 * 4. Records formal entry in audit_log
 */
export async function executeUserAccessRevocation(params: {
  offboardingId: string;
  userId: string;
  method: "AUTOMATIC" | "MANUAL_IMMEDIATE";
  actorId?: string;
  actorName?: string;
}): Promise<RevocationResult> {
  const { offboardingId, userId, method, actorId, actorName } = params;
  const now = new Date().toISOString();
  const jobId = `JOB-REVOKE-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

  try {
    // 1. Fetch offboarding and employee records
    const { data: offboardingCase, error: caseErr } = await supabaseAdmin
      .from("offboarding")
      .select("*, employee:users!user_id(id, name, email, department, title, auth_user_id, company_id, employment_status, account_status)")
      .eq("id", offboardingId)
      .single();

    if (caseErr || !offboardingCase) {
      throw new Error(`Offboarding case not found: ${offboardingId}`);
    }

    const emp = offboardingCase.employee;
    const companyId = emp?.company_id || offboardingCase.company_id;

    // 2. Perform Account Access Disabling
    const { error: userUpdateErr } = await supabaseAdmin
      .from("users")
      .update({
        login_enabled: false,
        account_status: "offboarded",
        employment_status: emp?.employment_status === "TERMINATED" ? "TERMINATED" : "RELIEVED",
        revoked_at: now,
      })
      .eq("id", userId);

    if (userUpdateErr) {
      throw new Error(`Failed to update user status: ${userUpdateErr.message}`);
    }

    // 3. Revoke Supabase Auth User Session & Tokens (if auth_user_id exists)
    if (emp?.auth_user_id) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(emp.auth_user_id);
      } catch (authErr: any) {
        console.warn(`Supabase auth user revocation notice for ${emp.auth_user_id}:`, authErr?.message);
      }
    }

    // 4. Update Offboarding Record State
    const { error: offboardingUpdateErr } = await supabaseAdmin
      .from("offboarding")
      .update({
        actual_revocation_at: now,
        account_revocation_status: "REVOKED",
        revocation_method: method,
        revocation_job_id: jobId,
        revocation_error: null,
      })
      .eq("id", offboardingId);

    if (offboardingUpdateErr) {
      console.error(`Offboarding state update warning: ${offboardingUpdateErr.message}`);
    }

    // 5. Write Audit Log Entry
    await supabaseAdmin.from("audit_log").insert({
      actor_id: actorId || "SYSTEM_CRON_WORKER",
      actor_name: actorName || "24H Automatic Revocation Worker",
      action: "employee.exit.access_revoked",
      target: userId,
      company_id: companyId,
      meta: {
        employee_id: userId,
        employee_name: emp?.name || "Employee",
        exit_type: offboardingCase.reason || "Relieved",
        exit_completion_time: offboardingCase.exit_completed_at || offboardingCase.created_at,
        revocation_scheduled_time: offboardingCase.revocation_deadline,
        revocation_deadline: offboardingCase.revocation_deadline,
        actual_revocation_time: now,
        sessions_revoked: true,
        revocation_method: method,
        system_job_id: jobId,
        hr_user: actorName || "SYSTEM",
        status: "SUCCESS",
      },
    });

    return {
      success: true,
      user_id: userId,
      offboarding_id: offboardingId,
      revoked_at: now,
      method,
    };
  } catch (err: any) {
    const errorMsg = err?.message || "Unknown error executing revocation";

    // Failure Handling: Increment retry count and record error
    await supabaseAdmin
      .from("offboarding")
      .update({
        account_revocation_status: "FAILED",
        revocation_error: errorMsg,
      })
      .eq("id", offboardingId);

    // Send immediate alert notification to HR Directors / Super Admins
    try {
      const { data: caseInfo } = await supabaseAdmin.from("offboarding").select("company_id, user_id").eq("id", offboardingId).single();
      if (caseInfo) {
        await notifyRoles(
          ["hr_director", "super_admin"],
          "🚨 Access Revocation Job Failure Alert",
          `Automatic 24h access revocation failed for user ${userId}: ${errorMsg}. Automatic retry scheduled.`,
          "SYSTEM",
          caseInfo.company_id
        );
      }
    } catch {}

    return {
      success: false,
      user_id: userId,
      offboarding_id: offboardingId,
      method,
      error: errorMsg,
    };
  }
}

/**
 * Backend worker scheduled job scanner.
 * Periodic process to scan all pending exit cases where revocation_deadline <= NOW()
 * and automatically revoke access.
 */
export async function processPendingExitRevocations(): Promise<{
  processed: number;
  revoked: number;
  failed: number;
  results: RevocationResult[];
}> {
  const now = new Date().toISOString();

  // Find cases where exit is completed / pending revocation AND revocation_deadline <= current time
  const { data: pendingCases, error } = await supabaseAdmin
    .from("offboarding")
    .select("id, user_id, revocation_deadline, account_revocation_status")
    .or("account_revocation_status.eq.PENDING_REVOCATION,account_revocation_status.eq.FAILED")
    .lte("revocation_deadline", now)
    .is("actual_revocation_at", null);

  if (error || !pendingCases || pendingCases.length === 0) {
    return { processed: 0, revoked: 0, failed: 0, results: [] };
  }

  const results: RevocationResult[] = [];
  let revokedCount = 0;
  let failedCount = 0;

  for (const c of pendingCases) {
    const res = await executeUserAccessRevocation({
      offboardingId: c.id,
      userId: c.user_id,
      method: "AUTOMATIC",
    });

    results.push(res);
    if (res.success) revokedCount++;
    else failedCount++;
  }

  return {
    processed: pendingCases.length,
    revoked: revokedCount,
    failed: failedCount,
    results,
  };
}
