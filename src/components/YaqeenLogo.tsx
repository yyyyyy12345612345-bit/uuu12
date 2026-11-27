"use client";

import React from "react";

interface YaqeenLogoProps {
  size?: "sm" | "md" | "lg" | "xl";
  variant?: "full" | "compact" | "emblem" | "text-only";
  className?: string;
  showTagline?: boolean;
}

export function YaqeenLogo({
  size = "md",
  variant = "full",
  className = "",
  showTagline = true,
}: YaqeenLogoProps) {
  const config = {
    sm: {
      img: "w-8 h-8 rounded-lg",
      titleSize: "text-base md:text-lg",
      latinSize: "text-[6.5px]",
      taglineSize: "text-[7px]",
      lineWidth: "w-28",
    },
    md: {
      img: "w-10 h-10 rounded-xl",
      titleSize: "text-lg md:text-xl",
      latinSize: "text-[7.5px]",
      taglineSize: "text-[8px]",
      lineWidth: "w-36",
    },
    lg: {
      img: "w-12 h-12 rounded-2xl",
      titleSize: "text-2xl md:text-3xl",
      latinSize: "text-[9px]",
      taglineSize: "text-[9.5px]",
      lineWidth: "w-48",
    },
    xl: {
      img: "w-16 h-16 rounded-2xl",
      titleSize: "text-3xl md:text-4xl",
      latinSize: "text-[10px]",
      taglineSize: "text-[11px]",
      lineWidth: "w-56",
    },
  }[size];

  if (variant === "emblem") {
    return (
      <div
        className={`inline-flex items-center justify-center overflow-hidden border border-accent/45 shadow-sm shrink-0 bg-[#2B2421] ${config.img} ${className}`}
      >
        <img
          src="/logo/yaqeen-official.png"
          alt="شعار يقين القرآن"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 select-none font-arabic ${className}`}>
      {/* Official Yaqeen AlQuran Emblem */}
      {variant !== "text-only" && (
        <div
          className={`overflow-hidden border border-accent/45 shadow-xs shrink-0 bg-[#2B2421] ring-1 ring-primary/15 ${config.img}`}
        >
          <img
            src="/logo/yaqeen-official.png"
            alt="يقين القرآن"
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {/* Refined Spiritual Wordmark */}
      <div className="inline-flex flex-col items-start justify-center">
        <div className="flex items-baseline leading-tight group">
          <span className={`font-black font-arabic ${config.titleSize} text-foreground tracking-tight flex items-baseline gap-1`}>
            <span>يَقِـيـنُ</span>
            <span className="text-primary font-extrabold">القُـرْآن</span>
          </span>
        </div>

        {showTagline && variant !== "compact" && (
          <div className="flex flex-col gap-0.5 mt-0.5">
            <div className={`flex items-center gap-1 ${config.lineWidth}`}>
              <span className="w-1 h-1 rounded-full bg-accent shrink-0" />
              <span className="h-[1px] flex-1 bg-gradient-to-r from-accent/70 via-primary/60 to-accent/70" />
              <span className="w-1 h-1 rounded-full bg-accent shrink-0" />
            </div>

            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className={`text-muted-foreground font-black uppercase tracking-[0.22em] font-sans ${config.latinSize}`}>
                YAQEEN ALQURAN
              </span>
              <span className={`text-accent font-bold font-arabic ${config.taglineSize}`}>
                نُورٌ وَهُدَى
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default YaqeenLogo;
