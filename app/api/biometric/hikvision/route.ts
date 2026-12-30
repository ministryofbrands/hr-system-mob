import { NextRequest, NextResponse } from "next/server";
import { processBiometricPunch } from "@/lib/biometric";

export const dynamic = "force-dynamic";

/**
 * Hikvision HTTP Listening / Webhook Endpoint
 * 
 * Configured in Hikvision Terminal Web Admin:
 * Network -> Advanced Settings -> HTTP Listening / Event Notification
 * Destination URL: https://<domain>/api/biometric/hikvision
 */
export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let employeeCode = "";
    let deviceName = "Hikvision Wi-Fi Terminal";
    let deviceIp = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "192.168.1.xxx";
    let eventTime: string | undefined;
    let companyId = req.nextUrl.searchParams.get("companyId") || undefined;

    if (contentType.includes("multipart/form-data")) {
      // Hikvision multipart event log with event_log part and optional snapshot
      const formData = await req.formData();
      companyId = (formData.get("companyId") as string) || companyId;
      const eventLog = formData.get("event_log") || formData.get("AcsEvent") || formData.get("event");

      if (eventLog && typeof eventLog === "string") {
        try {
          const parsed = JSON.parse(eventLog);
          const acs = parsed.AccessControllerEvent || parsed.acsEvent || parsed;
          employeeCode = String(acs.employeeNoString || acs.employeeNo || acs.cardNo || acs.userId || "");
          deviceName = acs.deviceName || parsed.deviceName || deviceName;
          eventTime = parsed.dateTime || acs.time;
          companyId = acs.companyId || parsed.companyId || companyId;
        } catch {
          // If XML string, extract via regex
          const empMatch = eventLog.match(/<employeeNoString>(.*?)<\/employeeNoString>/) || eventLog.match(/<employeeNo>(.*?)<\/employeeNo>/);
          if (empMatch) employeeCode = empMatch[1];
        }
      }
    } else {
      // Standard JSON payload
      const body = await req.json().catch(() => ({}));
      const acs = body.AccessControllerEvent || body.acsEvent || body.event || body;

      employeeCode = String(
        acs.employeeNoString ||
        acs.employeeNo ||
        body.employeeNoString ||
        body.employeeNo ||
        body.userId ||
        body.cardNo ||
        ""
      );

      deviceName = acs.deviceName || body.deviceName || deviceName;
      deviceIp = body.ipAddress || deviceIp;
      eventTime = body.dateTime || acs.time;
      companyId = body.companyId || acs.companyId || companyId;
    }

    if (!employeeCode || employeeCode === "undefined" || employeeCode === "null") {
      // Hikvision sometimes sends heartbeat/keep-alive test events without an employee ID
      return NextResponse.json({
        status: "OK",
        subStatusCode: "ok",
        message: "Heartbeat / System event acknowledged",
      });
    }

    // Safely extract HH:mm from any eventTime format (ISO, slash-separated, or time-only)
    const parsedCustomTime = eventTime
      ? (String(eventTime).match(/\b(\d{1,2}:\d{2})(?::\d{2})?\b/)?.[1] || undefined)
      : undefined;

    // Process the punch and trigger the real-time popup
    const result = await processBiometricPunch({
      employeeCode,
      deviceName,
      deviceIp,
      companyId,
      customTime: parsedCustomTime,
    });

    if (!result.ok) {
      console.warn(`[Hikvision Biometric] ${result.error}`);
      // Still return 200 to Hikvision so the device doesn't continuously resend invalid records
      return NextResponse.json({
        status: "OK",
        subStatusCode: "warning",
        description: result.error,
      });
    }

    return NextResponse.json({
      status: "OK",
      subStatusCode: "ok",
      description: "Punch recorded successfully",
      action: result.action,
      employee: result.employee?.name,
      statusRecorded: result.status,
    });
  } catch (error) {
    console.error("[Hikvision Biometric Error]:", error);
    return NextResponse.json({
      status: "OK",
      subStatusCode: "ok",
      description: "Error handled gracefully",
    });
  }
}

/**
 * Health-check & Connection handshake for Hikvision HTTP listener test
 */
export async function GET() {
  return NextResponse.json({
    status: "OK",
    subStatusCode: "ok",
    service: "MOB HR Hardware Biometric Listener",
    vendor: "Hikvision",
    version: "7e6dd3f",
    ready: true,
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Allow": "GET, POST, OPTIONS",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
}
