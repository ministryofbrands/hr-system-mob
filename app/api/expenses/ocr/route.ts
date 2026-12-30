import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { parseReceiptOCRWithGemini } from "@/lib/gemini-ai";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { fileData, fileName } = await req.json();

    if (!fileData) {
      return NextResponse.json({ error: "File data is required for OCR scanning" }, { status: 400 });
    }

    const ocrResult = await parseReceiptOCRWithGemini({
      fileData,
      fileName,
    });

    return NextResponse.json({ receiptData: ocrResult });
  } catch (err: any) {
    console.error("Expense Receipt OCR error:", err);
    return NextResponse.json({ error: err?.message || "Failed to process receipt OCR" }, { status: 500 });
  }
}
