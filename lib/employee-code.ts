import { supabaseAdmin } from "./supabase";

/**
 * Returns a short prefix based on the company's name.
 * e.g. "Moon Vine" -> "MV", "Alpha Solutions" -> "AS", "Acme" -> "ACM"
 */
export async function getCompanyPrefix(companyId: string): Promise<string> {
  if (!companyId) return "EMP";
  try {
    const { data: comp } = await supabaseAdmin
      .from("companies")
      .select("name")
      .eq("id", companyId)
      .maybeSingle();

    if (!comp?.name) return "EMP";
    const words = comp.name.trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return words.map((w: string) => w[0]).join("").toUpperCase();
    }
    return comp.name.slice(0, 3).toUpperCase();
  } catch {
    return "EMP";
  }
}

/**
 * Extracts pure numeric biometric enrollment ID from employee code.
 * e.g. "MV-1001" -> "1001", "MOB-EMP-1002" -> "1002", "1005" -> "1005"
 */
export function extractBiometricId(employeeCode?: string | null): string {
  if (!employeeCode) return "1001";
  const match = employeeCode.match(/\d+/);
  return match ? match[0] : employeeCode.trim();
}

/**
 * Computes next available sequential employee code and biometric ID for a company.
 */
export async function getNextEmployeeCodeDetails(companyId: string, customPrefix?: string): Promise<{
  employeeCode: string;
  biometricId: string;
  prefix: string;
  nextNum: number;
}> {
  const prefix = customPrefix || (await getCompanyPrefix(companyId));
  const { data: users } = await supabaseAdmin
    .from("users")
    .select("employee_code")
    .eq("company_id", companyId)
    .not("employee_code", "is", null);

  let maxNum = 1000;
  if (users && users.length > 0) {
    for (const u of users) {
      if (u.employee_code) {
        const match = u.employee_code.match(/\d+/);
        if (match) {
          const num = parseInt(match[0], 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      }
    }
  }

  const nextNum = maxNum + 1;
  const biometricId = String(nextNum);
  const employeeCode = `${prefix}-${biometricId}`;

  return { employeeCode, biometricId, prefix, nextNum };
}

/**
 * Auto-generates a unique Employee Code for a company if not provided.
 * Format: [CompanyPrefix]-[1001], e.g. MV-1001, MV-1002.
 */
export async function generateUniqueEmployeeCode(companyId: string, prefix?: string): Promise<string> {
  const details = await getNextEmployeeCodeDetails(companyId, prefix);
  return details.employeeCode;
}
