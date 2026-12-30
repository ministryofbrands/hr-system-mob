export type EmploymentType = "permanent" | "probation" | "intern" | "full_time" | "part_time" | "contract" | string;

export type SriLankanLeaveEntitlement = {
  employmentType: string;
  normalizedType: "permanent" | "probation" | "intern";
  monthsWorked: number;
  annualLimit: number;
  casualLimit: number;
  medicalLimit: number;
  notice: string;
  allowAnnualLeave: boolean;
};

export function normalizeEmploymentType(rawType?: string | null): "permanent" | "probation" | "intern" {
  const t = (rawType || "").toLowerCase().trim();
  if (t.includes("intern") || t.includes("trainee") || t.includes("apprentice")) {
    return "intern";
  }
  if (t.includes("probation") || t.includes("probationary") || t.includes("trial")) {
    return "probation";
  }
  return "permanent";
}

export function calculateMonthsWorked(joiningDateStr?: string | Date | null): number {
  if (!joiningDateStr) return 6; // Default to 6 months if date missing
  const joining = new Date(joiningDateStr);
  if (isNaN(joining.getTime())) return 6;

  const now = new Date();
  let months = (now.getFullYear() - joining.getFullYear()) * 12 + (now.getMonth() - joining.getMonth());
  if (now.getDate() < joining.getDate()) {
    months -= 1;
  }
  return Math.max(0, months);
}

export function getSriLankanLeaveEntitlement(
  employmentType?: string | null,
  joiningDate?: string | Date | null
): SriLankanLeaveEntitlement {
  const normalized = normalizeEmploymentType(employmentType);
  const monthsWorked = calculateMonthsWorked(joiningDate);

  if (normalized === "intern") {
    const monthAccrual = Math.min(6, monthsWorked * 1);
    return {
      employmentType: employmentType || "intern",
      normalizedType: "intern",
      monthsWorked,
      annualLimit: 0,
      casualLimit: monthAccrual,
      medicalLimit: monthAccrual,
      notice: "Sri Lankan Internship Leave Rule: 1 day casual/sick leave accrued per completed month worked. Annual leave is not applicable.",
      allowAnnualLeave: false,
    };
  }

  if (normalized === "probation") {
    // 0.5 days accrued per completed month worked
    const halfDayAccrual = Math.min(7, Math.floor(monthsWorked * 0.5 * 2) / 2);
    return {
      employmentType: employmentType || "probation",
      normalizedType: "probation",
      monthsWorked,
      annualLimit: 0,
      casualLimit: halfDayAccrual,
      medicalLimit: halfDayAccrual,
      notice: "Sri Lankan Shop & Office Act: Employees on probation (1st year) are not entitled to Annual Leave. Casual/Medical leave accrues at 0.5 days per month worked.",
      allowAnnualLeave: false,
    };
  }

  // Permanent
  return {
    employmentType: employmentType || "permanent",
    normalizedType: "permanent",
    monthsWorked,
    annualLimit: 14,
    casualLimit: 7,
    medicalLimit: 7,
    notice: "Sri Lankan Statutory Entitlement Active: 14 days Annual Leave, 7 days Casual Leave, 7 days Medical Leave per annum.",
    allowAnnualLeave: true,
  };
}

export function validateSriLankanLeaveRequest(params: {
  leaveType: "Annual" | "Casual" | "Medical" | string;
  daysRequested: number;
  employmentType?: string | null;
  joiningDate?: string | Date | null;
  currentBalance: number;
}): {
  allowed: boolean;
  unpaidDays: number;
  paidDays: number;
  warning?: string;
  infoNotice?: string;
} {
  const entitlement = getSriLankanLeaveEntitlement(params.employmentType, params.joiningDate);
  const type = (params.leaveType || "").trim();

  // Rule 1: Annual leave on probation or internship
  if (type.toLowerCase() === "annual" && !entitlement.allowAnnualLeave) {
    return {
      allowed: true,
      paidDays: 0,
      unpaidDays: params.daysRequested,
      warning: `Under Sri Lankan Shop & Office Act, employees on ${entitlement.normalizedType} status cannot take Annual Leave. All ${params.daysRequested} requested day(s) will be processed as Unpaid Leave.`,
      infoNotice: entitlement.notice,
    };
  }

  // Rule 2: Accrual limits for Casual & Medical during probation/internship
  let maxAccruedAllowed = params.currentBalance;
  if (entitlement.normalizedType !== "permanent") {
    const limitForType = type.toLowerCase() === "casual" ? entitlement.casualLimit : entitlement.medicalLimit;
    maxAccruedAllowed = Math.min(params.currentBalance, limitForType);
  }

  const paidDays = Math.max(0, Math.min(params.daysRequested, maxAccruedAllowed));
  const unpaidDays = Math.max(0, params.daysRequested - paidDays);

  let warning: string | undefined = undefined;
  if (unpaidDays > 0) {
    if (entitlement.normalizedType !== "permanent") {
      warning = `Sri Lankan ${entitlement.normalizedType} rules cap paid ${type} leave at ${maxAccruedAllowed} day(s) for ${entitlement.monthsWorked} month(s) of service. ${unpaidDays} day(s) will be processed as Unpaid Leave.`;
    } else {
      warning = `${unpaidDays} day(s) exceed your available ${type.toLowerCase()} leave balance and will be processed as Unpaid Leave.`;
    }
  }

  return {
    allowed: true,
    paidDays,
    unpaidDays,
    warning,
    infoNotice: entitlement.notice,
  };
}
