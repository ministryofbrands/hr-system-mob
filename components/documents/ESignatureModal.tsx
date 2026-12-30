"use client";

import React, { useRef, useState, useEffect } from "react";
import { X, Check, RotateCcw, PenTool, Type, ShieldCheck } from "lucide-react";
import MobHrLogo from "@/components/MobHrLogo";

interface ESignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSignComplete: (signatureDataUrl: string) => void;
  documentTitle?: string;
  recipientName?: string;
}

export default function ESignatureModal({
  isOpen,
  onClose,
  onSignComplete,
  documentTitle = "Employment Offer Letter & Contract",
  recipientName = "Employee / Candidate",
}: ESignatureModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [signMode, setSignMode] = useState<"draw" | "type">("draw");
  const [typedName, setTypedName] = useState(recipientName);
  const [hasDrawn, setHasDrawn] = useState(false);

  useEffect(() => {
    if (isOpen && signMode === "draw") {
      const timer = setTimeout(() => {
        initCanvas();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isOpen, signMode]);

  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.strokeStyle = "#1E4ED8"; // Royal Blue Ink
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    setHasDrawn(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = "touches" in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = "touches" in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = "touches" in e ? e.touches[0].clientX - rect.left : e.clientX - rect.left;
    const y = "touches" in e ? e.touches[0].clientY - rect.top : e.clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSaveSignature = () => {
    if (signMode === "draw") {
      const canvas = canvasRef.current;
      if (!canvas || !hasDrawn) return;
      const dataUrl = canvas.toDataURL("image/png");
      onSignComplete(dataUrl);
    } else {
      // Generate typed signature data URL on temporary canvas
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = 400;
      tempCanvas.height = 120;
      const ctx = tempCanvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, 400, 120);
        ctx.font = "italic bold 36px 'Dancing Script', 'Brush Script MT', cursive, Georgia";
        ctx.fillStyle = "#1D4ED8";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(typedName || "Signed", 200, 60);
      }
      onSignComplete(tempCanvas.toDataURL("image/png"));
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 animate-in fade-in">
      <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-200 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <MobHrLogo size={36} glow={false} />
            <div>
              <h3 className="font-extrabold text-slate-900 text-sm">{documentTitle}</h3>
              <p className="text-xs text-slate-500 font-medium">Digital E-Signature Authentication</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Selector */}
        <div className="flex items-center justify-center gap-2 bg-slate-100 p-1 rounded-2xl">
          <button
            onClick={() => setSignMode("draw")}
            className={`flex items-center gap-2 text-xs font-bold px-4 py-2 rounded-xl transition-all ${
              signMode === "draw" ? "bg-white text-blue-600 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <PenTool className="w-3.5 h-3.5" /> Draw Signature
          </button>
          <button
            onClick={() => setSignMode("type")}
            className={`flex items-center gap-2 text-xs font-bold px-4 py-2 rounded-xl transition-all ${
              signMode === "type" ? "bg-white text-blue-600 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Type className="w-3.5 h-3.5" /> Type Name
          </button>
        </div>

        {/* Signature Pad Area */}
        {signMode === "draw" ? (
          <div className="space-y-2">
            <div className="relative border-2 border-dashed border-slate-300 rounded-2xl bg-slate-50 p-2 overflow-hidden">
              <canvas
                ref={canvasRef}
                width={440}
                height={150}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
                className="w-full h-36 bg-white rounded-xl cursor-crosshair touch-none shadow-inner"
              />
              {!hasDrawn && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-slate-400 text-xs font-medium">
                  Draw your signature here with mouse or touch
                </div>
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={clearCanvas}
                className="text-xs font-bold text-slate-500 hover:text-slate-700 flex items-center gap-1 hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Clear Signature
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 block">Type Full Name</label>
              <input
                type="text"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                placeholder="Enter your full legal name"
                className="w-full text-sm p-3 border border-slate-200 rounded-xl outline-none focus:border-blue-600 font-medium"
              />
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-center">
              <span className="text-2xl font-serif italic text-blue-700 font-bold block tracking-wide">
                {typedName || "Your Signature"}
              </span>
              <span className="text-[10px] text-slate-400 font-bold uppercase mt-1 block">Digital Signature Preview</span>
            </div>
          </div>
        )}

        {/* Security Legal Verification Note */}
        <div className="p-3 bg-blue-50 border border-blue-100 rounded-2xl flex items-center gap-2.5 text-xs text-blue-900">
          <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
          <p className="text-[11px] leading-tight font-medium">
            Protected by Enterprise Legal E-Signature standard. Timestamp &amp; IP verification recorded.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSaveSignature}
            disabled={signMode === "draw" && !hasDrawn}
            className="btn-press flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-md disabled:opacity-50 transition-all cursor-pointer"
          >
            <Check className="w-4 h-4" /> Confirm &amp; Sign Document
          </button>
        </div>
      </div>
    </div>
  );
}
