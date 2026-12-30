"use client";

import React from "react";
import clsx from "clsx";

interface NexaLogoProps {
  className?: string;
  size?: number;
}

export default function NexaLogo({ className, size = 36 }: NexaLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={clsx("shrink-0 drop-shadow-md", className)}
    >
      <defs>
        {/* Outer squircle gradient */}
        <linearGradient id="bgGrad" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="50%" stopColor="#1E1B4B" />
          <stop offset="100%" stopColor="#0B0F19" />
        </linearGradient>

        {/* Left vertical stem gradient */}
        <linearGradient id="stemGrad1" x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>

        {/* Diagonal dynamic ribbon gradient */}
        <linearGradient id="diagGrad" x1="20" y1="20" x2="80" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="45%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#A855F7" />
        </linearGradient>

        {/* Right vertical stem gradient */}
        <linearGradient id="stemGrad2" x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A855F7" />
          <stop offset="50%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>

        {/* Glow filter */}
        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#38BDF8" floodOpacity="0.4" />
        </filter>
      </defs>

      {/* Rounded Squircle Container */}
      <rect width="100" height="100" rx="26" fill="url(#bgGrad)" />
      <rect
        width="98"
        height="98"
        x="1"
        y="1"
        rx="25"
        stroke="rgba(255,255,255,0.18)"
        strokeWidth="1.5"
        fill="none"
      />

      {/* Ambient Inner Orb Glow */}
      <circle cx="50" cy="50" r="30" fill="#3B82F6" opacity="0.15" filter="blur(8px)" />

      {/* Stylized Modern Letter N */}
      <g filter="url(#glow)">
        {/* Left Column Stem */}
        <rect x="23" y="24" width="12" height="52" rx="6" fill="url(#stemGrad1)" />

        {/* Diagonal Dynamic Nexus Ribbon */}
        <path
          d="M26 26 L74 74"
          stroke="url(#diagGrad)"
          strokeWidth="12"
          strokeLinecap="round"
        />

        {/* Right Column Stem */}
        <rect x="65" y="24" width="12" height="52" rx="6" fill="url(#stemGrad2)" />

        {/* Node pulse dots */}
        <circle cx="29" cy="28" r="4.5" fill="#E0F2FE" />
        <circle cx="71" cy="72" r="4.5" fill="#F3E8FF" />
        <circle cx="50" cy="50" r="3.5" fill="#FFFFFF" />
      </g>
    </svg>
  );
}
