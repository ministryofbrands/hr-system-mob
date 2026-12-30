"use client";

import React from "react";
import clsx from "clsx";

interface MobHrLogoProps {
  className?: string;
  size?: number;
  glow?: boolean;
}

export default function MobHrLogo({ className, size = 48, glow = true }: MobHrLogoProps) {
  return (
    <div className={clsx("relative inline-flex items-center justify-center shrink-0", className)}>
      {glow && (
        <div
          className="absolute inset-0 rounded-2xl bg-blue-500/35 blur-xl animate-pulse pointer-events-none"
          style={{ width: size, height: size }}
        />
      )}
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 drop-shadow-2xl"
      >
        <defs>
          {/* Background Gradient (Squircle) */}
          <linearGradient id="mobMBg" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0D1B2A" />
            <stop offset="50%" stopColor="#1B263B" />
            <stop offset="100%" stopColor="#0B0F19" />
          </linearGradient>

          {/* Left Wing Gradient (Royal Blue to Cyan) */}
          <linearGradient id="mobMLeftWing" x1="15" y1="15" x2="50" y2="85" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>

          {/* Center Vertex Ribbon Gradient */}
          <linearGradient id="mobMCenter" x1="30" y1="20" x2="70" y2="80" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="50%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#1E4ED8" />
          </linearGradient>

          {/* Right Wing Gradient (Royal Blue to Deep Indigo) */}
          <linearGradient id="mobMRightWing" x1="50" y1="15" x2="85" y2="85" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#818CF8" />
            <stop offset="50%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>

          {/* Gloss Specular Highlight */}
          <linearGradient id="mobMGloss" x1="0" y1="0" x2="100" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.0" />
          </linearGradient>

          {/* Outer Border Stroke */}
          <linearGradient id="mobMBorder" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.8" />
            <stop offset="50%" stopColor="#2563EB" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#818CF8" stopOpacity="0.8" />
          </linearGradient>

          {/* 3D Drop Shadow Filter */}
          <filter id="mobMDropShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#1E3A8A" floodOpacity="0.6" />
          </filter>
        </defs>

        {/* Squircle Base Container */}
        <rect width="100" height="100" rx="26" fill="url(#mobMBg)" />
        <rect
          width="98"
          height="98"
          x="1"
          y="1"
          rx="25"
          stroke="url(#mobMBorder)"
          strokeWidth="1.8"
          fill="none"
        />

        {/* Top Gloss Reflection */}
        <path
          d="M 1 26 Q 1 1 26 1 L 74 1 Q 99 1 99 26 L 99 38 C 60 18 40 38 1 38 Z"
          fill="url(#mobMGloss)"
          opacity="0.2"
        />

        {/* Geometric 3D 'M' Mark */}
        <g filter="url(#mobMDropShadow)">
          {/* Left Vertical Pillar */}
          <path
            d="M 20 25 L 34 25 L 34 75 L 20 75 Z"
            fill="url(#mobMLeftWing)"
            rx="4"
          />

          {/* Left Inner Diagonal Stroke */}
          <path
            d="M 32 25 L 50 64 L 41 68 L 23 29 Z"
            fill="url(#mobMCenter)"
          />

          {/* Right Inner Diagonal Stroke */}
          <path
            d="M 68 25 L 50 64 L 59 68 L 77 29 Z"
            fill="url(#mobMCenter)"
          />

          {/* Right Vertical Pillar */}
          <path
            d="M 66 25 L 80 25 L 80 75 L 66 75 Z"
            fill="url(#mobMRightWing)"
            rx="4"
          />

          {/* 3D Facet Bevel Highlights */}
          <path
            d="M 20 25 L 34 25 L 50 60 L 44 60 Z"
            fill="#60A5FA"
            opacity="0.7"
          />

          <path
            d="M 80 25 L 66 25 L 50 60 L 56 60 Z"
            fill="#93C5FD"
            opacity="0.5"
          />

          {/* Top Node Highlights */}
          <circle cx="27" cy="25" r="3.5" fill="#E0F2FE" />
          <circle cx="73" cy="25" r="3.5" fill="#E0F2FE" />
          <circle cx="50" cy="62" r="3" fill="#FFFFFF" />
        </g>
      </svg>
    </div>
  );
}
