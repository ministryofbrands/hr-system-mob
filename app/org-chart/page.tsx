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
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "WFH":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "On-Site":
        return "bg-slate-100 text-slate-700 border-slate-200";
      default:
        return "bg-amber-50 text-amber-700 border-amber-200";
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
          className={`relative z-10 w-64 bg-white rounded-xl p-4 shadow-xs border transition-colors duration-150 cursor-pointer ${
            matchesSearch ? "border-slate-300 hover:border-slate-400" : "border-slate-200 opacity-50"
          }`}
        >
          <div className="flex items-center gap-3">
            <img
              src={node.avatar}
              alt={node.name}
              className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <h4 className="font-semibold text-slate-900 text-xs truncate">{node.name}</h4>
              <p className="text-[11px] font-medium text-slate-500 truncate mt-0.5">{node.title}</p>
              <span
                className={`inline-block text-[10px] font-medium px-2 py-0.5 rounded-md border mt-1.5 ${getStatusBadge(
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
              className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-white border border-slate-300 shadow-xs flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-colors z-20 cursor-pointer"
            >
              {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {/* Vertical Connector Line */}
        {hasReports && !isCollapsed && (
          <>
            <div className="w-px h-8 bg-slate-300" />
            <div className="flex gap-8 relative">
              {/* Horizontal Connecting Line */}
              {node.reports!.length > 1 && (
                <div className="absolute top-0 left-32 right-32 h-px bg-slate-300" />
              )}
              {node.reports!.map((child) => (
                <div key={child.id} className="flex flex-col items-center">
                  <div className="w-px h-6 bg-slate-300" />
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
      <div className="space-y-5 w-full pb-10">
        {/* Clean Executive Header */}
        <div className="bg-gradient-to-r from-[#1e3a5f] to-[#274c77] rounded-xl p-5 text-white shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-blue-100">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">Organization Chart</h1>
              <p className="text-xs text-blue-100/80 mt-0.5">
                Reporting structure and department hierarchy
              </p>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-blue-200 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, title, dept..."
              className="w-full text-xs pl-9 pr-3 py-2 bg-white/15 border border-white/20 rounded-lg outline-none text-white placeholder:text-blue-100/60 focus:bg-white/20 transition-colors"
            />
          </div>
        </div>

        {/* Tree Container */}
        <div className="bg-white rounded-xl p-8 shadow-xs border border-slate-200 overflow-x-auto min-h-[460px] flex items-center justify-center">
          {renderTree(rootOrgData)}
        </div>
      </div>
    </AppShell>
  );
}
