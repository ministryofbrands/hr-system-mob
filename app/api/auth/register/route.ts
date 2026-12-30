import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// POST /api/auth/register
// Public self-registration is disabled to prevent cross-company data leakage.
// New employees must be onboarded directly by their HR administrator.
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const { allowed } = await checkRateLimit("register", ip, 5, 60 * 15);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many signup attempts from this network. Please try again later." },
      { status: 429 }
    );
  }

  return NextResponse.json(
    { error: "Public self-registration is disabled. Please contact your HR administrator for an invitation." },
    { status: 403 }
  );
}
