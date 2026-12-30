import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { encryptSecret, decryptSecret, maskCredential } from "@/lib/whatsapp-service";
import { verifyCsrf } from "@/lib/csrf";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const companyId = session.companyId;
  if (!companyId) {
    // Return env status if platform admin
    const envToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const envPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    return NextResponse.json({
      configured: !!(envToken && envPhoneId),
      source: "environment",
      phoneNumber: process.env.WHATSAPP_PHONE_NUMBER || "Env Configured",
      phoneNumberId: envPhoneId || "",
      businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
      apiVersion: process.env.WHATSAPP_API_VERSION || "v20.0",
      accessTokenMasked: maskCredential(envToken || ""),
      verifyTokenMasked: maskCredential(process.env.WHATSAPP_VERIFY_TOKEN || ""),
    });
  }

  const { data: config } = await supabaseAdmin
    .from("whatsapp_configs")
    .select("*")
    .eq("company_id", companyId)
    .single();

  const envToken = process.env.WHATSAPP_ACCESS_TOKEN;

  if (!config && envToken) {
    return NextResponse.json({
      configured: true,
      source: "environment",
      phoneNumber: "Env Configured",
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
      businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
      apiVersion: process.env.WHATSAPP_API_VERSION || "v20.0",
      accessTokenMasked: maskCredential(envToken),
      verifyTokenMasked: maskCredential(process.env.WHATSAPP_VERIFY_TOKEN || ""),
    });
  }

  if (!config) {
    return NextResponse.json({
      configured: false,
      source: "database",
      phoneNumber: "",
      phoneNumberId: "",
      businessAccountId: "",
      apiVersion: "v20.0",
      accessTokenMasked: "",
      verifyTokenMasked: "",
    });
  }

  const rawAccessToken = decryptSecret(config.access_token_encrypted);
  const rawVerifyToken = decryptSecret(config.verify_token_encrypted);

  return NextResponse.json({
    configured: true,
    source: "database",
    phoneNumber: config.phone_number || "",
    phoneNumberId: config.phone_number_id || "",
    businessAccountId: config.business_account_id || "",
    apiVersion: config.api_version || "v20.0",
    accessTokenMasked: maskCredential(rawAccessToken),
    verifyTokenMasked: maskCredential(rawVerifyToken),
    isActive: config.is_active,
  });
}

export async function POST(req: NextRequest) {
  if (!verifyCsrf(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin" }, { status: 403 });
  }

  const session = await getSession();
  if (!session || (session.role !== "super_admin" && session.role !== "hr_director")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const companyId = session.companyId;
  if (!companyId) {
    return NextResponse.json({ error: "Tenant Company ID required" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const { phoneNumber, phoneNumberId, businessAccountId, accessToken, verifyToken, apiVersion, isActive } = body;

    const payload: any = {
      company_id: companyId,
      phone_number: phoneNumber || null,
      phone_number_id: phoneNumberId || null,
      business_account_id: businessAccountId || null,
      api_version: apiVersion || "v20.0",
      is_active: isActive ?? true,
      updated_at: new Date().toISOString(),
    };

    if (accessToken && !accessToken.includes("...")) {
      payload.access_token_encrypted = encryptSecret(accessToken);
    }

    if (verifyToken && !verifyToken.includes("...")) {
      payload.verify_token_encrypted = encryptSecret(verifyToken);
    }

    const { data: existing } = await supabaseAdmin
      .from("whatsapp_configs")
      .select("id")
      .eq("company_id", companyId)
      .single();

    if (existing) {
      await supabaseAdmin.from("whatsapp_configs").update(payload).eq("company_id", companyId);
    } else {
      await supabaseAdmin.from("whatsapp_configs").insert(payload);
    }

    return NextResponse.json({ success: true, message: "WhatsApp configuration saved securely." });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to save WhatsApp config" }, { status: 500 });
  }
}
