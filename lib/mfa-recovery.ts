import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase";

const CODE_COUNT = 10;

function hashCode(code: string) {
  return crypto.createHash("sha256").update(code.toUpperCase().replace(/\s|-/g, "")).digest("hex");
}

function formatCode(): string {
  // xxxx-xxxx, uppercase alphanumeric, no ambiguous chars (0/O, 1/I/L).
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const rand = (n: number) =>
    Array.from({ length: n }, () => alphabet[crypto.randomInt(alphabet.length)]).join("");
  return `${rand(4)}-${rand(4)}`;
}

/**
 * Generates a fresh batch of 10 recovery codes for a user, replacing any
 * existing set (regenerating invalidates old codes — expected behavior).
 * Returns the plaintext codes ONCE — only the hash is persisted, so this
 * is the only chance the user gets to see them.
 */
export async function generateRecoveryCodes(userId: string): Promise<string[]> {
  await supabaseAdmin.from("mfa_recovery_codes").delete().eq("user_id", userId);

  const codes = Array.from({ length: CODE_COUNT }, formatCode);
  const rows = codes.map((code) => ({ user_id: userId, code_hash: hashCode(code) }));
  await supabaseAdmin.from("mfa_recovery_codes").insert(rows);

  return codes;
}

/**
 * Validates and consumes (single-use) a recovery code for a user. Returns
 * true and deletes the row if it matched an unused code, false otherwise.
 */
export async function redeemRecoveryCode(userId: string, code: string): Promise<boolean> {
  const hash = hashCode(code);
  const { data: match } = await supabaseAdmin
    .from("mfa_recovery_codes")
    .select("id")
    .eq("user_id", userId)
    .eq("code_hash", hash)
    .is("used_at", null)
    .maybeSingle();

  if (!match) return false;

  await supabaseAdmin.from("mfa_recovery_codes").delete().eq("id", match.id);
  return true;
}

export async function countRemainingRecoveryCodes(userId: string): Promise<number> {
  const { count } = await supabaseAdmin
    .from("mfa_recovery_codes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  return count ?? 0;
}
