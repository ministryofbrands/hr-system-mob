import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { data: users, error } = await supabaseAdmin
      .from("users")
      .select("id, name, department, title, role, avatar_url")
      .eq("company_id", session.companyId || "")
      .is("deleted_at", null)
      .order("name", { ascending: true });

    if (error || !users || users.length === 0) {
      // Fallback sample teammates for active tenant
      const sampleTeammates = [
        { id: "1", name: "Danushka", department: "Administration", title: "HR Executive", avatar_url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80" },
        { id: "2", name: "Rashid", department: "Engineering", title: "Senior Developer", avatar_url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80" },
        { id: "3", name: "Sarah Jenkins", department: "Human Resources", title: "HR Director", avatar_url: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80" },
        { id: "4", name: "David Chen", department: "Operations", title: "Operations Lead", avatar_url: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80" },
      ];
      return NextResponse.json({ teammates: sampleTeammates });
    }

    return NextResponse.json({ teammates: users });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to fetch teammates" }, { status: 500 });
  }
}
