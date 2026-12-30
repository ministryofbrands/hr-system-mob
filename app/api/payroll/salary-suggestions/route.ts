import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.companyId) return NextResponse.json({ error: "Platform admins don't have salary suggestions" }, { status: 400 });

  try {
    const { data: suggestions, error } = await supabaseAdmin
      .from("salary_suggestions")
      .select("*")
      .eq("company_id", session.companyId)
      .order("suggested_salary", { ascending: false });

    if (error) return NextResponse.json({ error: "Could not load salary suggestions" }, { status: 500 });
    return NextResponse.json({ suggestions });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !requireRole(session, ["hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!session.companyId) return NextResponse.json({ error: "Platform admins can't set salary suggestions" }, { status: 400 });

  try {
    const { position, min_salary, suggested_salary, max_salary, description } = await req.json();

    if (!position || !min_salary || !suggested_salary || !max_salary) {
      return NextResponse.json(
        { error: "position, min_salary, suggested_salary, and max_salary are required" },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("salary_suggestions")
      .upsert(
        {
          position,
          company_id: session.companyId,
          min_salary: Number(min_salary),
          suggested_salary: Number(suggested_salary),
          max_salary: Number(max_salary),
          description: description || "",
          updated_by: session.sub,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "company_id,position" }
      )
      .select()
      .single();

    if (error) return NextResponse.json({ error: "Could not save salary suggestion" }, { status: 500 });

    await supabaseAdmin.from("audit_log").insert({
      actor_id: session.sub,
      actor_name: session.name,
      action: "payroll.salary_suggestion_update",
      target: position,
      meta: { min_salary, suggested_salary, max_salary },
    });

    return NextResponse.json({ suggestion: data });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
