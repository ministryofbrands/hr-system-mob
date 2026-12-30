"use client";

import { useState } from "react";
import { Check, Sparkles, Palette, RotateCcw, Eye } from "lucide-react";
import clsx from "clsx";

// ─── Preset brand swatches (used for any single slot) ────────────────────────
export const PRESET_BRAND_COLORS = [
  { hex: "#2563EB", name: "Royal Blue" },
  { hex: "#4F46E5", name: "Deep Indigo" },
  { hex: "#7C3AED", name: "Electric Violet" },
  { hex: "#059669", name: "Emerald Green" },
  { hex: "#DC2626", name: "Crimson Red" },
  { hex: "#D97706", name: "Amber Gold" },
  { hex: "#0891B2", name: "Ocean Cyan" },
  { hex: "#E11D48", name: "Hot Pink" },
  { hex: "#0D9488", name: "Teal Green" },
  { hex: "#0F172A", name: "Slate Obsidian" },
] as const;

// ─── Full palette type & defaults ────────────────────────────────────────────
export type BrandPalette = {
  primary: string;       // buttons, active nav, badges
  sidebar: string;       // sidebar gradient start
  accent: string;        // highlights, progress bars, chart primary
  background: string;    // page canvas
  surface: string;       // cards, panels
  text: string;          // primary heading text
};

export const DEFAULT_PALETTE: BrandPalette = {
  primary: "#2563EB",
  sidebar: "#1e1b4b",
  accent: "#10b981",
  background: "#f8fafc",
  surface: "#ffffff",
  text: "#0f172a",
};

const PALETTE_PRESETS: { name: string; palette: BrandPalette }[] = [
  {
    name: "NexaHR Default",
    palette: DEFAULT_PALETTE,
  },
  {
    name: "Royal Indigo",
    palette: { primary: "#4F46E5", sidebar: "#1e1b4b", accent: "#a78bfa", background: "#f5f3ff", surface: "#ffffff", text: "#1e1b4b" },
  },
  {
    name: "Emerald Corporate",
    palette: { primary: "#059669", sidebar: "#064e3b", accent: "#34d399", background: "#f0fdf4", surface: "#ffffff", text: "#064e3b" },
  },
  {
    name: "Crimson Executive",
    palette: { primary: "#DC2626", sidebar: "#450a0a", accent: "#f87171", background: "#fff1f2", surface: "#ffffff", text: "#1c0202" },
  },
  {
    name: "Ocean Teal",
    palette: { primary: "#0891B2", sidebar: "#0c4a6e", accent: "#22d3ee", background: "#f0f9ff", surface: "#ffffff", text: "#0c4a6e" },
  },
  {
    name: "Midnight Dark",
    palette: { primary: "#6366f1", sidebar: "#020617", accent: "#818cf8", background: "#0f172a", surface: "#1e293b", text: "#e2e8f0" },
  },
  {
    name: "Amber Warm",
    palette: { primary: "#D97706", sidebar: "#451a03", accent: "#fbbf24", background: "#fffbeb", surface: "#ffffff", text: "#451a03" },
  },
  {
    name: "Rose Bloom",
    palette: { primary: "#E11D48", sidebar: "#4c0519", accent: "#fb7185", background: "#fff1f2", surface: "#ffffff", text: "#4c0519" },
  },
];

// ─── Slot definitions shown in the UI ────────────────────────────────────────
const PALETTE_SLOTS: { key: keyof BrandPalette; label: string; description: string; emoji: string }[] = [
  { key: "primary",    label: "Primary Color",    description: "Buttons, active nav, badges",        emoji: "🎨" },
  { key: "sidebar",    label: "Sidebar Color",    description: "Navigation sidebar background",      emoji: "🗂️" },
  { key: "accent",     label: "Accent Color",     description: "Progress bars, chart fills, glows",  emoji: "✨" },
  { key: "background", label: "Page Background",  description: "Main canvas background",             emoji: "🖼️" },
  { key: "surface",    label: "Card / Surface",   description: "Panel, card, and input backgrounds", emoji: "📄" },
  { key: "text",       label: "Primary Text",     description: "Headings and key body text",         emoji: "🔤" },
];

type SlotPickerProps = {
  slotKey: keyof BrandPalette;
  label: string;
  description: string;
  emoji: string;
  value: string;
  onChange: (v: string) => void;
};

function SlotPicker({ slotKey, label, description, emoji, value, onChange }: SlotPickerProps) {
  const [open, setOpen] = useState(false);
  const [hex, setHex] = useState(value);

  const handleHex = (val: string) => {
    setHex(val);
    if (/^#([0-9A-Fa-f]{3}){1,2}$/.test(val)) onChange(val);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Slot header row — always visible */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 p-3.5 text-left hover:bg-slate-50 transition-colors duration-150"
      >
        <span
          className="w-9 h-9 rounded-xl shrink-0 border-2 border-white shadow-sm transition-all duration-200"
          style={{ backgroundColor: value }}
        />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-900">{emoji} {label}</p>
          <p className="text-[11px] text-slate-500 truncate">{description}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono text-slate-400 uppercase">{value}</span>
          <span className={clsx("text-xs transition-transform duration-200", open ? "rotate-180" : "")}>▾</span>
        </div>
      </button>

      {/* Expanded picker */}
      {open && (
        <div className="border-t border-slate-100 p-4 bg-slate-50/60 space-y-3">
          {/* Presets */}
          <div>
            <p className="text-[10px] uppercase font-semibold text-slate-400 mb-2">Quick Presets</p>
            <div className="flex flex-wrap gap-2">
              {PRESET_BRAND_COLORS.map((p) => (
                <button
                  key={p.hex}
                  type="button"
                  title={p.name}
                  onClick={() => { setHex(p.hex); onChange(p.hex); }}
                  className={clsx(
                    "w-7 h-7 rounded-lg border-2 shadow-sm transition-transform hover:scale-110",
                    value.toLowerCase() === p.hex.toLowerCase() ? "border-slate-900 scale-110" : "border-white"
                  )}
                  style={{ backgroundColor: p.hex }}
                >
                  {value.toLowerCase() === p.hex.toLowerCase() && (
                    <Check className="w-3.5 h-3.5 text-white mx-auto drop-shadow" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Color wheel + hex input */}
          <div className="flex items-center gap-3 bg-white p-3 rounded-xl border border-slate-200">
            <input
              type="color"
              value={value}
              onChange={(e) => { setHex(e.target.value); onChange(e.target.value); }}
              className="w-10 h-10 rounded-lg cursor-pointer border-2 border-white shadow-sm p-0 overflow-hidden"
            />
            <div className="flex-1">
              <p className="text-[10px] uppercase font-semibold text-slate-400 mb-0.5">Custom Hex</p>
              <input
                type="text"
                value={hex}
                onChange={(e) => handleHex(e.target.value)}
                placeholder="#2563EB"
                className="w-full text-xs font-mono uppercase bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Mini live preview ────────────────────────────────────────────────────────
function LivePreview({ palette }: { palette: BrandPalette }) {
  return (
    <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50/70 space-y-3">
      <div className="flex items-center justify-between text-[11px] text-slate-600 font-semibold">
        <span className="flex items-center gap-1.5">
          <Eye className="w-3.5 h-3.5 text-indigo-500" /> Live Theme Preview
        </span>
        <span className="text-[10px] text-slate-400 font-normal">Updates in real time</span>
      </div>

      <div className="bg-slate-200 rounded-2xl p-2 shadow-sm border border-slate-300 space-y-2 overflow-hidden">
        {/* Mini Header */}
        <div
          className="rounded-xl p-2 flex items-center justify-between text-white shadow-sm"
          style={{ background: `linear-gradient(135deg, ${palette.primary}, ${palette.primary}CC)` }}
        >
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-md bg-white/20 flex items-center justify-center text-[10px] font-bold">N</div>
            <span className="text-xs font-bold">Company Portal</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-12 h-4 rounded-full bg-white/20 text-[9px] flex items-center justify-center opacity-80">Search…</div>
            <div className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[9px]">🔔</div>
          </div>
        </div>

        {/* Sidebar + Content */}
        <div className="grid grid-cols-3 gap-2">
          <div
            className="col-span-1 rounded-xl p-2 text-white space-y-1.5"
            style={{ background: `linear-gradient(180deg, ${palette.sidebar}EE, #0f172a)` }}
          >
            <div className="text-[9px] font-bold text-white/90 border-b border-white/10 pb-1">NAV</div>
            <div
              className="px-2 py-1 rounded-lg text-[10px] font-bold text-white"
              style={{ backgroundColor: palette.primary }}
            >Dashboard</div>
            <div className="px-2 py-0.5 text-[9px] text-white/70">Employees</div>
            <div className="px-2 py-0.5 text-[9px] text-white/70">Payroll</div>
          </div>
          <div
            className="col-span-2 rounded-xl p-2.5 space-y-2 border border-slate-200"
            style={{ backgroundColor: palette.surface }}
          >
            <p className="text-xs font-bold" style={{ color: palette.text }}>Dashboard</p>
            <p className="text-[10px] text-slate-500">Live metrics & charts</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="px-2.5 py-1 rounded-lg text-white text-[10px] font-semibold"
                style={{ backgroundColor: palette.primary }}
              >Action</button>
              <div className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full w-2/3 rounded-full" style={{ backgroundColor: palette.accent }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Single-color legacy picker (kept for backward compat) ────────────────────
type BrandColorPickerProps = {
  value: string;
  onChange: (color: string) => void;
  label?: string;
  showPreview?: boolean;
};

export default function BrandColorPicker({
  value,
  onChange,
  label = "Company Brand Color",
  showPreview = true,
}: BrandColorPickerProps) {
  const currentColor = value || "#2563EB";
  const [customInput, setCustomInput] = useState(currentColor);

  const handleHexInput = (val: string) => {
    setCustomInput(val);
    if (/^#([0-9A-F]{3}){1,2}$/i.test(val)) onChange(val);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
          <Palette className="w-3.5 h-3.5 text-slate-500" /> {label}
        </label>
        <span className="text-[11px] font-mono text-slate-400 uppercase font-semibold">{currentColor}</span>
      </div>
      <div>
        <p className="text-[11px] text-slate-500 mb-2">Preset Colors</p>
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {PRESET_BRAND_COLORS.map((preset) => {
            const isSelected = currentColor.toLowerCase() === preset.hex.toLowerCase();
            return (
              <button
                key={preset.hex}
                type="button"
                onClick={() => { setCustomInput(preset.hex); onChange(preset.hex); }}
                title={preset.name}
                className={clsx(
                  "w-8 h-8 rounded-xl flex items-center justify-center transition-all duration-150 shadow-sm hover:scale-110",
                  isSelected ? "ring-2 ring-offset-2 ring-slate-900 scale-105" : "hover:opacity-90"
                )}
                style={{ backgroundColor: preset.hex }}
              >
                {isSelected && <Check className="w-4 h-4 text-white drop-shadow-md" />}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex items-center gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
        <input
          type="color"
          value={currentColor}
          onChange={(e) => { setCustomInput(e.target.value); onChange(e.target.value); }}
          className="w-10 h-10 rounded-xl cursor-pointer border-2 border-white shadow-sm p-0 overflow-hidden"
        />
        <div className="flex-1 min-w-0">
          <label className="text-[10px] uppercase font-semibold text-slate-400 block mb-0.5">Custom Hex Code</label>
          <input
            type="text"
            value={customInput}
            onChange={(e) => handleHexInput(e.target.value)}
            placeholder="#2563EB"
            className="w-full text-xs font-mono uppercase bg-white border border-slate-200 rounded-xl px-3 py-1.5 outline-none focus:border-blue-500"
          />
        </div>
      </div>
      {showPreview && (
        <LivePreview palette={{ ...DEFAULT_PALETTE, primary: currentColor, sidebar: currentColor }} />
      )}
    </div>
  );
}

// ─── Full Theme Builder (exported separately) ─────────────────────────────────
type ThemeBuilderProps = {
  value: BrandPalette;
  onChange: (palette: BrandPalette) => void;
};

export function ThemeBuilder({ value, onChange }: ThemeBuilderProps) {
  const palette = { ...DEFAULT_PALETTE, ...value };

  const applyPreset = (p: BrandPalette) => onChange(p);
  const resetToDefault = () => onChange(DEFAULT_PALETTE);
  const updateSlot = (key: keyof BrandPalette, color: string) => onChange({ ...palette, [key]: color });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Palette className="w-4 h-4 text-indigo-500" /> Full Color Palette Builder
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Customize every color in the app — sidebar, buttons, cards, backgrounds, and more.
          </p>
        </div>
        <button
          type="button"
          onClick={resetToDefault}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-full px-3 py-1.5 hover:bg-slate-50 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset to Default
        </button>
      </div>

      {/* Theme Presets */}
      <div>
        <p className="text-[11px] uppercase font-semibold text-slate-400 mb-3">🎭 Full Theme Presets</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {PALETTE_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => applyPreset(preset.palette)}
              className="group relative flex items-center gap-2.5 p-3 rounded-2xl border border-slate-200 hover:border-slate-400 bg-white hover:shadow-md transition-all duration-150 text-left"
            >
              {/* Color dot strip */}
              <div className="flex gap-1 shrink-0">
                {[preset.palette.primary, preset.palette.sidebar, preset.palette.accent].map((c, i) => (
                  <span key={i} className="w-4 h-4 rounded-md shadow-sm" style={{ backgroundColor: c }} />
                ))}
              </div>
              <span className="text-xs font-semibold text-slate-700 truncate group-hover:text-slate-900">{preset.name}</span>
              {JSON.stringify(palette) === JSON.stringify(preset.palette) && (
                <span className="absolute top-1.5 right-1.5">
                  <Sparkles className="w-3 h-3 text-indigo-500" />
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Individual Slot Pickers */}
      <div>
        <p className="text-[11px] uppercase font-semibold text-slate-400 mb-3">🔧 Individual Color Slots</p>
        <div className="space-y-2">
          {PALETTE_SLOTS.map((slot) => (
            <SlotPicker
              key={slot.key}
              slotKey={slot.key}
              label={slot.label}
              description={slot.description}
              emoji={slot.emoji}
              value={palette[slot.key]}
              onChange={(c) => updateSlot(slot.key, c)}
            />
          ))}
        </div>
      </div>

      {/* Live Preview */}
      <LivePreview palette={palette} />
    </div>
  );
}
