import { describe, it, expect } from "vitest";
import { calculateSriLankanPayroll } from "@/lib/srilanka-payroll";

describe("Sri Lankan Probation Payroll & Statutory Engine", () => {
  it("calculates Day 1 EPF (12% + 8%) and ETF (3%) for probationers", () => {
    const result = calculateSriLankanPayroll({
      basic: 100000,
      allowances: 20000,
      employmentType: "probation",
      isEpfEtfEnabled: true,
    });

    expect(result.epfEmployee).toBe(8000); // 8% of 100,000
    expect(result.epfEmployer).toBe(12000); // 12% of 100,000
    expect(result.etfEmployer).toBe(3000); // 3% of 100,000
    expect(result.netSalary).toBe(112000); // (100k + 20k) - 8k
    expect(result.isProbationDay1Covered).toBe(true);
    expect(result.statutoryDeadline).toContain("10th of following month");
  });

  it("calculates Overtime pay at (Basic / 200) * 1.5", () => {
    const result = calculateSriLankanPayroll({
      basic: 100000,
      overtimeHours: 10,
      employmentType: "probation",
    });

    // Hourly rate = 100,000 / 200 = 500. OT rate = 500 * 1.5 = 750 / hr. 10 hrs = 7500.
    expect(result.overtimeAmount).toBe(7500);
    expect(result.grossSalary).toBe(107500);
  });

  it("calculates Unpaid Leave (NOPAY) deduction at Basic / 30 per day", () => {
    const result = calculateSriLankanPayroll({
      basic: 120000,
      unpaidDays: 2,
      employmentType: "probation",
    });

    // 120,000 / 30 = 4,000 / day. 2 days = 8,000.
    expect(result.unpaidDeduction).toBe(8000);
    expect(result.epfEmployee).toBe(9600); // 8% of 120,000
    expect(result.netSalary).toBe(102400); // (120,000 - 9,600 - 8,000)
  });
});
