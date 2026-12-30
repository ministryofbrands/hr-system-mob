import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// GET salary suggestions for a position
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const url = new URL(req.url);
    if (!session.companyId) return NextResponse.json({ error: "Platform admins don't have salary suggestions" }, { status: 400 });
    const position = url.searchParams.get("position");

    if (!position) {
      // Return all suggestions
      const { data: suggestions, error } = await supabaseAdmin
        .from("salary_suggestions")
        .select("*")
        .eq("company_id", session.companyId)
        .order("suggested_salary", { ascending: false });

      if (error) return NextResponse.json({ error: "Could not load suggestions" }, { status: 500 });
      return NextResponse.json({ suggestions });
    }

    // Return suggestion for specific position
    const { data: suggestion, error } = await supabaseAdmin
      .from("salary_suggestions")
      .select("*")
      .eq("company_id", session.companyId)
      .eq("position", position)
      .single();

    if (error) return NextResponse.json({ error: "Could not load suggestion" }, { status: 500 });
    return NextResponse.json({ suggestion });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

// POST assign salary to employee
export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !requireRole(session, ["super_admin"])) {
    return NextResponse.json({ error: "Forbidden: Only System Administrator (Super Admin) can assign or modify salaries" }, { status: 403 });
  }

  try {
    const { employeeId, salary, title, notes } = await req.json();

    if (!employeeId || !salary) {
      return NextResponse.json({ error: "employeeId and salary are required" }, { status: 400 });
    }
    if (!session.companyId) {
      return NextResponse.json({ error: "Platform admins can't assign salaries directly" }, { status: 400 });
    }
    const { data: targetEmployee } = await supabaseAdmin.from("users").select("id, company_id").eq("id", employeeId).single();
    if (!targetEmployee || targetEmployee.company_id !== session.companyId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    // Update employee with salary and optionally title
    const updateData: any = {
      base_salary: Number(salary),
      updated_at: new Date().toISOString(),
    };

    if (title) {
      updateData.title = title;
    }

    const { data: employee, error } = await supabaseAdmin
      .from("users")
      .update(updateData)
      .eq("id", employeeId)
      .select("id, name, email, title, base_salary")
      .single();

    if (error) return NextResponse.json({ error: "Could not assign salary" }, { status: 500 });

    // Log the action
    await supabaseAdmin.from("audit_log").insert({
      actor_id: session.sub,
      actor_name: session.name,
      action: "employee.salary_assign",
      target: employeeId,
      meta: {
        salary,
        title: title || employee.title,
        notes: notes || "",
      },
    });

    return NextResponse.json({ employee });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
