import type { SupabaseClient } from "@supabase/supabase-js";

// Advance Personal Income Tax (APIT) — Sri Lanka's monthly employer
// withholding tax on regular employment income (IRD Table 01), effective
// 1 April 2025 under the Inland Revenue (Amendment) Act No. 2 of 2025.
//
// Monthly personal relief: LKR 150,000 (LKR 1,800,000/year).
// Progressive bands on the balance above relief, annual brackets divided
// by 12 for the monthly table:
//   first  1,000,000/yr (≈ 83,333/mo)  → 6%
//   next     500,000/yr (≈ 41,667/mo)  → 18%
//   next     500,000/yr (≈ 41,667/mo)  → 24%
//   next     500,000/yr (≈ 41,667/mo)  → 30%
//   balance                             → 36%
//
// This is a simplification of the official table (which is published as
// pre-computed monthly bands, not a raw bracket walk) — close enough for
// payroll estimation, but an employer should reconcile against the IRD's
// published APIT Table 01 for actual remittance. Computed here on gross
// regular monthly employment income (basic + allowances + bonus +
// overtime), before the employee's own EPF contribution.
const MONTHLY_RELIEF = 150_000;
const BRACKETS = [
  { upTo: 1_000_000 / 12, rate: 0.06 },
  { upTo: 500_000 / 12, rate: 0.18 },
  { upTo: 500_000 / 12, rate: 0.24 },
  { upTo: 500_000 / 12, rate: 0.3 },
  { upTo: Infinity, rate: 0.36 },
];

export function computeAPIT(grossMonthlyIncome: number): number {
  const taxable = Math.max(0, grossMonthlyIncome - MONTHLY_RELIEF);
  let remaining = taxable;
  let tax = 0;
  for (const { upTo, rate } of BRACKETS) {
    if (remaining <= 0) break;
    const slice = Math.min(remaining, upTo);
    tax += slice * rate;
    remaining -= slice;
  }
  return Math.round(tax * 100) / 100;
}

// Two independent, additive-percentage adjustments to basic pay:
//   - qualificationPct: a bonus % looked up from education_salary_adjustments
//     by the employee's users.education_qualification text.
//   - disciplinaryPct: a penalty % summed across every *active*
//     disciplinary_records row currently in effect for the employee,
//     capped at 50% total so multiple issues can't wipe out pay entirely.
// Returns percentages, not amounts — multiply by `basic` at the call site
// (payroll routes already have `basic` in scope, and rounding should
// happen once, alongside the other payslip line items).
export async function getSalaryModifierPercentages(
  supabaseAdmin: SupabaseClient,
  userId: string,
  educationQualification: string | null,
  companyId: string
): Promise<{ qualificationPct: number; disciplinaryPct: number }> {
  let qualificationPct = 0;
  if (educationQualification) {
    const { data } = await supabaseAdmin
      .from("education_salary_adjustments")
      .select("adjustment_percentage")
      .eq("qualification", educationQualification)
      .eq("company_id", companyId)
      .maybeSingle();
    qualificationPct = Number(data?.adjustment_percentage) || 0;
  }

  const today = new Date().toISOString().slice(0, 10);
  const { data: issues } = await supabaseAdmin
    .from("disciplinary_records")
    .select("salary_impact_percentage")
    .eq("user_id", userId)
    .eq("status", "active")
    .lte("effective_from", today)
    .or(`effective_until.is.null,effective_until.gte.${today}`);
  const disciplinaryPct = Math.min(
    50,
    (issues || []).reduce((sum: number, r: { salary_impact_percentage: number }) => sum + (Number(r.salary_impact_percentage) || 0), 0)
  );

  return { qualificationPct, disciplinaryPct };
}
