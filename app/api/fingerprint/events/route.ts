/**
 * POST /api/fingerprint/events
 *
 * Polls the Hikvision device for new access events (same as gym systems),
 * maps employeeNo → users.employee_code, records attendance via processBiometricPunch,
 * and returns events for the fingerprint kiosk / attendance UI.
 *
 * Body: { since?: ISO string }
 */
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { fetchEvents } from "@/lib/hikvision";
import { deviceTimeToUtcIso, getUtcBoundsForColomboDateRange } from "@/lib/datetime";
import { processBiometricPunch } from "@/lib/biometric";
import { getColomboDate, getColomboTime } from "@/lib/time";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const processedCache = new Map<string, number>();

function isRecentlyProcessed(empNo: string, eventTime: string): boolean {
  const key = `${empNo}_${eventTime}`;
  const now = Date.now();

  for (const [k, timestamp] of processedCache.entries()) {
    if (now - timestamp > 120_000) processedCache.delete(k);
  }

  if (processedCache.has(key)) return true;
  processedCache.set(key, now);
  return false;
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Any authenticated user can trigger sync so punches appear while staff have
  // /attendance open — punches are still scoped to the session company.
  const body = await req.json().catch(() => ({}));
  let since = (body as { since?: string }).since;
  const companyId =
    (body as { companyId?: string }).companyId ||
    session.companyId ||
    process.env.HIKVISION_COMPANY_ID ||
    undefined;

  if (!since) {
    // Gym-style: pull from start of Colombo day so punches are not missed
    // when the page was closed. Replay-safe via check-in/out time dedupe below.
    const today = getColomboDate();
    since = getUtcBoundsForColomboDateRange(today, today).start;
  }

  console.log(`[fingerprint/events] Fetching events since: ${since}`);

  const result = await fetchEvents(since, 500);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 502 });
  }

  const raw = result.data;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eventList: any[] =
    raw?.AcsEvent?.InfoList ||
    raw?.AcsEventCond?.InfoList ||
    (Array.isArray(raw) ? raw : []);

  console.log(`[fingerprint/events] Device returned ${eventList.length} events`);

  if (eventList.length === 0) {
    return NextResponse.json({ ok: true, events: [] });
  }

  const processedEvents = [];

  for (const ev of eventList) {
    const empNo = String(ev.employeeNoString || ev.employeeNo || "").trim();
    if (!empNo) continue;

    const eventTime = deviceTimeToUtcIso(ev.time || "");
    const eventDate = new Date(eventTime);
    const punchDate = getColomboDate(eventDate);
    const punchTime = getColomboTime(eventDate);

    if (isRecentlyProcessed(empNo, eventTime)) {
      console.log(`[fingerprint/events] Duplicate skipped (in-memory): ${empNo} @ ${eventTime}`);
      continue;
    }

    // Resolve employee first so we can skip DB duplicates before writing
    let userQuery = supabaseAdmin
      .from("users")
      .select("id, name, employee_code, account_status, company_id")
      .eq("account_status", "active")
      .or(
        `employee_code.eq.${empNo},employee_code.ilike.%-${empNo},employee_code.ilike.%${empNo}%`
      )
      .limit(5);

    if (companyId) {
      userQuery = userQuery.eq("company_id", companyId);
    }

    const { data: candidates } = await userQuery;
    const found =
      candidates?.find((u) => u.employee_code === empNo) ||
      candidates?.find((u) => u.employee_code?.endsWith(`-${empNo}`)) ||
      candidates?.[0];

    if (!found) {
      processedEvents.push({
        employeeNo: empNo,
        memberName: null,
        memberId: null,
        time: eventTime,
        status: "unknown" as const,
        action: undefined,
        attendanceStatus: "Employee not found",
        eventType: ev.eventType || ev.minor,
      });
      continue;
    }

    const { data: existing } = await supabaseAdmin
      .from("attendance")
      .select("id, check_in, check_out")
      .eq("user_id", found.id)
      .eq("date", punchDate)
      .maybeSingle();

    if (existing) {
      const punchMins = timeToMinutes(punchTime);
      const inMins = existing.check_in ? timeToMinutes(existing.check_in) : null;
      const outMins = existing.check_out ? timeToMinutes(existing.check_out) : null;
      const nearIn = inMins !== null && Math.abs(inMins - punchMins) <= 2;
      const nearOut = outMins !== null && Math.abs(outMins - punchMins) <= 2;
      if (nearIn || nearOut) {
        processedEvents.push({
          employeeNo: empNo,
          memberName: found.name,
          memberId: found.id,
          time: eventTime,
          status: "granted" as const,
          action: nearOut ? "check_out" : "check_in",
          attendanceStatus: "already_recorded",
          eventType: ev.eventType || ev.minor,
        });
        continue;
      }

      // Replay protection: ignore punches that are not newer than the latest
      // recorded punch (prevents morning check-in events becoming check-outs).
      const latestMins = outMins ?? inMins;
      if (latestMins !== null && punchMins <= latestMins + 2) {
        processedEvents.push({
          employeeNo: empNo,
          memberName: found.name,
          memberId: found.id,
          time: eventTime,
          status: "granted" as const,
          action: outMins !== null ? "check_out" : "check_in",
          attendanceStatus: "already_recorded",
          eventType: ev.eventType || ev.minor,
        });
        continue;
      }
    }

    const punchResult = await processBiometricPunch({
      employeeCode: empNo,
      deviceName: "Hikvision Fingerprint Terminal",
      companyId: companyId || found.company_id || undefined,
      customDate: punchDate,
      customTime: punchTime,
    });

    if (punchResult.ok && punchResult.employee) {
      processedEvents.push({
        employeeNo: empNo,
        memberName: punchResult.employee.name,
        memberId: punchResult.employee.id,
        time: eventTime,
        status: "granted" as const,
        action: punchResult.action,
        attendanceStatus: punchResult.status,
        eventType: ev.eventType || ev.minor,
      });
    } else {
      processedEvents.push({
        employeeNo: empNo,
        memberName: found.name,
        memberId: found.id,
        time: eventTime,
        status: "denied" as const,
        action: undefined,
        attendanceStatus: punchResult.error,
        eventType: ev.eventType || ev.minor,
      });
    }
  }

  return NextResponse.json({ ok: true, events: processedEvents });
}
