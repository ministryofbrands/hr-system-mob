import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const ENCRYPTION_KEY = crypto.createHash("sha256").update(JWT_SECRET).digest();

export type WhatsAppCredentials = {
  accessToken: string;
  phoneNumberId: string;
  businessAccountId: string;
  verifyToken: string;
  apiVersion: string;
};

/**
 * Encrypt a secret string using AES-256-GCM.
 */
export function encryptSecret(plainText: string): string {
  if (!plainText) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc_${iv.toString("base64url")}.${encrypted.toString("base64url")}.${tag.toString("base64url")}`;
}

/**
 * Decrypt an AES-256-GCM encrypted secret.
 */
export function decryptSecret(cipherText: string): string {
  if (!cipherText) return "";
  if (!cipherText.startsWith("enc_")) return cipherText; // Return plain text fallback

  try {
    const parts = cipherText.slice(4).split(".");
    if (parts.length !== 3) return "";
    const iv = Buffer.from(parts[0], "base64url");
    const encrypted = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");

    const decipher = crypto.createDecipheriv("aes-256-gcm", ENCRYPTION_KEY, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return "";
  }
}

/**
 * Masks sensitive access tokens for display in system configuration UI.
 * e.g. "EAAG...3k9F"
 */
export function maskCredential(token: string): string {
  if (!token) return "";
  if (token.length <= 10) return "********";
  return `${token.slice(0, 4)}...${token.slice(-4)}`;
}

/**
 * Retrieves WhatsApp credentials for a given company.
 * Priority: 
 * 1. Environment variables if fully defined.
 * 2. Database `whatsapp_configs` row for `companyId`.
 */
export async function getWhatsAppCredentials(companyId?: string | null): Promise<WhatsAppCredentials | null> {
  const envToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const envPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const envBizId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
  const envVerify = process.env.WHATSAPP_VERIFY_TOKEN;
  const envVersion = process.env.WHATSAPP_API_VERSION || "v20.0";

  if (envToken && envPhoneId) {
    return {
      accessToken: envToken,
      phoneNumberId: envPhoneId,
      businessAccountId: envBizId || "",
      verifyToken: envVerify || "mob_hr_verify_token_2026",
      apiVersion: envVersion,
    };
  }

  if (companyId) {
    const { data: config } = await supabaseAdmin
      .from("whatsapp_configs")
      .select("*")
      .eq("company_id", companyId)
      .single();

    if (config && config.is_active && config.phone_number_id && config.access_token_encrypted) {
      return {
        accessToken: decryptSecret(config.access_token_encrypted),
        phoneNumberId: config.phone_number_id,
        businessAccountId: config.business_account_id || "",
        verifyToken: decryptSecret(config.verify_token_encrypted) || "mob_hr_verify_token_2026",
        apiVersion: config.api_version || "v20.0",
      };
    }
  }

  return null;
}

/**
 * Formats international phone number for WhatsApp Cloud API (must be digits only, no + or spaces).
 */
export function formatPhoneNumber(phone: string): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  // Standardize Sri Lanka / local formats if starting with 0
  if (digits.startsWith("0") && digits.length === 10) {
    return `94${digits.slice(1)}`;
  }
  return digits;
}

export type ApprovalMessageData = {
  requestId: string;
  requestNumber: string;
  requestType: string;
  employeeName: string;
  approverName: string;
  approverPhone: string;
  submittedByName: string;
  submissionDate: string;
  approvalUrl: string;
  companyId?: string | null;
};

/**
 * Sends a WhatsApp notification for an approval request using Meta WhatsApp Cloud API.
 */
export async function sendWhatsAppApprovalNotification(data: ApprovalMessageData): Promise<{
  success: boolean;
  messageId?: string;
  error?: string;
}> {
  const credentials = await getWhatsAppCredentials(data.companyId);
  const formattedPhone = formatPhoneNumber(data.approverPhone);

  if (!formattedPhone) {
    return { success: false, error: "Approver phone number is missing or invalid" };
  }

  const endpoint = `https://graph.facebook.com/${credentials?.apiVersion || "v20.0"}/${credentials?.phoneNumberId}/messages`;

  const requestTypeName = data.requestType.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase());

  // Construct official Meta WhatsApp template message payload or interactive message payload
  const templatePayload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: formattedPhone,
    type: "template",
    template: {
      name: "mob_hr_approval_request",
      language: { code: "en_US" },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: data.approverName },
            { type: "text", text: requestTypeName },
            { type: "text", text: data.employeeName },
            { type: "text", text: data.submittedByName },
            { type: "text", text: data.submissionDate },
          ],
        },
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [{ type: "text", text: data.approvalUrl.split("/approvals/")[1] || "" }],
        },
      ],
    },
  };

  // Fallback text message structure if template is not registered yet on Meta Business Manager
  const textFallbackPayload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: formattedPhone,
    type: "text",
    text: {
      preview_url: true,
      body: `*MOB HR — Approval Required*\n\nHello ${data.approverName},\n\nA new approval request requires your attention.\n\n*Request:* ${requestTypeName} (${data.requestNumber})\n*Employee:* ${data.employeeName}\n*Submitted By:* ${data.submittedByName}\n*Date:* ${data.submissionDate}\n\nPlease review and approve securely:\n${data.approvalUrl}`,
    },
  };

  if (!credentials || !credentials.accessToken || credentials.accessToken === "mock") {
    // Development / Test mode fallback
    const mockWamid = `wamid.mock_${data.requestNumber}_${Date.now()}`;
    await supabaseAdmin.from("whatsapp_messages").insert({
      request_id: data.requestId,
      recipient_phone: formattedPhone,
      recipient_name: data.approverName,
      template_name: "mob_hr_approval_request",
      message_id: mockWamid,
      status: "sent",
      sent_at: new Date().toISOString(),
      company_id: data.companyId || null,
    });

    await supabaseAdmin
      .from("approval_requests")
      .update({
        status: "WhatsApp Sent",
        whatsapp_delivery_status: "sent",
      })
      .eq("id", data.requestId);

    return { success: true, messageId: mockWamid };
  }

  try {
    // Primary attempt with Template payload
    let res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(templatePayload),
    });

    let resData = await res.json();

    // If template is missing on Meta account (Error 132001 or template rejected), fall back to interactive/text format
    if (!res.ok && resData?.error?.code === 132001) {
      res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${credentials.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(textFallbackPayload),
      });
      resData = await res.json();
    }

    if (!res.ok) {
      const errMsg = resData?.error?.message || "WhatsApp API error";
      const errCode = String(resData?.error?.code || res.status);

      await supabaseAdmin.from("whatsapp_messages").insert({
        request_id: data.requestId,
        recipient_phone: formattedPhone,
        recipient_name: data.approverName,
        template_name: "mob_hr_approval_request",
        status: "failed",
        error_code: errCode,
        error_details: errMsg,
        company_id: data.companyId || null,
      });

      await supabaseAdmin
        .from("approval_requests")
        .update({ whatsapp_delivery_status: "failed" })
        .eq("id", data.requestId);

      return { success: false, error: errMsg };
    }

    const messageId = resData?.messages?.[0]?.id || `wamid.${Date.now()}`;

    // Record success in DB
    await supabaseAdmin.from("whatsapp_messages").insert({
      request_id: data.requestId,
      recipient_phone: formattedPhone,
      recipient_name: data.approverName,
      template_name: "mob_hr_approval_request",
      message_id: messageId,
      status: "sent",
      sent_at: new Date().toISOString(),
      company_id: data.companyId || null,
    });

    await supabaseAdmin
      .from("approval_requests")
      .update({
        status: "WhatsApp Sent",
        whatsapp_delivery_status: "sent",
      })
      .eq("id", data.requestId);

    return { success: true, messageId };
  } catch (err: any) {
    return { success: false, error: err?.message || "Network error sending WhatsApp message" };
  }
}

/**
 * Handles Meta Webhook updates for delivery statuses (sent, delivered, read, failed).
 */
export async function processWhatsAppWebhookStatus(payload: any) {
  const entries = payload?.entry || [];
  for (const entry of entries) {
    const changes = entry?.changes || [];
    for (const change of changes) {
      const value = change?.value || {};
      const statuses = value?.statuses || [];

      for (const st of statuses) {
        const wamid = st.id;
        const status = st.status; // sent, delivered, read, failed
        const timestamp = st.timestamp ? new Date(parseInt(st.timestamp) * 1000).toISOString() : new Date().toISOString();

        // Audit raw event
        await supabaseAdmin.from("whatsapp_webhook_events").insert({
          wamid,
          event_type: status,
          raw_payload: st,
        });

        // Update message row
        const updateObj: any = { status };
        if (status === "delivered") updateObj.delivered_at = timestamp;
        if (status === "read") updateObj.read_at = timestamp;
        if (status === "failed") {
          updateObj.error_code = String(st.errors?.[0]?.code || "FAILED");
          updateObj.error_details = st.errors?.[0]?.title || "Delivery failed";
        }

        const { data: msg } = await supabaseAdmin
          .from("whatsapp_messages")
          .update(updateObj)
          .eq("message_id", wamid)
          .select("request_id")
          .single();

        // Sync with associated approval request delivery status
        if (msg?.request_id) {
          const requestStatus = status === "read" ? "read" : status === "delivered" ? "delivered" : status === "failed" ? "failed" : "sent";
          await supabaseAdmin
            .from("approval_requests")
            .update({ whatsapp_delivery_status: requestStatus })
            .eq("id", msg.request_id);
        }
      }
    }
  }
}
