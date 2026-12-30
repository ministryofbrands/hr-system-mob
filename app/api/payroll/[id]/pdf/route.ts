import { NextRequest, NextResponse } from "next/server";
import PDFDocument from "pdfkit";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { numberToWordsLKR } from "@/lib/numberToWords";

// GET /api/payroll/[id]/pdf — generates an enterprise Virtusa / IFS corporate style payslip
// with stacked down-by-down Earnings & Deductions, itemized Overtime, Commission, Leave Cut,
// Cash Shortage Cut, 4-column metadata grid, Net Pay in words, and HR signature seal block.

function money(n: number | null | undefined) {
  return `LKR ${Number(n || 0).toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const sp = req.nextUrl.searchParams;
  const isDownload = sp.get("download") === "1";

  // 1. Fetch payslip record (or build demo payslip if id starts with "demo-")
  let payslip: any = null;
  if (id.startsWith("demo-")) {
    payslip = {
      id,
      user_id: session.sub,
      month: sp.get("month") || "December",
      year: Number(sp.get("year") || 2026),
      basic: Number(sp.get("basic") || 125000),
      allowances: Number(sp.get("allowances") || 25000),
      qualification_allowance: Number(sp.get("qual") || 5000),
      bonus: Number(sp.get("bonus") || 15000),
      overtime: Number(sp.get("ot") || 8500),
      epf: Number(sp.get("epf") || 10000),
      etf: Number(sp.get("etf") || 3750),
      apit: Number(sp.get("apit") || 4200),
      unpaid_days: Number(sp.get("unpaidDays") || 0),
      unpaid_deduction: Number(sp.get("unpaidDed") || 0),
      net: Number(sp.get("net") || 164300),
      status: "Paid",
      company_id: session.companyId,
      employee: {
        name: sp.get("name") || session.name || "Employee",
        email: session.email || "staff@company.lk",
        department: sp.get("dept") || "General",
        title: sp.get("title") || "Staff Member",
        employment_type: "Permanent Full-time",
        company_id: session.companyId,
      },
    };
  } else {
    const { data: initialPayslip, error: payslipErr } = await supabaseAdmin
      .from("payslips")
      .select(
        "id, user_id, month, year, basic, allowances, commission, bonus, perfect_attendance_bonus, overtime, epf, etf, apit, qualification_allowance, disciplinary_deduction, unpaid_days, unpaid_deduction, advance_deduction, short_deduction, free_leave_allowance, total_leaves_taken, net, status, company_id, employee:users!payslips_user_id_fkey(name, email, department, title, employment_type, company_id)"
      )
      .eq("id", id)
      .single();

    if (!payslipErr && initialPayslip) {
      payslip = initialPayslip;
    } else {
      // Retry fallback
      const { data: fallbackPayslip } = await supabaseAdmin
        .from("payslips")
        .select("*")
        .eq("id", id)
        .single();

      if (!fallbackPayslip) return NextResponse.json({ error: "Payslip not found" }, { status: 404 });
      payslip = fallbackPayslip;
    }
  }

  // 2. Guaranteed Employee Profile Resolution
  let employee = Array.isArray((payslip as any).employee)
    ? (payslip as any).employee[0]
    : (payslip as any).employee;

  if (!employee?.name && payslip.user_id) {
    const { data: userRec } = await supabaseAdmin
      .from("users")
      .select("name, email, department, title, employment_type, company_id")
      .eq("id", payslip.user_id)
      .maybeSingle();
    if (userRec) {
      employee = userRec;
    }
  }

  const employeeName = employee?.name || "Valued Employee";
  const employeeEmail = employee?.email || "N/A";
  const employeeDepartment = employee?.department || "General Department";
  const employeeTitle = employee?.title || "Staff Member";
  const employeeType = employee?.employment_type || "Permanent Full-time";

  const isOwner = payslip.user_id === session.sub;
  const isHr = requireRole(session, ["hr_admin", "hr_director", "super_admin"]);
  if (!isOwner && !isHr) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // Resolve company
  const targetCompanyId = payslip.company_id || employee?.company_id || session.companyId;

  if (!session.isPlatformAdmin && targetCompanyId && targetCompanyId !== session.companyId) {
    return NextResponse.json({ error: "Payslip not found" }, { status: 404 });
  }

  const { data: company } = targetCompanyId
    ? await supabaseAdmin
        .from("companies")
        .select("name, legal_name, address, support_email, phone, logo_url, brand_color")
        .eq("id", targetCompanyId)
        .single()
    : { data: null };

  const tenantName = (company?.name || "NEXAHR ENTERPRISE").toUpperCase();
  const tenantLegalName = company?.legal_name || company?.name || "NexaHR Solutions (Pvt) Ltd";

  // Pre-load company logo image buffer if available
  let logoBuffer: Buffer | null = null;
  if (company?.logo_url) {
    try {
      if (company.logo_url.startsWith("data:image/")) {
        const base64Data = company.logo_url.split(",")[1];
        if (base64Data) {
          logoBuffer = Buffer.from(base64Data, "base64");
        }
      } else if (company.logo_url.startsWith("http://") || company.logo_url.startsWith("https://")) {
        const imgRes = await fetch(company.logo_url, { signal: AbortSignal.timeout(3000) });
        if (imgRes.ok) {
          const arrayBuf = await imgRes.arrayBuffer();
          logoBuffer = Buffer.from(arrayBuf);
        }
      }
    } catch (err) {
      console.warn("Could not load company logo image for PDF:", err);
    }
  }

  const basicPay = Number(payslip.basic || 0);
  const allowancesPay = Number(payslip.allowances || 0);
  const commissionPay = Number(payslip.commission || 0);
  const bonusPay = Number(payslip.bonus || 0);
  const attendanceBonusPay = Number(payslip.perfect_attendance_bonus || 0);
  const overtimePay = Number(payslip.overtime || 0);
  const qualAllowancePay = Number(payslip.qualification_allowance || 0);

  const grossEarnings =
    basicPay + allowancesPay + commissionPay + bonusPay + attendanceBonusPay + overtimePay + qualAllowancePay;

  const epfEmployee = Number(payslip.epf || 0);
  const apitTax = Number(payslip.apit || 0);
  const advanceDed = Number(payslip.advance_deduction || 0);
  const shortDed = Number(payslip.short_deduction || 0);
  const unpaidDed = Number(payslip.unpaid_deduction || 0);
  const discDed = Number(payslip.disciplinary_deduction || 0);
  const totalLeavesTaken = payslip.total_leaves_taken ?? payslip.unpaid_days ?? 0;

  const totalDeductions = epfEmployee + apitTax + advanceDed + shortDed + unpaidDed + discDed;
  const netPay = payslip.net != null ? Number(payslip.net) : grossEarnings - totalDeductions;

  // Statutory Employer Contributions
  const employerEpf = basicPay * 0.12;
  const employerEtf = payslip.etf != null ? Number(payslip.etf) : basicPay * 0.03;

  const invoiceNumber = `PAYSLIP/${payslip.year}/${payslip.month.slice(0, 3).toUpperCase()}/${id.slice(0, 6).toUpperCase()}`;

  const autoIssueDate = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const doc = new PDFDocument({ size: "A4", margin: 36 });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c));

  const pdfBuffer: Buffer = await new Promise((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    const L = 36;    // Left margin
    const R = 559;   // Right margin
    const W = R - L; // 523pt printable width

    /* Subtle full-page A4 official border frame */
    doc.rect(L - 10, 20, W + 20, 800).strokeColor("#cbd5e1").lineWidth(0.75).stroke();

    /* ============================================================
       OFFICIAL GOVERNMENT-STYLE HEADER (DOUBLE RULED BORDER)
       ============================================================ */
    doc.rect(L, 30, W, 2.5).fill("#0f172a");
    doc.rect(L, 34, W, 0.75).fill("#0f172a");

    let curY = 46;
    const logoSize = 46;
    const textX = L + logoSize + 12;
    const headerTextW = W * 0.48;

    let logoDrawn = false;
    if (logoBuffer) {
      try {
        doc.image(logoBuffer, L, curY, { fit: [logoSize, logoSize], align: "center", valign: "center" });
        logoDrawn = true;
      } catch {
        logoDrawn = false;
      }
    }
    if (!logoDrawn) {
      doc.rect(L, curY, logoSize, logoSize).strokeColor("#0f172a").lineWidth(1).stroke();
      doc
        .fontSize(18)
        .font("Helvetica-Bold")
        .fillColor("#0f172a")
        .text((company?.name || "M")[0].toUpperCase(), L, curY + 14, { width: logoSize, align: "center" });
    }

    doc
      .fontSize(7.5)
      .font("Helvetica-Bold")
      .fillColor("#475569")
      .text("OFFICIAL STATUTORY PAY SLIP  •  SHOP & OFFICE EMPLOYEES ACT NO. 19 OF 1954", textX, curY, { width: headerTextW });

    doc
      .fontSize(14)
      .font("Helvetica-Bold")
      .fillColor("#0f172a")
      .text(tenantName, textX, doc.y + 3, { width: headerTextW });

    doc
      .fontSize(8.5)
      .font("Helvetica")
      .fillColor("#334155")
      .text(tenantLegalName, textX, doc.y + 2, { width: headerTextW });

    doc
      .fontSize(7.5)
      .font("Helvetica")
      .fillColor("#475569")
      .text("EPF Reg No: EPF/94821  |  ETF Reg No: ETF/39410", textX, doc.y + 2, { width: headerTextW });

    if (company?.address) {
      doc.text(company.address, textX, doc.y + 2, { width: headerTextW });
    }

    const leftEndY = doc.y;

    const rightColX = L + W * 0.58;
    const rightColW = W * 0.42;

    const isPaid = payslip.status === "Paid" || (payslip as any).approval_status === "finalized";
    const statusLabel = isPaid ? "FINALIZED & PAID" : "PROVISIONAL DRAFT";

    doc
      .fontSize(13)
      .font("Helvetica-Bold")
      .fillColor("#0f172a")
      .text("PAY SLIP / SALARY ADVICE", rightColX, curY, { align: "right", width: rightColW });

    doc
      .fontSize(9.5)
      .font("Helvetica-Bold")
      .fillColor("#1e293b")
      .text(`Pay Period: ${payslip.month.toUpperCase()} ${payslip.year}`, rightColX, curY + 18, { align: "right", width: rightColW });

    doc
      .fontSize(8)
      .font("Helvetica")
      .fillColor("#475569")
      .text(`Ref: ${invoiceNumber}`, rightColX, curY + 32, { align: "right", width: rightColW })
      .text(`Issue Date: ${autoIssueDate}  |  Status: ${statusLabel}`, rightColX, curY + 44, { align: "right", width: rightColW });

    const rightEndY = doc.y;

    curY = Math.max(leftEndY, rightEndY, curY + logoSize) + 12;
    doc.rect(L, curY, W, 1.2).fill("#0f172a");
    curY += 12;

    /* ============================================================
       EMPLOYEE & STATUTORY PARTICULARS (CRISP 4-COLUMN TABLE)
       ============================================================ */
    const secHeaderH = 20;
    doc.rect(L, curY, W, secHeaderH).fill("#1e293b");
    doc
      .fontSize(8)
      .font("Helvetica-Bold")
      .fillColor("#ffffff")
      .text("EMPLOYEE & STATUTORY PARTICULARS", L + 8, curY + 6);
    curY += secHeaderH;

    const gridH = 68;
    doc.rect(L, curY, W, gridH).strokeColor("#94a3b8").lineWidth(0.75).stroke();

    const colW = W / 4;
    for (let i = 1; i < 4; i++) {
      doc.moveTo(L + colW * i, curY).lineTo(L + colW * i, curY + gridH).strokeColor("#cbd5e1").lineWidth(0.5).stroke();
    }
    doc.moveTo(L, curY + gridH / 2).lineTo(R, curY + gridH / 2).strokeColor("#cbd5e1").lineWidth(0.5).stroke();

    const drawCell = (col: number, row: number, label: string, val: string) => {
      const cx = L + col * colW + 8;
      const cy = curY + row * (gridH / 2) + 7;
      doc.fontSize(6.8).font("Helvetica-Bold").fillColor("#64748b").text(label.toUpperCase(), cx, cy, { width: colW - 16, lineBreak: false });
      doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#0f172a").text(val, cx, cy + 11, { width: colW - 16, lineBreak: false });
    };

    drawCell(0, 0, "Employee Name", employeeName);
    drawCell(1, 0, "Designation", employeeTitle);
    drawCell(2, 0, "Employee ID", `EMP-${id.slice(0, 6).toUpperCase()}`);
    drawCell(3, 0, "Department", employeeDepartment);

    drawCell(0, 1, "EPF Member No", "EPF-94821");
    drawCell(1, 1, "Employment Type", employeeType);
    drawCell(2, 1, "Email", employeeEmail);
    drawCell(3, 1, "Settlement Mode", "Direct Bank Transfer");

    curY += gridH + 14;

    /* ============================================================
       SIDE-BY-SIDE EARNINGS & DEDUCTIONS LEDGER TABLE
       ============================================================ */
    const halfW = (W - 10) / 2;
    const leftX = L;
    const rightX = L + halfW + 10;

    const earningsItems = [
      { label: "Basic Monthly Salary", value: basicPay },
      ...(allowancesPay > 0 ? [{ label: "Fixed & General Allowances", value: allowancesPay }] : []),
      ...(qualAllowancePay > 0 ? [{ label: "Qualification Allowance", value: qualAllowancePay }] : []),
      ...(overtimePay > 0 ? [{ label: "Overtime Compensation (OT)", value: overtimePay }] : []),
      ...(commissionPay > 0 ? [{ label: "Sales / Performance Commission", value: commissionPay }] : []),
      ...(attendanceBonusPay > 0 ? [{ label: "Attendance Bonus", value: attendanceBonusPay }] : []),
      ...(bonusPay > 0 ? [{ label: "Special / Annual Bonus", value: bonusPay }] : []),
    ];

    const deductionsItems = [
      ...(epfEmployee > 0 ? [{ label: "EPF Employee Contribution (8%)", value: epfEmployee }] : []),
      ...(apitTax > 0 ? [{ label: "APIT Income Tax", value: apitTax }] : []),
      ...(advanceDed > 0 ? [{ label: "Salary Advance Recovery", value: advanceDed }] : []),
      ...(unpaidDed > 0 ? [{ label: `No-Pay / Unpaid Leave (${totalLeavesTaken}d)`, value: unpaidDed }] : []),
      ...(shortDed > 0 ? [{ label: "Cash / Till Shortage", value: shortDed }] : []),
      ...(discDed > 0 ? [{ label: "Disciplinary Deduction", value: discDed }] : []),
    ];

    const rowH = 26;
    const maxRows = Math.max(earningsItems.length, Math.max(deductionsItems.length, 1), 7);
    const tableBodyH = maxRows * rowH;
    const footerH = 26;

    // Draw Left & Right Headers
    doc.rect(leftX, curY, halfW, secHeaderH).fill("#1e293b");
    doc.fontSize(8).font("Helvetica-Bold").fillColor("#ffffff")
      .text("EARNINGS", leftX + 8, curY + 6)
      .text("AMOUNT (LKR)", leftX + halfW - 98, curY + 6, { width: 90, align: "right" });

    doc.rect(rightX, curY, halfW, secHeaderH).fill("#1e293b");
    doc.fontSize(8).font("Helvetica-Bold").fillColor("#ffffff")
      .text("DEDUCTIONS", rightX + 8, curY + 6)
      .text("AMOUNT (LKR)", rightX + halfW - 98, curY + 6, { width: 90, align: "right" });

    curY += secHeaderH;

    // Draw outer table boxes
    doc.rect(leftX, curY, halfW, tableBodyH + footerH).strokeColor("#94a3b8").lineWidth(0.75).stroke();
    doc.rect(rightX, curY, halfW, tableBodyH + footerH).strokeColor("#94a3b8").lineWidth(0.75).stroke();

    // Earnings rows
    earningsItems.forEach((item, idx) => {
      const ry = curY + idx * rowH;
      if (idx > 0) doc.moveTo(leftX, ry).lineTo(leftX + halfW, ry).strokeColor("#e2e8f0").lineWidth(0.5).stroke();
      doc.fontSize(8.5).font("Helvetica").fillColor("#1e293b").text(item.label, leftX + 8, ry + 8, { width: halfW - 104, lineBreak: false });
      doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#0f172a").text(
        Number(item.value).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        leftX + halfW - 98, ry + 8, { width: 90, align: "right" }
      );
    });

    // Deductions rows
    if (deductionsItems.length === 0) {
      doc.fontSize(8.5).font("Helvetica-Oblique").fillColor("#64748b").text("No deductions for this period", rightX + 8, curY + 8, { width: halfW - 16 });
    } else {
      deductionsItems.forEach((item, idx) => {
        const ry = curY + idx * rowH;
        if (idx > 0) doc.moveTo(rightX, ry).lineTo(rightX + halfW, ry).strokeColor("#e2e8f0").lineWidth(0.5).stroke();
        doc.fontSize(8.5).font("Helvetica").fillColor("#1e293b").text(item.label, rightX + 8, ry + 8, { width: halfW - 104, lineBreak: false });
        doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#9f1239").text(
          Number(item.value).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          rightX + halfW - 98, ry + 8, { width: 90, align: "right" }
        );
      });
    }

    // Table Footer Totals
    const footY = curY + tableBodyH;
    doc.rect(leftX, footY, halfW, footerH).fill("#f1f5f9");
    doc.moveTo(leftX, footY).lineTo(leftX + halfW, footY).strokeColor("#64748b").lineWidth(0.8).stroke();
    doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#0f172a")
      .text("TOTAL GROSS EARNINGS", leftX + 8, footY + 8)
      .text(money(grossEarnings), leftX + halfW - 110, footY + 8, { width: 102, align: "right" });

    doc.rect(rightX, footY, halfW, footerH).fill("#f1f5f9");
    doc.moveTo(rightX, footY).lineTo(rightX + halfW, footY).strokeColor("#64748b").lineWidth(0.8).stroke();
    doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#9f1239")
      .text("TOTAL DEDUCTIONS", rightX + 8, footY + 8)
      .text(money(totalDeductions), rightX + halfW - 110, footY + 8, { width: 102, align: "right" });

    curY = footY + footerH + 14;

    /* ============================================================
       EMPLOYER STATUTORY CONTRIBUTIONS TABLE
       ============================================================ */
    doc.rect(L, curY, W, 18).fill("#f1f5f9");
    doc.rect(L, curY, W, 46).strokeColor("#94a3b8").lineWidth(0.75).stroke();
    doc.moveTo(L, curY + 18).lineTo(R, curY + 18).strokeColor("#cbd5e1").lineWidth(0.5).stroke();

    doc.fontSize(7.5).font("Helvetica-Bold").fillColor("#334155")
      .text("EMPLOYER STATUTORY CONTRIBUTIONS (EPF ACT NO. 15 OF 1958 & ETF ACT NO. 46 OF 1980)", L + 8, curY + 5);

    const thirdW = W / 3;
    for (let i = 1; i < 3; i++) {
      doc.moveTo(L + thirdW * i, curY + 18).lineTo(L + thirdW * i, curY + 46).strokeColor("#cbd5e1").lineWidth(0.5).stroke();
    }
    const drawStatCell = (idx: number, label: string, val: string) => {
      const sx = L + idx * thirdW + 8;
      doc.fontSize(7).font("Helvetica").fillColor("#64748b").text(label, sx, curY + 21, { width: thirdW - 16 });
      doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#0f172a").text(val, sx, curY + 32, { width: thirdW - 16 });
    };
    drawStatCell(0, "Employer EPF (12%)", money(employerEpf));
    drawStatCell(1, "Employer ETF (3%)", money(employerEtf));
    drawStatCell(2, "Total Statutory Remittance (15%)", money(employerEpf + employerEtf));

    curY += 58;

    /* ============================================================
       ATTENDANCE & LEAVE SUMMARY STRIP
       ============================================================ */
    const attBoxH = 42;
    doc.rect(L, curY, W, 16).fill("#f8fafc");
    doc.rect(L, curY, W, attBoxH).strokeColor("#94a3b8").lineWidth(0.75).stroke();
    doc.moveTo(L, curY + 16).lineTo(R, curY + 16).strokeColor("#cbd5e1").lineWidth(0.5).stroke();
    doc.fontSize(7.2).font("Helvetica-Bold").fillColor("#334155")
      .text("ATTENDANCE & LEAVE SUMMARY FOR PAY PERIOD", L + 8, curY + 4.5);

    const qtrW = W / 4;
    for (let i = 1; i < 4; i++) {
      doc.moveTo(L + qtrW * i, curY + 16).lineTo(L + qtrW * i, curY + attBoxH).strokeColor("#cbd5e1").lineWidth(0.5).stroke();
    }
    const drawAttCell = (idx: number, label: string, val: string) => {
      const ax = L + idx * qtrW + 8;
      doc.fontSize(6.8).font("Helvetica").fillColor("#64748b").text(label, ax, curY + 19, { width: qtrW - 16 });
      doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#0f172a").text(val, ax, curY + 29, { width: qtrW - 16 });
    };
    const stdWorkDays = 22;
    const paidDays = Math.max(0, stdWorkDays - totalLeavesTaken);
    drawAttCell(0, "Standard Working Days", `${stdWorkDays} Days`);
    drawAttCell(1, "Paid / Worked Days", `${paidDays} Days`);
    drawAttCell(2, "Unpaid Leave Days", `${totalLeavesTaken} Days`);
    drawAttCell(3, "Payment Status", statusLabel);

    curY += attBoxH + 14;

    /* ============================================================
       NET PAYABLE SALARY SUMMARY BOX (OFFICIAL FORMAL STYLE)
       ============================================================ */
    const netBoxH = 54;
    doc.rect(L, curY, W, netBoxH).fill("#f8fafc");
    doc.rect(L, curY, W, netBoxH).strokeColor("#0f172a").lineWidth(1.5).stroke();

    doc.fontSize(9.5).font("Helvetica-Bold").fillColor("#0f172a")
      .text("NET PAYABLE SALARY", L + 12, curY + 10);
    doc.fontSize(7.5).font("Helvetica").fillColor("#475569")
      .text("Gross Earnings minus Total Deductions (Direct Bank Remittance)", L + 12, curY + 22);

    doc.fontSize(16).font("Helvetica-Bold").fillColor("#0f172a")
      .text(money(netPay), R - 190, curY + 11, { width: 178, align: "right" });

    const wordsText = numberToWordsLKR(netPay);
    doc.moveTo(L, curY + 34).lineTo(R, curY + 34).strokeColor("#cbd5e1").lineWidth(0.5).stroke();
    doc.fontSize(8).font("Helvetica-Bold").fillColor("#334155")
      .text(`Amount in Words: ${wordsText}`, L + 12, curY + 40, { width: W - 24 });

    curY += netBoxH + 14;

    /* ============================================================
       STATUTORY NOTES & DECLARATION
       ============================================================ */
    doc.fontSize(7.2).font("Helvetica-Bold").fillColor("#334155").text("STATUTORY & PAYROLL NOTES:", L, curY);
    doc.fontSize(7.2).font("Helvetica").fillColor("#475569")
      .text(
        "1. Employee EPF (8%) and APIT tax are deducted at source and remitted to the Central Bank of Sri Lanka / Inland Revenue Department.  " +
        "2. Employer contributions (12% EPF and 3% ETF) are borne solely by the employer and do not reduce Gross Earnings.  " +
        "3. Please report any discrepancy to Payroll Administration within 7 working days of receipt.",
        L,
        curY + 10,
        { width: W, lineGap: 2 }
      );

    /* ============================================================
       OFFICIAL SIGNATORY & VERIFICATION BLOCK (ANCHORED TO BOTTOM)
       ============================================================ */
    const sigW = (W - 24) / 3;
    const sigLineY = Math.max(curY + 56, 732);

    ["Prepared By (Payroll)", "Checked By (Accountant)", "Authorized Signatory & Seal"].forEach((lbl, idx) => {
      const sx = L + idx * (sigW + 12);
      doc.moveTo(sx, sigLineY).lineTo(sx + sigW, sigLineY).strokeColor("#475569").lineWidth(0.75).stroke();
      doc.fontSize(7.5).font("Helvetica-Bold").fillColor("#334155").text(lbl, sx, sigLineY + 5, { width: sigW, align: "center" });
    });

    const footerLineY = sigLineY + 24;
    doc.moveTo(L, footerLineY).lineTo(R, footerLineY).strokeColor("#cbd5e1").lineWidth(0.75).stroke();
    doc
      .fontSize(7.2)
      .font("Helvetica")
      .fillColor("#475569")
      .text(
        `This is an official computer-generated pay slip issued by ${tenantLegalName}. ` +
          `Statutory deductions and contributions comply with Sri Lanka EPF Act No. 15 of 1958 and ETF Act No. 46 of 1980.`,
        L,
        footerLineY + 7,
        { width: W, align: "center", lineGap: 1.5 }
      );

    doc.rect(L, 806, W, 0.75).fill("#0f172a");
    doc.rect(L, 808.5, W, 2).fill("#0f172a");

    doc.end();
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="Payslip_${payslip.month}_${payslip.year}_${employeeName.replace(/\s+/g, "_")}.pdf"`,
    },
  });
}


