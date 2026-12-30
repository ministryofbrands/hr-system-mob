"use client";

import { useState } from "react";
import Link from "next/link";
import { MessageSquare, X, Send, Loader2, Sparkles, ArrowRight } from "lucide-react";

export default function AccountantAiAssistantModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<any>(null);

  if (!isOpen) return null;

  async function handleSend(promptText?: string) {
    const q = promptText || query;
    if (!q) return;
    setLoading(true);
    setResponse(null);

    try {
      const res = await fetch("/api/accountant/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });

      if (res.ok) {
        const json = await res.json();
        setResponse(json);
      }
    } catch (err) {
      console.error("AI Assistant error:", err);
    } finally {
      setLoading(false);
    }
  }

  const PRESETS = [
    "Why did expenses increase this month?",
    "Show unpaid invoices over Rs. 100,000",
    "Compare payroll between July and August",
    "Show unusual expenses",
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-2xl">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Google Gemini AI Financial Assistant</h3>
              <p className="text-xs text-slate-500">Natural language search across General Ledger & Payroll</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Preset Question Tags */}
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p, i) => (
            <button
              key={i}
              onClick={() => {
                setQuery(p);
                handleSend(p);
              }}
              className="text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 border border-slate-200 px-3 py-1.5 rounded-full transition-all cursor-pointer"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Query Input Box */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask AI e.g. Show marketing expenses this month..."
            className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            disabled={loading || !query}
            className="btn-press bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-xs px-4 py-2.5 rounded-2xl hover:brightness-110 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Ask
          </button>
        </form>

        {/* Response Box */}
        {response && (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 mt-3">
            <p className="text-xs font-semibold text-slate-800 leading-relaxed">{response.answer}</p>
            {Array.isArray(response.dataPoints) && response.dataPoints.length > 0 && (
              <div className="space-y-1.5 border-t border-slate-200 pt-2">
                {response.dataPoints.map((dp: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between text-[11px] bg-white p-2 rounded-xl border border-slate-200">
                    <span className="font-medium text-slate-700">{dp.label}</span>
                    <span className="font-bold text-emerald-700">{dp.value}</span>
                  </div>
                ))}
              </div>
            )}
            {response.actionLink && (
              <Link
                href={response.actionLink}
                onClick={onClose}
                className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:underline pt-1"
              >
                View Detailed Ledger Records <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
