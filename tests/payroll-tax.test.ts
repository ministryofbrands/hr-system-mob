import { describe, it, expect } from "vitest";
import { computeAPIT } from "@/lib/payroll-tax";

// Sri Lankan APIT (Advance Personal Income Tax) — IRD Table 01
// Monthly personal relief: LKR 150,000
// Brackets:
//   0 – 83,333/mo   → 6%
//   next 41,667/mo  → 18%
//   next 41,667/mo  → 24%
//   next 41,667/mo  → 30%
//   above           → 36%

describe("computeAPIT", () => {
  it("returns 0 when gross income is at or below the personal relief threshold", () => {
    expect(computeAPIT(0)).toBe(0);
    expect(computeAPIT(100_000)).toBe(0);
    expect(computeAPIT(150_000)).toBe(0);
  });

  it("returns 0 for income just below the relief threshold", () => {
    expect(computeAPIT(149_999)).toBe(0);
  });

  it("correctly applies 6% to the first taxable bracket", () => {
    // Gross 200,000 → taxable = 50,000 → all in 6% bracket
    // Tax = 50,000 * 0.06 = 3,000
    expect(computeAPIT(200_000)).toBeCloseTo(3_000, 0);
  });

  it("correctly spills into 18% bracket", () => {
    // Gross 300,000 → taxable = 150,000
    // First 83,333 at 6%  = 5,000
    // Next  66,667 at 18% = 12,000
    // Total ≈ 17,000
    const tax = computeAPIT(300_000);
    expect(tax).toBeGreaterThan(15_000);
    expect(tax).toBeLessThan(20_000);
  });

  it("taxes a very high income at the top bracket", () => {
    // For income well above all brackets, marginal rate should be 36%
    const taxAt2M = computeAPIT(2_000_000);
    const taxAt2M1 = computeAPIT(2_000_100);
    // Marginal rate on the extra 100 should be ≈ 36
    const marginal = (taxAt2M1 - taxAt2M) / 100;
    expect(marginal).toBeCloseTo(0.36, 1);
  });

  it("returns a non-negative value for any positive income", () => {
    [50_000, 100_000, 200_000, 500_000, 1_000_000].forEach((income) => {
      expect(computeAPIT(income)).toBeGreaterThanOrEqual(0);
    });
  });

  it("rounds to 2 decimal places", () => {
    const result = computeAPIT(175_000);
    const str = result.toString();
    const decimals = str.includes(".") ? str.split(".")[1].length : 0;
    expect(decimals).toBeLessThanOrEqual(2);
  });

  it("is monotonically increasing — higher income means higher tax", () => {
    const incomes = [150_000, 200_000, 300_000, 500_000, 1_000_000];
    for (let i = 1; i < incomes.length; i++) {
      expect(computeAPIT(incomes[i])).toBeGreaterThan(computeAPIT(incomes[i - 1]));
    }
  });
});
