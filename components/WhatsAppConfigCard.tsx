"use client";

import { useEffect, useState } from "react";
import { MessageSquare, CheckCircle2, XCircle, RefreshCw, Send, ShieldCheck, Key, Phone, Server, AlertCircle } from "lucide-react";
import { csrfHeaders } from "@/lib/csrf-client";
import { useToast } from "@/components/ui/Toast";

export default function WhatsAppConfigCard() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [config, setConfig] = useState({
    configured: false,
    source: "database",
    phoneNumber: "",
    phoneNumberId: "",
    businessAccountId: "",
    apiVersion: "v20.0",
    accessTokenMasked: "",
    verifyTokenMasked: "",
    isActive: true,
  });

  const [accessTokenInput, setAccessTokenInput] = useState("");
  const [verifyTokenInput, setVerifyTokenInput] = useState("");
  const [testPhoneNumber, setTestPhoneNumber] = useState("");
  const [testModalOpen, setTestModalOpen] = useState(false);

  const fetchConfig = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/company-settings/whatsapp", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setConfig(data);
        if (data.accessTokenMasked) setAccessTokenInput(data.accessTokenMasked);
        if (data.verifyTokenMasked) setVerifyTokenInput(data.verifyTokenMasked);
      }
    } catch {
      toast({ variant: "error", title: "Failed to load WhatsApp configuration" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    try {
      const res = await fetch("/api/company-settings/whatsapp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...csrfHeaders(),
        },
        credentials: "include",
        body: JSON.stringify({
          phoneNumber: config.phoneNumber,
          phoneNumberId: config.phoneNumberId,
          businessAccountId: config.businessAccountId,
          apiVersion: config.apiVersion,
          accessToken: accessTokenInput,
          verifyToken: verifyTokenInput,
          isActive: config.isActive,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast({ variant: "error", title: data.error || "Failed to save settings" });
      } else {
        toast({ variant: "success", title: data.message || "WhatsApp credentials saved securely!" });
        fetchConfig();
      }
    } catch {
      toast({ variant: "error", title: "Network error saving settings" });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestMessage = async () => {
    if (!testPhoneNumber) {
      toast({ variant: "error", title: "Please enter a valid test phone number" });
      return;
    }

    setTesting(true);
    try {
      const res = await fetch("/api/company-settings/whatsapp/test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...csrfHeaders(),
        },
        credentials: "include",
        body: JSON.stringify({ testPhoneNumber }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast({ variant: "error", title: data.error || "Test dispatch failed" });
      } else {
        toast({ variant: "success", title: data.message || "Test WhatsApp notification sent!" });
        setTestModalOpen(false);
      }
    } catch {
      toast({ variant: "error", title: "Error dispatching test message" });
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 bg-slate-900/40 border border-slate-800 rounded-3xl animate-pulse text-slate-400 text-sm">
        Loading Meta WhatsApp Cloud API credentials...
      </div>
    );
  }

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center justify-center text-emerald-400">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              Meta WhatsApp Cloud API Integration
              {config.configured ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Active & Configured
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> Not Configured
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-400">Automated mobile approval workflow notifications via Meta Business Suite</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTestModalOpen(true)}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-xl border border-slate-700 transition flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5 text-emerald-400" />
            Send Test Message
          </button>
          <button
            type="button"
            onClick={fetchConfig}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl border border-slate-700 transition"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1">
              <Phone className="w-3.5 h-3.5 text-slate-400" /> Business Phone Number
            </label>
            <input
              type="text"
              value={config.phoneNumber}
              onChange={(e) => setConfig({ ...config, phoneNumber: e.target.value })}
              placeholder="+94 77 123 4567"
              className="w-full bg-slate-800/60 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1">
              <Server className="w-3.5 h-3.5 text-slate-400" /> Phone Number ID (Meta Graph API)
            </label>
            <input
              type="text"
              value={config.phoneNumberId}
              onChange={(e) => setConfig({ ...config, phoneNumberId: e.target.value })}
              placeholder="e.g. 109283746501928"
              className="w-full bg-slate-800/60 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-400" /> Business Account ID
            </label>
            <input
              type="text"
              value={config.businessAccountId}
              onChange={(e) => setConfig({ ...config, businessAccountId: e.target.value })}
              placeholder="e.g. 987654321012345"
              className="w-full bg-slate-800/60 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Graph API Version</label>
            <input
              type="text"
              value={config.apiVersion}
              onChange={(e) => setConfig({ ...config, apiVersion: e.target.value })}
              placeholder="v20.0"
              className="w-full bg-slate-800/60 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1">
            <Key className="w-3.5 h-3.5 text-amber-400" /> WhatsApp System User Permanent Access Token (AES-256 Encrypted)
          </label>
          <input
            type="password"
            value={accessTokenInput}
            onChange={(e) => setAccessTokenInput(e.target.value)}
            placeholder="EAAG..."
            className="w-full bg-slate-800/60 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 font-mono"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">Webhook Verify Token</label>
          <input
            type="password"
            value={verifyTokenInput}
            onChange={(e) => setVerifyTokenInput(e.target.value)}
            placeholder="mob_hr_verify_token_2026"
            className="w-full bg-slate-800/60 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 font-mono"
          />
        </div>

        <div className="p-4 bg-slate-800/40 border border-slate-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div>
            <span className="font-semibold text-slate-200">Webhook Callback URL: </span>
            <code className="text-emerald-400 bg-slate-900 px-2 py-1 rounded border border-slate-800">
              https://your-domain.com/api/webhooks/whatsapp
            </code>
          </div>
          <span className="text-slate-400">Supported Events: sent, delivered, read, failed</span>
        </div>

        <div className="flex items-center justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-emerald-600/20 transition flex items-center gap-2"
          >
            {saving ? "Saving Credentials..." : "Save WhatsApp Configuration"}
          </button>
        </div>
      </form>

      {/* Test Message Modal */}
      {testModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Send className="w-4 h-4 text-emerald-400" /> Dispatch Test WhatsApp Message
            </h3>
            <p className="text-xs text-slate-300">
              Send a real-time sample approval notification to verify your Meta WhatsApp Cloud API credentials and phone configuration.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Recipient Phone Number (with Country Code)</label>
              <input
                type="text"
                value={testPhoneNumber}
                onChange={(e) => setTestPhoneNumber(e.target.value)}
                placeholder="+94771234567"
                className="w-full bg-slate-800/60 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setTestModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-white transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={testing}
                onClick={handleSendTestMessage}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-xl shadow-lg transition"
              >
                {testing ? "Dispatching..." : "Send Test WhatsApp"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
