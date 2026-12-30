"use client";

import { useState } from "react";
import { Sparkles, X, Send, Bot, ArrowRight, Loader2, FileText, CheckCircle2 } from "lucide-react";
import Link from "next/link";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function AiApAssistantDrawer({ isOpen, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<
    Array<{ sender: "user" | "ai"; text: string; steps?: string[]; records?: any[] }>
  >([
    {
      sender: "ai",
      text: "Hello! I am your MOB HR Financial & Accounts Payable AI Assistant. Ask me anything about vendor payables, overdue invoices, duplicate detection, 3-way matching, or upcoming cash requirements.",
      steps: ["Connected to real-time AP subledger & General Ledger database."],
    },
  ]);

  if (!isOpen) return null;

  async function handleSend() {
    if (!query.trim() || loading) return;
    const userPrompt = query.trim();
    setQuery("");
    setMessages((prev) => [...prev, { sender: "user", text: userPrompt }]);
    setLoading(true);

    try {
      const res = await fetch("/api/accountant/ap/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: userPrompt }),
      });

      if (res.ok) {
        const data = await res.json();
        setMessages((prev) => [
          ...prev,
          {
            sender: "ai",
            text: data.aiResult.answer,
            steps: data.aiResult.calculation_steps,
            records: data.aiResult.supporting_records,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { sender: "ai", text: "I encountered an error querying the AP database. Please try again." },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { sender: "ai", text: "Network error connecting to AI AP Assistant." },
      ]);
    } finally {
      setLoading(false);
    }
  }

  const suggestedQuestions = [
    "Which invoices are overdue?",
    "How much do we owe vendors?",
    "Are there duplicate invoices?",
    "Which invoices failed 3-way matching?",
    "How much cash is required for upcoming AP payments?",
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50">
      <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-slate-200">
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-blue-400 animate-pulse" />
            <div>
              <h3 className="font-bold text-sm">AI AP Assistant</h3>
              <p className="text-[10px] text-blue-300">Google Gemini Powered Financial Intelligence</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-white/20 rounded-lg text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message Trajectory */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex flex-col ${m.sender === "user" ? "items-end" : "items-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl p-3.5 text-xs shadow-xs ${
                  m.sender === "user"
                    ? "bg-blue-600 text-white rounded-br-none"
                    : "bg-white text-slate-900 border border-slate-200 rounded-bl-none"
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1 font-bold">
                  {m.sender === "ai" ? <Bot className="w-4 h-4 text-blue-600" /> : null}
                  <span>{m.sender === "user" ? "You" : "MOB HR AI"}</span>
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>

                {/* Calculation Steps */}
                {m.steps && m.steps.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-600 space-y-1">
                    <span className="font-bold text-slate-800 uppercase tracking-wider text-[9px] block">Calculation Method:</span>
                    {m.steps.map((st, i) => (
                      <div key={i} className="flex items-start gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{st}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Supporting Records */}
                {m.records && m.records.length > 0 && (
                  <div className="mt-3 pt-2 border-t border-slate-100 space-y-1">
                    <span className="font-bold text-slate-800 uppercase tracking-wider text-[9px] block">Supporting Records:</span>
                    {m.records.map((r, i) => (
                      <Link
                        key={i}
                        href={r.link || "/accountant/ap/invoices"}
                        onClick={onClose}
                        className="flex items-center justify-between p-1.5 bg-slate-100 hover:bg-blue-50 rounded-lg text-[10px] text-blue-700 font-medium transition-all"
                      >
                        <span className="truncate max-w-[180px]">{r.label}</span>
                        <span className="font-bold">LKR {Number(r.amount).toLocaleString()}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 bg-white p-3 rounded-2xl border border-slate-200 w-fit">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>Analyzing AP database & ledger records...</span>
            </div>
          )}
        </div>

        {/* Suggested Prompts */}
        <div className="p-3 bg-white border-t border-slate-200 space-y-1.5">
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Suggested Questions:</span>
          <div className="flex flex-wrap gap-1.5">
            {suggestedQuestions.map((sq, i) => (
              <button
                key={i}
                onClick={() => setQuery(sq)}
                className="text-[10px] bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 font-medium px-2.5 py-1 rounded-full border border-slate-200 transition-all text-left cursor-pointer"
              >
                {sq}
              </button>
            ))}
          </div>
        </div>

        {/* Input Bar */}
        <div className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            placeholder="Ask AI about AP, overdue, cash requirements..."
            className="flex-1 text-xs px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={handleSend}
            disabled={!query.trim() || loading}
            className="btn-press bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white p-2.5 rounded-xl transition-all cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
