import { NextRequest, NextResponse } from "next/server";
import { getSession, roleAtLeast } from "@/lib/auth";
import { supabaseAdmin, supabaseForToken } from "@/lib/supabase";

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
];

// Real file upload to Supabase Storage — supports up to 30MB per employee photo
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await req.formData();
  const file = form.get("file");
  const targetUserId = form.get("userId")?.toString() || session.sub;

  // If uploading for someone else, require at least hr_admin role
  if (targetUserId !== session.sub && !roleAtLeast(session, "hr_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!(file instanceof File)) return NextResponse.json({ error: "No file provided" }, { status: 400 });
  if (!ALLOWED_TYPES.includes(file.type.toLowerCase())) {
    return NextResponse.json({ error: "Please upload an image (PNG, JPEG, WebP, GIF, or AVIF)" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Image must be under 30MB" }, { status: 400 });
  }

  const ext = file.type.split("/")[1] || "png";
  const path = `${targetUserId}/avatar.${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());

  // Use supabaseAdmin to ensure high-capacity storage write succeeds seamlessly
  const { error: uploadError } = await supabaseAdmin.storage
    .from("avatars")
    .upload(path, bytes, { contentType: file.type, upsert: true });

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

  const { data: publicUrl } = supabaseAdmin.storage.from("avatars").getPublicUrl(path);
  const finalUrl = `${publicUrl.publicUrl}?t=${Date.now()}`;

  await supabaseAdmin.from("users").update({ avatar_url: finalUrl }).eq("id", targetUserId);

  return NextResponse.json({ avatarUrl: finalUrl });
}
