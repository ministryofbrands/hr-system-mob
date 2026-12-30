import { supabaseAdmin } from "@/lib/supabase";

const MAX_BYTES = 20 * 1024 * 1024; // 20MB max file size
const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

export type LogoUploadResult = { ok: true; logoUrl: string } | { ok: false; error: string; status: number };

/**
 * Validates and uploads a company logo file to the `logos` bucket at
 * `${companyId}/logo.<ext>` (upsert — one current logo per tenant), returning
 * its public URL. Callers are responsible for their own auth/role checks
 * before calling this — see 0031_company_logos_storage.sql for the two
 * legitimate callers and their access rules.
 */
export async function uploadCompanyLogo(companyId: string, file: File): Promise<LogoUploadResult> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return { ok: false, error: "Use PNG, JPEG, WebP, or SVG", status: 400 };
  }
  if (file.size > MAX_BYTES) {
    return { ok: false, error: "Logo must be under 20MB", status: 400 };
  }

  const ext = file.type.split("/")[1].replace("svg+xml", "svg");
  const path = `${companyId}/logo.${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());

  const { error: uploadError } = await supabaseAdmin.storage
    .from("logos")
    .upload(path, bytes, { contentType: file.type, upsert: true });
  if (uploadError) return { ok: false, error: uploadError.message, status: 500 };

  const { data: publicUrl } = supabaseAdmin.storage.from("logos").getPublicUrl(path);
  // Cache-bust so the new logo shows immediately anywhere it's already cached
  // (browser, CDN) — the underlying object path never changes on re-upload.
  const logoUrl = `${publicUrl.publicUrl}?v=${Date.now()}`;

  const { error: dbError } = await supabaseAdmin.from("companies").update({ logo_url: logoUrl }).eq("id", companyId);
  if (dbError) return { ok: false, error: "Uploaded, but could not save the logo to the company record", status: 500 };

  return { ok: true, logoUrl };
}
