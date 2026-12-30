import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sendWhatsAppApprovalNotification, getWhatsAppCredentials } from "@/lib/whatsapp-service";
import { verifyCsrf } from "@/lib/csrf";

export async function POST(req: NextRequest) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin" }, { status: 403 });
  }

  const session = await getSession();
  if (!session || (session.role !== "super_admin" && session.role !== "hr_director")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { testPhoneNumber } = body;

    if (!testPhoneNumber) {
      return NextResponse.json({ error: "Test phone number required" }, { status: 400 });
    }

    const credentials = await getWhatsAppCredentials(session.companyId);
    if (!credentials && !process.env.WHATSAPP_ACCESS_TOKEN) {
      return NextResponse.json({ error: "No WhatsApp credentials configured for this company" }, { status: 400 });
    }

    const originUrl = req.headers.get("origin") || req.nextUrl.origin;
    const testUrl = `${originUrl}/approvals/test-token-demo`;

    const result = await sendWhatsAppApprovalNotification({
      requestId: `test_${Date.now()}`,
      requestNumber: "REQ-TEST-001",
      requestType: "Test Approval Request",
      employeeName: "John Doe (Test)",
      approverName: session.name,
      approverPhone: testPhoneNumber,
      submittedByName: session.name,
      submissionDate: new Date().toLocaleDateString(),
      approvalUrl: testUrl,
      companyId: session.companyId,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error || "Test message failed to send" }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: `Test WhatsApp message successfully sent to ${testPhoneNumber}`,
      messageId: result.messageId,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Test dispatch error" }, { status: 500 });
  }
}
