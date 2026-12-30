/**
 * Salary Calculation System Based on Education Qualification
 * 
 * This module provides automatic salary calculation based on employee education level.
 * HR Directors can override individual salaries as needed.
 */

export type EducationLevel = 
  | "High School" 
  | "Diploma" 
  | "Bachelor" 
  | "Master" 
  | "PhD" 
  | "Professional Certificate";

export interface EducationSalaryMap {
  educationLevel: EducationLevel;
  salaryMultiplier: number;
  baseSalary: number;
  description: string;
}

// Default salary mappings for Sri Lankan context
export const DEFAULT_EDUCATION_SALARY_MAP: Record<EducationLevel, EducationSalaryMap> = {
  "High School": {
    educationLevel: "High School",
    salaryMultiplier: 1.0,
    baseSalary: 35000,
    description: "High School Education - Entry level",
  },
  "Diploma": {
    educationLevel: "Diploma",
    salaryMultiplier: 1.2,
    baseSalary: 42000,
    description: "Diploma/Certificate - Specialized training",
  },
  "Bachelor": {
    educationLevel: "Bachelor",
    salaryMultiplier: 1.5,
    baseSalary: 52500,
    description: "Bachelor Degree - College/University",
  },
  "Master": {
    educationLevel: "Master",
    salaryMultiplier: 1.8,
    baseSalary: 63000,
    description: "Master Degree - Advanced qualification",
  },
  "PhD": {
    educationLevel: "PhD",
    salaryMultiplier: 2.0,
    baseSalary: 70000,
    description: "PhD/Doctorate - Highest qualification",
  },
  "Professional Certificate": {
    educationLevel: "Professional Certificate",
    salaryMultiplier: 1.3,
    baseSalary: 45500,
    description: "Professional Cert (CPA, CCNA, etc)",
  },
};

export interface SalaryCalculation {
  baseSalary: number;
  educationBonus: number;
  totalCalculatedSalary: number;
  educationLevel: EducationLevel;
  multiplier: number;
}

/**
 * Calculate salary based on education qualification
 * Returns automatic salary suggestion for HR review
 */
export function calculateSalaryByEducation(
  educationLevel: EducationLevel,
  experienceYears: number = 0,
  departmentMultiplier: number = 1.0
): SalaryCalculation {
  const educationMap = DEFAULT_EDUCATION_SALARY_MAP[educationLevel];
  
  if (!educationMap) {
    throw new Error(`Invalid education level: ${educationLevel}`);
  }

  // Base salary from education level
  const baseSalary = educationMap.baseSalary;
  
  // Education-based bonus (25% of base)
  const educationBonus = baseSalary * 0.25;
  
  // Experience bonus (1.5% per year, max 15 years)
  const experienceBonus = baseSalary * Math.min(experienceYears, 15) * 0.015;
  
  // Department adjustment
  const totalCalculatedSalary = Math.floor(
    (baseSalary + educationBonus + experienceBonus) * departmentMultiplier
  );

  return {
    baseSalary,
    educationBonus,
    totalCalculatedSalary,
    educationLevel,
    multiplier: educationMap.salaryMultiplier,
  };
}

/**
 * Get all available education levels with their salary info
 */
export function getEducationSalaryMap(): EducationSalaryMap[] {
  return Object.values(DEFAULT_EDUCATION_SALARY_MAP);
}

/**
 * Get education level by name
 */
export function getEducationInfo(level: EducationLevel): EducationSalaryMap {
  const info = DEFAULT_EDUCATION_SALARY_MAP[level];
  if (!info) {
    throw new Error(`Education level not found: ${level}`);
  }
  return info;
}

/**
 * Calculate salary adjustment for department
 * Some departments may have different salary scales
 */
export const DEPARTMENT_MULTIPLIERS: Record<string, number> = {
  "Engineering": 1.15,
  "Finance": 1.12,
  "Sales": 1.10,
  "HR": 1.05,
  "Marketing": 1.08,
  "Operations": 1.06,
  "General": 1.0,
};

/**
 * Get department multiplier for salary adjustment
 */
export function getDepartmentMultiplier(department: string): number {
  return DEPARTMENT_MULTIPLIERS[department] || 1.0;
}

/**
 * Comprehensive salary suggestion with breakdown
 */
export interface SalarySuggestion {
  suggestedSalary: number;
  breakdown: {
    baseSalary: number;
    educationBonus: number;
    experienceBonus: number;
    departmentAdjustment: number;
  };
  educationLevel: EducationLevel;
  department: string;
  experienceYears: number;
  notes: string;
}

/**
 * Generate complete salary suggestion for HR review
 */
export function generateSalarySuggestion(
  educationLevel: EducationLevel,
  department: string = "General",
  experienceYears: number = 0
): SalarySuggestion {
  const educationMap = DEFAULT_EDUCATION_SALARY_MAP[educationLevel];
  const deptMultiplier = getDepartmentMultiplier(department);
  
  const baseSalary = educationMap.baseSalary;
  const educationBonus = baseSalary * 0.25;
  const experienceBonus = baseSalary * Math.min(experienceYears, 15) * 0.015;
  const departmentAdjustment = (baseSalary + educationBonus + experienceBonus) * (deptMultiplier - 1);
  
  const suggestedSalary = Math.floor(
    baseSalary + educationBonus + experienceBonus + departmentAdjustment
  );

  return {
    suggestedSalary,
    breakdown: {
      baseSalary,
      educationBonus,
      experienceBonus,
      departmentAdjustment,
    },
    educationLevel,
    department,
    experienceYears,
    notes: `Automatic calculation: ${educationLevel} + ${experienceYears}yrs experience in ${department}. HR can override.`,
  };
}
