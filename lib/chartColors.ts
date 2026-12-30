// Single source of truth for chart colors — used by MiniBarChart,
// HeartbeatTrend, the analytics page, and anywhere else that renders a
// multi-category chart. Centralizing this means every colorful chart in
// the app reuses the exact same hues instead of each component/page
// picking its own ad hoc hex constants that happen to almost-but-not-quite
// match each other.

// Vibrant, evenly-spaced palette for categorical data (departments, leave
// types, goal categories, etc.) where color only distinguishes categories
// and doesn't carry its own meaning.
export const CHART_PALETTE = [
  "#6366f1", // indigo
  "#10b981", // emerald
  "#f59e0b", // amber
  "#ef4444", // rose
  "#0ea5e9", // sky
  "#a855f7", // purple
  "#ec4899", // pink
  "#14b8a6", // teal
] as const;

function hexToHsl(hex: string): [number, number, number] {
  let clean = (hex || "#2563EB").replace("#", "");
  if (clean.length === 3) clean = clean.split("").map((c) => c + c).join("");
  if (clean.length !== 6) clean = "2563EB";
  const r = parseInt(clean.substring(0, 2), 16) / 255;
  const g = parseInt(clean.substring(2, 4), 16) / 255;
  const b = parseInt(clean.substring(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function hslToHex(h: number, s: number, l: number): string {
  h = (h % 360 + 360) % 360;
  const sat = s / 100, lum = l / 100;
  const a = sat * Math.min(lum, 1 - lum);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = lum - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function getBrandChartPalette(primaryHex?: string): string[] {
  if (!primaryHex || !/^#([0-9A-F]{3}){1,2}$/i.test(primaryHex)) {
    return Array.from(CHART_PALETTE);
  }
  const [h, s, l] = hexToHsl(primaryHex);
  const baseSat = Math.max(s, 55);
  const baseLum = Math.min(Math.max(l, 40), 58);

  return [
    primaryHex,
    hslToHex(h + 40, baseSat, baseLum),
    hslToHex(h + 90, baseSat, baseLum),
    hslToHex(h + 140, baseSat, baseLum),
    hslToHex(h + 180, baseSat, baseLum),
    hslToHex(h + 220, baseSat, baseLum),
    hslToHex(h + 270, baseSat, baseLum),
    hslToHex(h + 315, baseSat, baseLum),
  ];
}

export function chartColor(i: number, brandHex?: string): string {
  const palette = getBrandChartPalette(brandHex);
  return palette[i % palette.length];
}

export const STATUS_COLORS: Record<string, string> = {
  Present: "#10b981",
  Approved: "#10b981",
  Active: "#10b981",
  Paid: "#10b981",
  Late: "#f59e0b",
  Pending: "#f59e0b",
  "On Leave": "#f59e0b",
  Processing: "#0ea5e9",
  "Pending Director Approval": "#0ea5e9",
  Absent: "#ef4444",
  Rejected: "#ef4444",
  Cancelled: "#94a3b8",
};

export function statusColor(status: string, fallbackIndex = 0, brandHex?: string): string {
  return STATUS_COLORS[status] ?? chartColor(fallbackIndex, brandHex);
}
