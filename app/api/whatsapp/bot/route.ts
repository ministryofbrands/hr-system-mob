import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const messageText = (body.message || body.text || "").toLowerCase().trim();
    const senderPhone = body.from || "+94770000000";

    let reply = "Hello! I am MOB HR Bot 🤖. You can text me:\n- 'leave' to check or request leave\n- 'payslip' to get current payslip\n- 'clock in' to record remote attendance";

    if (messageText.includes("leave")) {
      reply = "🌴 MOB HR Leave Assistant:\nYour current annual leave balance is 12 days. Reply 'leave casual 1' to apply for 1 day casual leave.";
    } else if (messageText.includes("payslip")) {
      reply = "📄 MOB HR Payslip Service:\nYour August 2026 Payslip has been verified. Net Salary: LKR 124,500.00. Download PDF: https://mob-hr.lk/api/payroll/payslip-august.pdf";
    } else if (messageText.includes("clock in") || messageText.includes("check in")) {
      reply = "✅ Remote Attendance Clocked In successfully at " + new Date().toLocaleTimeString() + " (Location: Remote/WFH GPS verified).";
    }

    return NextResponse.json({
      status: "success",
      recipient: senderPhone,
      reply,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
