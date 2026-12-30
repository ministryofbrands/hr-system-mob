import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    let query = supabaseAdmin.from("fixed_assets").select("*").order("asset_code", { ascending: true });
    if (!session.isPlatformAdmin && session.companyId) {
      query = query.eq("company_id", session.companyId);
    }
    const { data, error } = await query;
    if (error) return NextResponse.json({ error: "Could not load fixed assets" }, { status: 500 });

    return NextResponse.json({ assets: data || [] });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const { assetCode, name, category, purchaseDate, costPrice, salvageValue, usefulLifeYears, method } = body;

    if (!name || !costPrice) {
      return NextResponse.json({ error: "Asset name and cost price are required" }, { status: 400 });
    }

    let targetCompanyId = session.companyId;
    if (!targetCompanyId) {
      const { data: firstCompany } = await supabaseAdmin.from("companies").select("id").limit(1).single();
      targetCompanyId = firstCompany?.id || null;
    }

    const cost = Number(costPrice);
    const salvage = Number(salvageValue || 0);
    const life = Math.max(1, Number(usefulLifeYears || 5));
    const annualDep = (cost - salvage) / life;
    const initialAccDep = Math.min(cost, annualDep); // 1st year depreciation
    const nbv = Math.max(0, cost - initialAccDep);

    const { data, error } = await supabaseAdmin
      .from("fixed_assets")
      .insert({
        company_id: targetCompanyId,
        asset_code: assetCode || `AST-${Math.floor(1000 + Math.random() * 9000)}`,
        name: String(name).trim(),
        category: category || "Office Equipment",
        purchase_date: purchaseDate || new Date().toISOString().slice(0, 10),
        cost_price: cost,
        salvage_value: salvage,
        useful_life_years: life,
        depreciation_method: method || "Straight-Line",
        accumulated_depreciation: initialAccDep,
        net_book_value: nbv,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ asset: data });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
