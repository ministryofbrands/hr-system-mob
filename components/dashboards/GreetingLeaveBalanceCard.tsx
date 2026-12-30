"use client";

import { useState } from "react";
import { Calendar, Clock, Plus, CheckCircle2, ShieldCheck, AlertCircle, CalendarDays } from "lucide-react";
import { useStore } from "@/lib/store";
import ApplyLeaveModal from "@/components/ApplyLeaveModal";
import { getSriLankanLeaveEntitlement } from "@/lib/srilanka-leave";
import clsx from "clsx";

export default function GreetingLeaveBalanceCard() {
  const { leaveBalances, leaveBalance, profile, leaveRequests } = useStore();
  const [modalOpen, setModalOpen] = useState(false);

  const rawEmploymentType = (profile as any)?.employmentType || (profile as any)?.employment_type || "permanent";
  const joiningDate = (profile as any)?.dateOfJoining || (profile as any)?.date_of_joining || (profile as any)?.start_date;
  const entitlement = getSriLankanLeaveEntitlement(rawEmploymentType, joiningDate);

  const myRequests = leaveRequests.filter((r) => r.userId === profile.id);
  const pendingRequests = myRequests.filter((r) => r.status === "Pending" || r.status === "Pending Director Approval");
  const latestApproved = myRequests.find((r) => r.status === "Approved");

  return (
    <>
      <div className="bg-white rounded-xl px-4 py-3 border border-slate-200 border-l-4 border-l-emerald-600 shadow-sm flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shrink-0">
              <CalendarDays className="w-4 h-4" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-900">Leave Balance</span>
              <span className="ml-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md tabular-nums">
                {leaveBalance}d available
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-800 border border-blue-200 font-medium tabular-nums">
              Annual: <strong>{entitlement.allowAnnualLeave ? `${leaveBalances.annual}d` : "0d"}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-teal-50 text-teal-800 border border-teal-200 font-medium tabular-nums">
              Casual: <strong>{leaveBalances.casual}d</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md bg-rose-50 text-rose-800 border border-rose-200 font-medium tabular-nums">
              Medical: <strong>{leaveBalances.medical}d</strong>
            </span>
            {pendingRequests.length > 0 && (
              <span className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                {pendingRequests.length} pending
              </span>
            )}
          </div>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Apply for Leave</span>
        </button>
      </div>

      <ApplyLeaveModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}
