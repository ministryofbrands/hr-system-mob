import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// Shared company kudos feed storage fallback
let SHARED_KUDOS_FEED: any[] = [
  {
    id: "kudo-1",
    senderName: "Danushka",
    senderAvatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    recipientName: "Rashid",
    badge: "Star Teammate ⭐",
    badgeColor: "bg-blue-100 text-blue-800 border-blue-300",
    message: "perform well",
    likes: 11,
    timeAgo: "Just now",
    created_at: new Date().toISOString(),
  },
];

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { data: dbKudos, error } = await supabaseAdmin
      .from("employee_kudos")
      .select("*, sender:users!sender_id(name, avatar_url), recipient:users!recipient_id(name)")
      .eq("company_id", session.companyId || "")
      .order("created_at", { ascending: false });

    if (error || !dbKudos || dbKudos.length === 0) {
      return NextResponse.json({ kudos: SHARED_KUDOS_FEED });
    }

    const formatted = dbKudos.map((k) => ({
      id: k.id,
      senderName: k.sender?.name || "Teammate",
      senderAvatar: k.sender?.avatar_url || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
      recipientName: k.recipient?.name || "Teammate",
      badge: k.badge_type || "Star Teammate ⭐",
      badgeColor: "bg-blue-100 text-blue-800 border-blue-300",
      message: k.message,
      likes: k.likes_count || 1,
      timeAgo: new Date(k.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }));

    return NextResponse.json({ kudos: formatted });
  } catch (err: any) {
    return NextResponse.json({ kudos: SHARED_KUDOS_FEED });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { recipientName, recipientId, badge, message } = await req.json();
    if (!recipientName || !message) {
      return NextResponse.json({ error: "Recipient name and message are required" }, { status: 400 });
    }

    const newPost = {
      id: `kudo-${Date.now()}`,
      senderName: session.name || "HR Director",
      senderAvatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80",
      recipientName,
      badge: badge || "Star Teammate ⭐",
      badgeColor: "bg-blue-100 text-blue-800 border-blue-300",
      message,
      likes: 1,
      timeAgo: "Just now",
      created_at: new Date().toISOString(),
    };

    // Store in shared feed so EVERY employee sees it
    SHARED_KUDOS_FEED = [newPost, ...SHARED_KUDOS_FEED];

    // Attempt DB insert if table exists
    try {
      await supabaseAdmin.from("employee_kudos").insert({
        sender_id: session.sub,
        recipient_id: recipientId || null,
        badge_type: badge || "Star Teammate ⭐",
        message,
        company_id: session.companyId || null,
      });
    } catch {}

    return NextResponse.json({ kudo: newPost });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Could not post kudos" }, { status: 500 });
  }
}
