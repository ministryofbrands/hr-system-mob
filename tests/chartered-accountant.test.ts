import { describe, it, expect } from "vitest";

function calculateStraightLineDepreciation(cost: number, salvage: number, lifeYears: number) {
  if (lifeYears <= 0) return 0;
  return Math.max(0, (cost - salvage) / lifeYears);
}

function calculateNetBookValue(cost: number, accumulatedDep: number) {
  return Math.max(0, cost - accumulatedDep);
}

function calculateIrdVatAndSscl(grossRevenue: number, inputVat: number) {
  const outputVat = grossRevenue * 0.18; // 18% VAT
  const netVatPayable = Math.max(0, outputVat - inputVat);
  const ssclLevy = grossRevenue * 0.025; // 2.5% SSCL
  return { outputVat, netVatPayable, ssclLevy };
}

function validateTrialBalanceBalance(totalDebits: number, totalCredits: number) {
  return Math.abs(totalDebits - totalCredits) < 0.01;
}

describe("Chartered Accountant & Senior Audit Suite Mechanics", () => {
  it("calculates straight-line depreciation correctly (IAS 16)", () => {
    const cost = 1_000_000;
    const salvage = 100_000;
    const lifeYears = 5;

    const annualDep = calculateStraightLineDepreciation(cost, salvage, lifeYears);
    expect(annualDep).toBe(180_000);

    const nbvAfterYear1 = calculateNetBookValue(cost, annualDep);
    expect(nbvAfterYear1).toBe(820_000);
  });

  it("calculates Sri Lanka IRD VAT (18%) and SSCL (2.5%) levies", () => {
    const revenue = 10_000_000;
    const inputVatClaimed = 400_000;

    const tax = calculateIrdVatAndSscl(revenue, inputVatClaimed);
    expect(tax.outputVat).toBe(1_800_000);
    expect(tax.netVatPayable).toBe(1_400_000);
    expect(tax.ssclLevy).toBe(250_000);
  });

  it("validates trial balance debit and credit equality", () => {
    expect(validateTrialBalanceBalance(5_450_000, 5_450_000)).toBe(true);
    expect(validateTrialBalanceBalance(5_450_000, 5_400_000)).toBe(false);
  });
});
