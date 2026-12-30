import { describe, it, expect } from "vitest";
import { colorForName, initialsFor } from "@/lib/avatarColor";

const VALID_HEX = /^#[0-9a-f]{6}$/i;

describe("colorForName", () => {
  it("always returns a valid 6-digit hex color", () => {
    ["Alice", "Bob", "Charlie", "Dr. Rajiv Kumar", "?", "", null, undefined].forEach((name) => {
      expect(colorForName(name as string)).toMatch(VALID_HEX);
    });
  });

  it("is deterministic — same name always returns same color", () => {
    expect(colorForName("Mohammed Munshif")).toBe(colorForName("Mohammed Munshif"));
    expect(colorForName("Ashan Perera")).toBe(colorForName("Ashan Perera"));
  });

  it("handles null and undefined gracefully", () => {
    expect(colorForName(null)).toMatch(VALID_HEX);
    expect(colorForName(undefined)).toMatch(VALID_HEX);
    expect(colorForName("")).toMatch(VALID_HEX);
  });

  it("returns different colors for different names (statistically)", () => {
    const names = ["Alice", "Bob", "Charlie", "Diana", "Edward", "Fiona", "George", "Hannah"];
    const colors = names.map(colorForName);
    // At least 2 distinct colors should appear (with 5 colors and 8 names, guaranteed)
    const unique = new Set(colors);
    expect(unique.size).toBeGreaterThanOrEqual(2);
  });

  it("returns one of the known palette colors", () => {
    const PALETTE = ["#2563eb", "#7c3aed", "#059669", "#d97706", "#dc2626"];
    ["Alice", "Bob", "Mohammed", "Perera", "NexaHR"].forEach((name) => {
      expect(PALETTE).toContain(colorForName(name));
    });
  });
});

describe("initialsFor", () => {
  it("returns first letter of single-word names", () => {
    expect(initialsFor("Alice")).toBe("A");
  });

  it("returns first two initials for multi-word names", () => {
    expect(initialsFor("Mohammed Munshif")).toBe("MM");
    expect(initialsFor("Ashan Perera")).toBe("AP");
  });

  it("caps at 2 initials even for long names", () => {
    expect(initialsFor("John Michael David Smith")).toBe("JM");
  });

  it("returns uppercase initials", () => {
    expect(initialsFor("ashan perera")).toBe("AP");
    expect(initialsFor("alice")).toBe("A");
  });

  it("handles null, undefined and empty string gracefully", () => {
    expect(initialsFor(null)).toBe("?");
    expect(initialsFor(undefined)).toBe("?");
    expect(initialsFor("")).toBe("?");
  });

  it("ignores extra whitespace", () => {
    expect(initialsFor("  Alice  Bob  ")).toBe("AB");
  });
});
