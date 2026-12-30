import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

const DEFAULT_SETTINGS = [
  { leave_type: "Half Day", deduction_type: "percentage" as const, deduction_value: 50, description: "50% daily rate deduction for half day attendance or leave" },
  { leave_type: "Full Day", deduction_type: "percentage" as const, deduction_value: 100, description: "100% daily rate deduction for full day unpaid absence" },
  { leave_type: "Casual", deduction_type: "percentage" as const, deduction_value: 100, description: "Salary deduction for casual leave beyond allocated balance" },
  { leave_type: "Medical", deduction_type: "fixed_amount" as const, deduction_value: 0, description: "Medical leave policy deduction (0 for paid medical leave)" },
  { leave_type: "Long Leave", deduction_type: "percentage" as const, deduction_value: 100, description: "Full daily rate deduction for extended unpaid leave beyond 5 days" },
];

// GET all leave deduction settings
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.companyId) return NextResponse.json({ error: "Platform admins don't have leave deduction settings" }, { status: 400 });

  try {
    const { data: settings, error } = await supabaseAdmin
      .from("leave_deduction_settings")
      .select("*")
      .eq("company_id", session.companyId)
      .eq("is_active", true)
      .order("leave_type");

    if (error) return NextResponse.json({ error: "Could not load deduction settings" }, { status: 500 });

    // If company doesn't have settings yet, seed defaults
    if (!settings || settings.length === 0) {
      const rowsToInsert = DEFAULT_SETTINGS.map((s) => ({
        leave_type: s.leave_type,
        company_id: session.companyId,
        deduction_type: s.deduction_type,
        deduction_value: s.deduction_value,
        description: s.description,
        is_active: true,
        updated_by: session.sub,
        updated_at: new Date().toISOString(),
      }));

      const { data: seeded, error: seedError } = await supabaseAdmin
        .from("leave_deduction_settings")
        .upsert(rowsToInsert, { onConflict: "company_id,leave_type,deduction_type" })
        .select();

      if (!seedError && seeded) {
        return NextResponse.json({ settings: seeded });
      }
    }

    return NextResponse.json({ settings: settings || [] });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

// POST/PUT leave deduction settings (HR Admin, HR Director, Super Admin)
export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!session.companyId) return NextResponse.json({ error: "Platform admins can't set leave deduction settings" }, { status: 400 });
  try {
    const { leave_type, deduction_type, deduction_value, description, is_active } = await req.json();

    if (!leave_type || !deduction_type || deduction_value === undefined) {
      return NextResponse.json(
        { error: "leave_type, deduction_type, and deduction_value are required" },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("leave_deduction_settings")
      .upsert(
        {
          leave_type,
          company_id: session.companyId,
          deduction_type,
          deduction_value: Number(deduction_value),
          description: description || "",
          is_active: is_active !== undefined ? Boolean(is_active) : true,
          updated_by: session.sub,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "company_id,leave_type,deduction_type" }
      )
      .select()
      .single();

    if (error) return NextResponse.json({ error: "Could not save deduction settings" }, { status: 500 });

    await supabaseAdmin.from("audit_log").insert({
      actor_id: session.sub,
      actor_name: session.name,
      action: "payroll.leave_deduction_update",
      target: leave_type,
      meta: { deduction_type, deduction_value, is_active },
    });

    return NextResponse.json({ setting: data });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

// DELETE deduction setting (soft delete by marking inactive)
export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session || !requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await req.json();
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const { error } = await supabaseAdmin
      .from("leave_deduction_settings")
      .update({ is_active: false, updated_by: session.sub, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("company_id", session.companyId!);

    if (error) return NextResponse.json({ error: "Could not delete setting" }, { status: 500 });

    await supabaseAdmin.from("audit_log").insert({
      actor_id: session.sub,
      actor_name: session.name,
      action: "payroll.leave_deduction_delete",
      target: id,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
