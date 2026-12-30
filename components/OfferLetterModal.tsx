"use client";

import { useState } from "react";
import { X, Printer, CheckCircle2, ShieldCheck, FileText, Award, Edit3, Eye, Upload, PenTool } from "lucide-react";
import MobHrLogo from "@/components/MobHrLogo";
import { useStore } from "@/lib/store";
import { csrfHeaders } from "@/lib/csrf-client";
import { useToast } from "@/components/ui/Toast";
import PrintCorporateFooter from "@/components/PrintCorporateFooter";

interface OfferLetterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAcknowledged?: () => void;
  isFirstLoginModal?: boolean;
  employeeData?: {
    id: string;
    name: string;
    email: string;
    title: string;
    department: string;
    baseSalary?: number | null;
    dateOfJoining?: string | null;
    offerLetterNumber?: string | null;
    offerLetterAcknowledged?: boolean;
  };
}

export default function OfferLetterModal({
  isOpen,
  onClose,
  onAcknowledged,
  isFirstLoginModal = false,
  employeeData,
}: OfferLetterModalProps) {
  const { profile } = useStore();
  const { toast } = useToast();
  const company = profile?.company;

  const [loading, setLoading] = useState(false);
  const [acknowledged, setAcknowledged] = useState(
    employeeData?.offerLetterAcknowledged || false
  );
  const [isEditing, setIsEditing] = useState(false);

  // Editable Letter State Fields
  const [companyName, setCompanyName] = useState(company?.name || "MOB HR (PVT) LTD");
  const [companyLogoUrl, setCompanyLogoUrl] = useState(company?.logoUrl || "");
  const [companyAddress, setCompanyAddress] = useState("No. 456, Galle Road, Colombo 03, Sri Lanka");
  const [companyPhone, setCompanyPhone] = useState("+94 11 123 4567 | +94 77 123 4567");
  const [companyEmail, setCompanyEmail] = useState("info@mobhr.com | www.mobhr.com");

  const [empName, setEmpName] = useState(employeeData?.name || profile.name || "Employee Name");
  const [empTitle, setEmpTitle] = useState(employeeData?.title || profile.title || "Software Developer");
  const [empDept, setEmpDept] = useState(employeeData?.department || profile.department || "Engineering Department");
  const [empEmail, setEmpEmail] = useState(employeeData?.email || profile.email || "employee@mobhr.com");
  const [salary, setSalary] = useState(employeeData?.baseSalary || profile.baseSalary || 0);
  const [joiningDate, setJoiningDate] = useState(employeeData?.dateOfJoining || new Date().toLocaleDateString("en-GB"));
  const [offerRef, setOfferRef] = useState(employeeData?.offerLetterNumber || `HR/OFF/2026/${Math.floor(100 + Math.random() * 900)}`);
  const [probationMonths, setProbationMonths] = useState(6);

  // Director / Signatory State
  const [directorName, setDirectorName] = useState("Mohammed Munshif");
  const [directorTitle, setDirectorTitle] = useState("Managing Director & Chief Executive Officer");
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);

  const canEdit =
    (profile?.role === "super_admin" ||
      profile?.role === "system_admin" ||
      profile?.role === "hr_director" ||
      profile?.role === "hr_admin") &&
    !isFirstLoginModal;

  if (!isOpen) return null;

  const handleAcceptOffer = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/onboarding/acknowledge-offer", {
        method: "POST",
        credentials: "include",
        headers: csrfHeaders(),
        body: JSON.stringify({ userId: employeeData?.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setAcknowledged(true);
        toast({
          variant: "success",
          title: "Offer Letter Accepted & Signed!",
          description: "Welcome aboard! Your employment appointment record has been verified.",
        });
        if (onAcknowledged) onAcknowledged();
        setTimeout(() => onClose(), 800);
      } else {
        toast({ variant: "error", title: data.error || "Could not record acknowledgment" });
      }
    } catch {
      toast({ variant: "error", title: "Network error" });
    } finally {
      setLoading(false);
    }
  };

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
      <div className="relative bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden print:m-0 print:border-0 print:shadow-none print:max-w-none print:max-h-none font-sans">
        
        {/* Sticky Top Control Bar (Hidden when printing) */}
        <div className="no-print sticky top-0 z-30 shrink-0 p-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 shadow-md">
          <div className="flex items-center gap-2.5 text-xs font-bold">
            <Award className="w-5 h-5 text-emerald-400" />
            <div>
              <span className="text-white font-extrabold text-sm block">Official Employment Offer &amp; Appointment Letter</span>
              <span className="text-slate-400 text-[11px] font-normal">{companyName}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {canEdit && (
              <button
                onClick={() => setIsEditing(!isEditing)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isEditing ? "bg-amber-400 text-slate-950 hover:bg-amber-300" : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                }`}
              >
                {isEditing ? <Eye className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                {isEditing ? "Preview Letter" : "Edit Details & Director"}
              </button>
            )}

            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black rounded-xl flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save A4 PDF
            </button>

            <button
              onClick={onClose}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold rounded-xl flex items-center gap-1.5 transition-all shadow-md cursor-pointer"
            >
              <X className="w-4 h-4" /> Exit
            </button>
          </div>
        </div>

        {/* EDITING CONTROLS PANEL */}
        {isEditing && (
          <div className="no-print p-6 bg-slate-50 border-b border-slate-200 text-xs space-y-4 font-sans shrink-0">
            <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-emerald-600" /> Edit Offer Letter &amp; Director Signatory Details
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
                <label className="font-bold text-slate-700 block mb-1">Director / Signatory Name</label>
                <input
                  type="text"
                  value={directorName}
                  onChange={(e) => setDirectorName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-black text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Director Title / Designation</label>
                <input
                  type="text"
                  value={directorTitle}
                  onChange={(e) => setDirectorTitle(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-900"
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
                <label className="font-bold text-slate-700 block mb-1">Position / Title</label>
                <input
                  type="text"
                  value={empTitle}
                  onChange={(e) => setEmpTitle(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Department</label>
                <input
                  type="text"
                  value={empDept}
                  onChange={(e) => setEmpDept(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Monthly Basic Remuneration (LKR)</label>
                <input
                  type="number"
                  value={salary}
                  onChange={(e) => setSalary(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Commencement Date</label>
                <input
                  type="text"
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Probation Period (Months)</label>
                <input
                  type="number"
                  value={probationMonths}
                  onChange={(e) => setProbationMonths(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Attach E-Signature / Seal</label>
                <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-700 cursor-pointer hover:bg-slate-100">
                  <Upload className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{signatureUrl ? "Change Signature Image" : "Upload Director Signature"}</span>
                  <input type="file" accept="image/*" onChange={handleSignatureUpload} className="hidden" />
                </label>
              </div>
            </div>
          </div>
        )}

        {/* First Login Welcome Banner */}
        {isFirstLoginModal && !acknowledged && (
          <div className="no-print p-4 bg-gradient-to-r from-emerald-600 via-teal-700 to-slate-900 text-white flex items-center justify-between gap-4 shrink-0 shadow-inner">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center font-bold text-emerald-100 shrink-0">
                🎉
              </div>
              <div>
                <p className="font-black text-sm text-white">Congratulations &amp; Welcome to the Organization!</p>
                <p className="text-xs text-emerald-100">Please review your official Employment Offer &amp; Appointment Letter below and accept to confirm onboarding.</p>
              </div>
            </div>
            <button
              onClick={handleAcceptOffer}
              disabled={loading}
              className="btn-press px-4 py-2 bg-white text-emerald-950 font-black text-xs rounded-xl shadow-md hover:bg-emerald-50 transition-all shrink-0 cursor-pointer disabled:opacity-50"
            >
              Accept &amp; Sign Offer Letter ✅
            </button>
          </div>
        )}

        {/* PRINTABLE A4 FORTUNE-500 ENTERPRISE OFFER LETTER BODY */}
        <div className="flex-1 overflow-y-auto p-8 sm:p-12 space-y-5 text-slate-800 text-xs sm:text-sm print:p-0 print:text-[11px] print:overflow-visible leading-relaxed">
          
          {/* Company Header Block */}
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
              <p className="text-[10px] text-slate-500 italic">Smart HR &amp; Enterprise Solutions</p>
            </div>

            <div className="text-right space-y-0.5 text-xs">
              <h2 className="text-sm sm:text-base font-black text-slate-900 uppercase tracking-tight text-emerald-800">
                EMPLOYMENT OFFER &amp; APPOINTMENT LETTER
              </h2>
              <div className="pt-1 space-y-0.5 font-mono text-[10px] sm:text-[11px]">
                <p><strong className="text-slate-900 font-sans">Date:</strong> {joiningDate}</p>
                <p><strong className="text-slate-900 font-sans">Ref No.:</strong> {offerRef}</p>
              </div>
            </div>
          </div>

          {/* Employee Addressee Block */}
          <div className="space-y-0.5 text-xs">
            <p className="font-extrabold text-slate-400 uppercase tracking-wider text-[10px]">CONFIDENTIAL &amp; PERSONAL</p>
            <p className="font-black text-slate-900 text-base">{empName}</p>
            <p className="text-slate-600 font-medium">{empEmail}</p>
            <p className="text-slate-500 text-[11px]">Sri Lanka</p>
          </div>

          {/* Subject Banner */}
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-700 text-white flex items-center justify-center font-bold shrink-0">
              <Award className="w-4.5 h-4.5 text-emerald-200" />
            </div>
            <div>
              <span className="font-extrabold text-emerald-950 uppercase text-xs">SUBJECT:</span>{" "}
              <span className="font-bold text-emerald-900 text-xs">Formal Letter of Employment Offer for the position of {empTitle}</span>
            </div>
          </div>

          {/* Letter Body Content */}
          <div className="space-y-3 leading-relaxed text-xs sm:text-sm text-slate-700">
            <p>Dear <strong className="text-slate-900">{empName}</strong>,</p>
            <p>
              On behalf of the Board of Directors of <strong className="text-slate-900">{companyName}</strong>, we are pleased to extend this official offer of employment for the position of <strong className="text-slate-900">{empTitle}</strong> within our <strong className="text-slate-900">{empDept}</strong>.
            </p>
            <p>
              We were exceptionally impressed by your professional background, technical acumen, and leadership capabilities during the selection process. We believe your talents will significantly contribute to our enterprise growth and culture of excellence.
            </p>
          </div>

          {/* Key Appointment Terms Table */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 font-mono text-xs">
            <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-1.5">
              <span className="font-sans font-bold text-slate-700">Designation / Role</span>
              <span className="col-span-2 font-bold text-slate-900">: {empTitle}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-1.5">
              <span className="font-sans font-bold text-slate-700">Department</span>
              <span className="col-span-2 font-bold text-slate-900">: {empDept}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-1.5">
              <span className="font-sans font-bold text-slate-700">Commencement Date</span>
              <span className="col-span-2 font-bold text-slate-900">: {joiningDate}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-1.5">
              <span className="font-sans font-bold text-slate-700">Basic Monthly Remuneration</span>
              <span className="col-span-2 font-bold text-emerald-700">: LKR {Number(salary).toLocaleString("en-US", { minimumFractionDigits: 2 })} / Month</span>
            </div>
            <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-1.5">
              <span className="font-sans font-bold text-slate-700">Probationary Evaluation</span>
              <span className="col-span-2 font-bold text-slate-900">: {probationMonths} Months (Subject to performance review)</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <span className="font-sans font-bold text-slate-700">Statutory Benefits</span>
              <span className="col-span-2 font-bold text-slate-900">: EPF Employer 12% + Employee 8% | ETF 3%</span>
            </div>
          </div>

          {/* Fortune 500 Enterprise Clauses */}
          <div className="space-y-2 leading-relaxed text-xs text-slate-700">
            <p>
              <strong>1. Professional Governance:</strong> You will report to the Executive Department Leadership of {empDept} and adhere strictly to company policy blueprints, organizational codes of conduct, and Sri Lankan employment regulations.
            </p>
            <p>
              <strong>2. Intellectual Property &amp; Confidentiality:</strong> All intellectual assets, software frameworks, algorithms, algorithms, and trade secrets created during your employment remain the exclusive property of {companyName}.
            </p>
            <p>
              <strong>3. Offer Acceptance:</strong> To confirm your acceptance, please sign and submit this offer document digitally through your secure employee portal.
            </p>
          </div>

          {/* Signatures & Acceptance Box */}
          <div className="pt-4 grid grid-cols-2 gap-6 text-xs">
            <div className="space-y-2">
              <p className="font-bold text-slate-900">Sincerely,</p>
              
              {/* Director Signature Display */}
              <div className="h-14 flex items-end border-b border-slate-300 pb-1">
                {signatureUrl ? (
                  <img src={signatureUrl} alt="Signature" className="h-12 max-w-[160px] object-contain" />
                ) : (
                  <div className="font-serif italic text-slate-800 text-sm font-bold flex items-center gap-2">
                    <PenTool className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{directorName}</span>
                  </div>
                )}
              </div>

              <div>
                <p className="font-black text-slate-900">{directorName}</p>
                <p className="text-slate-600 font-bold text-[11px]">{directorTitle}</p>
                <p className="text-slate-500 font-semibold text-[10px] uppercase">{companyName}</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2 text-[11px]">
              <p className="font-extrabold text-emerald-950 text-xs uppercase tracking-wider">Employee Offer Acceptance</p>
              <p className="text-[10px] text-slate-600">I accept the terms and conditions of employment outlined in this letter.</p>
              
              {acknowledged ? (
                <div className="p-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm">
                  <CheckCircle2 className="w-4 h-4" /> OFFER ACCEPTED &amp; SIGNED
                </div>
              ) : (
                <div className="no-print pt-2">
                  <button
                    onClick={handleAcceptOffer}
                    disabled={loading}
                    className="btn-press w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-200" /> Accept &amp; Sign Offer Letter
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Official Company Corporate Print Footer */}
          <PrintCorporateFooter
            customCompanyName={companyName}
            customAddress={companyAddress}
            customPhone={companyPhone}
            customEmail={companyEmail}
          />

          {/* Bottom Non-Print Control Bar */}
          <div className="no-print pt-6 flex items-center justify-between border-t border-slate-100 font-sans">
            <p className="text-xs text-slate-500 font-medium">Official Employment Onboarding Document Studio</p>
            <div className="flex items-center gap-2">
              {!acknowledged && (
                <button
                  onClick={handleAcceptOffer}
                  disabled={loading}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md"
                >
                  <CheckCircle2 className="w-4 h-4" /> Accept Offer
                </button>
              )}
              <button
                onClick={onClose}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <X className="w-4 h-4" /> Exit
              </button>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
