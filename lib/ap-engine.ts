/**
 * MOB HR Enterprise Accounts Payable Centralized Calculation Engine
 * Reusable backend business logic for AP aging, payment terms, 3-way matching,
 * duplicate detection, budget control, GL journal posting, and cash forecasting.
 */

export interface ApAgingBucketResult {
  current: number;
  days1_30: number;
  days31_60: number;
  days61_90: number;
  days91_120: number;
  days120Plus: number;
  totalOutstanding: number;
}

export interface ThreeWayMatchResult {
  status: "MATCH_PASSED" | "MATCH_FAILED" | "PENDING_REVIEW";
  reason: string;
  quantityMismatch: boolean;
  priceMismatch: boolean;
  varianceAmount: number;
}

export interface DuplicateDetectionResult {
  isDuplicate: boolean;
  confidence: number;
  existingInvoiceNumber?: string;
  reason?: string;
}

export interface PaymentApprovalRequirement {
  requiredRole: "accountant" | "hr_director" | "cfo";
  tierName: string;
  requiresDualSignoff: boolean;
}

/**
 * 1. Payment Terms & Due Date Engine
 * Centralized calculation of due dates based on standard vendor terms.
 */
export function calculateDueDate(invoiceDateStr: string, terms: string): string {
  const baseDate = invoiceDateStr ? new Date(invoiceDateStr) : new Date();
  if (isNaN(baseDate.getTime())) return new Date().toISOString().slice(0, 10);

  let addDays = 30; // default Net 30
  const normalizedTerms = (terms || "").toLowerCase().trim();

  if (normalizedTerms.includes("immediate") || normalizedTerms.includes("due on receipt")) {
    addDays = 0;
  } else if (normalizedTerms.includes("7")) {
    addDays = 7;
  } else if (normalizedTerms.includes("15")) {
    addDays = 15;
  } else if (normalizedTerms.includes("30")) {
    addDays = 30;
  } else if (normalizedTerms.includes("45")) {
    addDays = 45;
  } else if (normalizedTerms.includes("60")) {
    addDays = 60;
  } else if (normalizedTerms.includes("90")) {
    addDays = 90;
  }

  const result = new Date(baseDate.getTime() + addDays * 24 * 60 * 60 * 1000);
  return result.toISOString().slice(0, 10);
}

/**
 * 2. AP Aging Calculation Engine
 * Groups unpaid balances into strict standard aging buckets.
 */
export function calculateApAging(
  invoices: Array<{ due_date: string; total_amount: number; paid_amount?: number; status?: string }>,
  asOfDateStr?: string
): ApAgingBucketResult {
  const asOf = asOfDateStr ? new Date(asOfDateStr).getTime() : Date.now();

  const res: ApAgingBucketResult = {
    current: 0,
    days1_30: 0,
    days31_60: 0,
    days61_90: 0,
    days91_120: 0,
    days120Plus: 0,
    totalOutstanding: 0,
  };

  (invoices || []).forEach((inv) => {
    if (inv.status === "Paid" || inv.status === "Cancelled") return;
    const balance = Number(inv.total_amount || 0) - Number(inv.paid_amount || 0);
    if (balance <= 0) return;

    res.totalOutstanding += balance;
    const dueTime = new Date(inv.due_date).getTime();
    const diffDays = Math.floor((asOf - dueTime) / (1000 * 3600 * 24));

    if (diffDays <= 0) {
      res.current += balance;
    } else if (diffDays <= 30) {
      res.days1_30 += balance;
    } else if (diffDays <= 60) {
      res.days31_60 += balance;
    } else if (diffDays <= 90) {
      res.days61_90 += balance;
    } else if (diffDays <= 120) {
      res.days91_120 += balance;
    } else {
      res.days120Plus += balance;
    }
  });

  return res;
}

/**
 * 3. Three-Way Matching Engine (PO vs Goods/Service Receipt vs Vendor Invoice)
 */
export function perform3WayMatch(
  po: { po_number: string; unit_price: number; quantity_total: number; total_amount: number } | null,
  receipt: { quantity_received: number } | null,
  invoice: { items_quantity?: number; total_amount: number; subtotal?: number }
): ThreeWayMatchResult {
  if (!po) {
    return {
      status: "PENDING_REVIEW",
      reason: "No reference PO found. Manual 3-way match verification required.",
      quantityMismatch: false,
      priceMismatch: false,
      varianceAmount: 0,
    };
  }

  const invoiceQty = Number(invoice.items_quantity || 1);
  const receivedQty = receipt ? Number(receipt.quantity_received || 0) : Number(po.quantity_total || 0);
  const poUnitPrice = Number(po.unit_price || 0);
  const invoiceSubtotal = Number(invoice.subtotal || invoice.total_amount || 0);

  const quantityMismatch = invoiceQty > receivedQty;
  const expectedSubtotal = invoiceQty * poUnitPrice;
  const priceMismatch = poUnitPrice > 0 && Math.abs(invoiceSubtotal - expectedSubtotal) > 1.0;

  if (quantityMismatch && priceMismatch) {
    return {
      status: "MATCH_FAILED",
      reason: `MATCH FAILED: Invoice quantity (${invoiceQty}) exceeds goods receipt (${receivedQty}) and price per unit differs.`,
      quantityMismatch: true,
      priceMismatch: true,
      varianceAmount: Math.abs(invoiceSubtotal - expectedSubtotal),
    };
  } else if (quantityMismatch) {
    return {
      status: "MATCH_FAILED",
      reason: `MATCH FAILED: Invoice quantity (${invoiceQty} units) exceeds confirmed Goods Receipt (${receivedQty} units) by ${invoiceQty - receivedQty} units.`,
      quantityMismatch: true,
      priceMismatch: false,
      varianceAmount: (invoiceQty - receivedQty) * poUnitPrice,
    };
  } else if (priceMismatch) {
    return {
      status: "MATCH_FAILED",
      reason: `MATCH FAILED: Invoice unit pricing produces LKR ${invoiceSubtotal.toLocaleString()} vs PO expected LKR ${expectedSubtotal.toLocaleString()}.`,
      quantityMismatch: false,
      priceMismatch: true,
      varianceAmount: Math.abs(invoiceSubtotal - expectedSubtotal),
    };
  }

  return {
    status: "MATCH_PASSED",
    reason: "3-Way Match Verification Passed: PO, Goods Receipt, and Invoice quantities & pricing match.",
    quantityMismatch: false,
    priceMismatch: false,
    varianceAmount: 0,
  };
}

/**
 * 4. Duplicate Invoice Detection Engine
 */
export function detectDuplicateInvoice(
  existingInvoices: Array<{ id: string; vendor_id: string; invoice_number: string; total_amount: number; invoice_date: string }>,
  newInvoice: { vendor_id?: string; invoice_number: string; total_amount: number; invoice_date?: string }
): DuplicateDetectionResult {
  const normNum = (newInvoice.invoice_number || "").toLowerCase().trim();
  const newAmt = Number(newInvoice.total_amount || 0);

  for (const inv of existingInvoices) {
    const existingNum = (inv.invoice_number || "").toLowerCase().trim();
    const existingAmt = Number(inv.total_amount || 0);

    // Exact Match
    if (existingNum === normNum && (inv.vendor_id === newInvoice.vendor_id || !newInvoice.vendor_id)) {
      return {
        isDuplicate: true,
        confidence: 99.0,
        existingInvoiceNumber: inv.invoice_number,
        reason: `Duplicate detected: Invoice #${inv.invoice_number} already exists for this vendor.`,
      };
    }

    // Fuzzy Match: Same Vendor + Same Amount within recent period
    if (inv.vendor_id === newInvoice.vendor_id && Math.abs(existingAmt - newAmt) < 0.01 && existingAmt > 0) {
      return {
        isDuplicate: true,
        confidence: 85.0,
        existingInvoiceNumber: inv.invoice_number,
        reason: `Possible Duplicate: Invoice #${inv.invoice_number} has the exact same total amount (LKR ${newAmt.toLocaleString()}).`,
      };
    }
  }

  return { isDuplicate: false, confidence: 0 };
}

/**
 * 5. Payment Approval Threshold Evaluator
 */
export function evaluatePaymentApprovalLevel(
  amount: number,
  customThresholds?: Array<{ threshold_name: string; max_amount: number; required_role: string }>
): PaymentApprovalRequirement {
  if (customThresholds && customThresholds.length > 0) {
    const sorted = [...customThresholds].sort((a, b) => a.max_amount - b.max_amount);
    for (const t of sorted) {
      if (amount <= Number(t.max_amount)) {
        return {
          requiredRole: t.required_role as any,
          tierName: t.threshold_name,
          requiresDualSignoff: t.required_role === "cfo",
        };
      }
    }
  }

  // Default Standard Thresholds:
  // Up to 100,000 LKR -> Accountant
  // 100,000 to 1,000,000 LKR -> HR Director / Finance Manager
  // Above 1,000,000 LKR -> CFO / Authorized Approver
  if (amount <= 100000) {
    return { requiredRole: "accountant", tierName: "Standard Payment (< LKR 100K)", requiresDualSignoff: false };
  } else if (amount <= 1000000) {
    return { requiredRole: "hr_director", tierName: "Medium Value Payment (LKR 100K - 1M)", requiresDualSignoff: false };
  } else {
    return { requiredRole: "cfo", tierName: "High Value Executive Approval (> LKR 1M)", requiresDualSignoff: true };
  }
}

/**
 * 6. Cash Flow Impact Calculator
 */
export function calculateCashFlowForecast(
  currentCashBalance: number,
  expectedReceivables: number,
  approvedPayables: number,
  upcomingPayroll: number,
  statutoryTaxes: number
) {
  const totalOutflows = approvedPayables + upcomingPayroll + statutoryTaxes;
  const projectedCash = currentCashBalance + expectedReceivables - totalOutflows;

  return {
    currentCashBalance,
    expectedReceivables,
    approvedPayables,
    upcomingPayroll,
    statutoryTaxes,
    totalOutflows,
    projectedCash,
    cashSurplusDeficit: projectedCash - currentCashBalance,
    healthStatus: projectedCash > 500000 ? "HEALTHY" : projectedCash > 0 ? "WARNING" : "CRITICAL_DEFICIT",
  };
}

/**
 * 7. Commercial Bank Bulk Export Generator (CSV format for Sri Lanka Commercial Bank Direct Debit / Payroll / Supplier Payments)
 */
export function generateCommercialBankBulkFile(
  payments: Array<{ payment_no: string; vendor_name: string; bank_account: string; bank_name?: string; bank_branch?: string; amount: number; reference_no?: string }>
): string {
  const headers = ["Transaction Ref", "Beneficiary Name", "Beneficiary Bank Code", "Beneficiary Branch", "Beneficiary Account No", "Amount (LKR)", "Payment Details"];
  const rows = payments.map((p) => [
    p.payment_no || "PAY-BATCH",
    `"${(p.vendor_name || "Vendor").replace(/"/g, '""')}"`,
    "7010", // Standard Commercial Bank Code
    `"${p.bank_branch || "Main Branch"}"`,
    `"${p.bank_account || "1010000000"}"`,
    Number(p.amount || 0).toFixed(2),
    `"${(p.reference_no || "AP Settlement").replace(/"/g, '""')}"`,
  ]);

  return [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
}
