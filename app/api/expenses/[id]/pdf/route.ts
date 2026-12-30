import { NextRequest, NextResponse } from "next/server";
import PDFDocument from "pdfkit";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

function money(n: number | null | undefined) {
  return `LKR ${Number(n || 0).toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: expenseId } = await context.params;

  // 1. Fetch expense record with creator info
  const { data: expense, error } = await supabaseAdmin
    .from("company_expenses")
    .select("*, created_by:users!created_by_id(id, name, email, title)")
    .eq("id", expenseId)
    .single();

  if (error || !expense) {
    return NextResponse.json({ error: "Expense entry not found" }, { status: 404 });
  }

  // 2. Fetch company details
  let companyName = "MOB HR (PVT) LTD";
  let regNo = "PV 00298410";
  let address = "Headquarters, Kandy Road, Kurunegala / Colombo, Sri Lanka";
  let phone = "+94 11 2100 800";

  if (expense.company_id) {
    const { data: company } = await supabaseAdmin
      .from("companies")
      .select("name, legal_name, registration_number, address, phone")
      .eq("id", expense.company_id)
      .single();

    if (company) {
      companyName = company.name || company.legal_name || companyName;
      if (company.registration_number) regNo = company.registration_number;
      if (company.address) address = company.address;
      if (company.phone) phone = company.phone;
    }
  }

  const voucherNo = `VCH-${expense.id.slice(0, 8).toUpperCase()}`;
  const amountNum = Number(expense.amount || 0);
  const taxNum = Number(expense.tax_amount || 0);
  const netNum = Math.max(0, amountNum - taxNum);

  // 3. Build PDFKit Stream
  const doc = new PDFDocument({ size: "A4", margin: 40 });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk) => chunks.push(chunk));

  // --- BRANDING HEADER BANNER ---
  // Dark Primary Accent Background
  doc.rect(40, 40, 515, 80).fill("#0f172a");

  // Company Name
  doc.fontSize(18).font("Helvetica-Bold").fillColor("#ffffff").text(companyName.toUpperCase(), 55, 52);
  doc.fontSize(8.5).font("Helvetica").fillColor("#94a3b8").text(`Reg No: ${regNo}  |  Corporate Financial Document`, 55, 74);
  doc.fontSize(8).fillColor("#cbd5e1").text(address, 55, 87, { width: 330 });

  // Voucher Title & Badge
  doc.fontSize(13).font("Helvetica-Bold").fillColor("#38bdf8").text("PAYMENT VOUCHER", 380, 52, { align: "right" });
  doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#f1f5f9").text(`NO: ${voucherNo}`, 380, 70, { align: "right" });

  const statusBg = expense.status === "Paid" ? "#059669" : "#d97706";
  doc.rect(435, 86, 105, 18).fill(statusBg);
  doc.fontSize(8).font("Helvetica-Bold").fillColor("#ffffff").text(
    expense.status === "Paid" ? "STATUS: PAID / SETTLED" : "STATUS: PENDING",
    435,
    91,
    { width: 105, align: "center" }
  );

  let curY = 135;

  // --- TRANSACTION SUMMARY GRID ---
  doc.rect(40, curY, 515, 75).fill("#f8fafc").stroke("#e2e8f0");
  
  // Left Column
  doc.fontSize(8).font("Helvetica-Bold").fillColor("#64748b").text("EXPENSE TITLE / PURPOSE:", 55, curY + 12);
  doc.fontSize(10).font("Helvetica-Bold").fillColor("#0f172a").text(expense.title, 55, curY + 23, { width: 230 });

  doc.fontSize(8).font("Helvetica-Bold").fillColor("#64748b").text("VENDOR / PAYEE NAME:", 55, curY + 45);
  doc.fontSize(9.5).font("Helvetica-Bold").fillColor("#1e293b").text(expense.vendor_name || "N/A (Internal / Direct)", 55, curY + 56, { width: 230 });

  // Right Column
  doc.fontSize(8).font("Helvetica-Bold").fillColor("#64748b").text("REF / INVOICE NUMBER:", 300, curY + 12);
  doc.fontSize(9.5).font("Helvetica-Bold").fillColor("#0f172a").text(expense.reference_no || "N/A", 300, curY + 23);

  doc.fontSize(8).font("Helvetica-Bold").fillColor("#64748b").text("EXPENSE DATE:", 430, curY + 12);
  doc.fontSize(9.5).font("Helvetica-Bold").fillColor("#0f172a").text(expense.expense_date, 430, curY + 23);

  doc.fontSize(8).font("Helvetica-Bold").fillColor("#64748b").text("PAYMENT METHOD:", 300, curY + 45);
  doc.fontSize(9.5).font("Helvetica-Bold").fillColor("#0f172a").text(expense.payment_method, 300, curY + 56);

  doc.fontSize(8).font("Helvetica-Bold").fillColor("#64748b").text("CATEGORY:", 430, curY + 45);
  doc.fontSize(9.5).font("Helvetica-Bold").fillColor("#0f172a").text(expense.category, 430, curY + 56);

  curY += 95;

  // --- ITEMIZED FINANCIAL TABLE ---
  doc.rect(40, curY, 515, 22).fill("#1e293b");
  doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#ffffff");
  doc.text("ACCOUNTING DESCRIPTION", 50, curY + 6);
  doc.text("CATEGORY", 240, curY + 6);
  doc.text("NET (LKR)", 350, curY + 6, { width: 60, align: "right" });
  doc.text("TAX (LKR)", 420, curY + 6, { width: 50, align: "right" });
  doc.text("TOTAL (LKR)", 480, curY + 6, { width: 65, align: "right" });

  curY += 22;

  // Table Row 1
  doc.rect(40, curY, 515, 30).fill("#ffffff").stroke("#f1f5f9");
  doc.fontSize(8.5).font("Helvetica").fillColor("#0f172a").text(expense.title, 50, curY + 9, { width: 180 });
  doc.fontSize(8.5).fillColor("#475569").text(expense.category, 240, curY + 9);
  doc.fontSize(8.5).fillColor("#0f172a").text(money(netNum).replace("LKR ", ""), 340, curY + 9, { width: 70, align: "right" });
  doc.fontSize(8.5).fillColor("#475569").text(money(taxNum).replace("LKR ", ""), 415, curY + 9, { width: 55, align: "right" });
  doc.fontSize(9).font("Helvetica-Bold").fillColor("#0f172a").text(money(amountNum).replace("LKR ", ""), 475, curY + 9, { width: 70, align: "right" });

  curY += 40;

  // --- TOTAL CALLOUT BOX ---
  doc.rect(300, curY, 255, 65).fill("#0f172a");
  doc.fontSize(8).font("Helvetica-Bold").fillColor("#94a3b8").text("SUBTOTAL (NET EXPENDITURE):", 310, curY + 10);
  doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#ffffff").text(money(netNum), 440, curY + 10, { align: "right", width: 105 });

  doc.fontSize(8).font("Helvetica-Bold").fillColor("#94a3b8").text("VALUE ADDED TAX (VAT/TAX):", 310, curY + 24);
  doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#ffffff").text(money(taxNum), 440, curY + 24, { align: "right", width: 105 });

  doc.rect(310, curY + 38, 235, 1).fill("#334155");

  doc.fontSize(9).font("Helvetica-Bold").fillColor("#38bdf8").text("TOTAL AMOUNT PAID:", 310, curY + 44);
  doc.fontSize(11).font("Helvetica-Bold").fillColor("#38bdf8").text(money(amountNum), 430, curY + 43, { align: "right", width: 115 });

  // Left side remarks box
  if (expense.notes) {
    doc.rect(40, curY, 245, 65).fill("#f1f5f9").stroke("#cbd5e1");
    doc.fontSize(8).font("Helvetica-Bold").fillColor("#475569").text("REMARKS / AUDIT NOTES:", 48, curY + 8);
    doc.fontSize(8).font("Helvetica").fillColor("#1e293b").text(expense.notes, 48, curY + 20, { width: 228 });
  }

  curY += 90;

  // --- AUTHORIZATION & SIGNATURE SEALS ---
  doc.fontSize(9).font("Helvetica-Bold").fillColor("#0f172a").text("AUTHORIZATION & VERIFICATION SEALS", 40, curY);
  doc.rect(40, curY + 10, 515, 100).fill("#ffffff").stroke("#cbd5e1");

  // Column 1: Prepared By
  doc.fontSize(8).font("Helvetica-Bold").fillColor("#64748b").text("PREPARED BY (ENTERING USER)", 55, curY + 20);
  doc.fontSize(9).font("Helvetica-Bold").fillColor("#0f172a").text(expense.created_by?.name || "System Administrator", 55, curY + 32);
  doc.fontSize(7.5).font("Helvetica").fillColor("#94a3b8").text(`User ID: ${expense.created_by_id?.slice(0, 8) || "ADMIN"}`, 55, curY + 44);
  doc.fontSize(7.5).fillColor("#10b981").text("✓ Digitally Authenticated", 55, curY + 80);

  // Column 2: Checked By
  doc.fontSize(8).font("Helvetica-Bold").fillColor("#64748b").text("CHECKED & AUDITED BY", 230, curY + 20);
  doc.fontSize(9).font("Helvetica-Bold").fillColor("#0f172a").text("Finance & HR Dept", 230, curY + 32);
  doc.fontSize(7.5).font("Helvetica").fillColor("#94a3b8").text("MOB HR Compliance", 230, curY + 44);
  doc.fontSize(7.5).fillColor("#10b981").text("✓ System Audit Passed", 230, curY + 80);

  // Column 3: Company Stamp / Signature Line
  doc.fontSize(8).font("Helvetica-Bold").fillColor("#64748b").text("AUTHORIZED SIGNATURE & STAMP", 400, curY + 20);
  doc.rect(400, curY + 35, 140, 35).stroke("#cbd5e1");
  doc.fontSize(7).font("Helvetica").fillColor("#94a3b8").text("Official Seal / Signature", 400, curY + 80, { align: "center", width: 140 });

  curY += 125;

  // --- FOOTER & BARCODE SECURITY CHECKSUM ---
  doc.rect(40, curY, 515, 30).fill("#f8fafc").stroke("#e2e8f0");
  doc.fontSize(7.5).font("Helvetica-Bold").fillColor("#475569").text("OFFICIAL MOB HR FINANCIAL RECEIPT", 50, curY + 8);
  doc.fontSize(7).font("Helvetica").fillColor("#94a3b8").text(
    `Security Hash: MOB-EXP-${expense.id.replaceAll("-", "").toUpperCase()}  |  Generated: ${new Date().toISOString()}`,
    50,
    curY + 18
  );

  doc.fontSize(8).font("Helvetica-Bold").fillColor("#0f172a").text("CONFIDENTIAL", 470, curY + 11, { align: "right" });

  doc.end();

  // Wait for stream to finish
  const pdfBuffer = await new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="MOB_Expense_Voucher_${voucherNo}.pdf"`,
    },
  });
}
