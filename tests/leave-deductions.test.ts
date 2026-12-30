import { describe, it, expect } from "vitest";

const WORKING_DAYS_PER_MONTH = 26;

function computeDailyRate(baseSalary: number): number {
  return Math.round((baseSalary / WORKING_DAYS_PER_MONTH) * 100) / 100;
}

function computeHalfDayDeduction(
  baseSalary: number,
  halfDayCount: number,
  rule: { type: "percentage" | "fixed_amount"; value: number }
): number {
  if (halfDayCount <= 0) return 0;
  const dailyRate = computeDailyRate(baseSalary);
  if (rule.type === "percentage") {
    return Math.round((dailyRate * (rule.value / 100)) * halfDayCount * 100) / 100;
  }
  return Math.round(rule.value * halfDayCount * 100) / 100;
}

function computeLeaveDeduction(
  baseSalary: number,
  days: number,
  rule: { type: "percentage" | "fixed_amount"; value: number }
): number {
  if (days <= 0 || rule.value <= 0) return 0;
  const dailyRate = computeDailyRate(baseSalary);
  if (rule.type === "percentage") {
    return Math.round((dailyRate * (rule.value / 100)) * days * 100) / 100;
  }
  return Math.round(rule.value * days * 100) / 100;
}

describe("Salary Deductions & Cut-Off Calculations", () => {
  const baseSalary = 130000; // Daily rate = 130000 / 26 = 5000

  it("calculates daily wage rate accurately (Base Salary / 26)", () => {
    const dailyRate = computeDailyRate(baseSalary);
    expect(dailyRate).toBe(5000);
  });

  describe("Half Day Deductions", () => {
    it("calculates 50% daily rate deduction for 1 half day", () => {
      const deduction = computeHalfDayDeduction(baseSalary, 1, { type: "percentage", value: 50 });
      expect(deduction).toBe(2500);
    });

    it("calculates 50% daily rate deduction for 3 half days", () => {
      const deduction = computeHalfDayDeduction(baseSalary, 3, { type: "percentage", value: 50 });
      expect(deduction).toBe(7500);
    });

    it("calculates fixed amount deduction for half day", () => {
      const deduction = computeHalfDayDeduction(baseSalary, 2, { type: "fixed_amount", value: 2000 });
      expect(deduction).toBe(4000);
    });

    it("returns 0 deduction when half day count is 0", () => {
      const deduction = computeHalfDayDeduction(baseSalary, 0, { type: "percentage", value: 50 });
      expect(deduction).toBe(0);
    });
  });

  describe("Casual & Medical Leave Deductions", () => {
    it("calculates full 100% deduction for unpaid casual days", () => {
      const deduction = computeLeaveDeduction(baseSalary, 2, { type: "percentage", value: 100 });
      expect(deduction).toBe(10000); // 2 days * 5000
    });

    it("returns 0 deduction for medical leave with 0 fixed amount policy", () => {
      const deduction = computeLeaveDeduction(baseSalary, 3, { type: "fixed_amount", value: 0 });
      expect(deduction).toBe(0);
    });

    it("applies custom medical leave deduction when configured", () => {
      const deduction = computeLeaveDeduction(baseSalary, 2, { type: "fixed_amount", value: 1500 });
      expect(deduction).toBe(3000);
    });
  });

  describe("Long Leave & Full Day Absence Deductions", () => {
    it("calculates full daily rate cut for 7 days extended long leave", () => {
      const deduction = computeLeaveDeduction(baseSalary, 7, { type: "percentage", value: 100 });
      expect(deduction).toBe(35000); // 7 * 5000
    });

    it("calculates partial percentage rate for extended leave", () => {
      const deduction = computeLeaveDeduction(baseSalary, 4, { type: "percentage", value: 75 });
      expect(deduction).toBe(15000); // 4 * 5000 * 0.75
    });
  });

  describe("Combined Net Salary Impact", () => {
    it("deducts half day and casual cuts from net salary", () => {
      const halfDayCut = computeHalfDayDeduction(baseSalary, 2, { type: "percentage", value: 50 }); // 5000
      const casualCut = computeLeaveDeduction(baseSalary, 1, { type: "percentage", value: 100 }); // 5000
      const totalCut = halfDayCut + casualCut; // 10000

      const allowances = 10000;
      const epf = baseSalary * 0.08; // 10400
      const netSalary = baseSalary + allowances - epf - totalCut;

      expect(netSalary).toBe(119600);
    });
  });
});
