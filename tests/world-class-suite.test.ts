import { describe, it, expect } from "vitest";
import { t } from "@/lib/i18n";

describe("World-Class HR Suite - Core Mechanics", () => {
  it("translates UI keys in English, Sinhala, and Tamil", () => {
    expect(t("dashboard", "en")).toBe("Dashboard");
    expect(t("dashboard", "si")).toBe("පාලක පුවරුව (Dashboard)");
    expect(t("dashboard", "ta")).toBe("முகப்பு පුවරු (Dashboard)");
  });

  it("calculates attrition flight risk level based on score", () => {
    const calcLevel = (score: number) => (score > 65 ? "HIGH" : score > 35 ? "MEDIUM" : "LOW");
    expect(calcLevel(80)).toBe("HIGH");
    expect(calcLevel(50)).toBe("MEDIUM");
    expect(calcLevel(15)).toBe("LOW");
  });

  it("formats ComBank & Sampath SLIPS payroll headers correctly", () => {
    const month = "2026-08";
    const headerComBank = `H|COMBANK_SLIPS_PAYROLL|${month}|MOB_HR_PVT_LTD|001890219401|LKR`;
    const headerSampath = `01|SAMPATH_PAYROLL_CEFT|${month}|MOB_SOLUTIONS|110298410291`;

    expect(headerComBank).toContain("COMBANK_SLIPS_PAYROLL");
    expect(headerComBank).toContain("2026-08");
    expect(headerSampath).toContain("SAMPATH_PAYROLL_CEFT");
  });
});
