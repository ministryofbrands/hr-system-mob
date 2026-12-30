import { describe, it, expect } from "vitest";

describe("Expenses Date Range & Petty Cash Filtering", () => {
  const sampleExpenses = [
    { id: "1", title: "Internet Bill", expense_date: "2026-09-05", amount: 12000, entry_type: "Expense", payment_method: "Bank Transfer" },
    { id: "2", title: "Office Snacks", expense_date: "2026-09-12", amount: 3500, entry_type: "Expense", payment_method: "Cash / Petty Cash" },
    { id: "3", title: "Client Retainer", expense_date: "2026-09-15", amount: 150000, entry_type: "Income", payment_method: "Bank Transfer" },
    { id: "4", title: "Taxi Reimbursement", expense_date: "2026-10-02", amount: 2500, entry_type: "Expense", payment_method: "Cash / Petty Cash" },
    { id: "5", title: "Software License", expense_date: "2026-10-18", amount: 45000, entry_type: "Expense", payment_method: "Corporate Credit Card" },
  ];

  it("filters correctly by custom date range (From Date to To Date)", () => {
    const startDate = "2026-09-01";
    const endDate = "2026-09-30";
    const filtered = sampleExpenses.filter(e => e.expense_date >= startDate && e.expense_date <= endDate);
    expect(filtered).toHaveLength(3);
    expect(filtered.map(e => e.id)).toEqual(["1", "2", "3"]);
  });

  it("filters correctly across month boundaries", () => {
    const startDate = "2026-09-10";
    const endDate = "2026-10-05";
    const filtered = sampleExpenses.filter(e => e.expense_date >= startDate && e.expense_date <= endDate);
    expect(filtered).toHaveLength(3);
    expect(filtered.map(e => e.id)).toEqual(["2", "3", "4"]);
  });

  it("returns all records when date filter is cleared (Make It All)", () => {
    const startDate: string = "";
    const endDate: string = "";
    const selectedMonth = "all";
    const filtered = sampleExpenses.filter(item => {
      if (startDate && item.expense_date < startDate) return false;
      if (endDate && item.expense_date > endDate) return false;
      if (!startDate && !endDate && selectedMonth !== "all") {
        return item.expense_date.startsWith(selectedMonth);
      }
      return true;
    });
    expect(filtered).toHaveLength(5);
  });

  it("computes Petty Cash available balance based on custom float limit and disbursed amount", () => {
    const floatLimit = 50000;
    const septemberCashSpent = sampleExpenses
      .filter(e => e.payment_method.includes("Petty Cash") && e.expense_date.startsWith("2026-09"))
      .reduce((sum, e) => sum + e.amount, 0);

    expect(septemberCashSpent).toBe(3500);
    expect(floatLimit - septemberCashSpent).toBe(46500);
  });
});
