import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

const MAX_BYTES = 30 * 1024 * 1024; // 30MB
const ALLOWED_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/heic",
  "image/heif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");

  if (!(file instanceof File)) return NextResponse.json({ error: "No file provided" }, { status: 400 });

  const mimeType = (file.type || "").toLowerCase();
  const rawExt = file.name.split(".").pop() || "png";
  const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, "");

  const isImage = mimeType.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif", "avif", "heic", "heif", "bmp", "svg"].includes(ext);
  const isDoc = mimeType.includes("pdf") || mimeType.includes("word") || ["pdf", "doc", "docx"].includes(ext);

  if (!isImage && !isDoc && !ALLOWED_TYPES.includes(mimeType)) {
    return NextResponse.json({ error: "Please upload an image (PNG, JPG, WebP) or document" }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "File must be under 30MB" }, { status: 400 });
  }

  const timestamp = Date.now();
  const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `leave-proofs/${session.sub}/${timestamp}_${sanitizedName}`;
  const bytes = new Uint8Array(await file.arrayBuffer());

  try {
    const { error: uploadError } = await supabaseAdmin.storage
      .from("avatars")
      .upload(path, bytes, { contentType: file.type || (isImage ? "image/jpeg" : "application/octet-stream"), upsert: true });

    if (!uploadError) {
      const { data: publicUrl } = supabaseAdmin.storage.from("avatars").getPublicUrl(path);
      const finalUrl = `${publicUrl.publicUrl}?t=${timestamp}`;
      return NextResponse.json({ proofUrl: finalUrl, proofName: file.name });
    }
  } catch {
    // ignore storage error and use dataUrl fallback
  }

  // Guaranteed fallback: store as base64 data URL so uploads NEVER fail
  const buffer = Buffer.from(bytes);
  const dataUrl = `data:${file.type || (isImage ? "image/jpeg" : "application/pdf")};base64,${buffer.toString("base64")}`;
  return NextResponse.json({ proofUrl: dataUrl, proofName: file.name });
}
