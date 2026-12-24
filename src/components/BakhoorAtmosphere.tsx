"use client";

import React, { useId } from "react";
import { useTheme } from "@/components/ThemeProvider";

/**
 * Spiritual Bakhoor & Oud Sanctuary Ambient Layer
 * Subtle, GPU-composited rising incense wisps + warm oud-amber top glow.
 * Zero stars/sparkles. Respects prefers-reduced-motion & user toggle.
 */
export function BakhoorAtmosphere({ subtle = false }: { subtle?: boolean }) {
  const { bakhoorEnabled } = useTheme();
  const uid = useId().replace(/:/g, "");
  const gradRId = `bakhoorGradR-${uid}`;
  const blurRId = `bakhoorBlurR-${uid}`;
  const gradLId = `bakhoorGradL-${uid}`;
  const blurLId = `bakhoorBlurL-${uid}`;

  if (!bakhoorEnabled) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 pointer-events-none z-0 overflow-hidden select-none transition-opacity duration-700 ${
        subtle ? "opacity-45" : "opacity-100"
      }`}
    >
      {/* 1. Warm Oud-Amber Sanctuary Canopy Glow (Top-Center) */}
      <div className="sanctuary-canopy-glow absolute -top-32 left-1/2 -translate-x-1/2 w-[900px] max-w-[140vw] h-[420px] rounded-full blur-[110px]" />

      {/* 2. Soft Emerald Horizon Breath (Bottom Subtle Balance) */}
      <div className="sanctuary-emerald-breath absolute -bottom-40 left-1/2 -translate-x-1/2 w-[780px] max-w-[130vw] h-[300px] rounded-full blur-[120px]" />

      {/* 3. Right Flank Rising Bakhoor Vapor Wisp */}
      <svg
        viewBox="0 0 220 720"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="bakhoor-wisp bakhoor-wisp-right absolute right-0 bottom-0 h-[86vh] w-[140px] md:w-[210px] opacity-60 dark:opacity-55"
      >
        <defs>
          <linearGradient id={gradRId} x1="110" y1="720" x2="110" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0" />
            <stop offset="28%" stopColor="currentColor" stopOpacity="0.28" />
            <stop offset="68%" stopColor="currentColor" stopOpacity="0.14" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
          <filter id={blurRId} x="-40%" y="-10%" width="180%" height="120%">
            <feGaussianBlur stdDeviation="12" />
          </filter>
        </defs>
        <path
          d="M145 720 C 120 620, 180 540, 130 430 C 80 320, 170 230, 125 110 C 110 70, 128 35, 118 0"
          stroke={`url(#${gradRId})`}
          strokeWidth="26"
          strokeLinecap="round"
          filter={`url(#${blurRId})`}
        />
        <path
          d="M168 720 C 190 600, 115 510, 158 390 C 195 280, 115 190, 152 75"
          stroke={`url(#${gradRId})`}
          strokeWidth="12"
          strokeLinecap="round"
          filter={`url(#${blurRId})`}
        />
      </svg>

      {/* 4. Left Flank Rising Bakhoor Vapor Wisp */}
      <svg
        viewBox="0 0 220 720"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="bakhoor-wisp bakhoor-wisp-left absolute left-0 bottom-0 h-[84vh] w-[140px] md:w-[210px] opacity-55 dark:opacity-50"
      >
        <defs>
          <linearGradient id={gradLId} x1="110" y1="720" x2="110" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0" />
            <stop offset="26%" stopColor="currentColor" stopOpacity="0.26" />
            <stop offset="68%" stopColor="currentColor" stopOpacity="0.12" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
          <filter id={blurLId} x="-40%" y="-10%" width="180%" height="120%">
            <feGaussianBlur stdDeviation="13" />
          </filter>
        </defs>
        <path
          d="M75 720 C 105 610, 42 525, 92 415 C 142 305, 52 215, 96 95 C 110 55, 90 25, 102 0"
          stroke={`url(#${gradLId})`}
          strokeWidth="24"
          strokeLinecap="round"
          filter={`url(#${blurLId})`}
        />
        <path
          d="M50 720 C 32 590, 108 490, 62 375 C 25 270, 105 180, 68 70"
          stroke={`url(#${gradLId})`}
          strokeWidth="11"
          strokeLinecap="round"
          filter={`url(#${blurLId})`}
        />
      </svg>
    </div>
  );
}
