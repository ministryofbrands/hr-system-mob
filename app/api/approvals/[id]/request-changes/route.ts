import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { executeApprovalAction } from "@/lib/approval-service";
import { validateApprovalToken } from "@/lib/token-service";
import { verifyCsrf } from "@/lib/csrf";
import { getClientIp, checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin" }, { status: 403 });
  }

  const { id } = await params;
  const session = await getSession();
  const body = await req.json().catch(() => ({}));
  const { token, comment } = body;

  if (!comment || !comment.trim()) {
    return NextResponse.json({ error: "A comment explaining requested changes is required." }, { status: 400 });
  }

  const ip = getClientIp(req);
  const userAgent = req.headers.get("user-agent") || undefined;

  const rateKey = session ? session.sub : ip;
  const { allowed } = await checkRateLimit("request_changes_action", rateKey, 10, 60);
  if (!allowed) {
    return NextResponse.json({ error: "Too many attempts. Please wait a moment." }, { status: 429 });
  }

  let actorId = session?.sub;
  let tokenIdToInvalidate: string | undefined = undefined;

  if (!actorId) {
    if (!token) {
      return NextResponse.json({ error: "Authentication or valid approval token required" }, { status: 401 });
    }
    const tokenResult = await validateApprovalToken(token);
    if (!tokenResult.valid || !tokenResult.request) {
      return NextResponse.json({ error: tokenResult.reason || "Invalid or expired token" }, { status: 400 });
    }
    if (tokenResult.request.id !== id) {
      return NextResponse.json({ error: "Token mismatch for target approval request" }, { status: 400 });
    }
    actorId = tokenResult.request.assigned_approver_id;
    tokenIdToInvalidate = tokenResult.tokenRecord.id;
  }

  if (!actorId) {
    return NextResponse.json({ error: "Unauthorized actor identity" }, { status: 401 });
  }

  const result = await executeApprovalAction({
    requestId: id,
    actorId,
    action: "request_changes",
    reasonOrComment: comment,
    ipAddress: ip,
    userAgent,
    tokenIdToInvalidate,
  });

  if (!result.success) {
    return NextResponse.json({ error: result.message }, { status: result.code || 400 });
  }

  return NextResponse.json({
    success: true,
    status: result.newStatus,
    message: "Requested changes recorded.",
  });
}
