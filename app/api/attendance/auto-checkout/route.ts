import { NextRequest, NextResponse } from "next/server";
import { performAutoCheckout } from "@/lib/autoCheckout";
import { getColomboDate, getColomboTime, AUTO_CHECKOUT_TIME } from "@/lib/time";
import { getSession } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const session = await getSession().catch(() => null);
  const body = await req.json().catch(() => ({}));
  const { date, force } = body;

  const result = await performAutoCheckout(
    date || getColomboDate(),
    session?.companyId ?? undefined,
    !!force
  );

  return NextResponse.json(result);
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const date = url.searchParams.get("date") || getColomboDate();
  const force = url.searchParams.get("force") === "true";

  const result = await performAutoCheckout(date, undefined, force);
  return NextResponse.json(result);
}
