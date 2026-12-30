import { describe, it, expect } from "vitest";

function validateExpenseInput(input: { title?: string; amount?: any }) {
  if (!input.title || !input.title.trim()) {
    return { valid: false, error: "Title is required" };
  }
  if (
    input.amount === undefined ||
    input.amount === null ||
    input.amount === "" ||
    isNaN(Number(input.amount))
  ) {
    return { valid: false, error: "Valid Amount is required" };
  }
  return { valid: true, error: null };
}

function calculateNetProfitLoss(entries: Array<{ amount: number; entry_type?: "Expense" | "Income" }>) {
  const totalIncome = entries
    .filter((e) => e.entry_type === "Income")
    .reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
  const totalExpenses = entries
    .filter((e) => (e.entry_type || "Expense") === "Expense")
    .reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
  const netProfitLoss = totalIncome - totalExpenses;
  const isProfit = netProfitLoss >= 0;
  return { totalIncome, totalExpenses, netProfitLoss, isProfit };
}

describe("Expense & Income Recording Validation", () => {
  it("rejects empty title", () => {
    const res = validateExpenseInput({ title: "   ", amount: 5000 });
    expect(res.valid).toBe(false);
    expect(res.error).toBe("Title is required");
  });

  it("rejects missing title", () => {
    const res = validateExpenseInput({ amount: 5000 });
    expect(res.valid).toBe(false);
    expect(res.error).toBe("Title is required");
  });

  it("rejects invalid or missing amount", () => {
    expect(validateExpenseInput({ title: "Test", amount: "" }).valid).toBe(false);
    expect(validateExpenseInput({ title: "Test", amount: undefined }).valid).toBe(false);
    expect(validateExpenseInput({ title: "Test", amount: "abc" }).valid).toBe(false);
  });

  it("accepts valid title and numeric amount", () => {
    const res1 = validateExpenseInput({ title: "Office Supplies", amount: 15000 });
    expect(res1.valid).toBe(true);

    const res2 = validateExpenseInput({ title: "Petty Cash", amount: "2500" });
    expect(res2.valid).toBe(true);

    const res3 = validateExpenseInput({ title: "Zero Cost Item", amount: 0 });
    expect(res3.valid).toBe(true);
  });

  it("calculates Net Profit correctly when Income exceeds Expenses", () => {
    const entries = [
      { amount: 500000, entry_type: "Income" as const },
      { amount: 120000, entry_type: "Expense" as const },
      { amount: 80000, entry_type: "Expense" as const },
    ];
    const res = calculateNetProfitLoss(entries);
    expect(res.totalIncome).toBe(500000);
    expect(res.totalExpenses).toBe(200000);
    expect(res.netProfitLoss).toBe(300000);
    expect(res.isProfit).toBe(true);
  });

  it("calculates Net Loss / Deficit correctly when Expenses exceed Income", () => {
    const entries = [
      { amount: 150000, entry_type: "Income" as const },
      { amount: 250000, entry_type: "Expense" as const },
      { amount: 100000, entry_type: "Expense" as const },
    ];
    const res = calculateNetProfitLoss(entries);
    expect(res.totalIncome).toBe(150000);
    expect(res.totalExpenses).toBe(350000);
    expect(res.netProfitLoss).toBe(-200000);
    expect(res.isProfit).toBe(false);
  });

  it("strictly segregates Income entries from Expenses entries by activeTab", () => {
    const dataset = [
      { id: "1", title: "Client Retainer Payout", amount: 250000, entry_type: "Income" as const },
      { id: "2", title: "Office Rent & Utilities", amount: 80000, entry_type: "Expense" as const },
      { id: "3", title: "Software Subscription", amount: 15000, entry_type: "Expense" as const },
      { id: "4", title: "Consulting Service Inflow", amount: 120000, entry_type: "Income" as const },
    ];

    function filterByTab(tab: "expenses" | "income" | "analytics") {
      return dataset.filter((item) => {
        if (tab === "expenses" && item.entry_type === "Income") return false;
        if (tab === "income" && item.entry_type !== "Income") return false;
        return true;
      });
    }

    const expenseTabItems = filterByTab("expenses");
    expect(expenseTabItems.length).toBe(2);
    expect(expenseTabItems.every((e) => e.entry_type !== "Income")).toBe(true);
    expect(expenseTabItems.reduce((acc, curr) => acc + curr.amount, 0)).toBe(95000);

    const incomeTabItems = filterByTab("income");
    expect(incomeTabItems.length).toBe(2);
    expect(incomeTabItems.every((e) => e.entry_type === "Income")).toBe(true);
    expect(incomeTabItems.reduce((acc, curr) => acc + curr.amount, 0)).toBe(370000);

    const analyticsTabItems = filterByTab("analytics");
    expect(analyticsTabItems.length).toBe(4);
  });

  it("correctly identifies Income entries via notes tag or income categories when DB entry_type is null", () => {
    const INCOME_CATS = [
      "Client Retainer & Services",
      "Product Sales & Subscriptions",
      "Consulting & Advisory",
      "Investment & Grant Inflow",
      "Commission & Royalties",
      "Other Income",
    ];

    function getEntryType(item: { entry_type?: string | null; notes?: string | null; category: string }): "Expense" | "Income" {
      if (item.entry_type === "Income") return "Income";
      if (item.notes?.includes("[ENTRY_TYPE: Income]") || item.notes?.includes("[INCOME]")) return "Income";
      if (INCOME_CATS.includes(item.category)) return "Income";
      return "Expense";
    }

    expect(getEntryType({ category: "Office Supplies", notes: "Monthly stationery [ENTRY_TYPE: Income]" })).toBe("Income");
    expect(getEntryType({ category: "Client Retainer & Services", notes: "Regular retainer" })).toBe("Income");
    expect(getEntryType({ category: "Office Supplies", notes: "Standard expense" })).toBe("Expense");
  });

  it("calculates real Petty Cash float with user-customized monthly float limit", () => {
    const customVaultLimit = 75000;
    const currentMonthStr = "2026-09";
    const cashExpenses = [
      { amount: 15000, payment_method: "Cash / Petty Cash", expense_date: "2026-09-02" },
      { amount: 25000, payment_method: "Cash", expense_date: "2026-09-04" },
      { amount: 10000, payment_method: "Cash", expense_date: "2026-08-15" }, // previous month
    ];

    const monthlyCashExpenses = cashExpenses.filter(
      (e) => (e.payment_method === "Cash / Petty Cash" || e.payment_method === "Cash") && e.expense_date.startsWith(currentMonthStr)
    );
    const monthlySpent = monthlyCashExpenses.reduce((acc, curr) => acc + curr.amount, 0);
    const availableFloat = Math.max(0, customVaultLimit - monthlySpent);

    expect(monthlySpent).toBe(40000);
    expect(availableFloat).toBe(35000); // 75,000 - 40,000 = 35,000
  });
});


