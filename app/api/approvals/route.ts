import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createApprovalRequest } from "@/lib/approval-service";
import { supabaseAdmin } from "@/lib/supabase";
import { verifyCsrf } from "@/lib/csrf";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const type = searchParams.get("type");

  let query = supabaseAdmin
    .from("approval_requests")
    .select("*, created_by:users!created_by_id(name, email, role), assigned_approver:users!assigned_approver_id(name, email, role), employee:users!employee_id(name, department, job_title)")
    .order("created_at", { ascending: false });

  // Tenant scoping unless platform super admin
  if (session.companyId) {
    query = query.eq("company_id", session.companyId);
  }

  if (status) {
    query = query.eq("status", status);
  }

  if (type) {
    query = query.eq("request_type", type);
  }

  // HR Admin / HR Director / Super Admin can see assigned or company requests
  if (session.role === "employee") {
    query = query.or(`created_by_id.eq.${session.sub},assigned_approver_id.eq.${session.sub}`);
  }

  const { data: requests, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ requests: requests || [] });
}

export async function POST(req: NextRequest) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin" }, { status: 403 });
  }

  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = getClientIp(req);
  const { allowed } = await checkRateLimit("create_approval", `${session.sub}:${ip}`, 20, 60);
  if (!allowed) {
    return NextResponse.json({ error: "Rate limit exceeded. Please try again later." }, { status: 429 });
  }

  try {
    const body = await req.json();
    const { requestType, title, description, amount, employeeId, assignedApproverId, supportingDocs, metadata } = body;

    if (!requestType || !title || !assignedApproverId) {
      return NextResponse.json({ error: "Missing required fields: requestType, title, assignedApproverId" }, { status: 400 });
    }

    const originUrl = req.headers.get("origin") || req.nextUrl.origin;

    const result = await createApprovalRequest({
      requestType,
      title,
      description,
      amount: amount ? Number(amount) : null,
      employeeId: employeeId || null,
      createdById: session.sub,
      assignedApproverId,
      supportingDocs: supportingDocs || [],
      metadata: metadata || {},
      companyId: session.companyId,
      originUrl,
    });

    return NextResponse.json({
      success: true,
      request: result.request,
      rawToken: result.rawToken,
      approvalUrl: result.approvalUrl,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to create approval request" }, { status: 500 });
  }
}
