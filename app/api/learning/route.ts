import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    let coursesQuery = supabaseAdmin.from("lms_courses").select("*");
    let certsQuery = supabaseAdmin.from("employee_certifications").select("*, user:users!user_id(id, name, email)");

    if (!session.isPlatformAdmin && session.companyId) {
      coursesQuery = coursesQuery.eq("company_id", session.companyId);
      certsQuery = certsQuery.eq("company_id", session.companyId);
    }

    const [cRes, certRes] = await Promise.all([coursesQuery, certsQuery]);

    return NextResponse.json({
      courses: cRes.data || [],
      certifications: certRes.data || [],
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
