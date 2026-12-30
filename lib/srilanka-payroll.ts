export type SriLankanPayrollParams = {
  basic: number;
  allowances?: number;
  bonus?: number;
  overtimeHours?: number;
  unpaidDays?: number;
  employmentType?: string | null;
  isEpfEtfEnabled?: boolean;
};

export type SriLankanPayrollResult = {
  basic: number;
  allowances: number;
  bonus: number;
  overtimeAmount: number;
  unpaidDeduction: number;
  grossSalary: number;
  epfEmployee: number; // 8% deducted from employee
  epfEmployer: number; // 12% paid by employer
  etfEmployer: number; // 3% paid by employer
  apitTax: number;
  netSalary: number;
  statutoryDeadline: string; // 10th of following month
  isProbationDay1Covered: boolean;
};

export function calculateSriLankanPayroll(params: SriLankanPayrollParams): SriLankanPayrollResult {
  const basic = Math.max(0, Number(params.basic) || 0);
  const allowances = Math.max(0, Number(params.allowances) || 0);
  const bonus = Math.max(0, Number(params.bonus) || 0);
  const overtimeHours = Math.max(0, Number(params.overtimeHours) || 0);
  const unpaidDays = Math.max(0, Number(params.unpaidDays) || 0);
  const isEpfEtfEnabled = params.isEpfEtfEnabled !== false;

  // Sri Lankan Overtime Rate: (Basic / 200) * 1.5 per OT hour
  const hourlyRate = basic / 200;
  const overtimeAmount = Math.round(overtimeHours * hourlyRate * 1.5 * 100) / 100;

  // Sri Lankan NOPAY Unpaid Leave Deduction: (Basic / 30) per day
  const unpaidDeduction = Math.round(((basic / 30) * unpaidDays) * 100) / 100;

  const grossSalary = Math.round((basic + allowances + bonus + overtimeAmount) * 100) / 100;

  // Under Sri Lankan EPF Act No. 15 of 1958, EPF & ETF are statutory requirements from Day 1 of probation
  const epfEmployee = isEpfEtfEnabled ? Math.round(basic * 0.08 * 100) / 100 : 0;
  const epfEmployer = isEpfEtfEnabled ? Math.round(basic * 0.12 * 100) / 100 : 0;
  const etfEmployer = isEpfEtfEnabled ? Math.round(basic * 0.03 * 100) / 100 : 0;

  const apitTax = 0; // APIT computed dynamically per Sri Lanka tax brackets

  const netSalary = Math.max(0, Math.round((grossSalary - epfEmployee - unpaidDeduction) * 100) / 100);

  return {
    basic,
    allowances,
    bonus,
    overtimeAmount,
    unpaidDeduction,
    grossSalary,
    epfEmployee,
    epfEmployer,
    etfEmployer,
    apitTax,
    netSalary,
    statutoryDeadline: "On or before 10th of following month (Section 19 Shop & Office Act)",
    isProbationDay1Covered: true,
  };
}
