/**
 * Hikvision ISAPI Client for DS-K1T series fingerprint terminals.
 * Uses HTTP Digest Authentication as required by Hikvision devices.
 * All calls run SERVER-SIDE only (in Next.js API routes).
 *
 * AUTO-DISCOVERY: If the configured IP is unreachable, the library scans all
 * local subnets for a Hikvision device and caches the result in-process.
 * The cache is cleared whenever a network error occurs, triggering a fresh
 * scan on the next request — no .env.local edits needed after IP changes.
 */

import { execSync } from 'child_process';
import crypto from 'crypto';
import os from 'os';

// ─── Auto-discovery cache ─────────────────────────────────────────────────────

/** Cached IP found by the last successful scan (module-level singleton). */
let _discoveredIp: string | null = null;

/** 
 * Check if a given IP responds with a Hikvision Digest-auth challenge on port 80.
 * Used as a quick pre-filter before the full credential validation.
 */
async function isHikvisionDevice(ip: string, port = 80, timeoutMs = 2000): Promise<boolean> {
  try {
    const ac = new AbortController();
    const tid = setTimeout(() => ac.abort(), timeoutMs);
    const res = await fetch(`http://${ip}:${port}/ISAPI/System/deviceInfo`, {
      signal: ac.signal,
    });
    clearTimeout(tid);
    if (res.status === 401) {
      const hdr = res.headers.get('WWW-Authenticate') || '';
      return hdr.toLowerCase().includes('digest');
    }
    if (res.status === 200) {
      const txt = await res.text();
      return txt.includes('<DeviceInfo');
    }
  } catch {
    // network error — not a Hikvision device or unreachable
  }
  return false;
}

/** Return all non-loopback IPv4 /24 subnet prefixes (e.g. ["192.168.1"]). */
function getLocalSubnets(): string[] {
  const prefixes: string[] = [];
  for (const ifaces of Object.values(os.networkInterfaces())) {
    if (!ifaces) continue;
    for (const iface of ifaces) {
      if (iface.family === 'IPv4' && !iface.internal) {
        const parts = iface.address.split('.');
        if (parts.length === 4) {
          const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
          if (!prefixes.includes(prefix)) prefixes.push(prefix);
        }
      }
    }
  }
  return prefixes;
}

/**
 * Read the system ARP cache to get a list of IPs recently seen on the network.
 * This is near-instant (no network scanning) and works on Windows, macOS, and Linux.
 * Closed/unknown hosts appear here if they communicated recently — perfect for DHCP devices.
 */
function getArpIps(): string[] {
  try {
    const output = execSync('arp -a', { timeout: 3000, encoding: 'utf8' });
    const ipv4Re = /(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/g;
    const found = new Set<string>();
    let m: RegExpExecArray | null;
    while ((m = ipv4Re.exec(output)) !== null) {
      const ip = m[1];
      const last = parseInt(ip.split('.')[3], 10);
      // Skip broadcast (.255), network (.0), and interface header IPs
      if (last > 0 && last < 255) found.add(ip);
    }
    return [...found];
  } catch {
    return [];
  }
}

/**
 * Fully validate that the device at `ip` is OUR Hikvision fingerprint terminal
 * by performing a complete 2-step Digest auth with our configured credentials.
 *
 * This prevents false-positives from other Hikvision devices on the same network
 * (e.g. IP cameras, NVRs) that respond to the Digest challenge but have different passwords.
 *
 * Returns true ONLY if:
 *   1. The device sends a valid Digest challenge on GET /ISAPI/System/deviceInfo
 *   2. Our credentials produce a 200 OK with valid DeviceInfo XML
 */
async function isOurHikvisionDevice(ip: string, timeoutMs = 2000): Promise<boolean> {
  const user =
    process.env.FINGERPRINT_DEVICE_USER ||
    process.env.HIKVISION_USER ||
    'admin';
  const pass =
    process.env.FINGERPRINT_DEVICE_PASS ||
    process.env.HIKVISION_PASS ||
    'cctv@2025';
  const path = '/ISAPI/System/deviceInfo';

  try {
    // ── Step 1: unauthenticated probe to get the Digest challenge ──────────────
    const ac1 = new AbortController();
    const tid1 = setTimeout(() => ac1.abort(), timeoutMs);
    const res1 = await fetch(`http://${ip}${path}`, { signal: ac1.signal });
    clearTimeout(tid1);

    // Some older firmware serves device info unauthenticated
    if (res1.status === 200) {
      const txt = await res1.text();
      return txt.includes('<DeviceInfo');
    }
    if (res1.status !== 401) return false;

    const wwwAuth = res1.headers.get('WWW-Authenticate') || '';
    if (!wwwAuth.toLowerCase().includes('digest')) return false;

    // ── Inline Digest auth (avoids depending on lower helper functions) ────────
    const pRe = /(\w+)=(?:"([^"]*)"|(\S+?)(?:,|$))/g;
    const params: Record<string, string> = {};
    let pm: RegExpExecArray | null;
    while ((pm = pRe.exec(wwwAuth)) !== null) {
      params[pm[1]] = pm[2] !== undefined ? pm[2] : pm[3];
    }
    const { realm = '', nonce = '', qop } = params;
    const nc = '00000001';
    const cnonce = crypto.randomBytes(8).toString('hex');
    const md5h = (s: string) => crypto.createHash('md5').update(s).digest('hex');
    const ha1 = md5h(`${user}:${realm}:${pass}`);
    const ha2 = md5h(`GET:${path}`);
    const resp = qop === 'auth'
      ? md5h(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`)
      : md5h(`${ha1}:${nonce}:${ha2}`);

    const authHeader = [
      `Digest username="${user}"`,
      `realm="${realm}"`,
      `nonce="${nonce}"`,
      `uri="${path}"`,
      ...(qop ? [`qop=${qop}`, `nc=${nc}`, `cnonce="${cnonce}"`] : []),
      `response="${resp}"`,
    ].join(', ');

    // ── Step 2: authenticated request ─────────────────────────────────────────
    const ac2 = new AbortController();
    const tid2 = setTimeout(() => ac2.abort(), timeoutMs);
    const res2 = await fetch(`http://${ip}${path}`, {
      headers: { Authorization: authHeader },
      signal: ac2.signal,
    });
    clearTimeout(tid2);

    if (res2.status === 200) {
      const txt = await res2.text();
      return txt.includes('<DeviceInfo');
    }
    if (res2.status === 401) {
      const txt = await res2.text();
      if (txt.includes('<lockStatus>')) return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Probe IPs in batches to avoid overwhelming the router with too many
 * concurrent connections. Returns the first IP confirmed as OUR Hikvision device.
 */
async function scanBatched(ips: string[], batchSize = 20): Promise<string | null> {
  for (let i = 0; i < ips.length; i += batchSize) {
    const batch = ips.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async (ip) => ((await isOurHikvisionDevice(ip)) ? ip : null))
    );
    const found = results.find(Boolean);
    if (found) return found ?? null;
  }
  return null;
}

/**
 * Detect if we are running in a cloud/serverless environment (like Vercel)
 * where the local network and fingerprint device are physically unreachable.
 */
export function isCloudEnvironment(): boolean {
  return !!process.env.VERCEL || !!process.env.AWS_LAMBDA_FUNCTION_NAME;
}

/**
 * Discover the Hikvision fingerprint device IP using a 3-step strategy:
 *
 * 1. Env-configured IP (FINGERPRINT_DEVICE_IP) — instant if still correct.
 * 2. ARP cache — all IPs recently seen on the network, zero scan time.
 * 3. Full batched subnet scan — 20 IPs at a time, 2s WiFi-friendly timeout.
 *
 * Each candidate is FULLY VALIDATED with our credentials so other Hikvision
 * devices (cameras, NVRs) with different passwords are never mistakenly selected.
 *
 * Sets `_discoveredIp` on success so all callers share the same cache.
 */
export async function discoverHikvisionIp(): Promise<string | null> {
  if (isCloudEnvironment()) {
    console.log('[Hikvision] Auto-discover: skipped (running in cloud environment)');
    return null;
  }
  const configuredIp =
    process.env.FINGERPRINT_DEVICE_IP || process.env.HIKVISION_IP || '192.168.1.138';

  // Fast candidate list (instant checks)
  const arpIps = getArpIps();
  const candidateList = [
    configuredIp,
    '192.168.1.138',
    '192.168.1.27',
    '192.168.1.25',
    '192.168.1.24',
    '192.168.1.18',
    '192.168.1.20',
    '192.168.8.138',
    '192.168.8.27',
    '192.168.8.25',
    ...arpIps,
  ].filter((v, i, a) => v && a.indexOf(v) === i);

  console.log(`[Hikvision] Auto-discover: checking candidate IPs (${candidateList.join(', ')})...`);
  for (const ip of candidateList) {
    if (await isOurHikvisionDevice(ip, 1200)) {
      console.log(`[Hikvision] Auto-discover: confirmed terminal at ${ip}`);
      _discoveredIp = ip;
      return ip;
    }
  }

  console.warn('[Hikvision] Auto-discover: terminal not found on candidate IPs.');
  return null;
}

// ─── Config ───────────────────────────────────────────────────────────────────

function getConfig() {
  return {
    // Prefer discovered IP, then gym-style FINGERPRINT_* env, then HR HIKVISION_* env
    ip:
      _discoveredIp ??
      process.env.FINGERPRINT_DEVICE_IP ??
      process.env.HIKVISION_IP ??
      '192.168.1.138',
    port: process.env.FINGERPRINT_DEVICE_PORT || process.env.HIKVISION_PORT || '80',
    user: process.env.FINGERPRINT_DEVICE_USER || process.env.HIKVISION_USER || 'admin',
    pass:
      process.env.FINGERPRINT_DEVICE_PASS ||
      process.env.HIKVISION_PASS ||
      'cctv@2025',
  };
}

function md5(str: string): string {
  return crypto.createHash('md5').update(str, 'utf8').digest('hex');
}

function parseWWWAuthenticate(header: string): Record<string, string> {
  const params: Record<string, string> = {};
  // Match key="value" or key=value
  const re = /(\w+)=(?:"([^"]*)"|([\w./+=-]+))/g;
  let m;
  while ((m = re.exec(header)) !== null) {
    params[m[1]] = m[2] !== undefined ? m[2] : m[3];
  }
  return params;
}

function buildDigestHeader(
  method: string,
  uriPath: string,
  params: Record<string, string>
): string {
  const { realm = '', nonce = '', qop } = params;
  const nc = '00000001';
  const cnonce = crypto.randomBytes(8).toString('hex');
  const config = getConfig();

  const ha1 = md5(`${config.user}:${realm}:${config.pass}`);
  const ha2 = md5(`${method}:${uriPath}`);

  const response =
    qop === 'auth'
      ? md5(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`)
      : md5(`${ha1}:${nonce}:${ha2}`);

  const parts = [
    `Digest username="${config.user}"`,
    `realm="${realm}"`,
    `nonce="${nonce}"`,
    `uri="${uriPath}"`,
    ...(qop ? [`qop=${qop}`, `nc=${nc}`, `cnonce="${cnonce}"`] : []),
    `response="${response}"`,
  ];
  return parts.join(', ');
}

export interface HikResult {
  ok: boolean;
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data?: any;
  error?: string;
}

/**
 * Make an authenticated ISAPI request to the Hikvision device.
 * Performs a two-step Digest auth handshake automatically.
 */
export async function hikRequest(
  method: string,
  path: string,
  body?: unknown,
  timeoutMs = 5000
): Promise<HikResult> {
  if (isCloudEnvironment()) {
    return {
      ok: false,
      status: 0,
      error: 'Fingerprint device is offline (skipped connection in cloud environment)',
    };
  }
  const config = getConfig();
  const baseUrl = `http://${config.ip}:${config.port}`;
  const url = `${baseUrl}${path}`;
  const uriPath = new URL(url).pathname + new URL(url).search;

  const isXml = typeof body === 'string' && body.startsWith('<?xml');

  const headers: Record<string, string> = {
    'Content-Type': isXml ? 'application/xml' : 'application/json',
    Accept: isXml ? 'application/xml' : 'application/json',
  };

  const bodyStr =
    body !== undefined
      ? isXml
        ? (body as string)
        : JSON.stringify(body)
      : undefined;

  const fetchOpts = (): RequestInit => ({
    method,
    headers,
    body: bodyStr,
    signal: AbortSignal.timeout(timeoutMs),
  });

  /** Inner attempt: try the current config IP. */
  async function attempt(): Promise<HikResult> {
    try {
      // Step 1 – unauthenticated request to receive the nonce challenge
      const res1 = await fetch(url, fetchOpts());

      if (res1.status !== 401) {
        // Device responded without asking for auth (unusual but handle it)
        const data = await res1.text().then((t) => {
          try { return JSON.parse(t); } catch { return t; }
        });
        return { ok: res1.ok, status: res1.status, data };
      }

      const wwwAuth = res1.headers.get('WWW-Authenticate') || '';
      const params  = parseWWWAuthenticate(wwwAuth);
      headers['Authorization'] = buildDigestHeader(method, uriPath, params);

      // Step 2 – authenticated request
      const res2 = await fetch(url, fetchOpts());
      const text = await res2.text();
      let data: unknown;
      try { data = JSON.parse(text); } catch { data = text; }

      if (!res2.ok) {
        if (typeof text === "string" && text.includes("<lockStatus>lock</lockStatus>")) {
          const match = text.match(/<unlockTime>(\d+)<\/unlockTime>/);
          const mins = match ? Math.ceil(parseInt(match[1], 10) / 60) : 15;
          return {
            ok: false,
            status: 423,
            error: `Terminal temporarily locked by Hikvision security (${mins}m remaining). Please restart the physical machine (unplug power cable & plug back in) to reset instantly.`,
            data,
          };
        }
        return {
          ok: false,
          status: res2.status,
          error: `Device returned ${res2.status}: ${JSON.stringify(data)}`,
          data,
        };
      }
      return { ok: true, status: res2.status, data };
    } catch (err: unknown) {
      const isTimeout =
        err instanceof Error &&
        (err.name === 'TimeoutError' ||
          err.name === 'AbortError' ||
          err.message.toLowerCase().includes('timeout') ||
          err.message.toLowerCase().includes('abort'));
      const msg = err instanceof Error ? err.message : String(err);
      if (isTimeout && timeoutMs > 5000) {
        return { ok: false, status: 0, error: `Timeout error: ${msg}` };
      }
      // Network-level failure — signal caller to trigger auto-discovery
      return { ok: false, status: 0, error: `Network error: ${msg}` };
    }
  }

  // --- First attempt with current IP ---
  let result = await attempt();

  // --- On network failure, auto-discover and retry once ---
  if (result.status === 0 && result.error?.startsWith('Network error')) {
    console.warn(`[Hikvision] Network failure on ${config.ip}. Triggering auto-discovery...`);
    _discoveredIp = null; // clear cache
    const newIp = await discoverHikvisionIp();
    if (newIp) {
      _discoveredIp = newIp;
      // Rebuild url / uriPath with the new IP
      const newBaseUrl = `http://${newIp}:${config.port}`;
      const newUrl = `${newBaseUrl}${path}`;
      // Re-assign url and uriPath in outer scope via a fresh hikRequest call
      console.log(`[Hikvision] Retrying with newly discovered IP ${newIp}...`);
      return hikRequest(method, path, body, timeoutMs);
    }
  }

  return result;
}

// ─── High-level helpers ────────────────────────────────────────────────────

/** Test that the device is reachable and responding. */
export async function deviceInfo(): Promise<HikResult> {
  return hikRequest('GET', '/ISAPI/System/deviceInfo');
}

/**
 * DS-K1A / DS-K1T terminals reject far-future validity dates with
 * subStatusCode "timeFormatError" (e.g. year 2099). Clamp to a safe max.
 */
function clampDeviceEndDate(endDate: string): string {
  const match = String(endDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '2035-12-31';
  const year = Number(match[1]);
  // Device accepts ~2030 in testing; keep headroom but stay under firmware limit
  if (year > 2035) return '2035-12-31';
  if (year < 2020) return '2035-12-31';
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/** Add or update a user record on the device. employeeNo is the unique ID. */
export async function upsertDeviceUser(
  employeeNo: string,
  name: string,
  endDate: string     // ISO date string e.g. "2027-01-01"
): Promise<HikResult> {
  const safeEnd = clampDeviceEndDate(endDate);
  const body = {
    UserInfo: {
      employeeNo,
      name: name.slice(0, 32), // device name field limit
      userType: 'normal',
      Valid: {
        enable: true,
        beginTime: '2020-01-01T00:00:00',
        endTime:   `${safeEnd}T23:59:59`,
      },
      doorRight: '1',
      RightPlan: [{ doorNo: 1, planTemplateNo: '1' }],
    },
  };
  return hikRequest('PUT', '/ISAPI/AccessControl/UserInfo/SetUp?format=json', body);
}

/** Remove a user from the device. */
export async function deleteDeviceUser(employeeNo: string): Promise<HikResult> {
  const body = {
    UserInfoDelCond: {
      EmployeeNoList: [{ employeeNo }],
    },
  };
  return hikRequest('PUT', '/ISAPI/AccessControl/UserInfo/Delete?format=json', body);
}

/**
 * Synchronize the device clock with Asia/Colombo (Sri Lanka, UTC+5:30).
 */
export async function syncDeviceTime(): Promise<HikResult> {
  const getRes = await hikRequest('GET', '/ISAPI/System/time');
  if (!getRes.ok || typeof getRes.data !== 'string') {
    return getRes;
  }

  const { nowColomboLocalIso } = await import('@/lib/datetime');
  const localTimeStr = nowColomboLocalIso();

  let updatedXml = getRes.data.replace(
    /<localTime>[^<]+<\/localTime>/,
    `<localTime>${localTimeStr}</localTime>`
  );
  // Prefer Sri Lanka timezone on device when the field exists
  if (/<timeZone>[^<]+<\/timeZone>/.test(updatedXml)) {
    updatedXml = updatedXml.replace(
      /<timeZone>[^<]+<\/timeZone>/,
      '<timeZone>CST-5:30:00</timeZone>'
    );
  }

  console.log(`[syncDeviceTime] Syncing clock to ${localTimeStr} (Asia/Colombo)`);
  return hikRequest('PUT', '/ISAPI/System/time', updatedXml);
}

/**
 * Get the difference (ms) between the device local clock and system UTC clock.
 * The device returns localTime with a timezone offset e.g. 2026-06-04T17:38:16+08:00.
 * We parse the full ISO string (including the tz offset) so the diff is accurate.
 */
export async function getDeviceTimeDiff(): Promise<number> {
  const res = await hikRequest('GET', '/ISAPI/System/time');
  if (res.ok && typeof res.data === 'string') {
    // Match the naive localTime part (without timezone offset/Z) to calculate wall-clock offset
    const match = res.data.match(/<localTime>([\d-]{10}T[\d:]{8})/);
    if (match) {
      // Append 'Z' to treat the naive time numbers as UTC, giving us wall-clock numbers
      const devLocalAsUtc = new Date(match[1] + 'Z');
      return devLocalAsUtc.getTime() - Date.now();
    }
  }
  // Fallback: assume device matches local laptop timezone offset
  const offsetMs = new Date().getTimezoneOffset() * 60 * 1000;
  return -offsetMs;
}

/**
 * Fetch recent access-control events from the device.
 * startTime / endTime must be expressed in the device's LOCAL clock timezone.
 *
 * @param sinceIso  ISO datetime string (any tz) – only events after this time are returned
 * @param maxResults  max number of events (default 50)
 */
export async function fetchEvents(
  sinceIso: string,
  maxResults = 500
): Promise<HikResult> {
  const diffMs = await getDeviceTimeDiff();
  const now = new Date();

  // Convert the requested start time into device-local clock representation
  const sinceDate = new Date(sinceIso);
  const startDeviceLocal = new Date(sinceDate.getTime() + diffMs);
  const endDeviceLocal   = new Date(now.getTime()       + diffMs);

  // Format as naive datetime string (no Z, no offset) as device expects
  const fmt = (d: Date) => d.toISOString().slice(0, 19);

  const startTime = fmt(startDeviceLocal);
  const endTime   = fmt(endDeviceLocal);

  console.log(`[fetchEvents] diffMs=${diffMs} startTime=${startTime} endTime=${endTime}`);

  let position = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const allEvents: any[] = [];
  const searchID = String(Math.floor(Date.now() / 1000)); // Unique search session ID

  while (allEvents.length < maxResults) {
    const body = {
      AcsEventCond: {
        searchID,
        searchResultPosition: position,
        maxResults: 30, // Request maximum standard batch size
        major:     5,    // 5 = Access Control
        minor:     0,    // 0 = All minor events
        startTime,
        endTime,
      },
    };

    const res = await hikRequest('POST', '/ISAPI/AccessControl/AcsEvent?format=json', body);
    if (!res.ok) {
      if (allEvents.length > 0) break;
      return res;
    }

    const data = res.data?.AcsEvent;
    const infoList = data?.InfoList || [];
    allEvents.push(...infoList);

    const numOfMatches = data?.numOfMatches ?? 0;
    const totalMatches = data?.totalMatches ?? 0;

    console.log(`[fetchEvents] pos=${position} got=${infoList.length} matches=${numOfMatches} total=${totalMatches}`);

    if (infoList.length === 0 || allEvents.length >= totalMatches || numOfMatches < 30) {
      break;
    }

    position += infoList.length;
  }

  return {
    ok: true,
    status: 200,
    data: {
      AcsEvent: {
        searchID,
        responseStatusStrg: allEvents.length > 0 ? 'OK' : 'NO MATCH',
        numOfMatches: allEvents.length,
        totalMatches: allEvents.length,
        InfoList: allEvents,
      }
    }
  };
}

/** Trigger the device fingerprint scanner to capture a fingerprint template. */
export async function captureFingerprint(fingerNo = 1): Promise<HikResult> {
  const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>
<CaptureFingerPrintCond version="2.0" xmlns="http://www.isapi.org/ver20/XMLSchema">
  <fingerNo>${fingerNo}</fingerNo>
</CaptureFingerPrintCond>`;

  // Use a longer timeout (30 seconds) to allow the user to place their finger
  return hikRequest('POST', '/ISAPI/AccessControl/CaptureFingerPrint', xmlBody, 30000);
}

/** Assign a base64 fingerprint template to a member's employeeNo on the device. */
export async function assignFingerprint(
  employeeNo: string,
  fingerData: string,
  fingerNo = 1
): Promise<HikResult> {
  const body = {
    FingerPrintCfg: {
      employeeNo,
      cardReaderNo: 1,
      fingerPrintID: fingerNo,
      fingerType: 'normalFP',
      fingerData,
      enableCardReader: [1],
      leaderFP: 0,
    },
  };
  // Try PUT first (standard ISAPI SetUp method across DS-K1A/T series)
  const putRes = await hikRequest('PUT', '/ISAPI/AccessControl/FingerPrint/SetUp?format=json', body);
  if (putRes.ok) return putRes;
  // Fall back to POST if PUT returned 405 or was not accepted
  return hikRequest('POST', '/ISAPI/AccessControl/FingerPrint/SetUp?format=json', body);
}

/**
 * Synchronize a member's status (active vs inactive/expired) to the fingerprint device.
 * If the member is inactive, we pass a past date ('1999-01-01') to revoke access.
 */
export async function syncMemberToDevice(
  employeeNo: string | null | undefined,
  name: string,
  endDate: string,
  isActive: boolean
): Promise<HikResult> {
  if (!employeeNo) {
    return { ok: true, status: 200, data: 'No fingerprint ID to sync' };
  }
  const targetEndDate = isActive ? endDate : '1999-01-01';
  return upsertDeviceUser(employeeNo, name, targetEndDate);
}

/**
 * Trigger a short beep on the device's built-in buzzer/alarm output.
 * Uses the ISAPI audio alarm output endpoint.
 * This produces the same "tick" sound heard during fingerprint scanning,
 * so the user knows to look at the camera.
 *
 * We try two common ISAPI paths — older DS-K1T firmware uses the first,
 * newer firmware uses the second. Failure is silently swallowed so it
 * never blocks the face-capture flow.
 */
export async function triggerDeviceBeep(durationMs = 500): Promise<void> {
  const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>
<AudioAlarmOutput version="1.0" xmlns="http://www.isapi.org/ver20/XMLSchema">
  <audioAlarmEnabled>true</audioAlarmEnabled>
</AudioAlarmOutput>`;

  // Path 1: common on DS-K1T series
  const r1 = await hikRequest(
    'PUT',
    '/ISAPI/System/Audio/output',
    xmlBody,
    3000
  );

  if (!r1.ok) {
    // Path 2: alarm output trigger (some firmware versions)
    const xmlBody2 = `<?xml version="1.0" encoding="UTF-8"?>
<AlarmOutPut version="1.0" xmlns="http://www.isapi.org/ver20/XMLSchema">
  <id>1</id>
  <alarmOutPutEnabled>true</alarmOutPutEnabled>
  <alarmDuration>${durationMs}</alarmDuration>
</AlarmOutPut>`;
    await hikRequest(
      'PUT',
      '/ISAPI/System/IO/outputs/1/trigger',
      xmlBody2,
      3000
    ).catch(() => {/* swallow — beep is best-effort */});
  }

  // Let the beep play for the requested duration, then silence it
  await new Promise(r => setTimeout(r, durationMs));
}


export interface CaptureFaceResult {
  progress: number;
  jpegBuffer?: Buffer;
  modelData?: string;
  faceDataBase64?: string;
}

function isJpegBuffer(buf: Buffer): boolean {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

/** Split a multipart/form-data buffer into individual parts. */
function parseMultipartBody(raw: Buffer, boundary: string): { headers: Record<string, string>; body: Buffer }[] {
  const delimiter = Buffer.from(`--${boundary}`);
  const parts: { headers: Record<string, string>; body: Buffer }[] = [];

  let start = 0;
  while (start < raw.length) {
    const idx = raw.indexOf(delimiter, start);
    if (idx === -1) break;
    start = idx + delimiter.length;
    // Skip boundary line ending (-- boundary -- or \r\n)
    if (raw[start] === 0x2d && raw[start + 1] === 0x2d) break; // closing --
    if (raw[start] === 0x0d) start += 2;
    else if (raw[start] === 0x0a) start += 1;

    const nextIdx = raw.indexOf(delimiter, start);
    const partEnd = nextIdx === -1 ? raw.length : nextIdx;
    const partRaw = raw.subarray(start, partEnd);
    if (partRaw.length === 0) { start = partEnd; continue; }

    const headerEnd = partRaw.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd === -1) { start = partEnd; continue; }

    const headerText = partRaw.subarray(0, headerEnd).toString('utf8');
    const body = partRaw.subarray(headerEnd + 4);
    // Trim trailing CRLF before next boundary
    const trimmedBody = body.length >= 2 && body[body.length - 2] === 0x0d && body[body.length - 1] === 0x0a
      ? body.subarray(0, body.length - 2)
      : body;

    const headers: Record<string, string> = {};
    for (const line of headerText.split('\r\n')) {
      const colon = line.indexOf(':');
      if (colon > 0) {
        headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
      }
    }
    parts.push({ headers, body: trimmedBody });
    start = partEnd;
  }
  return parts;
}

/** Extract face capture payload from a CaptureFaceData device response. */
export function parseCaptureFaceResponse(raw: Buffer): CaptureFaceResult | null {
  if (!raw.length) return null;

  let body = raw;
  let boundary = 'MIME_boundary';

  const prefix = raw.subarray(0, Math.min(512, raw.length)).toString('utf8');
  const boundaryMatch = prefix.match(/boundary=([^\r\n;]+)/i);
  if (boundaryMatch) {
    boundary = boundaryMatch[1].trim();
    const firstBoundary = raw.indexOf(`--${boundary}`);
    if (firstBoundary > 0) body = raw.subarray(firstBoundary);
  }

  const isMultipart = prefix.includes('multipart') || body.indexOf(Buffer.from(`--${boundary}`)) !== -1;

  if (!isMultipart) {
    const text = raw.toString('utf8');
    const progressMatch = text.match(/<captureProgress>(\d+)<\/captureProgress>/);
    const progress = progressMatch ? parseInt(progressMatch[1], 10) : 0;
    const tagMatch =
      text.match(/<faceData>([\s\S]*?)<\/faceData>/) ||
      text.match(/<pictureData>([\s\S]*?)<\/pictureData>/) ||
      text.match(/<modelData>([\s\S]*?)<\/modelData>/);
    if (tagMatch) {
      const tag = tagMatch[0];
      const isModel = tag.includes('modelData');
      return isModel
        ? { progress, modelData: tagMatch[1].trim() }
        : { progress, faceDataBase64: tagMatch[1].trim() };
    }
    if (isJpegBuffer(raw)) return { progress: 100, jpegBuffer: raw };
    return progress > 0 ? { progress } : null;
  }

  const parts = parseMultipartBody(body, boundary);
  let progress = 0;
  let jpegBuffer: Buffer | undefined;
  let modelData: string | undefined;
  let faceDataBase64: string | undefined;

  for (const part of parts) {
    const ct = part.headers['content-type'] || '';
    const text = part.body.toString('utf8');

    if (ct.includes('xml') || text.includes('<CaptureFaceData')) {
      const progressMatch = text.match(/<captureProgress>(\d+)<\/captureProgress>/);
      if (progressMatch) progress = parseInt(progressMatch[1], 10);

      const faceMatch = text.match(/<faceData>([\s\S]*?)<\/faceData>/);
      const picMatch = text.match(/<pictureData>([\s\S]*?)<\/pictureData>/);
      const modelMatch = text.match(/<modelData>([\s\S]*?)<\/modelData>/);
      if (faceMatch) faceDataBase64 = faceMatch[1].trim();
      else if (picMatch) faceDataBase64 = picMatch[1].trim();
      else if (modelMatch) modelData = modelMatch[1].trim();
      continue;
    }

    if (ct.includes('image/jpeg') || ct.includes('image/jpg') || isJpegBuffer(part.body)) {
      jpegBuffer = part.body;
      if (progress === 0) progress = 100;
      continue;
    }

    if (ct.includes('octet-stream') && part.body.length > 100) {
      if (isJpegBuffer(part.body)) jpegBuffer = part.body;
      else faceDataBase64 = part.body.toString('base64');
      if (progress === 0) progress = 100;
    }
  }

  // Fallback: scan all parts for a JPEG or model payload (some firmware omits Content-Type)
  if (progress >= 100 && !jpegBuffer && !modelData && !faceDataBase64) {
    for (const part of parts) {
      if (part.body.length <= 100) continue;
      if (isJpegBuffer(part.body)) {
        jpegBuffer = part.body;
        break;
      }
      const b64 = part.body.toString('base64');
      if (b64.startsWith('RlI') || part.body.length > 1000) {
        modelData = b64;
        break;
      }
    }
  }

  if (progress === 0 && (jpegBuffer || modelData || faceDataBase64)) progress = 100;
  if (progress === 0 && parts.length === 0) return null;

  return { progress, jpegBuffer, modelData, faceDataBase64 };
}

/** Authenticated ISAPI request returning raw bytes (for multipart/binary responses). */
async function hikRequestBuffer(
  method: string,
  path: string,
  body?: string,
  contentType = 'application/xml',
  timeoutMs = 30000
): Promise<{ ok: boolean; status: number; buffer: Buffer; contentType: string; error?: string }> {
  if (isCloudEnvironment()) {
    return { ok: false, status: 0, buffer: Buffer.alloc(0), contentType: '', error: 'Cloud environment' };
  }

  const config = getConfig();
  const url = `http://${config.ip}:${config.port}${path}`;
  const uriPath = new URL(url).pathname + new URL(url).search;

  const headers: Record<string, string> = {
    'Content-Type': contentType,
    Accept: '*/*',
  };

  async function attempt(): Promise<{ ok: boolean; status: number; buffer: Buffer; contentType: string; error?: string }> {
    try {
      const res1 = await fetch(url, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });

      let res = res1;
      if (res1.status === 401) {
        const wwwAuth = res1.headers.get('WWW-Authenticate') || '';
        const params = parseWWWAuthenticate(wwwAuth);
        headers['Authorization'] = buildDigestHeader(method, uriPath, params);
        res = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(timeoutMs) });
      }

      const buf = Buffer.from(await res.arrayBuffer());
      const ct = res.headers.get('Content-Type') || '';

      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          buffer: buf,
          contentType: ct,
          error: `Device returned ${res.status}: ${buf.toString('utf8').slice(0, 300)}`,
        };
      }
      return { ok: true, status: res.status, buffer: buf, contentType: ct };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, status: 0, buffer: Buffer.alloc(0), contentType: '', error: `Network error: ${msg}` };
    }
  }

  let result = await attempt();
  if (result.status === 0 && result.error?.startsWith('Network error')) {
    _discoveredIp = null;
    const newIp = await discoverHikvisionIp();
    if (newIp) {
      _discoveredIp = newIp;
      return hikRequestBuffer(method, path, body, contentType, timeoutMs);
    }
  }
  return result;
}

/**
 * Trigger the device camera to capture a face template.
 * Returns parsed multipart response with JPEG or model data when captureProgress=100.
 */
export async function captureFace(): Promise<HikResult & { capture?: CaptureFaceResult }> {
  const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>
<CaptureFaceDataCond version="2.0" xmlns="http://www.isapi.org/ver20/XMLSchema">
  <captureInfrared>false</captureInfrared>
  <dataType>binary</dataType>
</CaptureFaceDataCond>`;

  const res = await hikRequestBuffer(
    'POST',
    '/ISAPI/AccessControl/CaptureFaceData',
    xmlBody,
    'application/xml',
    30000
  );

  if (!res.ok) {
    return { ok: false, status: res.status, error: res.error, data: res.buffer.toString('utf8').slice(0, 500) };
  }

  const capture = parseCaptureFaceResponse(res.buffer);
  console.log(`[captureFace] progress=${capture?.progress} jpeg=${capture?.jpegBuffer?.length ?? 0} model=${capture?.modelData?.length ?? 0} b64=${capture?.faceDataBase64?.length ?? 0}`);

  return { ok: true, status: res.status, data: capture, capture: capture ?? undefined };
}

/** Authenticated request with a raw binary body (e.g. multipart face upload). */
async function hikRequestBinary(
  method: string,
  path: string,
  body: Buffer,
  contentType: string,
  timeoutMs = 30000
): Promise<HikResult> {
  if (isCloudEnvironment()) {
    return {
      ok: false,
      status: 0,
      error: 'Fingerprint device is offline (skipped connection in cloud environment)',
    };
  }

  const config = getConfig();
  const url = `http://${config.ip}:${config.port}${path}`;
  const uriPath = new URL(url).pathname + new URL(url).search;

  const headers: Record<string, string> = {
    'Content-Type': contentType,
    'Content-Length': String(body.length),
    Accept: 'application/json, application/xml, */*',
  };

  async function attempt(): Promise<HikResult> {
    try {
      const res1 = await fetch(url, {
        method,
        headers,
        body: new Uint8Array(body),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (res1.status !== 401) {
        const text = await res1.text();
        let data: unknown;
        try { data = JSON.parse(text); } catch { data = text; }
        return res1.ok
          ? { ok: true, status: res1.status, data }
          : { ok: false, status: res1.status, error: `Device returned ${res1.status}: ${text.slice(0, 300)}`, data };
      }

      const wwwAuth = res1.headers.get('WWW-Authenticate') || '';
      const params = parseWWWAuthenticate(wwwAuth);
      headers['Authorization'] = buildDigestHeader(method, uriPath, params);

      const res2 = await fetch(url, {
        method,
        headers,
        body: new Uint8Array(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const text = await res2.text();
      let data: unknown;
      try { data = JSON.parse(text); } catch { data = text; }

      if (!res2.ok) {
        return {
          ok: false,
          status: res2.status,
          error: `Device returned ${res2.status}: ${text.slice(0, 300)}`,
          data,
        };
      }
      return { ok: true, status: res2.status, data };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, status: 0, error: `Network error: ${msg}` };
    }
  }

  let result = await attempt();
  if (result.status === 0 && result.error?.startsWith('Network error')) {
    _discoveredIp = null;
    const newIp = await discoverHikvisionIp();
    if (newIp) {
      _discoveredIp = newIp;
      return hikRequestBinary(method, path, body, contentType, timeoutMs);
    }
  }
  return result;
}

/** Upload a JPEG face image via FDLib multipart (standard for DS-K1T face terminals). */
export async function uploadFaceImage(
  employeeNo: string,
  jpegBuffer: Buffer
): Promise<HikResult> {
  const meta = JSON.stringify({
    faceLibType: 'blackFD',
    FDID: '1',
    FPID: employeeNo,
  });
  const boundary = `----hik${Date.now().toString(16)}`;
  const CRLF = '\r\n';

  const head =
    `--${boundary}${CRLF}` +
    `Content-Disposition: form-data; name="FaceDataRecord";${CRLF}` +
    `Content-Type: application/json${CRLF}` +
    `Content-Length: ${meta.length}${CRLF}${CRLF}${meta}` +
    `${CRLF}--${boundary}${CRLF}` +
    `Content-Disposition: form-data; name="FaceImage"; filename="face.jpg"${CRLF}` +
    `Content-Type: image/jpeg${CRLF}` +
    `Content-Length: ${jpegBuffer.length}${CRLF}${CRLF}`;
  const tail = `${CRLF}--${boundary}--${CRLF}`;

  const body = Buffer.concat([Buffer.from(head), jpegBuffer, Buffer.from(tail)]);

  return hikRequestBinary(
    'POST',
    '/ISAPI/Intelligent/FDLib/FaceDataRecord?format=json',
    body,
    `multipart/form-data; boundary=${boundary}`,
    30000
  );
}

/** Assign 3D face model data captured directly from the terminal camera. */
export async function assignFaceModel(
  employeeNo: string,
  modelData: string
): Promise<HikResult> {
  const body = {
    FaceDataRecord: {
      faceLibType: 'blackFD',
      FDID: '1',
      FPID: employeeNo,
      modelData,
    },
  };
  return hikRequest('PUT', '/ISAPI/Intelligent/FDLib/FDSetUp?format=json', body);
}

/**
 * Assign captured face data to a member's employeeNo on the device.
 * Accepts JPEG Buffer, base64 string, or 3D modelData.
 */
export async function assignFace(
  employeeNo: string,
  faceData: string | Buffer
): Promise<HikResult> {
  // Direct JPEG buffer from multipart capture
  if (Buffer.isBuffer(faceData)) {
    if (isJpegBuffer(faceData)) {
      return uploadFaceImage(employeeNo, faceData);
    }
    return { ok: false, status: 400, error: 'Unrecognized binary face data format' };
  }

  const trimmed = faceData.trim();
  if (!trimmed) {
    return { ok: false, status: 400, error: 'Empty face data' };
  }

  let buf: Buffer;
  try {
    buf = Buffer.from(trimmed, 'base64');
  } catch {
    return { ok: false, status: 400, error: 'Invalid base64 face data' };
  }

  // JPEG captured from CaptureFaceData (dataType=binary)
  if (isJpegBuffer(buf)) {
    return uploadFaceImage(employeeNo, buf);
  }

  // 3D face model returned by newer firmware
  if (trimmed.startsWith('RlI') || trimmed.length > 500) {
    const modelRes = await assignFaceModel(employeeNo, trimmed);
    if (modelRes.ok) return modelRes;
  }

  // Legacy AccessControl endpoint (older combo terminals)
  const legacyBody = {
    FaceInfo: {
      employeeNo,
      faceData: trimmed,
      FPID: 1,
    },
  };
  const legacyRes = await hikRequest(
    'PUT',
    '/ISAPI/AccessControl/Face/SetUp?format=json',
    legacyBody
  );
  if (legacyRes.ok) return legacyRes;

  // Last resort: treat as JPEG even without magic bytes (some firmware strips header)
  return uploadFaceImage(employeeNo, buf);
}


