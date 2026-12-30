import crypto from "crypto";

const PREFIX = "nxhr";

/** Generates a new raw API key. Shown to the user exactly once. */
export function generateApiKey(): { raw: string; prefix: string; hash: string } {
  const secret = crypto.randomBytes(24).toString("base64url");
  const raw = `${PREFIX}_${secret}`;
  // Display prefix shown alongside the key's name in the list view, so an
  // admin can tell keys apart without ever re-seeing the full value.
  const prefix = raw.slice(0, PREFIX.length + 9);
  return { raw, prefix, hash: hashApiKey(raw) };
}

export function hashApiKey(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}
