import { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog, Notification } from "electron";
import { spawn, ChildProcess } from "child_process";
import http from "http";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import os from "os";
// Zero-dependency environment variable loader (works cleanly inside packaged app.asar)
function loadEnvFile(filePath: string) {
  try {
    if (!fs.existsSync(filePath)) return;
    const content = fs.readFileSync(filePath, "utf-8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx > 0) {
        const key = trimmed.slice(0, idx).trim();
        let val = trimmed.slice(idx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (process.env[key] === undefined) {
          process.env[key] = val;
        }
      }
    }
  } catch (e) {
    console.warn(`[env] Failed to read ${filePath}:`, e);
  }
}

// Automatically load .env.local and .env across both dev and packaged production modes
try {
  const candidateDirs = [
    path.join(__dirname, ".."),
    process.resourcesPath ? path.join(process.resourcesPath, "app-server") : "",
    process.cwd(),
  ].filter(Boolean);

  for (const dir of candidateDirs) {
    loadEnvFile(path.join(dir, ".env.local"));
    loadEnvFile(path.join(dir, ".env"));
  }
} catch (e) {
  console.warn("Failed to load environment files:", e);
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let nextProcess: ChildProcess | null = null;
let managedLocalServer = false;

const isDev = !app.isPackaged;
const PORT = process.env.PORT || "3000";
const LOGIN_PATH = "/login";
const CLOUD_FALLBACK_URL = "https://mob-hr-system.vercel.app";
// Default to hosted cloud server in production desktop app, or local server during development
const DEFAULT_URL = process.env.APP_URL || (app.isPackaged ? CLOUD_FALLBACK_URL : `http://localhost:${PORT}`);

// Config file stored in user data directory for company server URL customization
const configPath = path.join(app.getPath("userData"), "config.json");

// Icon resolution for Desktop Window & System Tray
const appIconPath = isDev
  ? path.join(__dirname, "../public/nexahr-logo.png")
  : path.join(process.resourcesPath, "public/nexahr-logo.png");

function getAppRoot(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "app-server");
  }
  return path.join(__dirname, "..");
}

function withLoginPath(baseUrl: string): string {
  const base = baseUrl.replace(/\/$/, "");
  if (/\/login\/?$/i.test(base)) return base;
  return `${base}${LOGIN_PATH}`;
}

function isLocalHostUrl(url: string): boolean {
  try {
    const hostname = new URL(url).hostname;
    return hostname === "localhost" || hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

function getTargetUrl(): string {
  if (process.env.APP_URL) return process.env.APP_URL;

  // Try reading custom company server URL saved in config.json
  if (fs.existsSync(configPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      if (data.serverUrl && typeof data.serverUrl === "string") return data.serverUrl;
    } catch (e) {
      console.error("Failed to parse config.json", e);
    }
  }

  return DEFAULT_URL;
}

function saveServerUrl(url: string) {
  try {
    fs.writeFileSync(configPath, JSON.stringify({ serverUrl: url }, null, 2));
  } catch (e) {
    console.error("Failed to save config.json", e);
  }
}

function renderLoadingHtml(version: string = "0.1.0"): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>MOB HR System</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #0d1421;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100vh;
      overflow: hidden;
    }
    .wrap {
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0;
    }
    .badge {
      display: inline-block;
      background: rgba(56,189,248,0.08);
      border: 1px solid rgba(56,189,248,0.25);
      color: #38bdf8;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 2.5px;
      text-transform: uppercase;
      padding: 4px 14px;
      border-radius: 100px;
      margin-bottom: 22px;
    }
    .logo {
      font-size: 32px;
      font-weight: 900;
      color: #f1f5f9;
      letter-spacing: -1px;
      line-height: 1;
      margin-bottom: 6px;
    }
    .logo .accent { color: #38bdf8; }
    .tagline {
      font-size: 11px;
      color: #475569;
      letter-spacing: 3px;
      text-transform: uppercase;
      margin-bottom: 48px;
    }
    .spinner-ring {
      width: 56px;
      height: 56px;
      position: relative;
      margin-bottom: 32px;
    }
    .spinner-ring::before,
    .spinner-ring::after {
      content: '';
      position: absolute;
      border-radius: 50%;
      top: 0; left: 0; right: 0; bottom: 0;
    }
    .spinner-ring::before {
      border: 2px solid rgba(56,189,248,0.08);
    }
    .spinner-ring::after {
      border: 2px solid transparent;
      border-top-color: #38bdf8;
      border-right-color: #818cf8;
      animation: spin 1s cubic-bezier(0.5,0,0.5,1) infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .loading-text {
      font-size: 12px;
      color: #334155;
      letter-spacing: 0.5px;
    }
    .loading-text .dot {
      display: inline-block;
      animation: blink 1.2s infinite;
    }
    .loading-text .dot:nth-child(2) { animation-delay: 0.2s; }
    .loading-text .dot:nth-child(3) { animation-delay: 0.4s; }
    @keyframes blink { 0%,80%,100% { opacity: 0.2; } 40% { opacity: 1; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="badge">Enterprise Edition</div>
    <div class="logo">MOB <span class="accent">HR</span> SYSTEM</div>
    <div class="tagline">Human Resource Management</div>
    <div class="spinner-ring"></div>
    <div class="loading-text">
      Loading<span class="dot">.</span><span class="dot">.</span><span class="dot">.</span>
    </div>
  </div>
</body>
</html>`;
}

function renderConfigPageHtml(currentUrl: string, errorMsg: string = ""): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>MOB HR Enterprise System - Server Setup</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #0f172a;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100vh;
      padding: 20px;
    }
    .card {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 16px;
      padding: 40px;
      max-width: 520px;
      width: 100%;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
      text-align: center;
    }
    .logo {
      font-size: 24px;
      font-weight: 800;
      color: #38bdf8;
      letter-spacing: -0.5px;
      margin-bottom: 8px;
    }
    .title {
      font-size: 18px;
      font-weight: 600;
      color: #f1f5f9;
      margin-bottom: 24px;
    }
    .error-box {
      background: rgba(239, 68, 68, 0.15);
      border: 1px solid rgba(239, 68, 68, 0.4);
      color: #fca5a5;
      padding: 12px 16px;
      border-radius: 8px;
      font-size: 13px;
      margin-bottom: 20px;
      text-align: left;
    }
    .field {
      text-align: left;
      margin-bottom: 20px;
    }
    label {
      display: block;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      color: #94a3b8;
      margin-bottom: 8px;
    }
    input[type="text"] {
      width: 100%;
      padding: 12px 16px;
      background: #0f172a;
      border: 1px solid #475569;
      border-radius: 8px;
      color: #fff;
      font-size: 14px;
      outline: none;
      transition: border 0.2s;
    }
    input[type="text"]:focus {
      border-color: #38bdf8;
    }
    .actions {
      display: flex;
      gap: 12px;
      margin-top: 24px;
    }
    button {
      flex: 1;
      padding: 12px 18px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      border: none;
      transition: all 0.2s;
    }
    .btn-primary {
      background: #0284c7;
      color: #ffffff;
    }
    .btn-primary:hover {
      background: #0369a1;
    }
    .btn-secondary {
      background: #334155;
      color: #cbd5e1;
    }
    .btn-secondary:hover {
      background: #475569;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">MOB HR ENTERPRISE</div>
    <div class="title">Server Connection Setup</div>
    ${errorMsg ? `<div class="error-box">${errorMsg}</div>` : ""}
    <form id="urlForm">
      <div class="field">
        <label for="serverUrl">Company HR Server URL</label>
        <input type="text" id="serverUrl" value="${currentUrl}" placeholder="http://localhost:3000" required />
      </div>
      <div class="actions">
        <button type="button" class="btn-secondary" id="resetBtn">Reset Default</button>
        <button type="submit" class="btn-primary">Save &amp; Connect</button>
      </div>
    </form>
  </div>
  <script>
    document.getElementById("urlForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const val = document.getElementById("serverUrl").value.trim();
      if (val) {
        if (window.electronAPI?.setServerUrl) {
          window.electronAPI.setServerUrl(val);
        } else {
          try {
            const { ipcRenderer } = require("electron");
            ipcRenderer.invoke("set-server-url", val);
          } catch (err) {
            console.error(err);
          }
        }
      }
    });
    document.getElementById("resetBtn").addEventListener("click", () => {
      if (window.electronAPI?.resetServerUrl) {
        window.electronAPI.resetServerUrl();
      } else {
        try {
          const { ipcRenderer } = require("electron");
          ipcRenderer.invoke("reset-server-url");
        } catch (err) {
          console.error(err);
        }
      }
    });
  </script>
</body>
</html>`;
}

function promptNewServerUrl(errorMsg: string = "") {
  if (!mainWindow) return;
  const current = getTargetUrl();
  const htmlContent = renderConfigPageHtml(current, errorMsg);
  mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`);
}

function showLoadingPage() {
  if (!mainWindow) return;
  mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(renderLoadingHtml(app.getVersion()))}`);
}

let lastServerError = "";

function checkServerHealthy(url: string, timeoutMs = 1200): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(true);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function waitForServer(url: string, timeoutMs = 35000, processRef?: ChildProcess): Promise<void> {
  const started = Date.now();

  return new Promise((resolve, reject) => {
    let resolved = false;
    let timer: NodeJS.Timeout | null = null;

    const cleanup = () => {
      resolved = true;
      if (timer) clearTimeout(timer);
      if (processRef) {
        processRef.removeListener("exit", onExit);
      }
    };

    const onExit = (code: number | null, signal: string | null) => {
      if (resolved) return;
      cleanup();
      const errDetail = lastServerError.trim() || `Exit code: ${code ?? "unknown"}, Signal: ${signal ?? "none"}`;
      reject(new Error(`Server process terminated unexpectedly.\n\n${errDetail}`));
    };

    if (processRef) {
      processRef.once("exit", onExit);
    }

    const attempt = () => {
      if (resolved) return;

      if (Date.now() - started > timeoutMs) {
        cleanup();
        const errDetail = lastServerError.trim() || "Server did not respond within the time limit.";
        reject(new Error(`Timed out waiting for server (${Math.round(timeoutMs / 1000)}s).\n\n${errDetail}`));
        return;
      }

      const req = http.get(url, (res) => {
        res.resume();
        cleanup();
        resolve();
      });

      req.on("error", () => {
        if (!resolved) {
          timer = setTimeout(attempt, 300);
        }
      });
      req.setTimeout(1500, () => {
        req.destroy();
        if (!resolved) {
          timer = setTimeout(attempt, 300);
        }
      });
    };

    attempt();
  });
}

// ─── Biometric Hardware Integration (Hikvision DS-K1T series) ─────────────────
const CANDIDATE_IPS = [
  process.env.HIKVISION_IP,
  "192.168.1.138",
  "192.168.1.27",
  "192.168.1.25",
  "192.168.1.24",
  "192.168.1.18",
  "192.168.1.20",
  "192.168.8.138",
  "192.168.8.27",
  "192.168.8.25",
  "192.168.0.25",
].filter(Boolean) as string[];

let biometricDeviceIp: string = process.env.HIKVISION_IP || "192.168.1.138";
const DEVICE_USER = process.env.HIKVISION_USER || "admin";
const DEVICE_PASS = process.env.HIKVISION_PASS || "cctv@2025";

let biometricOnline = false;
let biometricDeviceInfo = "";
let biometricLastSync = "";
let biometricLastError = "";
let biometricPollTimer: NodeJS.Timeout | null = null;
let biometricSyncInProgress = false;
const processedPunchKeys = new Set<string>();

function computeDigestAuth(method: string, uri: string, authenticateHeader: string): string {
  const parseParam = (key: string) => {
    const match = authenticateHeader.match(new RegExp(`${key}="?([^",]+)"?`));
    return match ? match[1] : "";
  };

  const realm = parseParam("realm");
  const nonce = parseParam("nonce");
  const qop = parseParam("qop");

  const ha1 = crypto.createHash("md5").update(`${DEVICE_USER}:${realm}:${DEVICE_PASS}`).digest("hex");
  const ha2 = crypto.createHash("md5").update(`${method}:${uri}`).digest("hex");

  if (qop === "auth") {
    const nc = "00000001";
    const cnonce = crypto.randomBytes(8).toString("hex");
    const response = crypto
      .createHash("md5")
      .update(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`)
      .digest("hex");

    return `Digest username="${DEVICE_USER}", realm="${realm}", nonce="${nonce}", uri="${uri}", qop=${qop}, nc=${nc}, cnonce="${cnonce}", response="${response}"`;
  } else {
    const response = crypto.createHash("md5").update(`${ha1}:${nonce}:${ha2}`).digest("hex");
    return `Digest username="${DEVICE_USER}", realm="${realm}", nonce="${nonce}", uri="${uri}", response="${response}"`;
  }
}

async function fetchFromBiometricDevice(method: string, uri: string, body?: unknown, timeoutMs = 4000): Promise<any> {
  const url = `http://${biometricDeviceIp}${uri}`;
  const initialRes = await fetch(url, {
    method,
    headers: { Connection: "close" },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (initialRes.status !== 401) {
    if (initialRes.ok) {
      const text = await initialRes.text();
      try {
        return JSON.parse(text);
      } catch {
        return { _raw: text };
      }
    }
    throw new Error(`Device responded with HTTP ${initialRes.status}`);
  }

  const authHeader = initialRes.headers.get("www-authenticate");
  if (!authHeader) throw new Error("No WWW-Authenticate header returned by device");

  const digestAuth = computeDigestAuth(method, uri, authHeader);
  const isXmlBody = typeof body === "string" && body.trim().startsWith("<");
  const authRes = await fetch(url, {
    method,
    headers: {
      Authorization: digestAuth,
      "Content-Type": isXmlBody ? "application/xml" : "application/json",
      Connection: "close",
    },
    body: body ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!authRes.ok) {
    const text = await authRes.text();
    if (text.includes("<lockStatus>lock</lockStatus>")) {
      const match = text.match(/<unlockTime>(\d+)<\/unlockTime>/);
      const mins = match ? Math.ceil(parseInt(match[1], 10) / 60) : 15;
      throw new Error(`Terminal temporarily locked by Hikvision security (${mins}m remaining). Please power cycle (unplug & re-plug) the fingerprint machine to reset instantly.`);
    }
    throw new Error(`Device error (${authRes.status}): ${text}`);
  }

  const rawText = await authRes.text();
  try {
    return JSON.parse(rawText);
  } catch {
    return { _raw: rawText };
  }
}

async function refreshBiometricDeviceInfo(): Promise<void> {
  try {
    const data = await fetchFromBiometricDevice("GET", "/ISAPI/System/deviceInfo", undefined, 3000);
    const raw = String(data?._raw || "");
    const model = data?.DeviceInfo?.model || raw.match(/<model>([^<]+)<\/model>/i)?.[1] || "DS-K1A8503MF";
    const name = data?.DeviceInfo?.deviceName || raw.match(/<deviceName>([^<]+)<\/deviceName>/i)?.[1] || "Hikvision Terminal";
    biometricDeviceInfo = `${name} (${model})`;
    biometricOnline = true;
  } catch (err: any) {
    console.warn("[Desktop Biometric] deviceInfo probe note:", err?.message);
  }
}

async function detectBiometricDeviceIp(): Promise<string> {
  // 1. Try current IP first (generous timeout for Wi-Fi terminals)
  try {
    const res = await fetch(`http://${biometricDeviceIp}/ISAPI/System/deviceInfo`, {
      signal: AbortSignal.timeout(4000),
    });
    if (res.status === 401 || res.ok) {
      biometricOnline = true;
      return biometricDeviceIp;
    }
  } catch {}

  // 2. Try candidate IPs
  for (const ip of CANDIDATE_IPS) {
    if (ip === biometricDeviceIp) continue;
    try {
      const res = await fetch(`http://${ip}/ISAPI/System/deviceInfo`, {
        signal: AbortSignal.timeout(2500),
      });
      if (res.status === 401 || res.ok) {
        biometricDeviceIp = ip;
        biometricOnline = true;
        return ip;
      }
    } catch {}
  }

  return biometricDeviceIp;
}

async function queryDeviceAcsEvents(): Promise<any[]> {
  const now = new Date();
  const pastDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const futureDate = new Date(now.getTime() + 2 * 60 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().slice(0, 19);
  const searchID = String(Math.floor(Date.now() / 1000));

  // Attempt 1: Standard Access Control query with time bounds (major: 5, same as lib/hikvision.ts)
  try {
    const payloadWithTime = {
      AcsEventCond: {
        searchID,
        searchResultPosition: 0,
        maxResults: 30,
        major: 5,
        minor: 0,
        startTime: fmt(pastDate),
        endTime: fmt(futureDate),
      },
    };
    const data = await fetchFromBiometricDevice("POST", "/ISAPI/AccessControl/AcsEvent?format=json", payloadWithTime, 5000);
    return data?.AcsEvent?.InfoList || data?.AcsEventCond?.InfoList || (Array.isArray(data) ? data : []);
  } catch (err1: any) {
    const msg = String(err1?.message || "");
    if (msg.includes("400") || msg.includes("badParameters") || msg.includes("0x60000001")) {
      // Attempt 2: Without startTime and endTime
      try {
        const payloadNoTime = {
          AcsEventCond: {
            searchID,
            searchResultPosition: 0,
            maxResults: 30,
            major: 5,
            minor: 0,
          },
        };
        const data = await fetchFromBiometricDevice("POST", "/ISAPI/AccessControl/AcsEvent?format=json", payloadNoTime, 5000);
        return data?.AcsEvent?.InfoList || data?.AcsEventCond?.InfoList || (Array.isArray(data) ? data : []);
      } catch (err2: any) {
        // Attempt 3: Minimal AcsEventCond
        const payloadMinimal = {
          AcsEventCond: {
            searchID,
            searchResultPosition: 0,
            maxResults: 30,
          },
        };
        const data = await fetchFromBiometricDevice("POST", "/ISAPI/AccessControl/AcsEvent?format=json", payloadMinimal, 5000);
        return data?.AcsEvent?.InfoList || data?.AcsEventCond?.InfoList || (Array.isArray(data) ? data : []);
      }
    }
    throw err1;
  }
}

async function syncBiometricPunches() {
  if (biometricSyncInProgress) return;
  biometricSyncInProgress = true;

  try {
    await detectBiometricDeviceIp();

    const events = await queryDeviceAcsEvents();

    biometricOnline = true;
    biometricLastError = "";
    biometricLastSync = new Date().toLocaleTimeString();

    // Filter valid punches
    const punches = events.filter((e: any) => e.employeeNoString || e.employeeNo);

    for (const punch of punches) {
      const empNo = String(punch.employeeNoString || punch.employeeNo || "").trim();
      const time = punch.time || new Date().toISOString();
      const punchKey = `${empNo}_${time}`;

      if (processedPunchKeys.has(punchKey)) continue;
      processedPunchKeys.add(punchKey);

      if (processedPunchKeys.size > 2000) {
        const first = processedPunchKeys.values().next().value;
        if (first) processedPunchKeys.delete(first);
      }

      console.log(`[Desktop Biometric] Punch detected: #${empNo} at ${time}`);

      // Forward to local Next.js server so attendance DB is updated
      const currentTarget = getTargetUrl();
      const punchEndpoint = `${currentTarget.replace(/\/$/, "")}/api/biometric/hikvision`;

      let punchResult: any = null;
      try {
        const postRes = await fetch(punchEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            employeeNo: empNo,
            time,
            deviceName: `Hikvision Terminal (${biometricDeviceIp})`,
            ipAddress: biometricDeviceIp,
          }),
          signal: AbortSignal.timeout(5000),
        });
        punchResult = await postRes.json().catch(() => ({}));
      } catch (postErr) {
        console.warn("[Desktop Biometric] Could not forward punch to server:", postErr);
      }

      const memberName = punchResult?.employee || null;
      const action = punchResult?.action || "check_in";
      const attendanceStatus = punchResult?.statusRecorded || "verified";

      // 1. Send real-time event to open window UI
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("biometric-scan-event", {
          employeeNo: empNo,
          memberName,
          time,
          action,
          attendanceStatus,
          status: "granted",
        });
      }

      // 2. Native Windows Notification
      try {
        if (Notification.isSupported()) {
          const actionText = action === "check_out" ? "Check-Out" : "Check-In";
          const title = memberName ? `${memberName} — ${actionText}` : `Biometric ${actionText}: ID #${empNo}`;
          new Notification({
            title,
            body: `Recorded via Hikvision Terminal (${biometricDeviceIp}) at ${new Date(time).toLocaleTimeString()}`,
            icon: fs.existsSync(appIconPath) ? appIconPath : undefined,
          }).show();
        }
      } catch (notifErr) {
        console.error("Failed to show desktop notification", notifErr);
      }
    }
  } catch (err: any) {
    const isConnErr = /ECONNREFUSED|ETIMEDOUT|fetch failed|abort/i.test(err?.message || "");
    if (isConnErr) {
      biometricOnline = false;
    }
    biometricLastError = err?.message || String(err);
  } finally {
    biometricSyncInProgress = false;
    updateTrayMenu();
  }
}

function startBiometricDaemon() {
  if (biometricPollTimer) clearInterval(biometricPollTimer);
  // Initial probe after 2 seconds
  setTimeout(() => {
    void refreshBiometricDeviceInfo();
    void syncBiometricPunches();
  }, 2000);
  // Recurring polling every 3.5 seconds
  biometricPollTimer = setInterval(() => {
    void syncBiometricPunches();
  }, 3500);
}

function stopBiometricDaemon() {
  if (biometricPollTimer) {
    clearInterval(biometricPollTimer);
    biometricPollTimer = null;
  }
}

let serverReady = false;

function startNextDevServer(): ChildProcess {
  const cwd = getAppRoot();
  if (!fs.existsSync(path.join(cwd, "package.json"))) {
    throw new Error(`Next.js project not found at ${cwd}`);
  }

  lastServerError = "";
  serverReady = false;

  const relNextBin = path.join("node_modules", "next", "dist", "bin", "next");
  const fullNextBin = path.join(cwd, relNextBin);
  const hasDirectNext = fs.existsSync(fullNextBin);
  const isProd = app.isPackaged || fs.existsSync(path.join(cwd, ".next", "BUILD_ID"));

  let child: ChildProcess;
  if (hasDirectNext) {
    // Ultra-fast direct Node execution with explicit directory argument
    const args = isProd
      ? [fullNextBin, "start", cwd, "-p", String(PORT)]
      : [fullNextBin, "dev", cwd, "-p", String(PORT)];

    child = spawn("node", args, {
      cwd,
      shell: false,
      windowsHide: true,
      env: {
        ...process.env,
        PORT: String(PORT),
        BROWSER: "none",
        NODE_ENV: isProd ? "production" : "development",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
  } else {
    // Dev mode or fallback execution
    const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
    const script = isProd ? "start" : "dev";
    child = spawn(npmCmd, ["run", script, "--", "-p", String(PORT)], {
      cwd,
      shell: true,
      windowsHide: true,
      env: {
        ...process.env,
        PORT: String(PORT),
        BROWSER: "none",
        NODE_ENV: isProd ? "production" : "development",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
  }

  child.stdout?.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    console.log(`[next] ${text.trimEnd()}`);
    if (text.toLowerCase().includes("error")) {
      lastServerError = (lastServerError + "\n" + text).slice(-2000);
    }
  });

  child.stderr?.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    console.error(`[next] ${text.trimEnd()}`);
    lastServerError = (lastServerError + "\n" + text).slice(-2000);
  });

  child.on("exit", (code, signal) => {
    console.log(`[next] exited code=${code} signal=${signal}`);
    if (serverReady && managedLocalServer && mainWindow) {
      dialog.showMessageBox(mainWindow, {
        type: "error",
        title: "Local Server Stopped",
        message: "The Next.js server exited unexpectedly.",
        detail: `Exit code: ${code ?? "unknown"}\n\n${lastServerError.trim()}`,
        buttons: ["OK"],
      });
    }
  });

  return child;
}

function stopNextDevServer() {
  if (!nextProcess) return;
  const pid = nextProcess.pid;
  managedLocalServer = false;
  serverReady = false;

  try {
    if (process.platform === "win32" && pid) {
      spawn("taskkill", ["/pid", String(pid), "/T", "/F"], {
        shell: true,
        stdio: "ignore",
      });
    } else if (pid) {
      nextProcess.kill("SIGTERM");
    }
  } catch (e) {
    console.error("Failed to stop Next.js process", e);
  }

  nextProcess = null;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 868,
    minWidth: 1024,
    minHeight: 700,
    title: "MOB HR Enterprise System",
    icon: fs.existsSync(appIconPath) ? appIconPath : undefined,
    autoHideMenuBar: true,
    backgroundColor: "#0f172a",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Always clear cache on startup so the client always fetches the latest deployed code
  if (app.isPackaged) {
    mainWindow.webContents.session.clearCache().catch(() => {});
  }

  // Keyboard shortcuts: F5 / Ctrl+R to reload with fresh cache, F12 to inspect
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if ((input.control && input.key.toLowerCase() === "r") || input.key === "F5") {
      mainWindow?.webContents.session.clearCache().then(() => {
        mainWindow?.webContents.reloadIgnoringCache();
      }).catch(() => {
        mainWindow?.webContents.reloadIgnoringCache();
      });
      event.preventDefault();
    } else if (input.key === "F12" || (input.control && input.shift && input.key.toLowerCase() === "i")) {
      mainWindow?.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function attachFailLoadHandler(targetUrl: string) {
  if (!mainWindow) return;

  mainWindow.webContents.on("did-fail-load", (_event, errorCode, errorDescription) => {
    // Ignore aborted or user navigation cancels
    if (errorCode === -3) return;

    if (errorCode === -102 || errorCode === -105 || errorCode === -106 || errorCode === -109) {
      dialog
        .showMessageBox(mainWindow!, {
          type: "error",
          title: "Connection Failed",
          message: `Could not connect to company HR Server.`,
          detail: `Target: ${targetUrl}\nError: ${errorDescription} (${errorCode})`,
          buttons: ["Retry Connection", "Configure Server URL", "Exit"],
          defaultId: 0,
          cancelId: 2,
        })
        .then((result) => {
          if (result.response === 0) {
            if (mainWindow) mainWindow.loadURL(withLoginPath(targetUrl));
          } else if (result.response === 1) {
            promptNewServerUrl(`Could not connect to ${targetUrl}. Please enter valid server URL.`);
          } else {
            app.quit();
          }
        });
    }
  });
}

async function bootLocalOrRemote() {
  const targetUrl = getTargetUrl();
  const loginUrl = withLoginPath(targetUrl);
  attachFailLoadHandler(targetUrl);

  const shouldStartLocal =
    isDev && isLocalHostUrl(targetUrl) && process.env.ELECTRON_SKIP_NEXT !== "1";

  if (shouldStartLocal) {
    showLoadingPage();

    // 1. Instant check if local server is already running on common ports
    const candidatePorts = [PORT, "3000", "3001", "3002"].filter((v, i, a) => a.indexOf(v) === i);
    for (const p of candidatePorts) {
      const isUp = await checkServerHealthy(`http://127.0.0.1:${p}`);
      if (isUp) {
        console.log(`Local server is already running on port ${p}. Connecting immediately.`);
        managedLocalServer = false;
        if (mainWindow) mainWindow.loadURL(withLoginPath(`http://localhost:${p}`));
        return;
      }
    }

    // 2. Start local server with fail-fast process monitoring
    try {
      nextProcess = startNextDevServer();
      managedLocalServer = true;
      await waitForServer(`http://127.0.0.1:${PORT}`, 35000, nextProcess);
      serverReady = true;
      if (mainWindow) mainWindow.loadURL(loginUrl);
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      console.error("Failed to start local Next.js server", e);
      if (mainWindow) {
        const result = await dialog.showMessageBox(mainWindow, {
          type: "error",
          title: "Local Server Failed",
          message: "Could not start the HR system server.",
          detail: `${detail}\n\nServer path:\n${getAppRoot()}`,
          buttons: ["Retry", "Configure Server URL", "Exit"],
          defaultId: 0,
          cancelId: 2,
        });
        if (result.response === 0) {
          void bootLocalOrRemote();
        } else if (result.response === 1) {
          promptNewServerUrl(detail);
        } else {
          app.quit();
        }
      }
    }
    return;
  }

  if (mainWindow) mainWindow.loadURL(loginUrl);
}

function buildTrayContextMenu(): Menu {
  const terminalStatusLabel = biometricOnline
    ? `Terminal: Online (${biometricDeviceIp})`
    : `Terminal: Offline (${biometricDeviceIp})`;

  return Menu.buildFromTemplate([
    {
      label: terminalStatusLabel,
      enabled: false,
    },
    {
      label: "Sync Fingerprint Punches Now",
      click: () => {
        void syncBiometricPunches();
      },
    },
    {
      label: "Fingerprint Access Kiosk",
      click: () => {
        if (mainWindow) {
          const baseUrl = getTargetUrl();
          mainWindow.loadURL(`${baseUrl.replace(/\/$/, "")}/fingerprint`);
          mainWindow.focus();
        }
      },
    },
    {
      label: "Attendance Dashboard",
      click: () => {
        if (mainWindow) {
          const baseUrl = getTargetUrl();
          mainWindow.loadURL(`${baseUrl.replace(/\/$/, "")}/attendance`);
          mainWindow.focus();
        }
      },
    },
    { type: "separator" },
    {
      label: "Open MOB HR System",
      click: () => {
        if (mainWindow) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.focus();
        } else {
          createWindow();
          void bootLocalOrRemote();
        }
      },
    },
    {
      label: "Change Server URL",
      click: () => {
        promptNewServerUrl();
      },
    },
    { type: "separator" },
    {
      label: "Quit MOB HR System",
      click: () => {
        app.quit();
      },
    },
  ]);
}

function updateTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(buildTrayContextMenu());
  const tooltip = `MOB HR Enterprise — Terminal: ${biometricOnline ? `Online (${biometricDeviceIp})` : "Offline"}${biometricLastSync ? ` (Last: ${biometricLastSync})` : ""}`;
  tray.setToolTip(tooltip);
}

function createTray() {
  const icon = fs.existsSync(appIconPath) ? nativeImage.createFromPath(appIconPath) : nativeImage.createEmpty();
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  updateTrayMenu();
}

app.whenReady().then(async () => {
  createWindow();
  createTray();
  await bootLocalOrRemote();
  startBiometricDaemon();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
      void bootLocalOrRemote();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  stopBiometricDaemon();
  stopNextDevServer();
});

// IPC Window Controls & Configuration Handlers
ipcMain.handle("get-app-version", () => app.getVersion());

ipcMain.handle("get-server-url", () => getTargetUrl());

ipcMain.handle("set-server-url", (_event, newUrl: string) => {
  let formattedUrl = newUrl.trim();
  if (!formattedUrl.startsWith("http://") && !formattedUrl.startsWith("https://")) {
    formattedUrl = `http://${formattedUrl}`;
  }
  saveServerUrl(formattedUrl);
  void bootLocalOrRemote();
  return formattedUrl;
});

ipcMain.handle("reset-server-url", () => {
  if (fs.existsSync(configPath)) {
    try {
      fs.unlinkSync(configPath);
    } catch (e) {
      console.error("Failed to delete config.json", e);
    }
  }
  void bootLocalOrRemote();
  return DEFAULT_URL;
});

ipcMain.on("minimize-window", () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on("maximize-window", () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.on("close-window", () => {
  if (mainWindow) mainWindow.close();
});

// Biometric Hardware IPC Handlers
ipcMain.handle("biometric:get-status", async () => {
  return {
    online: biometricOnline,
    ip: biometricDeviceIp,
    deviceInfo: biometricDeviceInfo,
    lastSync: biometricLastSync,
    error: biometricLastError,
  };
});

ipcMain.handle("biometric:sync-now", async () => {
  await syncBiometricPunches();
  return {
    ok: biometricOnline,
    ip: biometricDeviceIp,
    lastSync: biometricLastSync,
    error: biometricLastError,
  };
});

ipcMain.handle("biometric:test-device", async () => {
  try {
    const ip = await detectBiometricDeviceIp();
    const data = await fetchFromBiometricDevice("GET", "/ISAPI/System/deviceInfo", undefined, 3000);
    return { ok: true, ip, device: data };
  } catch (err: any) {
    return { ok: false, ip: biometricDeviceIp, error: err?.message || String(err) };
  }
});

ipcMain.handle("biometric:trigger-beep", async () => {
  try {
    const res = await fetchFromBiometricDevice("PUT", "/ISAPI/System/beeper", undefined, 2000);
    return { ok: true, data: res };
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) };
  }
});

ipcMain.handle("biometric:enroll-fingerprint", async (_event, payload: { employeeNo: string; name?: string }) => {
  const employeeNo = String(payload.employeeNo || "").trim();
  const name = String(payload.name || `User ${employeeNo}`).trim();
  if (!employeeNo) return { ok: false, error: "employeeNo is required" };

  console.log(`[Biometric] Initiating hardware enrollment for employee #${employeeNo} (${name}) on ${biometricDeviceIp}...`);

  // Step 1: Pre-sync user to physical terminal so terminal recognizes the ID
  try {
    const userPayload = {
      UserInfo: {
        employeeNo,
        name: name.slice(0, 32),
        userType: "normal",
        closeDelayEnabled: false,
        Valid: {
          enable: true,
          beginTime: "2020-01-01T00:00:00",
          endTime: "2035-12-31T23:59:59",
          timeType: "local",
        },
        doorRight: "1",
        RightPlan: [{ doorNo: 1, planTemplateNo: "1" }],
      },
    };
    await fetchFromBiometricDevice("PUT", "/ISAPI/AccessControl/UserInfo/SetUp?format=json", userPayload, 5000).catch(async () => {
      await fetchFromBiometricDevice("POST", "/ISAPI/AccessControl/UserInfo/SetUp?format=json", userPayload, 5000);
    });
    console.log(`[Biometric] User #${employeeNo} pre-synced to terminal successfully.`);
  } catch (syncErr: any) {
    console.warn(`[Biometric] User pre-sync warning:`, syncErr?.message || syncErr);
  }

  // Step 2: Trigger hardware beep to alert user at terminal
  try {
    await fetchFromBiometricDevice("PUT", "/ISAPI/System/beeper", undefined, 2000).catch(async () => {
      const xmlBeep = `<?xml version="1.0" encoding="UTF-8"?><AudioAlarmOutput version="1.0" xmlns="http://www.isapi.org/ver20/XMLSchema"><audioAlarmEnabled>true</audioAlarmEnabled></AudioAlarmOutput>`;
      await fetchFromBiometricDevice("PUT", "/ISAPI/System/Audio/output", xmlBeep, 2000);
    });
  } catch {}

  // Step 3: Trigger physical optical scanner capture
  try {
    const xmlCapture = `<?xml version="1.0" encoding="UTF-8"?>
<CaptureFingerPrintCond version="2.0" xmlns="http://www.isapi.org/ver20/XMLSchema">
  <fingerNo>1</fingerNo>
</CaptureFingerPrintCond>`;

    const captureRes = await fetchFromBiometricDevice("POST", "/ISAPI/AccessControl/CaptureFingerPrint", xmlCapture, 26000);
    const raw = String(captureRes?._raw || JSON.stringify(captureRes || ""));
    const match = raw.match(/<fingerData>([\s\S]*?)<\/fingerData>/);
    const fingerData = match ? match[1].trim() : null;

    if (fingerData) {
      // Step 4: Assign captured template to user profile on terminal
      const assignPayload = {
        FingerPrintCfg: {
          employeeNo,
          cardReaderNo: 1,
          fingerPrintID: 1,
          fingerType: "normalFP",
          fingerData,
          enableCardReader: [1],
          leaderFP: 0,
        },
      };
      await fetchFromBiometricDevice("PUT", "/ISAPI/AccessControl/FingerPrint/SetUp?format=json", assignPayload, 5000).catch(async () => {
        await fetchFromBiometricDevice("POST", "/ISAPI/AccessControl/FingerPrint/SetUp?format=json", assignPayload, 5000);
      });

      console.log(`[Biometric] Fingerprint successfully assigned to employee #${employeeNo} on terminal.`);
      return { ok: true, employeeNo, fingerData };
    }

    if (raw.toLowerCase().includes("busy")) {
      return { ok: false, code: "BUSY", error: "The terminal scanner is currently busy. Please wait 5 seconds and try again." };
    }

    return { ok: false, code: "NO_FINGER", error: "No finger detected on the optical sensor. Please place finger firmly on sensor." };
  } catch (err: any) {
    const msg = String(err?.message || err);
    if (msg.includes("abort") || msg.includes("timeout") || msg.includes("Timeout")) {
      return { ok: false, code: "TIMEOUT", error: "Sensor capture timed out. Please try again or confirm manually." };
    }
    return { ok: false, code: "ERROR", error: msg };
  }
});
