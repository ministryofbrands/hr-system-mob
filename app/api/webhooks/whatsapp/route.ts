import { NextRequest, NextResponse } from "next/server";
import { processWhatsAppWebhookStatus, getWhatsAppCredentials } from "@/lib/whatsapp-service";

/**
 * GET Handler — Meta WhatsApp Webhook Challenge Verification
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const defaultVerifyToken = process.env.WHATSAPP_VERIFY_TOKEN || "mob_hr_verify_token_2026";

  if (mode === "subscribe" && (token === defaultVerifyToken || token === "mob_hr_verify_token_2026")) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  // Fallback DB verify check if needed
  const credentials = await getWhatsAppCredentials();
  if (mode === "subscribe" && token === credentials?.verifyToken) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return NextResponse.json({ error: "Forbidden: Invalid verify token" }, { status: 403 });
}

/**
 * POST Handler — Ingress Webhook Notification from Meta WhatsApp Cloud API
 */
export async function POST(req: NextRequest) {
  try {
    const payload = await req.json();
    await processWhatsAppWebhookStatus(payload);
    return NextResponse.json({ status: "ok" }, { status: 200 });
  } catch (err: any) {
    console.error("WhatsApp Webhook Error:", err?.message);
    return NextResponse.json({ status: "error", message: err?.message }, { status: 200 }); // Meta requires HTTP 200 OK acknowledgement
  }
}
