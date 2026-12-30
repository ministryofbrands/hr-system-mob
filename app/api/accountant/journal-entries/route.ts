import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin", "hr_director"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { data: entries, error } = await supabaseAdmin
      .from("journal_entries")
      .select("*, lines:journal_entry_lines(*, account:chart_of_accounts(account_code, account_name)), creator:users!journal_entries_created_by_fkey(name)")
      .eq("company_id", session.companyId)
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ entries: entries || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Only Senior Accountant or System Admin can post journal entries" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { reference, description, entry_date, lines, action } = body;

    // Action = 'create_draft' | 'post' | 'reverse'
    if (action === "reverse") {
      const { entry_id } = body;
      const { data: original, error: origErr } = await supabaseAdmin
        .from("journal_entries")
        .select("*, lines:journal_entry_lines(*)")
        .eq("id", entry_id)
        .single();

      if (origErr || !original) return NextResponse.json({ error: "Original entry not found" }, { status: 404 });

      // Create reversing entry with swapped debits & credits
      const revNumber = `REV-${original.entry_number}`;
      const { data: revEntry, error: revErr } = await supabaseAdmin
        .from("journal_entries")
        .insert({
          company_id: session.companyId,
          entry_number: revNumber,
          entry_date: new Date().toISOString().slice(0, 10),
          reference: `Reversal of ${original.entry_number}`,
          description: `Reversal entry for ${original.description}`,
          status: "Posted",
          total_debit: original.total_credit,
          total_credit: original.total_debit,
          created_by: session.sub,
          posted_by: session.sub,
          posted_at: new Date().toISOString(),
        })
        .select("*")
        .single();

      if (revErr || !revEntry) return NextResponse.json({ error: "Could not create reversal entry" }, { status: 500 });

      const revLines = (original.lines || []).map((l: any) => ({
        journal_entry_id: revEntry.id,
        account_id: l.account_id,
        debit: l.credit,
        credit: l.debit,
        description: `Reversal: ${l.description || ""}`,
      }));

      await supabaseAdmin.from("journal_entry_lines").insert(revLines);
      await supabaseAdmin.from("journal_entries").update({ status: "Reversed" }).eq("id", entry_id);

      return NextResponse.json({ success: true, entry: revEntry });
    }

    if (!Array.isArray(lines) || lines.length < 2) {
      return NextResponse.json({ error: "Journal entry must have at least 2 lines (at least 1 debit and 1 credit)" }, { status: 400 });
    }

    let totalDebit = 0;
    let totalCredit = 0;

    for (const line of lines) {
      totalDebit += Number(line.debit) || 0;
      totalCredit += Number(line.credit) || 0;
    }

    totalDebit = Math.round(totalDebit * 100) / 100;
    totalCredit = Math.round(totalCredit * 100) / 100;

    const isPosted = action === "post";

    // STRICT DOUBLE-ENTRY ENFORCEMENT: DEBIT MUST EQUAL CREDIT TO POST!
    if (isPosted && Math.abs(totalDebit - totalCredit) > 0.01) {
      return NextResponse.json({
        error: `Unbalanced double-entry journal! Total Debit (LKR ${totalDebit.toLocaleString()}) does not equal Total Credit (LKR ${totalCredit.toLocaleString()}). Debit must equal Credit.`,
      }, { status: 400 });
    }

    const entryNumber = `JV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const { data: createdEntry, error: insertErr } = await supabaseAdmin
      .from("journal_entries")
      .insert({
        company_id: session.companyId,
        entry_number: entryNumber,
        entry_date: entry_date || new Date().toISOString().slice(0, 10),
        reference: reference || "",
        description: description || "",
        status: isPosted ? "Posted" : "Draft",
        total_debit: totalDebit,
        total_credit: totalCredit,
        created_by: session.sub,
        posted_by: isPosted ? session.sub : null,
        posted_at: isPosted ? new Date().toISOString() : null,
      })
      .select("*")
      .single();

    if (insertErr || !createdEntry) {
      return NextResponse.json({ error: insertErr?.message || "Could not insert journal entry" }, { status: 500 });
    }

    const lineInserts = lines.map((l: any) => ({
      journal_entry_id: createdEntry.id,
      account_id: l.account_id,
      debit: Number(l.debit) || 0,
      credit: Number(l.credit) || 0,
      description: l.description || "",
    }));

    await supabaseAdmin.from("journal_entry_lines").insert(lineInserts);

    return NextResponse.json({ success: true, entry: createdEntry });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
