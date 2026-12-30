"use client";

import { useState, useEffect } from "react";
import AppShell from "@/components/AppShell";
import MobHrLogo from "@/components/MobHrLogo";
import {
  Users,
  Search,
  Building2,
  ChevronDown,
  ChevronRight,
  Mail,
  Phone,
  ShieldCheck,
  UserCheck,
  Laptop,
  MapPin,
  Calendar,
  Sparkles,
} from "lucide-react";

interface OrgNode {
  id: string;
  name: string;
  title: string;
  department: string;
  email: string;
  status: "Office" | "WFH" | "On-Site" | "On Leave";
  avatar: string;
  reports?: OrgNode[];
}

import { useStore } from "@/lib/store";

export default function OrgChartPage() {
  const { profile } = useStore();
  const company = profile?.company;

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedNode, setSelectedNode] = useState<OrgNode | null>(null);
  const [collapsedNodes, setCollapsedNodes] = useState<Record<string, boolean>>({});

  const rootOrgData: OrgNode = {
    id: profile?.id || "1",
    name: profile?.name || "Executive Leadership",
    title: profile?.title || "Executive Officer",
    department: profile?.department || "Management",
    email: profile?.email || "executive@company.com",
    status: "Office",
    avatar: profile?.avatarUrl || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    reports: [
      {
        id: "2",
        name: "Human Resources Lead",
        title: "HR Director",
        department: "Human Resources",
        email: "hr@company.com",
        status: "Office",
        avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80",
      },
      {
        id: "3",
        name: "Operations Manager",
        title: "Operations Director",
        department: "Operations",
        email: "operations@company.com",
        status: "Office",
        avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
      },
    ],
  };

  const toggleCollapse = (id: string) => {
    setCollapsedNodes((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const getStatusBadge = (status: OrgNode["status"]) => {
    switch (status) {
      case "Office":
        return "bg-emerald-100 text-emerald-800 border-emerald-300";
      case "WFH":
        return "bg-cyan-100 text-cyan-800 border-cyan-300";
      case "On-Site":
        return "bg-blue-100 text-blue-800 border-blue-300";
      default:
        return "bg-amber-100 text-amber-800 border-amber-300";
    }
  };

  const renderTree = (node: OrgNode, level: number = 0) => {
    const isCollapsed = collapsedNodes[node.id];
    const hasReports = node.reports && node.reports.length > 0;
    const matchesSearch =
      !searchQuery ||
      node.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      node.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      node.department.toLowerCase().includes(searchQuery.toLowerCase());

    return (
      <div key={node.id} className="flex flex-col items-center relative">
        {/* Org Node Card */}
        <div
          onClick={() => setSelectedNode(node)}
          className={`relative z-10 w-64 bg-white rounded-3xl p-4 shadow-xl border-2 transition-all duration-300 cursor-pointer transform hover:-translate-y-1 ${
            matchesSearch ? "border-blue-500/80 ring-4 ring-blue-500/10" : "border-slate-200 opacity-60"
          }`}
        >
          <div className="flex items-center gap-3">
            <img
              src={node.avatar}
              alt={node.name}
              className="w-12 h-12 rounded-2xl object-cover ring-2 ring-blue-500/30 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <h4 className="font-extrabold text-slate-900 text-xs truncate">{node.name}</h4>
              <p className="text-[10px] font-semibold text-blue-600 truncate mt-0.5">{node.title}</p>
              <span
                className={`inline-block text-[9px] font-extrabold px-2 py-0.5 rounded-full border mt-1.5 ${getStatusBadge(
                  node.status
                )}`}
              >
                {node.status}
              </span>
            </div>
          </div>

          {/* Collapse/Expand Button */}
          {hasReports && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleCollapse(node.id);
              }}
              className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-white border border-slate-300 shadow-md flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-colors z-20"
            >
              {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {/* Vertical Connector Line */}
        {hasReports && !isCollapsed && (
          <>
            <div className="w-0.5 h-8 bg-blue-400" />
            <div className="flex gap-8 relative">
              {/* Horizontal Connecting Line */}
              {node.reports!.length > 1 && (
                <div className="absolute top-0 left-32 right-32 h-0.5 bg-blue-400" />
              )}
              {node.reports!.map((child) => (
                <div key={child.id} className="flex flex-col items-center">
                  <div className="w-0.5 h-6 bg-blue-400" />
                  {renderTree(child, level + 1)}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <AppShell>
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        {/* Banner Header */}
        <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-bold text-cyan-300">
                <Building2 className="w-3.5 h-3.5" /> Enterprise Governance &amp; Hierarchy
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Interactive Organization Chart</h1>
              <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
                Real-time visual reporting structure, team status tracking, and executive organizational breakdown.
              </p>
            </div>

            {/* Search Bar */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, title, dept..."
                className="w-full text-xs pl-10 pr-4 py-2.5 bg-white/10 border border-white/20 rounded-2xl outline-none text-white placeholder:text-slate-400 focus:bg-white/20 transition-all"
              />
            </div>
          </div>
        </div>

        {/* Tree Container */}
        <div className="bg-slate-900/40 rounded-3xl p-8 shadow-inner border border-slate-800/80 overflow-x-auto min-h-[500px] flex items-center justify-center">
          {renderTree(rootOrgData)}
        </div>
      </div>
    </AppShell>
  );
}
