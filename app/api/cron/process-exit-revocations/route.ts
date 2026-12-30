import { NextRequest, NextResponse } from "next/server";
import { processPendingExitRevocations } from "@/lib/exit-revocation-worker";

// GET / POST: Automatic background job processor endpoint.
// Can be invoked by server cron, Vercel cron, or background trigger.
export async function GET(req: NextRequest) {
  try {
    const summary = await processPendingExitRevocations();
    return NextResponse.json({
      status: "SUCCESS",
      timestamp: new Date().toISOString(),
      summary,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Worker processing error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
