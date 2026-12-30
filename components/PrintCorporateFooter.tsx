"use client";

import { useStore } from "@/lib/store";

interface PrintCorporateFooterProps {
  customCompanyName?: string;
  customAddress?: string;
  customPhone?: string;
  customEmail?: string;
}

export default function PrintCorporateFooter({
  customCompanyName,
  customAddress,
  customPhone,
  customEmail,
}: PrintCorporateFooterProps) {
  const { profile } = useStore();
  const company = profile?.company;
  const companyName = customCompanyName || company?.name || "MOB HR (PVT) LTD";
  const address = customAddress || "No. 456, Galle Road, Colombo 03, Sri Lanka";
  const phone = customPhone || "+94 11 123 4567 | +94 77 123 4567";
  const email = customEmail || "info@mobhr.com | www.mobhr.com";

  return (
    <div className="pt-5 mt-6 border-t-2 border-slate-900 font-sans text-[10px] text-slate-600 font-medium space-y-1.5 leading-tight">
      <div className="flex items-center justify-between font-extrabold text-slate-900 text-xs">
        <span className="uppercase tracking-tight">{companyName} · Official Enterprise Document</span>
        <span className="font-mono text-[10px] text-slate-500">CONFIDENTIAL</span>
      </div>
      
      <div className="grid grid-cols-3 gap-2 text-[9.5px] text-slate-600 pt-1 border-t border-slate-200">
        <div>
          <span className="font-bold text-slate-800 block">Registered Office:</span>
          <span>{address}</span>
        </div>
        <div className="text-center">
          <span className="font-bold text-slate-800 block">Contact Desk:</span>
          <span>{phone}</span>
        </div>
        <div className="text-right">
          <span className="font-bold text-slate-800 block">Corporate Portal:</span>
          <span>{email}</span>
        </div>
      </div>

      <p className="text-[8.5px] text-slate-400 italic text-center pt-1 border-t border-slate-100">
        CONFIDENTIAL &amp; PROPRIETARY — This document is electronically generated under the enterprise governance guidelines of {companyName}. Unauthorized distribution is strictly prohibited.
      </p>
    </div>
  );
}
