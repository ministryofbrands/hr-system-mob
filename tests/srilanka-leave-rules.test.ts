import { describe, it, expect } from "vitest";
import {
  getSriLankanLeaveEntitlement,
  validateSriLankanLeaveRequest,
  normalizeEmploymentType,
  calculateMonthsWorked,
} from "@/lib/srilanka-leave";

describe("Sri Lankan Statutory Leave Engine (Shop & Office Act)", () => {
  it("normalizes employment types correctly", () => {
    expect(normalizeEmploymentType("intern")).toBe("intern");
    expect(normalizeEmploymentType("Software Intern")).toBe("intern");
    expect(normalizeEmploymentType("Trainee Developer")).toBe("intern");

    expect(normalizeEmploymentType("probation")).toBe("probation");
    expect(normalizeEmploymentType("Probationary Staff")).toBe("probation");
    expect(normalizeEmploymentType("Contract Trial")).toBe("probation");

    expect(normalizeEmploymentType("permanent")).toBe("permanent");
    expect(normalizeEmploymentType("Full Time Permanent")).toBe("permanent");
  });

  it("calculates permanent employee entitlements (14 Annual, 7 Casual, 7 Medical)", () => {
    const entitlement = getSriLankanLeaveEntitlement("permanent");
    expect(entitlement.allowAnnualLeave).toBe(true);
    expect(entitlement.annualLimit).toBe(14);
    expect(entitlement.casualLimit).toBe(7);
    expect(entitlement.medicalLimit).toBe(7);
  });

  it("restricts Annual Leave for probationary employees and accrues Casual/Medical at 0.5 days/month", () => {
    // Probationer with 4 months of service
    const fourMonthsAgo = new Date();
    fourMonthsAgo.setMonth(fourMonthsAgo.getMonth() - 4);

    const entitlement = getSriLankanLeaveEntitlement("probation", fourMonthsAgo);
    expect(entitlement.allowAnnualLeave).toBe(false);
    expect(entitlement.annualLimit).toBe(0);
    expect(entitlement.casualLimit).toBe(2); // 4 * 0.5 = 2 days
    expect(entitlement.medicalLimit).toBe(2);
  });

  it("restricts Annual Leave for interns and accrues Casual/Sick leave at 1 day/month", () => {
    // Intern with 3 months of service
    const threeMonthsAgo = new Date();
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

    const entitlement = getSriLankanLeaveEntitlement("intern", threeMonthsAgo);
    expect(entitlement.allowAnnualLeave).toBe(false);
    expect(entitlement.annualLimit).toBe(0);
    expect(entitlement.casualLimit).toBe(3); // 3 * 1 = 3 days
    expect(entitlement.medicalLimit).toBe(3);
  });

  it("validates Annual Leave request on probation by converting days to unpaid_days", () => {
    const validation = validateSriLankanLeaveRequest({
      leaveType: "Annual",
      daysRequested: 3,
      employmentType: "probation",
      joiningDate: new Date(),
      currentBalance: 14,
    });

    expect(validation.paidDays).toBe(0);
    expect(validation.unpaidDays).toBe(3);
    expect(validation.warning).toContain("Annual Leave");
  });

  it("validates Casual Leave request exceeding probation accrual by converting overage to unpaid_days", () => {
    const twoMonthsAgo = new Date();
    twoMonthsAgo.setMonth(twoMonthsAgo.getMonth() - 2);

    const validation = validateSriLankanLeaveRequest({
      leaveType: "Casual",
      daysRequested: 3,
      employmentType: "probation",
      joiningDate: twoMonthsAgo,
      currentBalance: 7,
    });

    // 2 months worked = 1 day casual accrued.
    expect(validation.paidDays).toBe(1);
    expect(validation.unpaidDays).toBe(2);
    expect(validation.warning).toContain("Unpaid Leave");
  });

  it("allows valid Casual Leave for permanent employee within balance", () => {
    const validation = validateSriLankanLeaveRequest({
      leaveType: "Casual",
      daysRequested: 2,
      employmentType: "permanent",
      currentBalance: 7,
    });

    expect(validation.paidDays).toBe(2);
    expect(validation.unpaidDays).toBe(0);
    expect(validation.warning).toBeUndefined();
  });
});
