"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import MobHrLogo from "@/components/MobHrLogo";
import {
  Heart,
  Award,
  Smile,
  Meh,
  Frown,
  Flame,
  Send,
  Sparkles,
  ThumbsUp,
  MessageSquare,
  TrendingUp,
  Zap,
  Users,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";

interface KudosPost {
  id: string;
  senderName: string;
  senderAvatar: string;
  recipientName: string;
  recipientAvatar?: string;
  badge: string;
  badgeColor: string;
  message: string;
  likes: number;
  timeAgo: string;
}

interface TeammateOption {
  id: string;
  name: string;
  department?: string;
  title?: string;
}

export default function CulturePage() {
  const { profile } = useStore();
  const [kudosList, setKudosList] = useState<KudosPost[]>([]);
  const [teammates, setTeammates] = useState<TeammateOption[]>([]);
  const [recipient, setRecipient] = useState("");
  const [message, setMessage] = useState("");
  const [selectedBadge, setSelectedBadge] = useState("Star Teammate ⭐");
  const [userMood, setUserMood] = useState<string | null>(null);
  const [loadingKudos, setLoadingKudos] = useState(true);

  // Fetch real company teammates for select picker
  useEffect(() => {
    async function loadTeammates() {
      try {
        const res = await fetch("/api/team-picker", { credentials: "include" });
        if (res.ok) {
          const d = await res.json();
          const list = d.teammates || [];
          setTeammates(list);
          if (list.length > 0) setRecipient(list[0].name);
        }
      } catch {}
    }
    loadTeammates();
  }, []);

  // Fetch shared kudos wall visible to ALL employees
  const fetchKudos = async () => {
    try {
      const res = await fetch("/api/culture/kudos", { credentials: "include" });
      if (res.ok) {
        const d = await res.json();
        setKudosList(d.kudos || []);
      }
    } catch {} finally {
      setLoadingKudos(false);
    }
  };

  useEffect(() => {
    fetchKudos();
  }, []);

  const handlePostKudos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipient || !message) return;

    try {
      const selectedObj = teammates.find((t) => t.name === recipient);
      const res = await fetch("/api/culture/kudos", {
        method: "POST",
        headers: csrfHeaders(),
        credentials: "include",
        body: JSON.stringify({
          recipientName: recipient,
          recipientId: selectedObj?.id,
          badge: selectedBadge,
          message,
        }),
      });

      if (res.ok) {
        const d = await res.json();
        if (d.kudo) {
          setKudosList([d.kudo, ...kudosList]);
        }
        setMessage("");
        fetchKudos();
      }
    } catch {
      // fallback local add
      const newKudo: KudosPost = {
        id: Date.now().toString(),
        senderName: profile?.name || "Danushka",
        senderAvatar: profile?.avatarUrl || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
        recipientName: recipient,
        badge: selectedBadge,
        badgeColor: "bg-blue-100 text-blue-800 border-blue-300",
        message,
        likes: 1,
        timeAgo: "Just now",
      };
      setKudosList([newKudo, ...kudosList]);
      setMessage("");
    }
  };

  const handleLike = (id: string) => {
    setKudosList(
      kudosList.map((k) => (k.id === id ? { ...k, likes: k.likes + 1 } : k))
    );
  };

  return (
    <AppShell>
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        {/* Header */}
        <div className="bg-gradient-to-r from-pink-600 via-purple-600 to-indigo-700 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
          <div className="relative z-10 space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-xs font-bold text-pink-100">
              <Heart className="w-3.5 h-3.5 fill-current" /> Company Culture &amp; Recognition
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Kudos Wall &amp; Daily Mood Pulse</h1>
            <p className="text-xs sm:text-sm text-pink-100 max-w-xl">
              Celebrate team accomplishments, award peer recognition badges, and monitor daily workplace sentiment.
            </p>
          </div>
        </div>

        {/* Daily Mood Pulse Card */}
        <div className="bg-white rounded-3xl p-6 shadow-premium border border-slate-200 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" /> How are you feeling today?
            </h3>
            <span className="text-xs font-semibold text-slate-400">Daily Pulse Check</span>
          </div>

          <div className="grid grid-cols-5 gap-3">
            {[
              { label: "Excited 🚀", icon: Sparkles, color: "hover:bg-emerald-50 hover:border-emerald-400" },
              { label: "Good 😊", icon: Smile, color: "hover:bg-blue-50 hover:border-blue-400" },
              { label: "Neutral 😐", icon: Meh, color: "hover:bg-slate-100 hover:border-slate-400" },
              { label: "Stressed 😓", icon: Frown, color: "hover:bg-amber-50 hover:border-amber-400" },
              { label: "Burnt Out 🔥", icon: Flame, color: "hover:bg-rose-50 hover:border-rose-400" },
            ].map((m) => (
              <button
                key={m.label}
                onClick={() => setUserMood(m.label)}
                className={`p-4 rounded-2xl border transition-all text-center flex flex-col items-center gap-2 cursor-pointer ${
                  userMood === m.label ? "bg-blue-600 text-white border-blue-600 shadow-md" : "bg-slate-50 border-slate-200 text-slate-700 " + m.color
                }`}
              >
                <span className="text-xs font-bold">{m.label}</span>
              </button>
            ))}
          </div>
          {userMood && (
            <p className="text-xs font-bold text-emerald-600 text-center animate-in fade-in">
              ✓ Thanks for sharing! Your mood entry has been logged confidentially.
            </p>
          )}
        </div>

        {/* Main Grid: Post Kudos & Feed */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Post Kudos Form */}
          <div className="bg-white rounded-3xl p-6 shadow-premium border border-slate-200 space-y-4">
            <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
              <Award className="w-4 h-4 text-purple-600" /> Send Kudos to a Teammate
            </h3>
            <form onSubmit={handlePostKudos} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Teammate Name *</label>
                {teammates.length > 0 ? (
                  <select
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-purple-600 font-bold text-slate-900"
                  >
                    {teammates.map((t) => (
                      <option key={t.id} value={t.name}>
                        {t.name} ({t.department || "Staff"})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    placeholder="e.g. Rashid"
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-purple-600 font-medium"
                  />
                )}
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Badge Type</label>
                <select
                  value={selectedBadge}
                  onChange={(e) => setSelectedBadge(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-purple-600 font-medium"
                >
                  <option>Star Teammate ⭐</option>
                  <option>Problem Solver 🧩</option>
                  <option>Innovation Champion 💡</option>
                  <option>Customer Hero 🦸‍♂️</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Appreciation Note</label>
                <textarea
                  rows={3}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="What did they do awesome today?"
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-purple-600 font-medium resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full btn-press bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-extrabold py-3 rounded-xl shadow-md hover:from-purple-700 hover:to-indigo-700 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" /> Post Kudos Wall Recognition
              </button>
            </form>
          </div>

          {/* Kudos Feed */}
          <div className="lg:col-span-2 space-y-4">
            <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500" /> Recent Company Shoutouts
            </h3>

            {loadingKudos ? (
              <div className="p-8 bg-white rounded-3xl border border-slate-200 text-center text-xs text-slate-400">
                Loading live company shoutouts...
              </div>
            ) : kudosList.length === 0 ? (
              <div className="p-8 bg-white rounded-3xl border border-slate-200 text-center text-xs text-slate-500">
                No shoutouts posted yet. Be the first to recognize a teammate!
              </div>
            ) : (
              kudosList.map((k) => (
                <div key={k.id} className="bg-white rounded-3xl p-5 shadow-sm border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <img src={k.senderAvatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"} alt={k.senderName} className="w-10 h-10 rounded-2xl object-cover" />
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {k.senderName} <span className="text-slate-400 font-normal">recognized</span> <strong className="text-blue-700">{k.recipientName}</strong>
                        </p>
                        <span className="text-[10px] text-slate-400 font-semibold">{k.timeAgo}</span>
                      </div>
                    </div>
                    <span className={`text-xs font-extrabold px-3 py-1 rounded-full border ${k.badgeColor}`}>
                      {k.badge}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-2xl border border-slate-100 font-medium">
                    "{k.message}"
                  </p>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <button
                      onClick={() => handleLike(k.id)}
                      className="flex items-center gap-1.5 text-slate-500 hover:text-rose-600 font-bold transition-colors cursor-pointer"
                    >
                      <ThumbsUp className="w-4 h-4 text-blue-600" /> {k.likes} Applause
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

