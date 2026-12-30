/**
 * Seeds Supabase with an admin, an HR manager, and an employee so you have
 * real accounts to log in with immediately.
 *
 * Run the SQL migrations in supabase/migrations/*.sql (in the Supabase SQL
 * Editor) BEFORE running this — it assumes the schema already exists.
 *
 * Run with: npm run seed
 */
import { config } from "dotenv"; config({ path: ".env.local" });
import bcrypt from "bcryptjs";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

async function main() {
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    throw new Error("Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local before seeding.");
  }
  const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

  console.log("Connected. Wiping existing seed data...");
  // Deleting users cascades to leave_requests, attendance, payslips, goals,
  // notifications, documents, and offboarding via ON DELETE CASCADE.
  await db.from("users").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  await db.from("audit_log").delete().neq("id", "00000000-0000-0000-0000-000000000000");

  const passwordHash = await bcrypt.hash("Passw0rd!", 10);

  const { data: admin, error: adminErr } = await db
    .from("users")
    .insert({
      name: "Nadeesha Perera",
      email: "admin@nexahr.lk",
      password_hash: passwordHash,
      role: "super_admin",
      department: "Executive",
      title: "System Administrator",
      avatar_color: "#7c3aed",
      account_status: "active",
    })
    .select()
    .single();
  if (adminErr || !admin) throw adminErr;

  const { data: director, error: directorErr } = await db
    .from("users")
    .insert({
      name: "Ruwani Fernando",
      email: "director@nexahr.lk",
      password_hash: passwordHash,
      role: "hr_director",
      department: "Human Resources",
      title: "HR Director",
      avatar_color: "#db2777",
      account_status: "active",
    })
    .select()
    .single();
  if (directorErr || !director) throw directorErr;

  const { data: hr, error: hrErr } = await db
    .from("users")
    .insert({
      name: "Kasun Silva",
      email: "hr@nexahr.lk",
      password_hash: passwordHash,
      role: "hr_admin",
      department: "Human Resources",
      title: "HR Manager",
      avatar_color: "#0ea5e9",
      account_status: "active",
    })
    .select()
    .single();
  if (hrErr || !hr) throw hrErr;

  const { data: employee, error: empErr } = await db
    .from("users")
    .insert({
      name: "Mohammed Munshif",
      email: "employee@nexahr.lk",
      password_hash: passwordHash,
      role: "employee",
      department: "Engineering",
      title: "Senior Engineer",
      phone: "+94 71 234 5678",
      avatar_color: "#f97316",
      manager_id: hr.id,
      account_status: "active",
    })
    .select()
    .single();
  if (empErr || !employee) throw empErr;

  await db.from("leave_requests").insert({
    user_id: employee.id,
    type: "Annual",
    from_date: "2026-07-22",
    to_date: "2026-07-23",
    days: 2,
    reason: "Family function",
    status: "Pending",
  });

  await db.from("notifications").insert([
    {
      user_id: employee.id,
      title: "Payroll processed",
      body: "Your July net pay of LKR 187,500 has been deposited.",
      read: false,
    },
    {
      user_id: employee.id,
      title: "Training due",
      body: "Complete Data protection essentials by 31 Jul.",
      read: true,
    },
  ]);

  await db.from("payslips").insert([
    { user_id: employee.id, month: "July", year: 2026, basic: 165000, allowances: 32500, epf: 16500, etf: 4125, apit: 9500, net: 187500, status: "Paid" },
    { user_id: employee.id, month: "June", year: 2026, basic: 165000, allowances: 30000, epf: 16500, etf: 4125, apit: 9200, net: 184425, status: "Paid" },
    { user_id: employee.id, month: "May", year: 2026, basic: 160000, allowances: 30000, epf: 16000, etf: 4000, apit: 8900, net: 179100, status: "Paid" },
  ]);

  await db.from("goals").insert([
    { user_id: employee.id, title: "Ship NexaHR payroll module", progress: 80, done: false },
    { user_id: employee.id, title: "Complete leadership fundamentals training", progress: 25, done: false },
    { user_id: employee.id, title: "Q2 performance self-review", progress: 100, done: true },
  ]);

  const today = new Date();
  const attendanceRows = [];
  for (let i = 0; i < 10; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    attendanceRows.push({
      user_id: employee.id,
      date: d.toISOString().slice(0, 10),
      check_in: "08:52",
      check_out: "17:41",
      status: "Present",
      hours: 8.8,
    });
  }
  await db.from("attendance").insert(attendanceRows);

  // A pending self-registration, so the HR approval queue isn't empty on
  // first login.
  await db.from("users").insert({
    name: "Isuru Fernando",
    email: "isuru.f@nexahr.lk",
    password_hash: await bcrypt.hash("Passw0rd!", 10),
    role: "employee",
    department: "Sales",
    title: "Employee",
    account_status: "pending",
  });

  console.log("\nSeed complete. Sign in with:");
  console.log("  admin@nexahr.lk    / Passw0rd!  (Admin)");
  console.log("  hr@nexahr.lk       / Passw0rd!  (HR Manager)");
  console.log("  employee@nexahr.lk / Passw0rd!  (Employee)");
  console.log("\nA pending self-registration (isuru.f@nexahr.lk) is waiting in the Employees > Pending approval queue.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
