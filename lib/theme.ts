import type { BrandPalette } from "@/components/ui/BrandColorPicker";
import { DEFAULT_PALETTE } from "@/components/ui/BrandColorPicker";

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  let clean = (hex || "#2563EB").replace("#", "");
  if (clean.length === 3) {
    clean = clean.split("").map((c) => c + c).join("");
  }
  if (clean.length !== 6) clean = "2563EB";
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

/**
 * Parse a brand_color DB value into a full BrandPalette.
 * Supports two formats:
 *   - A plain hex string "#2563EB" → derives palette from primary color
 *   - A JSON-encoded full palette string → uses all slots directly
 */
export function parseBrandColor(rawValue: string | null | undefined): BrandPalette {
  if (!rawValue) return DEFAULT_PALETTE;
  // Try JSON-encoded full palette first
  try {
    if (rawValue.trimStart().startsWith("{")) {
      const parsed = JSON.parse(rawValue);
      if (parsed && typeof parsed === "object" && parsed.primary) {
        return { ...DEFAULT_PALETTE, ...parsed };
      }
    }
  } catch {
    // fall through to hex derivation
  }
  // Plain hex — derive palette from primary
  const color = /^#([0-9A-F]{3}){1,2}$/i.test(rawValue) ? rawValue : "#2563EB";
  const { r, g, b } = hexToRgb(color);
  const darkR = Math.max(12, Math.floor(r * 0.45));
  const darkG = Math.max(18, Math.floor(g * 0.45));
  const darkB = Math.max(30, Math.floor(b * 0.45));
  const darkHex = `#${((1 << 24) + (darkR << 16) + (darkG << 8) + darkB).toString(16).slice(1)}`;
  return {
    ...DEFAULT_PALETTE,
    primary: color,
    sidebar: darkHex,
    accent: color,
  };
}

/**
 * Legacy helper — derives a computed palette from a single hex primary color.
 * Kept for backward compat with Sidebar / Header.
 */
export function getBrandPalette(hex: string) {
  const color = /^#([0-9A-F]{3}){1,2}$/i.test(hex || "") ? hex : "#2563EB";
  const { r, g, b } = hexToRgb(color);

  const darkR = Math.max(12, Math.floor(r * 0.45));
  const darkG = Math.max(18, Math.floor(g * 0.45));
  const darkB = Math.max(30, Math.floor(b * 0.45));
  const darkHex = `#${((1 << 24) + (darkR << 16) + (darkG << 8) + darkB).toString(16).slice(1)}`;

  const deepR = Math.max(8, Math.floor(r * 0.25));
  const deepG = Math.max(12, Math.floor(g * 0.25));
  const deepB = Math.max(22, Math.floor(b * 0.25));
  const deepHex = `#${((1 << 24) + (deepR << 16) + (deepG << 8) + deepB).toString(16).slice(1)}`;

  return {
    primary: color,
    dark: darkHex,
    deepDark: deepHex,
    light: `${color}18`,
    border: `${color}35`,
    gradientHeader: `linear-gradient(135deg, ${color}, ${darkHex})`,
    gradientSidebarHeader: `linear-gradient(135deg, ${darkHex}, ${deepHex})`,
    gradientSidebar: `linear-gradient(180deg, ${darkHex}, ${deepHex})`,
  };
}

/**
 * Convert a full BrandPalette into AppShell CSS variable injections.
 */
export function getPaletteVars(palette: BrandPalette) {
  const legacy = getBrandPalette(palette.primary);
  return {
    "--color-primary": palette.primary,
    "--color-primary-dark": legacy.dark,
    "--color-primary-deep": legacy.deepDark,
    "--color-primary-light": legacy.light,
    "--color-primary-border": legacy.border,
    "--color-sidebar": palette.sidebar,
    "--color-accent": palette.accent,
    "--color-background": palette.background,
    "--color-surface": palette.surface,
    "--color-text": palette.text,
  } as React.CSSProperties;
}
