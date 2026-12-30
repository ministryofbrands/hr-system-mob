import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { processInvoiceOcrWithGemini } from "@/lib/ap-ai-engine";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { rawText } = body;

    const extracted = await processInvoiceOcrWithGemini(rawText || "INVOICE Dialog Axiata PLC Total 295000 LKR VAT 45000 LKR PO-2026-089");
    return NextResponse.json({ extracted });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
