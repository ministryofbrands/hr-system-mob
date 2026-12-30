"use client";

import { useState } from "react";
import { X, Printer, FileText, Edit3, Eye, Upload, CheckCircle2, ShieldCheck, PenTool } from "lucide-react";
import MobHrLogo from "@/components/MobHrLogo";
import PrintCorporateFooter from "@/components/PrintCorporateFooter";
import { useStore } from "@/lib/store";

interface RelievingLetterModalProps {
  isOpen: boolean;
  onClose: () => void;
  caseData: {
    id: string;
    employeeName: string;
    employeeId?: string;
    designation?: string;
    department?: string;
    reason?: string;
    lastWorkingDay?: string;
    exitCompletedAt?: string;
    relievingLetterNumber?: string;
    noticePeriodDays?: number;
  };
}

export default function RelievingLetterModal({ isOpen, onClose, caseData }: RelievingLetterModalProps) {
  const { profile } = useStore();
  const company = profile?.company;

  const [isEditing, setIsEditing] = useState(false);

  // Editable Letter Fields State
  const [companyName, setCompanyName] = useState(company?.name || "MOB HR (PVT) LTD");
  const [companyLogoUrl, setCompanyLogoUrl] = useState(company?.logoUrl || "");
  const [companyAddress, setCompanyAddress] = useState("No. 456, Galle Road, Colombo 03, Sri Lanka.");
  const [companyPhone, setCompanyPhone] = useState("+94 11 123 4567 / +94 77 123 4567");
  const [companyEmail, setCompanyEmail] = useState("info@mobhr.com | www.mobhr.com");

  const [letterDate, setLetterDate] = useState(
    caseData.exitCompletedAt
      ? new Date(caseData.exitCompletedAt).toLocaleDateString("en-GB")
      : new Date().toLocaleDateString("en-GB")
  );
  const [refNumber, setRefNumber] = useState(caseData.relievingLetterNumber || "HR/LET/2026/081");
  const [empId, setEmpId] = useState(caseData.employeeId || `EMP-${caseData.id.slice(0, 5).toUpperCase()}`);
  const [empName, setEmpName] = useState(caseData.employeeName || "Employee Name");
  const [designation, setDesignation] = useState(caseData.designation || "Software Developer");
  const [department, setDepartment] = useState(caseData.department || "IT Department");
  const [empAddress, setEmpAddress] = useState("No. 123, Temple Road, Colombo 05, Sri Lanka");

  const [lastWorkingDay, setLastWorkingDay] = useState(
    caseData.lastWorkingDay || letterDate
  );
  const [effectiveDate, setEffectiveDate] = useState(letterDate);
  const [reason, setReason] = useState(caseData.reason || "Resignation / Mutual Agreement");
  const [noticePeriod, setNoticePeriod] = useState(`${caseData.noticePeriodDays || 30} Days / As per Contract`);

  const [signatoryName, setSignatoryName] = useState("Mohammed Munshif");
  const [signatoryTitle, setSignatoryTitle] = useState("Managing Director & Chief Executive Officer");
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (evt) => setSignatureUrl(evt.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-slate-950/85 animate-in fade-in">
      <div className="relative bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden print:m-0 print:border-0 print:shadow-none print:max-w-none print:max-h-none">
        
        {/* Sticky Top Control Bar with Prominent Exit Button (Hidden when printing) */}
        <div className="no-print sticky top-0 z-30 shrink-0 p-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 shadow-md">
          <div className="flex items-center gap-2 text-xs font-bold">
            <FileText className="w-4.5 h-4.5 text-cyan-400" />
            <span>Official Relieving &amp; Termination Letter Studio</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsEditing(!isEditing)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                isEditing ? "bg-amber-400 text-slate-950 hover:bg-amber-300" : "bg-slate-800 text-slate-200 hover:bg-slate-700"
              }`}
            >
              {isEditing ? <Eye className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
              {isEditing ? "Preview Letter" : "Edit Letter Details"}
            </button>

            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black rounded-xl flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Export A4 PDF
            </button>

            <button
              onClick={onClose}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
            >
              <X className="w-4 h-4" /> Exit Letter
            </button>
          </div>
        </div>

        {/* EDITING CONTROLS PANEL */}
        {isEditing && (
          <div className="no-print p-6 bg-slate-50 border-b border-slate-200 text-xs space-y-4 font-sans">
            <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-cyan-600" /> Edit Employee &amp; Letter Details
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Company Legal Name</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Employee Full Name</label>
                <input
                  type="text"
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Employee ID</label>
                <input
                  type="text"
                  value={empId}
                  onChange={(e) => setEmpId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900 font-mono"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Designation</label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Department</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Letter Reference No.</label>
                <input
                  type="text"
                  value={refNumber}
                  onChange={(e) => setRefNumber(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900 font-mono"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Last Working Day</label>
                <input
                  type="text"
                  value={lastWorkingDay}
                  onChange={(e) => setLastWorkingDay(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Exit Reason</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Director / Signatory Name</label>
                <input
                  type="text"
                  value={signatoryName}
                  onChange={(e) => setSignatoryName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-black text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Director Title / Designation</label>
                <input
                  type="text"
                  value={signatoryTitle}
                  onChange={(e) => setSignatoryTitle(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Employee Address</label>
                <input
                  type="text"
                  value={empAddress}
                  onChange={(e) => setEmpAddress(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Attach E-Signature / Seal</label>
                <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-700 cursor-pointer hover:bg-slate-100">
                  <Upload className="w-3.5 h-3.5 text-cyan-600" />
                  <span>{signatureUrl ? "Change Signature Image" : "Upload Digital Signature"}</span>
                  <input type="file" accept="image/*" onChange={handleSignatureUpload} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* PERFECT A4 PRINTABLE DOCUMENT BODY */}
        <div className="flex-1 overflow-y-auto p-8 sm:p-12 space-y-5 text-slate-800 font-sans text-xs sm:text-sm print:p-0 print:text-[11px] print:overflow-visible leading-relaxed">
          
          {/* Header Block */}
          <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-3">
                {companyLogoUrl ? (
                  <img src={companyLogoUrl} alt={companyName} className="h-10 max-w-[180px] object-contain" />
                ) : company?.logoUrl ? (
                  <img src={company.logoUrl} alt={companyName} className="h-10 max-w-[180px] object-contain" />
                ) : (
                  <MobHrLogo className="h-9" />
                )}
                <div>
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight">
                    {companyName}
                  </h1>
                  <p className="text-[10px] text-slate-500 font-extrabold uppercase tracking-wider">Sri Lanka</p>
                </div>
              </div>
              <p className="text-[10px] text-slate-500 italic">Smart HR &amp; Accounting Solutions</p>
            </div>

            <div className="text-right space-y-0.5 text-xs">
              <h2 className="text-sm sm:text-base font-black text-slate-900 uppercase tracking-tight">
                TERMINATION / RELIEVING LETTER
              </h2>
              <div className="pt-1 space-y-0.5 font-mono text-[10px] sm:text-[11px]">
                <p><strong className="text-slate-900 font-sans">Date:</strong> {letterDate}</p>
                <p><strong className="text-slate-900 font-sans">Reference No.:</strong> {refNumber}</p>
                <p><strong className="text-slate-900 font-sans">Employee ID:</strong> {empId}</p>
              </div>
            </div>
          </div>

          {/* Recipient Addressee Block */}
          <div className="grid grid-cols-2 gap-4 text-xs font-mono">
            <div className="space-y-0.5 font-sans">
              <p className="font-extrabold text-slate-400 uppercase tracking-wider text-[10px]">TO</p>
              <p className="font-black text-slate-900 text-sm">{empName}</p>
              <p className="text-slate-600 font-medium">{designation} · {department}</p>
              <p className="text-slate-500 text-[11px]">{empAddress}</p>
            </div>

            <div className="text-right space-y-0.5 pt-4 text-[11px]">
              <p><strong className="text-slate-700 font-sans">Designation:</strong> {designation}</p>
              <p><strong className="text-slate-700 font-sans">Department:</strong> {department}</p>
              <p><strong className="text-slate-700 font-sans">Company:</strong> {companyName}</p>
            </div>
          </div>

          {/* Subject Banner */}
          <div className="p-3 rounded-2xl bg-slate-100 border border-slate-200 flex items-center gap-3">
            <div className="w-7 h-7 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <span className="font-extrabold text-slate-900 uppercase text-xs">SUBJECT:</span>{" "}
              <span className="font-bold text-slate-800 text-xs">Formal Termination / Relieving from Employment</span>
            </div>
          </div>

          {/* Letter Body Content */}
          <div className="space-y-2.5 leading-relaxed text-xs sm:text-sm text-slate-700">
            <p>Dear <strong className="text-slate-900">{empName}</strong>,</p>
            <p>
              This letter serves as formal confirmation that your employment with <strong className="text-slate-900">{companyName}</strong> will be relieved / terminated from service, effective as of <strong className="text-slate-900">{effectiveDate}</strong>.
            </p>
            <p>
              During your tenure as <strong className="text-slate-900">{designation}</strong> in the <strong className="text-slate-900">{department}</strong>, you have performed your assigned duties as per company standards. We acknowledge your contributions to the organization.
            </p>
          </div>

          {/* Key Relieving Details Table */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 font-mono text-xs">
            <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-1.5">
              <span className="font-sans font-bold text-slate-700">Last Working Day</span>
              <span className="col-span-2 font-bold text-slate-900">: {lastWorkingDay}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-1.5">
              <span className="font-sans font-bold text-slate-700">Effective Date</span>
              <span className="col-span-2 font-bold text-slate-900">: {effectiveDate}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-1.5">
              <span className="font-sans font-bold text-slate-700">Reason for Exit</span>
              <span className="col-span-2 font-bold text-slate-900">: {reason}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-1.5">
              <span className="font-sans font-bold text-slate-700">Notice Period</span>
              <span className="col-span-2 font-bold text-slate-900">: {noticePeriod}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <span className="font-sans font-bold text-slate-700">System Access Status</span>
              <span className="col-span-2 font-bold text-rose-700">: Scheduled for 24-Hour Automatic Access Revocation</span>
            </div>
          </div>

          {/* Handover & Statutory Settlement Clauses */}
          <div className="space-y-2 leading-relaxed text-xs text-slate-700">
            <p>
              <strong>Handover &amp; Asset Clearance:</strong> You are required to complete full handover of company property (including laptops, security tokens, access badges, and confidential documents) to HR prior to your last working day.
            </p>
            <p>
              <strong>Final Dues &amp; Statutory Benefits:</strong> Your final settlement, including EPF (12% Employer / 8% Employee), ETF (3%), and accrued statutory gratuity, will be processed and disbursed in accordance with Sri Lankan labor regulations.
            </p>
            <p>We wish you every success in your future professional endeavors.</p>
          </div>

          {/* Signatures & Acknowledgement Box */}
          <div className="pt-4 grid grid-cols-2 gap-6 text-xs">
            <div className="space-y-2">
              <p className="font-bold text-slate-900">Sincerely,</p>
              
              {/* Signature Display */}
              <div className="h-14 flex items-end border-b border-slate-300 pb-1">
                {signatureUrl ? (
                  <img src={signatureUrl} alt="Signature" className="h-12 max-w-[160px] object-contain" />
                ) : (
                  <div className="font-serif italic text-slate-800 text-sm font-bold flex items-center gap-2">
                    <PenTool className="w-3.5 h-3.5 text-cyan-600" />
                    <span>{signatoryName}</span>
                  </div>
                )}
              </div>

              <div>
                <p className="font-black text-slate-900">{signatoryName}</p>
                <p className="text-slate-600 font-bold text-[11px]">{signatoryTitle}</p>
                <p className="text-slate-500 font-semibold text-[10px] uppercase">{companyName}</p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-[11px]">
              <p className="font-extrabold text-slate-900 text-xs uppercase tracking-wider">Employee Acknowledgement</p>
              <p className="text-[10px] text-slate-600">I confirm receipt of this termination/relieving letter.</p>
              <div className="space-y-2 pt-1">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-700">Signature:</span>
                  <span className="border-b border-slate-400 w-32 h-4 block"></span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-700">Date:</span>
                  <span className="border-b border-slate-400 w-32 h-4 block"></span>
                </div>
              </div>
            </div>
          </div>

          {/* Official Company Corporate Print Footer */}
          <PrintCorporateFooter
            customCompanyName={companyName}
            customAddress={companyAddress}
            customPhone={companyPhone}
            customEmail={companyEmail}
          />

          {/* Bottom Non-Print Exit Bar */}
          <div className="no-print pt-6 flex items-center justify-between border-t border-slate-100 font-sans">
            <p className="text-xs text-slate-500 font-medium">Official HR Relieving &amp; Termination Document Studio</p>
            <div className="flex items-center gap-2">
              <button
                onClick={handlePrint}
                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" /> Print / Save PDF
              </button>
              <button
                onClick={onClose}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <X className="w-4 h-4" /> Close &amp; Return
              </button>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
