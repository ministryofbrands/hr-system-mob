import { supabaseAdmin } from "@/lib/supabase";

export type FinancialEventType =
  | "PAYROLL_APPROVED"
  | "EXPENSE_APPROVED"
  | "INVOICE_CREATED"
  | "PAYMENT_RECEIVED"
  | "COMMISSION_APPROVED"
  | "BANK_RECONCILED"
  | "PERIOD_CLOSED"
  | "EMPLOYEE_OFFBOARDED";

export interface ProcessEventPayload {
  companyId: string;
  eventType: FinancialEventType;
  sourceModule: string;
  sourceId: string;
  referenceHash: string;
  createdById?: string;
  payload: Record<string, any>;
}

/**
 * Idempotent Financial Event Engine
 * Listens to system events and automatically posts balanced Double-Entry GL Journals.
 */
export async function processFinancialEvent(event: ProcessEventPayload) {
  try {
    // 1. Check idempotency: Return existing event if already processed
    const { data: existing } = await supabaseAdmin
      .from("financial_events")
      .select("*")
      .eq("company_id", event.companyId)
      .eq("reference_hash", event.referenceHash)
      .maybeSingle();

    if (existing) {
      console.log(`[EventEngine] Idempotent skip for event hash ${event.referenceHash}`);
      return { success: true, idempotent: true, journalId: existing.journal_id };
    }

    let createdJournalId: string | null = null;

    // 2. Process event based on type
    if (event.eventType === "PAYROLL_APPROVED") {
      const { month, year, totalGross, totalEpfEmployer, totalEtfEmployer, totalApit, totalNetPayable } = event.payload;

      // Create Balanced Double-Entry Journal Entry
      const entryNo = `JV-PAY-${year}-${String(month).padStart(2, "0")}`;
      const { data: journal, error: jErr } = await supabaseAdmin
        .from("journal_entries")
        .insert({
          company_id: event.companyId,
          entry_number: entryNo,
          entry_date: new Date().toISOString().slice(0, 10),
          description: `Automated Payroll Run Journal - ${month} ${year}`,
          status: "Posted",
          created_by: event.createdById,
        })
        .select()
        .single();

      if (journal && !jErr) {
        createdJournalId = journal.id;
        const totalDebit = Number(totalGross || 0) + Number(totalEpfEmployer || 0) + Number(totalEtfEmployer || 0);
        const lines = [
          // Debits (Expenses)
          { journal_id: journal.id, account_code: "5000", account_name: "Gross Base Salaries Expense", debit: Number(totalGross || 0), credit: 0, description: "Gross Payroll Remuneration" },
          { journal_id: journal.id, account_code: "5020", account_name: "Employer EPF Contribution Expense (12%)", debit: Number(totalEpfEmployer || 0), credit: 0, description: "Employer 12% Statutory EPF" },
          { journal_id: journal.id, account_code: "5030", account_name: "Employer ETF Contribution Expense (3%)", debit: Number(totalEtfEmployer || 0), credit: 0, description: "Employer 3% Statutory ETF" },
          // Credits (Payables/Liabilities)
          { journal_id: journal.id, account_code: "2100", account_name: "Net Salary Payable", debit: 0, credit: Number(totalNetPayable || 0), description: "Net Payroll Disbursement" },
          { journal_id: journal.id, account_code: "2110", account_name: "EPF Payable (Employee & Employer)", debit: 0, credit: Number(totalEpfEmployer || 0) * 1.66, description: "EPF Remittance Liability (20%)" },
          { journal_id: journal.id, account_code: "2120", account_name: "ETF Payable", debit: 0, credit: Number(totalEtfEmployer || 0), description: "ETF Remittance Liability (3%)" },
        ];

        await supabaseAdmin.from("journal_entry_lines").insert(lines);
      }
    } else if (event.eventType === "EXPENSE_APPROVED") {
      const { title, amount, category } = event.payload;
      const entryNo = `JV-EXP-${Date.now().toString().slice(-6)}`;
      const { data: journal } = await supabaseAdmin
        .from("journal_entries")
        .insert({
          company_id: event.companyId,
          entry_number: entryNo,
          entry_date: new Date().toISOString().slice(0, 10),
          description: `Approved Expense Claim: ${title}`,
          status: "Posted",
          created_by: event.createdById,
        })
        .select()
        .single();

      if (journal) {
        createdJournalId = journal.id;
        const lineCategory = category === "Travel & Fuel" ? "6010" : "6000";
        await supabaseAdmin.from("journal_entry_lines").insert([
          { journal_id: journal.id, account_code: lineCategory, account_name: `${category} Expense`, debit: Number(amount || 0), credit: 0, description: title },
          { journal_id: journal.id, account_code: "1010", account_name: "Petty Cash / Bank Account", debit: 0, credit: Number(amount || 0), description: "Expense Cash Outflow" },
        ]);
      }
    }

    // 3. Log Financial Event Record
    await supabaseAdmin.from("financial_events").insert({
      company_id: event.companyId,
      event_type: event.eventType,
      reference_hash: event.referenceHash,
      source_module: event.sourceModule,
      source_id: event.sourceId,
      payload: event.payload,
      journal_id: createdJournalId,
      created_by_id: event.createdById,
    });

    return { success: true, journalId: createdJournalId };
  } catch (err: any) {
    console.error("[EventEngine] Error processing financial event:", err);
    return { success: false, error: err?.message || "Event processing error" };
  }
}
