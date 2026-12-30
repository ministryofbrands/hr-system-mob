import { describe, it, expect } from "vitest";

function validatePersonalFileUpdate(input: {
  employeeCode?: string;
  dob?: string;
  gender?: string;
  nicNumber?: string;
  passportNumber?: string;
  emergencyContactPhone?: string;
}) {
  if (input.employeeCode && !/^[A-Z0-9-]+$/i.test(input.employeeCode.trim())) {
    return { valid: false, error: "Employee Code must contain valid characters (letters, numbers, hyphens)" };
  }
  if (input.dob && isNaN(Date.parse(input.dob))) {
    return { valid: false, error: "Invalid Date of Birth" };
  }
  return { valid: true, error: null };
}

function generateMockEmployeeCode(companyPrefix: string, lastNum: number): string {
  const nextNum = lastNum + 1;
  return `${companyPrefix}-EMP-${nextNum}`;
}

describe("Employee Personal File & Code Generator", () => {
  it("auto-generates unique sequential employee code", () => {
    const code1 = generateMockEmployeeCode("MOB", 1000);
    expect(code1).toBe("MOB-EMP-1001");

    const code2 = generateMockEmployeeCode("MOB", 1001);
    expect(code2).toBe("MOB-EMP-1002");
  });

  it("validates employee code format", () => {
    expect(validatePersonalFileUpdate({ employeeCode: "MOB-EMP-1005" }).valid).toBe(true);
    expect(validatePersonalFileUpdate({ employeeCode: "EMP-2026-99" }).valid).toBe(true);
  });

  it("validates date of birth format", () => {
    expect(validatePersonalFileUpdate({ dob: "1995-08-15" }).valid).toBe(true);
    expect(validatePersonalFileUpdate({ dob: "invalid-date" }).valid).toBe(false);
  });
});
