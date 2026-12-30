import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { generateUniqueEmployeeCode } from "@/lib/employee-code";

// GET /api/employees/[id]/personal-file
export async function GET(req: NextRequest, context: { params: { id: string } | Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const resolvedParams = await context.params;
  const isSelf = session.sub === resolvedParams.id;
  const isHrOrAdmin = ["hr_admin", "hr_director", "super_admin", "system_admin", "accountant"].includes(session.role);

  if (!isSelf && !isHrOrAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Fetch employee record
  const { data: employee, error } = await supabaseAdmin
    .from("users")
    .select(`
      id, employee_code, name, email, phone, passport_number, nic_number,
      role, department, title, account_status, start_date, employment_type, base_salary,
      dob, gender, marital_status, blood_group, permanent_address, emergency_contact_person, emergency_contact_phone,
      bank_name, bank_account_no, bank_branch, epf_number, etf_number, tin_number,
      manager_id, manager:users!manager_id(id, name)
    `)
    .eq("id", resolvedParams.id)
    .single();

  if (error || !employee) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  // Auto-generate employee_code if missing
  if (!employee.employee_code && session.companyId) {
    const newCode = await generateUniqueEmployeeCode(session.companyId);
    await supabaseAdmin.from("users").update({ employee_code: newCode }).eq("id", employee.id);
    employee.employee_code = newCode;
  }

  // Fetch documents vault for this employee
  const { data: documents } = await supabaseAdmin
    .from("employee_documents")
    .select("*")
    .eq("user_id", resolvedParams.id)
    .order("created_at", { ascending: false });

  return NextResponse.json({
    personalFile: employee,
    documents: documents || [],
  });
}

// PUT /api/employees/[id]/personal-file
export async function PUT(req: NextRequest, context: { params: { id: string } | Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const resolvedParams = await context.params;
  const isHrOrAdmin = ["hr_admin", "hr_director", "super_admin", "system_admin"].includes(session.role);

  if (!isHrOrAdmin) {
    return NextResponse.json({ error: "Forbidden: Only HR or Administrators can add or edit personal details" }, { status: 403 });
  }

  const body = await req.json();
  const {
    employeeCode,
    dob,
    gender,
    maritalStatus,
    bloodGroup,
    permanentAddress,
    emergencyContactPerson,
    emergencyContactPhone,
    bankName,
    bankAccountNo,
    bankBranch,
    epfNumber,
    etfNumber,
    tinNumber,
    passportNumber,
    nicNumber,
    phone,
  } = body;

  const updateData: Record<string, any> = {
    dob: dob || null,
    gender: gender || null,
    marital_status: maritalStatus || "single",
    blood_group: bloodGroup || null,
    permanent_address: permanentAddress ? String(permanentAddress).trim() : null,
    emergency_contact_person: emergencyContactPerson ? String(emergencyContactPerson).trim() : null,
    emergency_contact_phone: emergencyContactPhone ? String(emergencyContactPhone).trim() : null,
    bank_name: bankName ? String(bankName).trim() : null,
    bank_account_no: bankAccountNo ? String(bankAccountNo).trim() : null,
    bank_branch: bankBranch ? String(bankBranch).trim() : null,
    epf_number: epfNumber ? String(epfNumber).trim() : null,
    etf_number: etfNumber ? String(etfNumber).trim() : null,
    tin_number: tinNumber ? String(tinNumber).trim() : null,
    passport_number: passportNumber ? String(passportNumber).trim() : null,
    nic_number: nicNumber ? String(nicNumber).trim() : null,
    phone: phone ? String(phone).trim() : null,
  };

  // Only HR/Admin can update employee_code
  if (isHrOrAdmin && employeeCode) {
    updateData.employee_code = String(employeeCode).trim();
  }

  // Strip undefined values
  Object.keys(updateData).forEach((key) => updateData[key] === undefined && delete updateData[key]);

  const { data: updated, error } = await supabaseAdmin
    .from("users")
    .update(updateData)
    .eq("id", resolvedParams.id)
    .select(`
      id, employee_code, name, email, phone, passport_number, nic_number,
      role, department, title, account_status, start_date, employment_type, base_salary,
      dob, gender, marital_status, blood_group, permanent_address, emergency_contact_person, emergency_contact_phone,
      bank_name, bank_account_no, bank_branch, epf_number, etf_number, tin_number
    `)
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message || "Could not update personal file" }, { status: 500 });
  }

  return NextResponse.json({ personalFile: updated });
}
