import { config } from "dotenv"; config({ path: ".env.local" });
import { createClient } from "@supabase/supabase-js";

const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

async function main() {
  console.log("Simulating /api/employees?status=pending query...");
  const { data, error, count } = await db
    .from("users")
    .select(
      "id, name, email, role, department, title, account_status, leave_annual, leave_casual, leave_medical, manager_id, start_date, employment_type, base_salary, created_at, deleted_at, archived_by, archive_reason, manager:users!manager_id(id, name)",
      { count: "exact" }
    )
    .eq("account_status", "pending")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });

  if (error) {
    console.log("ERROR:", error.message, error.details, error.code);
    return;
  }

  console.log(`Found ${count} pending employees:`);
  for (const u of (data ?? [])) {
    console.log(` - ${u.name} <${u.email}>`);
  }
}

main().catch(console.error);
