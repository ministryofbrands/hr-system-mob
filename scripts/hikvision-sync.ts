import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();
import crypto from "crypto";

const CANDIDATE_IPS = [
  process.env.HIKVISION_IP,
  "192.168.1.138",
  "192.168.1.25",
  "192.168.1.24",
  "192.168.1.18",
].filter(Boolean) as string[];

let DEVICE_IP = process.env.HIKVISION_IP || "192.168.1.138";
const DEVICE_USER = process.env.HIKVISION_USER || "admin";
const DEVICE_PASS = process.env.HIKVISION_PASS || "cctv@2025";
const isLocal = process.argv.includes("--local");
const CLOUD_URL = process.env.CLOUD_URL || (isLocal ? "http://localhost:3000/api/biometric/hikvision" : "https://mob-hr-system.vercel.app/api/biometric/hikvision");
const COMPANY_ID = process.env.HIKVISION_COMPANY_ID || "d668c4a4-ea6b-4de6-8698-9beb48562e11"; // MOON VINE

async function autoDetectDeviceIp(): Promise<string> {
  for (const ip of CANDIDATE_IPS) {
    try {
      const res = await fetch(`http://${ip}/ISAPI/System/deviceInfo`, {
        signal: AbortSignal.timeout(1500),
      });
      if (res.status === 401 || res.ok) {
        DEVICE_IP = ip;
        return ip;
      }
    } catch {}
  }
  return DEVICE_IP;
}

function computeDigestAuth(
  method: string,
  uri: string,
  authenticateHeader: string
): string {
  const parseParam = (key: string) => {
    const match = authenticateHeader.match(new RegExp(`${key}="?([^",]+)"?`));
    return match ? match[1] : "";
  };

  const realm = parseParam("realm");
  const nonce = parseParam("nonce");
  const qop = parseParam("qop");

  const ha1 = crypto
    .createHash("md5")
    .update(`${DEVICE_USER}:${realm}:${DEVICE_PASS}`)
    .digest("hex");
  const ha2 = crypto
    .createHash("md5")
    .update(`${method}:${uri}`)
    .digest("hex");

  if (qop === "auth") {
    const nc = "00000001";
    const cnonce = crypto.randomBytes(8).toString("hex");
    const response = crypto
      .createHash("md5")
      .update(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`)
      .digest("hex");

    return `Digest username="${DEVICE_USER}", realm="${realm}", nonce="${nonce}", uri="${uri}", qop=${qop}, nc=${nc}, cnonce="${cnonce}", response="${response}"`;
  } else {
    const response = crypto
      .createHash("md5")
      .update(`${ha1}:${nonce}:${ha2}`)
      .digest("hex");

    return `Digest username="${DEVICE_USER}", realm="${realm}", nonce="${nonce}", uri="${uri}", response="${response}"`;
  }
}

async function fetchFromDevice(method: string, uri: string, body?: any) {
  const url = `http://${DEVICE_IP}${uri}`;
  // 1. First probe to get 401 & nonce
  const initialRes = await fetch(url, {
    method,
    headers: { Connection: "close" },
    signal: AbortSignal.timeout(10000),
  });
  if (initialRes.status !== 401) {
    if (initialRes.ok) return await initialRes.json().catch(() => ({}));
    throw new Error(`Device responded with HTTP ${initialRes.status}`);
  }

  const authHeader = initialRes.headers.get("www-authenticate");
  if (!authHeader) throw new Error("No WWW-Authenticate header returned by device");

  // 2. Compute digest response
  const digestAuth = computeDigestAuth(method, uri, authHeader);

  // 3. Send authenticated request
  const authRes = await fetch(url, {
    method,
    headers: {
      Authorization: digestAuth,
      "Content-Type": "application/json",
      Connection: "close",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });

  if (!authRes.ok) {
    const text = await authRes.text();
    throw new Error(`Device error (${authRes.status}): ${text}`);
  }

  return await authRes.json();
}

export async function syncPunches() {
  await autoDetectDeviceIp();
  console.log(`\n🔍 Checking Hikvision machine at http://${DEVICE_IP}...`);

  const payload = {
    AcsEventCond: {
      searchID: "sync-" + Date.now(),
      searchResultPosition: 0,
      maxResults: 30,
      major: 0,
      minor: 0,
    },
  };

  const data = await fetchFromDevice("POST", "/ISAPI/AccessControl/AcsEvent?format=json", payload);
  const events = data?.AcsEvent?.InfoList || [];

  console.log(`✅ Found ${events.length} total event log(s) on machine.`);

  // Filter only fingerprint / access granted events with an employee number
  const punches = events.filter((e: any) => e.employeeNoString && e.employeeNoString !== "");

  console.log(`🎯 Found ${punches.length} valid employee scan(s). Forwarding to MOB HR...`);

  let syncedCount = 0;
  for (const punch of punches) {
    const empCode = punch.employeeNoString;
    const time = punch.time;

    try {
      const res = await fetch(CLOUD_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeNo: empCode,
          deviceName: "Hikvision DS-K1A8503MF",
          time: time,
          companyId: COMPANY_ID,
        }),
      });

      const json = await res.json();
      console.log(`  👉 Punch [#${empCode} at ${time}] -> ${json.description || json.status || "OK"} (${json.employee || ""})`);
      syncedCount++;
    } catch (err: any) {
      console.error(`  ❌ Failed to send punch for #${empCode}:`, err.message);
    }
  }

  console.log(`\n🎉 Sync complete: ${syncedCount} punch(es) synchronized to ${CLOUD_URL}\n`);
}

// Run standalone if invoked directly
if (require.main === module || process.argv[1]?.includes("hikvision-sync")) {
  const watch = process.argv.includes("--watch");
  const pollIntervalMs = parseInt(process.env.POLL_INTERVAL_MS || "8000", 10);

  if (watch) {
    console.log(`🚀 Starting Hikvision Live Watch daemon (every ${pollIntervalMs / 1000}s)...`);
    let isRunning = false;

    const runLoop = async () => {
      if (!isRunning) {
        isRunning = true;
        try {
          await syncPunches();
        } catch (err: any) {
          console.error("⚠️ Sync poll error:", err.message);
        } finally {
          isRunning = false;
        }
      }
      setTimeout(runLoop, pollIntervalMs);
    };

    runLoop();
  } else {
    syncPunches().catch(console.error);
  }
}
