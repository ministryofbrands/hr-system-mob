import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// One route handles all seven reference lists — they're structurally
// identical (named lookup rows an HR/Super Admin manages), so a config
// table beats seven near-duplicate route files.
type EntityConfig = {
  table: string;
  orderBy: string;
  ascending?: boolean;
  // Fields accepted on create/update, with a light type coercion per field.
  fields: Record<string, "string" | "number" | "boolean" | "date" | "time">;
  required: string[];
  // If true, DELETE flips `active` to false instead of removing the row
  // (in-use values shouldn't vanish out from under existing employees).
  softDelete: boolean;
};

const ENTITIES: Record<string, EntityConfig> = {
  departments: {
    table: "departments",
    orderBy: "name",
    fields: { name: "string", description: "string", active: "boolean" },
    required: ["name"],
    softDelete: true,
  },
  branches: {
    table: "branches",
    orderBy: "name",
    fields: { name: "string", address: "string", city: "string", active: "boolean" },
    required: ["name"],
    softDelete: true,
  },
  designations: {
    table: "designations",
    orderBy: "title",
    fields: { title: "string", department: "string", active: "boolean" },
    required: ["title"],
    softDelete: true,
  },
  "employment-types": {
    table: "employment_types",
    orderBy: "name",
    fields: { name: "string", code: "string", active: "boolean" },
    required: ["name", "code"],
    softDelete: true,
  },
  "work-shifts": {
    table: "work_shifts",
    orderBy: "start_time",
    fields: { name: "string", start_time: "time", end_time: "time", grace_minutes: "number", active: "boolean" },
    required: ["name", "start_time", "end_time"],
    softDelete: true,
  },
  holidays: {
    table: "holidays",
    orderBy: "date",
    fields: { name: "string", date: "date", recurring_annually: "boolean", notes: "string" },
    required: ["name", "date"],
    softDelete: false, // holidays are a calendar — remove means remove
  },
  "leave-types": {
    table: "leave_types",
    orderBy: "name",
    fields: { name: "string", default_annual_days: "number", paid: "boolean", requires_approval: "boolean", active: "boolean" },
    required: ["name"],
    softDelete: true,
  },
};

function coerce(value: unknown, kind: EntityConfig["fields"][string]) {
  if (kind === "number") return Number(value);
  if (kind === "boolean") return Boolean(value);
  return typeof value === "string" ? value.trim() : value; // string / date / time all arrive as strings
}

function buildRow(config: EntityConfig, body: Record<string, unknown>): Record<string, unknown> | { error: string } {
  const row: Record<string, unknown> = {};
  for (const [field, kind] of Object.entries(config.fields)) {
    if (field in body) row[field] = coerce(body[field], kind);
  }
  for (const req of config.required) {
    if (row[req] === undefined || row[req] === "" || row[req] === null) {
      return { error: `"${req}" is required` };
    }
  }
  return row;
}

async function requireHrWrite() {
  const session = await getSession();
  if (!requireRole(session, ["super_admin"])) return null;
  return session;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ entity: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["super_admin"])) return NextResponse.json({ error: "Only Super Admin can view company settings" }, { status: 403 });
  if (!session!.companyId) return NextResponse.json({ items: [] });

  const { entity } = await params;
  const config = ENTITIES[entity];
  if (!config) return NextResponse.json({ error: "Unknown settings list" }, { status: 404 });

  const { data, error } = await supabaseAdmin
    .from(config.table)
    .select("*")
    .eq("company_id", session!.companyId)
    .order(config.orderBy, { ascending: config.ascending ?? true });
  if (error) return NextResponse.json({ error: "Could not load list" }, { status: 500 });

  return NextResponse.json({ items: data });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ entity: string }> }) {
  const session = await requireHrWrite();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!session.companyId) return NextResponse.json({ error: "Platform admins can't manage a company's settings" }, { status: 400 });

  const { entity } = await params;
  const config = ENTITIES[entity];
  if (!config) return NextResponse.json({ error: "Unknown settings list" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const row = buildRow(config, body);
  if ("error" in row) return NextResponse.json(row, { status: 400 });
  row.created_by = session.sub;
  row.company_id = session.companyId;

  const { data, error } = await supabaseAdmin.from(config.table).insert(row).select("*").single();
  if (error) {
    const msg = error.code === "23505" ? "That name already exists" : "Could not create item";
    return NextResponse.json({ error: msg }, { status: error.code === "23505" ? 409 : 500 });
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session.sub,
    actor_name: session.name,
    action: `company_settings.${entity}.create`,
    target: data.id,
    meta: row,
  });

  return NextResponse.json({ item: data }, { status: 201 });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ entity: string }> }) {
  const session = await requireHrWrite();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { entity } = await params;
  const config = ENTITIES[entity];
  if (!config) return NextResponse.json({ error: "Unknown settings list" }, { status: 404 });

  if (!session.companyId) return NextResponse.json({ error: "Platform admins can't manage a company's settings" }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const { id, ...rest } = body;
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const row: Record<string, unknown> = {};
  for (const [field, kind] of Object.entries(config.fields)) {
    if (field in rest) row[field] = coerce(rest[field], kind);
  }
  if (Object.keys(row).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });

  const { data, error } = await supabaseAdmin
    .from(config.table)
    .update(row)
    .eq("id", id)
    .eq("company_id", session.companyId)
    .select("*")
    .single();
  if (error) {
    const msg = error.code === "23505" ? "That name already exists" : "Could not update item";
    return NextResponse.json({ error: msg }, { status: error.code === "23505" ? 409 : 500 });
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session.sub,
    actor_name: session.name,
    action: `company_settings.${entity}.update`,
    target: id,
    meta: row,
  });

  return NextResponse.json({ item: data });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ entity: string }> }) {
  const session = await requireHrWrite();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { entity } = await params;
  const config = ENTITIES[entity];
  if (!config) return NextResponse.json({ error: "Unknown settings list" }, { status: 404 });

  if (!session.companyId) return NextResponse.json({ error: "Platform admins can't manage a company's settings" }, { status: 400 });
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  if (config.softDelete) {
    const { error } = await supabaseAdmin.from(config.table).update({ active: false }).eq("id", id).eq("company_id", session.companyId);
    if (error) return NextResponse.json({ error: "Could not deactivate item" }, { status: 500 });
  } else {
    const { error } = await supabaseAdmin.from(config.table).delete().eq("id", id).eq("company_id", session.companyId);
    if (error) return NextResponse.json({ error: "Could not delete item" }, { status: 500 });
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session.sub,
    actor_name: session.name,
    action: `company_settings.${entity}.delete`,
    target: id,
  });

  return NextResponse.json({ ok: true });
}
