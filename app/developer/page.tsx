"use client";

import { useEffect, useState } from "react";
import {
  Terminal, Flag, SlidersHorizontal, Construction, KeyRound, ScrollText,
  AlertTriangle, GitBranch, DatabaseBackup, Loader2, Plus, Trash2, Copy,
  Check, Download, RotateCcw, X,
} from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";
import Link from "next/link";
import { csrfHeaders } from "@/lib/csrf-client";
import AppShell from "@/components/AppShell";
import clsx from "clsx";

function Switch({ on, onToggle, disabled }: { on: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onToggle}
      disabled={disabled}
      role="switch"
      aria-checked={on}
      className={clsx(
        "w-11 h-6 rounded-full transition-colors duration-150 relative shrink-0 disabled:opacity-50",
        on ? "bg-blue-600" : "bg-slate-200"
      )}
    >
      <span className={clsx("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-150", on ? "translate-x-[22px]" : "translate-x-0.5")} />
    </button>
  );
}

function Card({ icon: Icon, title, desc, children }: { icon: React.ElementType; title: string; desc: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-3xl p-6 shadow-premium ring-1 ring-slate-200">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center shrink-0">
          <Icon className="w-4.5 h-4.5 text-white" />
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

// ── Feature Flags ──────────────────────────────────────────────────────
type Flag = { id: string; key: string; name: string; description: string; enabled: boolean };

function FeatureFlagsTab() {
  const [flags, setFlags] = useState<Flag[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ key: "", name: "", description: "" });
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/developer/feature-flags", { credentials: "include" });
    if (res.ok) setFlags((await res.json()).flags);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!form.key.trim() || !form.name.trim()) return;
    setBusy("new");
    const res = await fetch("/api/developer/feature-flags", {
      method: "POST", credentials: "include", headers: csrfHeaders(), body: JSON.stringify(form),
    });
    if (res.ok) { setForm({ key: "", name: "", description: "" }); await load(); }
    setBusy(null);
  }

  async function toggle(f: Flag) {
    setBusy(f.id);
    await fetch(`/api/developer/feature-flags/${f.id}`, {
      method: "PATCH", credentials: "include", headers: csrfHeaders(), body: JSON.stringify({ enabled: !f.enabled }),
    });
    await load();
    setBusy(null);
  }

  async function remove(f: Flag) {
    setBusy(f.id);
    await fetch(`/api/developer/feature-flags/${f.id}`, { method: "DELETE", credentials: "include", headers: csrfHeaders() });
    await load();
    setBusy(null);
  }

  return (
    <Card icon={Flag} title="Feature flags" desc="Toggle features on/off without a deploy.">
      <form onSubmit={create} className="grid sm:grid-cols-3 gap-2 mb-5 pb-5 border-b border-slate-100">
        <input value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} placeholder="key (e.g. new_payroll_ui)" className="text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400" />
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Display name" className="text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400" />
        <button disabled={busy === "new"} className="text-xs font-semibold bg-slate-900 text-white rounded-xl px-3 py-2 flex items-center justify-center gap-1.5 disabled:opacity-50">
          {busy === "new" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Add flag
        </button>
      </form>
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
      ) : flags.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-6">No feature flags yet.</p>
      ) : (
        <div className="space-y-1.5">
          {flags.map((f) => (
            <div key={f.id} className={clsx("flex items-center justify-between gap-3 py-2.5 px-3 rounded-xl border border-slate-100", busy === f.id && "opacity-50 pointer-events-none")}>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900">{f.name} <span className="text-slate-400 font-normal font-mono">{f.key}</span></p>
                {f.description && <p className="text-[11px] text-slate-500 mt-0.5">{f.description}</p>}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Switch on={f.enabled} onToggle={() => toggle(f)} />
                <button onClick={() => remove(f)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// ── Application Settings ───────────────────────────────────────────────
function AppSettingsTab() {
  const [settings, setSettings] = useState({ appName: "", supportEmail: "", sessionTimeoutMinutes: 60, allowSelfRegistration: true });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/developer/settings", { credentials: "include" }).then((r) => r.ok && r.json()).then((d) => d && setSettings(d.settings)).finally(() => setLoading(false));
  }, []);

  async function save() {
    setSaving(true);
    setSaved(false);
    const res = await fetch("/api/developer/settings", { method: "PUT", credentials: "include", headers: csrfHeaders(), body: JSON.stringify(settings) });
    if (res.ok) setSaved(true);
    setSaving(false);
  }

  if (loading) return <Card icon={SlidersHorizontal} title="Application settings" desc="General app-wide configuration."><div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div></Card>;

  return (
    <Card icon={SlidersHorizontal} title="Application settings" desc="General app-wide configuration.">
      <div className="space-y-4 max-w-md">
        <div>
          <label className="text-xs font-medium text-slate-700">App name</label>
          <input value={settings.appName} onChange={(e) => setSettings({ ...settings, appName: e.target.value })} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400" />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-700">Support email</label>
          <input value={settings.supportEmail} onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400" />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-700">Session timeout (minutes)</label>
          <input type="number" min={5} value={settings.sessionTimeoutMinutes} onChange={(e) => setSettings({ ...settings, sessionTimeoutMinutes: Number(e.target.value) })} className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400" />
        </div>
        <div className="flex items-center justify-between py-2">
          <span className="text-xs font-medium text-slate-700">Allow self-registration</span>
          <Switch on={settings.allowSelfRegistration} onToggle={() => setSettings({ ...settings, allowSelfRegistration: !settings.allowSelfRegistration })} />
        </div>
        <button onClick={save} disabled={saving} className="text-xs font-semibold bg-blue-600 text-white rounded-full px-4 py-2 flex items-center gap-1.5 disabled:opacity-50">
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save settings
        </button>
        {saved && <span className="text-xs text-emerald-600 ml-2">Saved</span>}
      </div>
    </Card>
  );
}

// ── Maintenance Mode ───────────────────────────────────────────────────
function MaintenanceTab() {
  const [state, setState] = useState({ enabled: false, message: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/developer/maintenance", { credentials: "include" }).then((r) => r.ok && r.json()).then((d) => d && setState(d.maintenance)).finally(() => setLoading(false));
  }, []);

  async function save(next: Partial<typeof state>) {
    setSaving(true);
    const merged = { ...state, ...next };
    setState(merged);
    await fetch("/api/developer/maintenance", { method: "PUT", credentials: "include", headers: csrfHeaders(), body: JSON.stringify(merged) });
    setSaving(false);
  }

  if (loading) return <Card icon={Construction} title="Maintenance mode" desc="Block non-admin access during upgrades."><div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div></Card>;

  return (
    <Card icon={Construction} title="Maintenance mode" desc="Block non-admin access during upgrades.">
      <div className="max-w-md space-y-4">
        <div className={clsx("flex items-center justify-between gap-4 p-4 rounded-2xl", state.enabled ? "bg-amber-50 ring-1 ring-amber-200" : "bg-slate-50 ring-1 ring-slate-200")}>
          <div>
            <p className="text-sm font-semibold text-slate-900">{state.enabled ? "Maintenance mode is ON" : "Maintenance mode is OFF"}</p>
            <p className="text-xs text-slate-500 mt-0.5">Super Admins can always sign in, regardless of this setting.</p>
          </div>
          <Switch on={state.enabled} onToggle={() => save({ enabled: !state.enabled })} disabled={saving} />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-700">Message shown to blocked users</label>
          <textarea
            value={state.message}
            onChange={(e) => setState({ ...state, message: e.target.value })}
            onBlur={() => save({})}
            rows={3}
            className="w-full mt-1 text-sm border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400"
          />
        </div>
      </div>
    </Card>
  );
}

// ── API Keys ────────────────────────────────────────────────────────────
type ApiKey = { id: string; name: string; key_prefix: string; created_at: string; revoked_at: string | null };

function ApiKeysTab() {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function load() {
    const res = await fetch("/api/developer/api-keys", { credentials: "include" });
    if (res.ok) setKeys((await res.json()).keys);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy("new");
    const res = await fetch("/api/developer/api-keys", { method: "POST", credentials: "include", headers: csrfHeaders(), body: JSON.stringify({ name }) });
    if (res.ok) {
      const data = await res.json();
      setFreshKey(data.rawKey);
      setName("");
      await load();
    }
    setBusy(null);
  }

  async function revoke(id: string) {
    setBusy(id);
    await fetch(`/api/developer/api-keys/${id}`, { method: "DELETE", credentials: "include", headers: csrfHeaders() });
    await load();
    setBusy(null);
  }

  return (
    <Card icon={KeyRound} title="API keys" desc="Issue and revoke keys for external integrations.">
      {freshKey && (
        <div className="mb-5 p-4 rounded-2xl bg-emerald-50 ring-1 ring-emerald-200">
          <div className="flex items-center justify-between gap-3 mb-1.5">
            <p className="text-xs font-semibold text-emerald-800">Copy this key now — it won&apos;t be shown again</p>
            <button onClick={() => setFreshKey(null)}><X className="w-3.5 h-3.5 text-emerald-700" /></button>
          </div>
          <div className="flex items-center gap-2">
            <code className="text-xs bg-white rounded-lg px-2 py-1.5 flex-1 break-all">{freshKey}</code>
            <button
              onClick={() => { navigator.clipboard.writeText(freshKey); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
              className="shrink-0 text-emerald-700"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}
      <form onSubmit={create} className="flex gap-2 mb-5 pb-5 border-b border-slate-100">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Key name (e.g. Zapier integration)" className="flex-1 text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400" />
        <button disabled={busy === "new"} className="text-xs font-semibold bg-slate-900 text-white rounded-xl px-3 py-2 flex items-center gap-1.5 disabled:opacity-50">
          {busy === "new" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Generate key
        </button>
      </form>
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
      ) : keys.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-6">No API keys yet.</p>
      ) : (
        <div className="space-y-1.5">
          {keys.map((k) => (
            <div key={k.id} className={clsx("flex items-center justify-between gap-3 py-2.5 px-3 rounded-xl border border-slate-100", busy === k.id && "opacity-50 pointer-events-none")}>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 flex items-center gap-2">
                  {k.name}
                  {k.revoked_at && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-red-50 text-red-700">Revoked</span>}
                </p>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">{k.key_prefix}••••••••</p>
              </div>
              {!k.revoked_at && (
                <button onClick={() => revoke(k.id)} className="shrink-0 text-xs font-semibold text-red-600 hover:underline">Revoke</button>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// ── System / Error Logs ────────────────────────────────────────────────
type LogRow = { id: string; level: string; source: string; message: string; created_at: string };

function LogsTab({ errorOnly }: { errorOnly: boolean }) {
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const url = errorOnly ? "/api/developer/logs?level=error&pageSize=100" : "/api/developer/logs?pageSize=100";
    fetch(url, { credentials: "include" }).then((r) => r.ok && r.json()).then((d) => d && setLogs(d.logs)).finally(() => setLoading(false));
  }, [errorOnly]);

  const levelColor: Record<string, string> = { info: "bg-blue-50 text-blue-700", warn: "bg-amber-50 text-amber-700", error: "bg-red-50 text-red-700" };

  return (
    <Card icon={errorOnly ? AlertTriangle : ScrollText} title={errorOnly ? "Error logs" : "System logs"} desc={errorOnly ? "Errors raised across Developer Console actions." : "Info, warning, and error events across the platform."}>
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
      ) : logs.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-6">No log entries yet.</p>
      ) : (
        <div className="space-y-1.5 max-h-[26rem] overflow-y-auto">
          {logs.map((l) => (
            <div key={l.id} className="flex items-start justify-between gap-3 py-2 px-3 rounded-xl border border-slate-100 text-xs">
              <div className="min-w-0">
                <span className={clsx("font-semibold px-1.5 py-0.5 rounded-full mr-2", levelColor[l.level])}>{l.level}</span>
                <span className="font-medium text-slate-900">{l.source}</span>
                <span className="text-slate-600"> — {l.message}</span>
              </div>
              <span className="text-slate-400 shrink-0">{new Date(l.created_at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// ── Version Management ─────────────────────────────────────────────────
type VersionEntry = { id: string; version: string; notes: string; released_at: string };

function VersionsTab() {
  const [running, setRunning] = useState("");
  const [history, setHistory] = useState<VersionEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ version: "", notes: "" });
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch("/api/developer/versions", { credentials: "include" });
    if (res.ok) { const d = await res.json(); setRunning(d.runningVersion); setHistory(d.history); }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!form.version.trim()) return;
    setBusy(true);
    const res = await fetch("/api/developer/versions", { method: "POST", credentials: "include", headers: csrfHeaders(), body: JSON.stringify(form) });
    if (res.ok) { setForm({ version: "", notes: "" }); await load(); }
    setBusy(false);
  }

  return (
    <Card icon={GitBranch} title="Version management" desc="Track release history and changelog notes.">
      <p className="text-xs text-slate-500 mb-4">Currently running: <span className="font-mono font-semibold text-slate-900">v{running}</span></p>
      <form onSubmit={create} className="grid sm:grid-cols-3 gap-2 mb-5 pb-5 border-b border-slate-100">
        <input value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} placeholder="Version (e.g. 2.6.0)" className="text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400" />
        <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Release notes" className="text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-400" />
        <button disabled={busy} className="text-xs font-semibold bg-slate-900 text-white rounded-xl px-3 py-2 flex items-center justify-center gap-1.5 disabled:opacity-50">
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Log release
        </button>
      </form>
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
      ) : history.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-6">No releases logged yet.</p>
      ) : (
        <div className="space-y-1.5">
          {history.map((v) => (
            <div key={v.id} className="py-2.5 px-3 rounded-xl border border-slate-100">
              <p className="text-xs font-semibold text-slate-900">v{v.version} <span className="text-slate-400 font-normal">{new Date(v.released_at).toLocaleDateString()}</span></p>
              {v.notes && <p className="text-[11px] text-slate-500 mt-0.5">{v.notes}</p>}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// ── Backup & Restore ────────────────────────────────────────────────────
type Backup = { id: string; filename: string; size_bytes: number; status: string; created_at: string };

function BackupTab() {
  const [backups, setBackups] = useState<Backup[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmRestore, setConfirmRestore] = useState<Backup | null>(null);

  async function load() {
    const res = await fetch("/api/developer/backup", { credentials: "include" });
    if (res.ok) setBackups((await res.json()).backups);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function createBackup() {
    setBusy("new");
    await fetch("/api/developer/backup", { method: "POST", credentials: "include", headers: csrfHeaders() });
    await load();
    setBusy(null);
  }

  async function download(b: Backup) {
    setBusy(b.id);
    const res = await fetch(`/api/developer/backup/${b.id}/download`, { credentials: "include" });
    if (res.ok) { const { url } = await res.json(); window.open(url, "_blank"); }
    setBusy(null);
  }

  async function restore(b: Backup) {
    setBusy(b.id);
    await fetch(`/api/developer/backup/${b.id}/restore`, { method: "POST", credentials: "include", headers: csrfHeaders() });
    setConfirmRestore(null);
    setBusy(null);
  }

  return (
    <Card icon={DatabaseBackup} title="Database backup & restore" desc="Snapshots company settings, lookup lists, feature flags, and role defaults (not employee/payroll data — see note below).">
      <button onClick={createBackup} disabled={busy === "new"} className="mb-5 text-xs font-semibold bg-slate-900 text-white rounded-full px-4 py-2 flex items-center gap-1.5 disabled:opacity-50">
        {busy === "new" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Create backup now
      </button>
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
      ) : backups.length === 0 ? (
        <p className="text-xs text-slate-500 text-center py-6">No backups yet.</p>
      ) : (
        <div className="space-y-1.5">
          {backups.map((b) => (
            <div key={b.id} className={clsx("flex items-center justify-between gap-3 py-2.5 px-3 rounded-xl border border-slate-100", busy === b.id && "opacity-50 pointer-events-none")}>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 font-mono">{b.filename}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{(b.size_bytes / 1024).toFixed(1)} KB · {new Date(b.created_at).toLocaleString()}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button onClick={() => download(b)} className="text-slate-500 hover:text-slate-900"><Download className="w-3.5 h-3.5" /></button>
                <button onClick={() => setConfirmRestore(b)} className="text-slate-500 hover:text-blue-600"><RotateCcw className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-[11px] text-slate-400 mt-4">Backups cover company profile, departments, branches, designations, employment types, work shifts, holidays, leave types, feature flags, app settings, and role permission defaults. Employee, payroll, attendance, and leave records are never included or overwritten.</p>

      {confirmRestore && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4" onClick={() => setConfirmRestore(null)}>
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full" onClick={(e) => e.stopPropagation()}>
            <p className="text-sm font-semibold text-slate-900 mb-1.5">Restore this backup?</p>
            <p className="text-xs text-slate-500 mb-5">This overwrites current company settings, lookup lists, feature flags, and role defaults with the values from <span className="font-mono">{confirmRestore.filename}</span>. It won&apos;t touch employee, payroll, attendance, or leave records.</p>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setConfirmRestore(null)} className="text-xs font-semibold px-4 py-2 rounded-full border border-slate-200">Cancel</button>
              <button onClick={() => restore(confirmRestore)} className="text-xs font-semibold px-4 py-2 rounded-full bg-blue-600 text-white">Restore</button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

// ── Page ────────────────────────────────────────────────────────────────
const TABS = [
  { key: "flags", label: "Feature Flags", icon: Flag },
  { key: "settings", label: "App Settings", icon: SlidersHorizontal },
  { key: "maintenance", label: "Maintenance Mode", icon: Construction },
  { key: "keys", label: "API Keys", icon: KeyRound },
  { key: "logs", label: "System Logs", icon: ScrollText },
  { key: "errors", label: "Error Logs", icon: AlertTriangle },
  { key: "versions", label: "Version Mgmt", icon: GitBranch },
  { key: "backup", label: "Backup & Restore", icon: DatabaseBackup },
] as const;

export default function DeveloperConsolePage() {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("flags");

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <Terminal className="w-6 h-6 text-slate-900" /> Developer Console
            </h1>
            <p className="text-sm text-slate-500 mt-1">Super Admin — platform configuration and technical tooling</p>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/developer-super-admin" className="text-sm font-semibold text-slate-600 hover:text-slate-900 px-4 py-2 flex items-center gap-1.5">
               Back to Developer Super Admin
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={clsx(
                "text-xs font-semibold rounded-full px-3.5 py-2 flex items-center gap-1.5 transition-colors",
                tab === t.key ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              )}
            >
              <t.icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          ))}
        </div>

        {tab === "flags" && <FeatureFlagsTab />}
        {tab === "settings" && <AppSettingsTab />}
        {tab === "maintenance" && <MaintenanceTab />}
        {tab === "keys" && <ApiKeysTab />}
        {tab === "logs" && <LogsTab errorOnly={false} />}
        {tab === "errors" && <LogsTab errorOnly />}
        {tab === "versions" && <VersionsTab />}
        {tab === "backup" && <BackupTab />}
      </div>
    </AppShell>
  );
}
