import { describe, it, expect } from "vitest";
import {
  calculateSalaryByEducation,
  generateSalarySuggestion,
  getDepartmentMultiplier,
  getEducationInfo,
  getEducationSalaryMap,
  DEFAULT_EDUCATION_SALARY_MAP,
  DEPARTMENT_MULTIPLIERS,
  type EducationLevel,
} from "@/lib/salary-calculation";

describe("calculateSalaryByEducation", () => {
  it("returns a positive salary for all valid education levels", () => {
    const levels: EducationLevel[] = [
      "High School", "Diploma", "Bachelor", "Master", "PhD", "Professional Certificate",
    ];
    levels.forEach((level) => {
      const result = calculateSalaryByEducation(level);
      expect(result.totalCalculatedSalary).toBeGreaterThan(0);
    });
  });

  it("higher education levels produce higher base salaries", () => {
    const hs = calculateSalaryByEducation("High School");
    const bachelor = calculateSalaryByEducation("Bachelor");
    const phd = calculateSalaryByEducation("PhD");
    expect(bachelor.baseSalary).toBeGreaterThan(hs.baseSalary);
    expect(phd.baseSalary).toBeGreaterThan(bachelor.baseSalary);
  });

  it("education bonus is 25% of base salary", () => {
    const result = calculateSalaryByEducation("Bachelor");
    expect(result.educationBonus).toBeCloseTo(result.baseSalary * 0.25, 0);
  });

  it("experience years increase total salary", () => {
    const noExp = calculateSalaryByEducation("Bachelor", 0);
    const fiveYears = calculateSalaryByEducation("Bachelor", 5);
    const tenYears = calculateSalaryByEducation("Bachelor", 10);
    expect(fiveYears.totalCalculatedSalary).toBeGreaterThan(noExp.totalCalculatedSalary);
    expect(tenYears.totalCalculatedSalary).toBeGreaterThan(fiveYears.totalCalculatedSalary);
  });

  it("caps experience benefit at 15 years", () => {
    const fifteenYears = calculateSalaryByEducation("Bachelor", 15);
    const twentyYears = calculateSalaryByEducation("Bachelor", 20);
    expect(fifteenYears.totalCalculatedSalary).toBe(twentyYears.totalCalculatedSalary);
  });

  it("applies department multiplier correctly", () => {
    const base = calculateSalaryByEducation("Bachelor", 0, 1.0);
    const engineering = calculateSalaryByEducation("Bachelor", 0, 1.15);
    expect(engineering.totalCalculatedSalary).toBeGreaterThan(base.totalCalculatedSalary);
  });

  it("throws for an invalid education level", () => {
    expect(() => calculateSalaryByEducation("Kindergarten" as EducationLevel)).toThrow();
  });

  it("returns an integer total (floored)", () => {
    const result = calculateSalaryByEducation("Master", 7, 1.12);
    expect(result.totalCalculatedSalary).toBe(Math.floor(result.totalCalculatedSalary));
  });
});

describe("getDepartmentMultiplier", () => {
  it("returns the correct multiplier for known departments", () => {
    expect(getDepartmentMultiplier("Engineering")).toBe(1.15);
    expect(getDepartmentMultiplier("Finance")).toBe(1.12);
    expect(getDepartmentMultiplier("General")).toBe(1.0);
  });

  it("returns 1.0 for unknown departments", () => {
    expect(getDepartmentMultiplier("Underwater Basket Weaving")).toBe(1.0);
    expect(getDepartmentMultiplier("")).toBe(1.0);
  });

  it("Engineering is the highest paying department", () => {
    const multipliers = Object.values(DEPARTMENT_MULTIPLIERS);
    const maxMultiplier = Math.max(...multipliers);
    expect(getDepartmentMultiplier("Engineering")).toBe(maxMultiplier);
  });
});

describe("getEducationInfo", () => {
  it("returns full education metadata for valid levels", () => {
    const info = getEducationInfo("PhD");
    expect(info.educationLevel).toBe("PhD");
    expect(info.baseSalary).toBeGreaterThan(0);
    expect(info.salaryMultiplier).toBeGreaterThan(1);
    expect(info.description).toBeTruthy();
  });

  it("throws for invalid level", () => {
    expect(() => getEducationInfo("Preschool" as EducationLevel)).toThrow();
  });
});

describe("getEducationSalaryMap", () => {
  it("returns all 6 education levels", () => {
    const map = getEducationSalaryMap();
    expect(map).toHaveLength(6);
  });

  it("each level has positive baseSalary and salaryMultiplier", () => {
    getEducationSalaryMap().forEach((entry) => {
      expect(entry.baseSalary).toBeGreaterThan(0);
      expect(entry.salaryMultiplier).toBeGreaterThan(0);
    });
  });
});

describe("generateSalarySuggestion", () => {
  it("returns suggestedSalary greater than zero", () => {
    const result = generateSalarySuggestion("Bachelor", "Engineering", 3);
    expect(result.suggestedSalary).toBeGreaterThan(0);
  });

  it("breakdown components sum to the suggested salary", () => {
    const result = generateSalarySuggestion("Master", "Finance", 5);
    const { baseSalary, educationBonus, experienceBonus, departmentAdjustment } = result.breakdown;
    const sum = baseSalary + educationBonus + experienceBonus + departmentAdjustment;
    expect(result.suggestedSalary).toBe(Math.floor(sum));
  });

  it("includes notes string with key info", () => {
    const result = generateSalarySuggestion("Diploma", "HR", 2);
    expect(result.notes).toContain("Diploma");
    expect(result.notes).toContain("2");
    expect(result.notes).toContain("HR");
  });

  it("defaults to General department and 0 experience", () => {
    const result = generateSalarySuggestion("High School");
    expect(result.department).toBe("General");
    expect(result.experienceYears).toBe(0);
  });
});
