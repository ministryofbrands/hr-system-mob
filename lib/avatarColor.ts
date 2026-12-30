// Same 5-color palette used at registration (see app/api/auth/register/route.ts)
// so any name hashes to a color consistent with that user's actual avatar_color
// whenever we don't have the stored value on hand (e.g. audit log actor names).
const PALETTE = ["#2563eb", "#7c3aed", "#059669", "#d97706", "#dc2626"];

export function colorForName(name: string | null | undefined): string {
  const str = (name || "?").trim();
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

export function initialsFor(name: string | null | undefined): string {
  const str = (name || "?").trim();
  if (!str) return "?";
  return str
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
