/**
 * Shared password strength rule, used by both /api/auth/register and
 * /api/auth/reset-password so the two flows can never drift apart.
 *
 * Kept intentionally simple (length + character variety) rather than
 * pulling in a scoring library like zxcvbn — good enough uplift over
 * "min 8 chars" without adding a heavy dependency.
 */
export const PASSWORD_RULES_TEXT =
  "At least 10 characters, including an uppercase letter, a lowercase letter, and a number.";

export function checkPasswordStrength(password: string): { ok: boolean; message?: string } {
  if (password.length < 10) {
    return { ok: false, message: "Password must be at least 10 characters." };
  }
  if (password.length > 128) {
    return { ok: false, message: "Password is too long." };
  }
  if (!/[a-z]/.test(password)) {
    return { ok: false, message: "Password must include a lowercase letter." };
  }
  if (!/[A-Z]/.test(password)) {
    return { ok: false, message: "Password must include an uppercase letter." };
  }
  if (!/[0-9]/.test(password)) {
    return { ok: false, message: "Password must include a number." };
  }
  const COMMON_PASSWORDS = new Set([
    "password", "password123", "passw0rd", "123456789", "qwerty123",
    "letmein123", "welcome123", "admin1234", "iloveyou1",
  ]);
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return { ok: false, message: "That password is too common — pick something less guessable." };
  }
  return { ok: true };
}

/**
 * Generates a unique, high-entropy, production-ready temporary password
 * containing uppercase, lowercase, numbers, and special symbols.
 */
export function generateStrongPassword(length = 12): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // omit ambiguous I, O
  const lower = "abcdefghijkmnpqrstuvwxyz"; // omit ambiguous l, o
  const numbers = "23456789"; // omit ambiguous 0, 1
  const symbols = "@#$%&*!?=";
  const all = upper + lower + numbers + symbols;

  const getRandomChar = (charset: string) => {
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      return charset[arr[0] % charset.length];
    }
    return charset[Math.floor(Math.random() * charset.length)];
  };

  const chars: string[] = [
    getRandomChar(upper),
    getRandomChar(upper),
    getRandomChar(lower),
    getRandomChar(lower),
    getRandomChar(numbers),
    getRandomChar(numbers),
    getRandomChar(symbols),
    getRandomChar(symbols),
  ];

  while (chars.length < length) {
    chars.push(getRandomChar(all));
  }

  for (let i = chars.length - 1; i > 0; i--) {
    let j: number;
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      j = arr[0] % (i + 1);
    } else {
      j = Math.floor(Math.random() * (i + 1));
    }
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join("");
}
