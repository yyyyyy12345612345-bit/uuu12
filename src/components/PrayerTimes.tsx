"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  MapPin, Bell, BellOff,
  RefreshCw, X, Music, Wifi, WifiOff, Loader2, Navigation,
  ChevronDown, Sun, Moon, Sunrise, Sunset,
  Search, Check, CalendarDays, Compass, Clock
} from "lucide-react";
import { useEditor } from "@/store/useEditor";
import { usePrayerNotifications } from "@/hooks/usePrayerNotifications";
import { useTheme } from "@/components/ThemeProvider";
import { PrayerSettingsSheet, MUEZZINS } from "@/components/PrayerSettingsSheet";
import { PrayerYearCalendarView } from "@/components/PrayerYearCalendarView";
import { QiblaCompass } from "@/components/QiblaCompass";
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import {
  type PrayerTimesData,
  type PrayerSettingsMap,
  type PrayerNotifSetting,
  type NextPrayerInfo,
  PRAYER_NAMES_AR,
} from "@/lib/prayerNotifications";
import {
  type PrayerYearCalendar,
  type PrayerLocationMeta,
  fetchFullCalendar,
  loadYearCalendar,
  loadLocationMeta,
  getTodayTimes,
  getNextPrayerFromCalendar,
  formatTimeDisplay,
} from "@/lib/prayerCalendar";

/* ─── Prayer Icons ─── */
const PRAYER_ICONS: Record<string, React.ReactNode> = {
  Fajr: (
    <svg viewBox="0 0 48 48" className="w-full h-full" fill="none">
      <path d="M24 8 C15 8 8 15 8 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M16 12 C12 16 10 20 10 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
      <circle cx="38" cy="10" r="1.5" fill="currentColor" opacity="0.8" />
      <circle cx="42" cy="18" r="1" fill="currentColor" opacity="0.6" />
      <circle cx="34" cy="6" r="1" fill="currentColor" opacity="0.7" />
      <path d="M6 28 L42 28" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.35" />
      <path d="M4 32 L44 32" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.2" />
    </svg>
  ),
  Sunrise: (
    <svg viewBox="0 0 48 48" className="w-full h-full" fill="none">
      <circle cx="24" cy="20" r="7" fill="currentColor" opacity="0.9" />
      <path d="M24 6 L24 10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M10 20 L6 20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M14 10 L11 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M34 10 L37 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M4 32 L44 32" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.45" />
      <path d="M12 28 L36 28" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.3" />
      <path d="M20 38 L24 32 L28 38" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  Dhuhr: (
    <svg viewBox="0 0 48 48" className="w-full h-full" fill="none">
      <circle cx="24" cy="24" r="9" fill="currentColor" opacity="0.95" />
      <path d="M24 4 L24 10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M24 38 L24 44" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M4 24 L10 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M38 24 L44 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M9 9 L13 13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M35 35 L39 39" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M35 13 L39 9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M9 39 L13 35" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  ),
  Asr: (
    <svg viewBox="0 0 48 48" className="w-full h-full" fill="none">
      <circle cx="24" cy="22" r="7" fill="currentColor" opacity="0.88" />
      <path d="M24 6 L24 11" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M38 22 L43 22" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M34 12 L38 8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M4 38 L44 38" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity="0.6" />
      <path d="M4 42 L44 42" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.28" />
    </svg>
  ),
  Maghrib: (
    <svg viewBox="0 0 48 48" className="w-full h-full" fill="none">
      <path d="M8 28 A16 16 0 0 1 40 28" fill="currentColor" opacity="0.9" />
      <path d="M4 30 L44 30" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
      <path d="M4 34 L44 34" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.25" />
      <path d="M24 8 L24 14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
      <path d="M10 14 L14 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity="0.5" />
      <path d="M38 14 L34 18" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity="0.5" />
    </svg>
  ),
  Isha: (
    <svg viewBox="0 0 48 48" className="w-full h-full" fill="none">
      <path d="M24 10 C16 10 10 17 10 25 C10 33 16 39 24 39 C18 36 14 30 14 24 C14 17 19 11 26 10 C25.3 10 24.7 10 24 10Z" fill="currentColor" opacity="0.9" />
      <circle cx="36" cy="12" r="1.5" fill="currentColor" opacity="0.8" />
      <circle cx="40" cy="20" r="1" fill="currentColor" opacity="0.6" />
      <circle cx="34" cy="8" r="1" fill="currentColor" opacity="0.7" />
      <circle cx="38" cy="30" r="1" fill="currentColor" opacity="0.5" />
    </svg>
  ),
};

function computeQiblaFromCoords(lat: number, lng: number): { angle: number; distance: number } {
  const meccaLat = 21.422487;
  const meccaLng = 39.826206;
  const phi1 = (lat * Math.PI) / 180;
  const phi2 = (meccaLat * Math.PI) / 180;
  const dlng = ((meccaLng - lng) * Math.PI) / 180;
  const y = Math.sin(dlng) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dlng);
  let bearing = (Math.atan2(y, x) * 180) / Math.PI;
  bearing = (bearing + 360) % 360;

  const R = 6371;
  const dLat = ((meccaLat - lat) * Math.PI) / 180;
  const dLon = ((meccaLng - lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return { angle: bearing, distance: Math.round(R * c) };
}

/* ─── Countdown Component ─── */
function PrayerCountdown({ calendar, settings }: { calendar: PrayerYearCalendar; settings: PrayerSettingsMap }) {
  const [next, setNext] = useState<NextPrayerInfo | null>(null);

  useEffect(() => {
    const tick = () => setNext(getNextPrayerFromCalendar(calendar, settings));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [calendar, settings]);

  if (!next) return <Loader2 className="w-7 h-7 text-primary animate-spin" />;

  return (
    <div className="flex flex-col items-center gap-1.5 mt-3">
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/25 text-[10px] font-black tracking-[0.2em] text-primary">
        الصلاة القادمة
      </span>
      <h3 className="text-2xl md:text-3xl font-black font-arabic text-foreground mt-0.5">
        {next.nameAr}
      </h3>
      <div
        className="font-mono text-3xl md:text-4xl font-black tracking-widest text-primary tabular-nums"
        dir="ltr"
      >
        {next.inLabel}
      </div>
      <p className="text-xs font-bold text-muted-foreground">
        في تمام الساعة{" "}
        <span className="text-foreground font-black">
          {next.date.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })}
        </span>
      </p>
    </div>
  );
}

export interface DayAtmosphere {
  id: "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";
  name: string;
  tag: string;
  icon: string;
  isLightDefault: boolean;
  darkBg: string;
  lightBg: string;
  darkNebula: string;
  lightNebula: string;
  darkGlow: string;
  lightGlow: string;
  badgeDark: string;
  badgeLight: string;
}

export const DAY_ATMOSPHERES: Record<string, DayAtmosphere> = {
  fajr: {
    id: "fajr",
    name: "طور الفجر والسكينة",
    tag: "الفجر",
    icon: "fajr",
    isLightDefault: false,
    darkBg: "linear-gradient(to bottom, #060a14 0%, #0c1527 50%, #04070e 100%)",
    lightBg: "linear-gradient(to bottom, #eff6ff 0%, #dbeafe 50%, #bfdbfe 100%)",
    darkNebula: "rgba(33, 176, 124, 0.14)",
    lightNebula: "rgba(13, 92, 75, 0.08)",
    darkGlow: "rgba(212, 162, 83, 0.35)",
    lightGlow: "rgba(181, 130, 56, 0.25)",
    badgeDark: "bg-secondary text-foreground border-border",
    badgeLight: "bg-card text-foreground border-border shadow-sm",
  },
  sunrise: {
    id: "sunrise",
    name: "طور إشراقة الصباح",
    tag: "الصباح",
    icon: "sunrise",
    isLightDefault: true,
    darkBg: "linear-gradient(to bottom, #110d0a 0%, #1a1208 50%, #0a0705 100%)",
    lightBg: "linear-gradient(to bottom, #fff7ed 0%, #ffedd5 45%, #fef3c7 100%)",
    darkNebula: "rgba(212, 162, 83, 0.16)",
    lightNebula: "rgba(181, 130, 56, 0.11)",
    darkGlow: "rgba(212, 162, 83, 0.4)",
    lightGlow: "rgba(181, 130, 56, 0.3)",
    badgeDark: "bg-secondary text-foreground border-border",
    badgeLight: "bg-card text-foreground border-border shadow-sm",
  },
  dhuhr: {
    id: "dhuhr",
    name: "طور الظهيرة والضياء",
    tag: "الظهيرة",
    icon: "dhuhr",
    isLightDefault: true,
    darkBg: "linear-gradient(to bottom, #0c0b05 0%, #151307 50%, #070603 100%)",
    lightBg: "linear-gradient(to bottom, #ffffff 0%, #f1f5f9 50%, #e2e8f0 100%)",
    darkNebula: "rgba(212, 162, 83, 0.14)",
    lightNebula: "rgba(181, 130, 56, 0.09)",
    darkGlow: "rgba(212, 162, 83, 0.38)",
    lightGlow: "rgba(181, 130, 56, 0.28)",
    badgeDark: "bg-secondary text-foreground border-border",
    badgeLight: "bg-card text-foreground border-border shadow-sm",
  },
  asr: {
    id: "asr",
    name: "طور أصيل العصر",
    tag: "العصر",
    icon: "asr",
    isLightDefault: true,
    darkBg: "linear-gradient(to bottom, #0f0b06 0%, #171108 50%, #080603 100%)",
    lightBg: "linear-gradient(to bottom, #fefce8 0%, #fef08a 40%, #fed7aa 100%)",
    darkNebula: "rgba(212, 162, 83, 0.18)",
    lightNebula: "rgba(181, 130, 56, 0.12)",
    darkGlow: "rgba(212, 162, 83, 0.42)",
    lightGlow: "rgba(181, 130, 56, 0.32)",
    badgeDark: "bg-secondary text-foreground border-border",
    badgeLight: "bg-card text-foreground border-border shadow-sm",
  },
  maghrib: {
    id: "maghrib",
    name: "طور شفق الغروب",
    tag: "الغروب",
    icon: "maghrib",
    isLightDefault: false,
    darkBg: "linear-gradient(to bottom, #16080c 0%, #200d14 50%, #0b0306 100%)",
    lightBg: "linear-gradient(to bottom, #fff1f2 0%, #ffe4e6 50%, #fecdd3 100%)",
    darkNebula: "rgba(181, 130, 56, 0.18)",
    lightNebula: "rgba(181, 130, 56, 0.1)",
    darkGlow: "rgba(212, 162, 83, 0.4)",
    lightGlow: "rgba(181, 130, 56, 0.28)",
    badgeDark: "bg-secondary text-foreground border-border",
    badgeLight: "bg-card text-foreground border-border shadow-sm",
  },
  isha: {
    id: "isha",
    name: "طور سكون الليل",
    tag: "الليل",
    icon: "isha",
    isLightDefault: false,
    darkBg: "linear-gradient(to bottom, #05060a 0%, #090b14 50%, #020306 100%)",
    lightBg: "linear-gradient(to bottom, #f8fafc 0%, #e2e8f0 50%, #cbd5e1 100%)",
    darkNebula: "rgba(33, 176, 124, 0.14)",
    lightNebula: "rgba(13, 92, 75, 0.08)",
    darkGlow: "rgba(33, 176, 124, 0.32)",
    lightGlow: "rgba(13, 92, 75, 0.22)",
    badgeDark: "bg-secondary text-foreground border-border",
    badgeLight: "bg-card text-foreground border-border shadow-sm",
  },
};

export interface PresetCity {
  name: string;
  country: string;
  label: string;
  lat: number;
  lng: number;
  category: "egypt" | "saudi" | "arab" | "world";
}

export const PRESET_CITIES: PresetCity[] = [
  // ─── مصر (المحافظات والمدن الكبرى) ───
  { name: "القاهرة", country: "مصر", label: "القاهرة، مصر", lat: 30.0444, lng: 31.2357, category: "egypt" },
  { name: "الجيزة", country: "مصر", label: "الجيزة، مصر", lat: 30.0131, lng: 31.2089, category: "egypt" },
  { name: "الإسكندرية", country: "مصر", label: "الإسكندرية، مصر", lat: 31.2001, lng: 29.9187, category: "egypt" },
  { name: "بنها / القليوبية", country: "مصر", label: "بنها، القليوبية", lat: 30.4660, lng: 31.1834, category: "egypt" },
  { name: "المنصورة / الدقهلية", country: "مصر", label: "المنصورة، الدقهلية", lat: 31.0409, lng: 31.3785, category: "egypt" },
  { name: "طنطا / الغربية", country: "مصر", label: "طنطا، الغربية", lat: 30.7865, lng: 31.0004, category: "egypt" },
  { name: "الزقازيق / الشرقية", country: "مصر", label: "الزقازيق، الشرقية", lat: 30.5877, lng: 31.5020, category: "egypt" },
  { name: "شبين الكوم / المنوفية", country: "مصر", label: "شبين الكوم، المنوفية", lat: 30.5583, lng: 31.0094, category: "egypt" },
  { name: "دمنهور / البحيرة", country: "مصر", label: "دمنهور، البحيرة", lat: 31.0364, lng: 30.4689, category: "egypt" },
  { name: "دمياط", country: "مصر", label: "دمياط، مصر", lat: 31.4175, lng: 31.8144, category: "egypt" },
  { name: "بورسعيد", country: "مصر", label: "بورسعيد، مصر", lat: 31.2653, lng: 32.3019, category: "egypt" },
  { name: "الإسماعيلية", country: "مصر", label: "الإسماعيلية، مصر", lat: 30.5965, lng: 32.2715, category: "egypt" },
  { name: "السويس", country: "مصر", label: "السويس، مصر", lat: 29.9668, lng: 32.5498, category: "egypt" },
  { name: "الفيوم", country: "مصر", label: "الفيوم، مصر", lat: 29.3084, lng: 30.8428, category: "egypt" },
  { name: "بني سويف", country: "مصر", label: "بني سويف، مصر", lat: 29.0661, lng: 31.0994, category: "egypt" },
  { name: "المنيا", country: "مصر", label: "المنيا، مصر", lat: 28.0871, lng: 30.7618, category: "egypt" },
  { name: "أسيوط", country: "مصر", label: "أسيوط، مصر", lat: 27.1783, lng: 31.1859, category: "egypt" },
  { name: "سوهاج", country: "مصر", label: "سوهاج، مصر", lat: 26.5590, lng: 31.6957, category: "egypt" },
  { name: "قنا", country: "مصر", label: "قنا، مصر", lat: 26.1551, lng: 32.7160, category: "egypt" },
  { name: "الأقصر", country: "مصر", label: "الأقصر، مصر", lat: 25.6872, lng: 32.6396, category: "egypt" },
  { name: "أسوان", country: "مصر", label: "أسوان، مصر", lat: 24.0889, lng: 32.8998, category: "egypt" },
  { name: "الغردقة / البحر الأحمر", country: "مصر", label: "الغردقة، مصر", lat: 27.2579, lng: 33.8116, category: "egypt" },
  { name: "شرم الشيخ", country: "مصر", label: "شرم الشيخ، مصر", lat: 27.9158, lng: 34.3299, category: "egypt" },
  { name: "مرسى مطروح", country: "مصر", label: "مرسى مطروح، مصر", lat: 31.3543, lng: 27.2373, category: "egypt" },
  { name: "كفر الشيخ", country: "مصر", label: "كفر الشيخ، مصر", lat: 31.1107, lng: 30.9388, category: "egypt" },
  { name: "العريش / شمال سيناء", country: "مصر", label: "العريش، مصر", lat: 31.1325, lng: 33.8033, category: "egypt" },
  { name: "الخارجة / الوادي الجديد", country: "مصر", label: "الخارجة، مصر", lat: 25.4514, lng: 30.5464, category: "egypt" },
  { name: "العاشر من رمضان", country: "مصر", label: "العاشر من رمضان، مصر", lat: 30.2985, lng: 31.7412, category: "egypt" },
  { name: "6 أكتوبر", country: "مصر", label: "6 أكتوبر، مصر", lat: 29.9737, lng: 30.9592, category: "egypt" },
  { name: "حلوان", country: "مصر", label: "حلوان، مصر", lat: 29.8499, lng: 31.3342, category: "egypt" },

  // ─── السعودية ───
  { name: "مكة المكرمة", country: "السعودية", label: "مكة المكرمة، السعودية", lat: 21.3891, lng: 39.8579, category: "saudi" },
  { name: "المدينة المنورة", country: "السعودية", label: "المدينة المنورة، السعودية", lat: 24.5247, lng: 39.5692, category: "saudi" },
  { name: "الرياض", country: "السعودية", label: "الرياض، السعودية", lat: 24.7136, lng: 46.6753, category: "saudi" },
  { name: "جدة", country: "السعودية", label: "جدة، السعودية", lat: 21.5433, lng: 39.1728, category: "saudi" },
  { name: "الدمام", country: "السعودية", label: "الدمام، السعودية", lat: 26.4207, lng: 50.0888, category: "saudi" },
  { name: "الخبر", country: "السعودية", label: "الخبر، السعودية", lat: 26.2172, lng: 50.1971, category: "saudi" },
  { name: "تبوك", country: "السعودية", label: "تبوك، السعودية", lat: 28.3835, lng: 36.5662, category: "saudi" },
  { name: "أبها", country: "السعودية", label: "أبها، السعودية", lat: 18.2164, lng: 42.5053, category: "saudi" },
  { name: "الطائف", country: "السعودية", label: "الطائف، السعودية", lat: 21.2854, lng: 40.4222, category: "saudi" },
  { name: "بريدة", country: "السعودية", label: "بريدة، القصيم", lat: 26.3260, lng: 43.9750, category: "saudi" },

  // ─── العالم العربي ───
  { name: "القدس الشريف", country: "فلسطين", label: "القدس، فلسطين", lat: 31.7683, lng: 35.2137, category: "arab" },
  { name: "دبي", country: "الإمارات", label: "دبي، الإمارات", lat: 25.2048, lng: 55.2708, category: "arab" },
  { name: "أبوظبي", country: "الإمارات", label: "أبوظبي، الإمارات", lat: 24.4539, lng: 54.3773, category: "arab" },
  { name: "الشارقة", country: "الإمارات", label: "الشارقة، الإمارات", lat: 25.3463, lng: 55.4209, category: "arab" },
  { name: "الكويت", country: "الكويت", label: "الكويت العاصمة", lat: 29.3759, lng: 47.9774, category: "arab" },
  { name: "الدوحة", country: "قطر", label: "الدوحة، قطر", lat: 25.2854, lng: 51.5310, category: "arab" },
  { name: "المنامة", country: "البحرين", label: "المنامة، البحرين", lat: 26.2285, lng: 50.5860, category: "arab" },
  { name: "مسقط", country: "عمان", label: "مسقط، عمان", lat: 23.5880, lng: 58.3829, category: "arab" },
  { name: "عمان", country: "الأردن", label: "عمان، الأردن", lat: 31.9454, lng: 35.9284, category: "arab" },
  { name: "بيروت", country: "لبنان", label: "بيروت، لبنان", lat: 33.8938, lng: 35.5018, category: "arab" },
  { name: "دمشق", country: "سوريا", label: "دمشق، سوريا", lat: 33.5138, lng: 36.2765, category: "arab" },
  { name: "بغداد", country: "العراق", label: "بغداد، العراق", lat: 33.3152, lng: 44.3661, category: "arab" },
  { name: "أربيل", country: "العراق", label: "أربيل، العراق", lat: 36.1901, lng: 43.9930, category: "arab" },
  { name: "تونس", country: "تونس", label: "تونس العاصمة", lat: 36.8065, lng: 10.1815, category: "arab" },
  { name: "الجزائر", country: "الجزائر", label: "الجزائر العاصمة", lat: 36.7538, lng: 3.0588, category: "arab" },
  { name: "وهران", country: "الجزائر", label: "وهران، الجزائر", lat: 35.6987, lng: -0.6349, category: "arab" },
  { name: "الرباط", country: "المغرب", label: "الرباط، المغرب", lat: 34.0209, lng: -6.8416, category: "arab" },
  { name: "الدار البيضاء", country: "المغرب", label: "الدار البيضاء، المغرب", lat: 33.5731, lng: -7.5898, category: "arab" },
  { name: "مراكش", country: "المغرب", label: "مراكش، المغرب", lat: 31.6295, lng: -7.9811, category: "arab" },
  { name: "فاس", country: "المغرب", label: "فاس، المغرب", lat: 34.0181, lng: -5.0078, category: "arab" },
  { name: "طرابلس", country: "ليبيا", label: "طرابلس، ليبيا", lat: 32.8872, lng: 13.1913, category: "arab" },
  { name: "بنغازي", country: "ليبيا", label: "بنغازي، ليبيا", lat: 32.1167, lng: 20.0667, category: "arab" },
  { name: "الخرطوم", country: "السودان", label: "الخرطوم، السودان", lat: 15.5007, lng: 32.5599, category: "arab" },
  { name: "صنعاء", country: "اليمن", label: "صنعاء، اليمن", lat: 15.3694, lng: 44.1910, category: "arab" },
  { name: "عدن", country: "اليمن", label: "عدن، اليمن", lat: 12.7855, lng: 45.0187, category: "arab" },

  // ─── مدن عالمية ───
  { name: "إسطنبول", country: "تركيا", label: "إسطنبول، تركيا", lat: 41.0082, lng: 28.9784, category: "world" },
  { name: "لندن", country: "بريطانيا", label: "لندن، بريطانيا", lat: 51.5074, lng: -0.1278, category: "world" },
  { name: "باريس", country: "فرنسا", label: "باريس، فرنسا", lat: 48.8566, lng: 2.3522, category: "world" },
  { name: "برلين", country: "ألمانيا", label: "برلين، ألمانيا", lat: 52.5200, lng: 13.4050, category: "world" },
  { name: "نيويورك", country: "أمريكا", label: "نيويورك، أمريكا", lat: 40.7128, lng: -74.0060, category: "world" },
  { name: "تورونتو", country: "كندا", label: "تورونتو، كندا", lat: 43.6532, lng: -79.3832, category: "world" },
  { name: "سيدني", country: "أستراليا", label: "سيدني، أستراليا", lat: -33.8688, lng: 151.2093, category: "world" },
  { name: "كوالالمبور", country: "ماليزيا", label: "كوالالمبور، ماليزيا", lat: 3.1390, lng: 101.6869, category: "world" },
  { name: "جاكرتا", country: "إندونيسيا", label: "جاكرتا، إندونيسيا", lat: -6.2088, lng: 106.8456, category: "world" },
];

function getAutoDayMood(times: PrayerTimesData | null): string {
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  if (!times) {
    const hr = now.getHours();
    if (hr >= 4 && hr < 6) return "fajr";
    if (hr >= 6 && hr < 12) return "sunrise";
    if (hr >= 12 && hr < 15) return "dhuhr";
    if (hr >= 15 && hr < 18) return "asr";
    if (hr >= 18 && hr < 20) return "maghrib";
    return "isha";
  }

  const toMin = (t?: string) => {
    if (!t) return 0;
    const parts = t.split(":");
    return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
  };

  const fajrMin = toMin(times.Fajr);
  const sunriseMin = toMin(times.Sunrise);
  const dhuhrMin = toMin(times.Dhuhr);
  const asrMin = toMin(times.Asr);
  const maghribMin = toMin(times.Maghrib);
  const ishaMin = toMin(times.Isha);

  if (currentMinutes >= fajrMin && currentMinutes < sunriseMin) return "fajr";
  if (currentMinutes >= sunriseMin && currentMinutes < dhuhrMin) return "sunrise";
  if (currentMinutes >= dhuhrMin && currentMinutes < asrMin) return "dhuhr";
  if (currentMinutes >= asrMin && currentMinutes < maghribMin) return "asr";
  if (currentMinutes >= maghribMin && currentMinutes < ishaMin + 30) return "maghrib";
  return "isha";
}

function MoodIcon({ id, className }: { id: string; className?: string }) {
  switch (id) {
    case "fajr":
      return <Moon className={className} />;
    case "sunrise":
      return <Sunrise className={className} />;
    case "dhuhr":
      return <Sun className={className} />;
    case "asr":
      return <Sun className={className} />;
    case "maghrib":
      return <Sunset className={className} />;
    default:
      return <Moon className={className} />;
  }
}

/* ─── Main Component ─── */
export function PrayerTimes() {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [moodSetting, setMoodSetting] = useState<string>("auto");
  const [showMoodMenu, setShowMoodMenu] = useState(false);
  const [activeSection, setActiveSection] = useState<"prayers" | "calendar" | "qibla">("prayers");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("prayer_day_mood_setting");
      if (saved) setMoodSetting(saved);
    } catch {}
  }, []);

  const handleSetMood = (mode: string) => {
    setMoodSetting(mode);
    try {
      localStorage.setItem("prayer_day_mood_setting", mode);
    } catch {}
    setShowMoodMenu(false);
  };

  const [calendar, setCalendar] = useState<PrayerYearCalendar | null>(null);
  const [times, setTimes] = useState<PrayerTimesData | null>(null);
  const [clockLabel, setClockLabel] = useState("");
  const [clockParts, setClockParts] = useState({ hh: "00", mm: "00", ss: "00" });
  const [todayKey, setTodayKey] = useState(() => new Date().toDateString());
  const [loading, setLoading] = useState(true);
  const [syncMessage, setSyncMessage] = useState("");
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [showAthanSettings, setShowAthanSettings] = useState(false);

  const [customCity, setCustomCity] = useState("Cairo");
  const [customCountry, setCustomCountry] = useState("Egypt");
  const [locationSearch, setLocationSearch] = useState("");
  const [locationCategory, setLocationCategory] = useState<"egypt" | "saudi" | "arab" | "world">("egypt");
  const [isSearchingOnline, setIsSearchingOnline] = useState(false);
  const [onlineResults, setOnlineResults] = useState<PresetCity[]>([]);

  // Qibla state for integrated Qibla tab
  const [qiblaState, setQiblaState] = useState<{
    angle: number | null;
    distance: number | null;
    loading: boolean;
    error: string | null;
  }>({ angle: null, distance: null, loading: false, error: null });

  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  const searchOnlineLocation = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
    }
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setIsSearchingOnline(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(trimmed)}&limit=6&accept-language=ar`,
        { signal: controller.signal }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (searchAbortRef.current !== controller) return;
      if (Array.isArray(data) && data.length > 0) {
        const mapped: PresetCity[] = data.map((item: any) => ({
          name: item.name || item.display_name.split(",")[0],
          country: item.display_name.split(",").slice(-1)[0]?.trim() || "",
          label: item.display_name.split(",").slice(0, 2).join("، "),
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          category: "world",
        }));
        setOnlineResults(mapped);
      } else {
        setOnlineResults([]);
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") {
        console.warn("Online search error:", e);
      }
    } finally {
      if (searchAbortRef.current === controller) {
        setIsSearchingOnline(false);
      }
    }
  }, []);

  useEffect(() => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }
    if (locationSearch.trim().length > 2) {
      searchDebounceRef.current = setTimeout(() => {
        void searchOnlineLocation(locationSearch);
      }, 500);
    } else {
      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
        searchAbortRef.current = null;
      }
      setOnlineResults([]);
      setIsSearchingOnline(false);
    }
    return () => {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
        searchDebounceRef.current = null;
      }
    };
  }, [locationSearch, searchOnlineLocation]);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      if (searchAbortRef.current) searchAbortRef.current.abort();
    };
  }, []);

  const { state: editorState, updateState: updateEditor } = useEditor();
  const activeSettingsPrayer = editorState.activeSettingsPrayer;
  const setActiveSettingsPrayer = (val: string | null) => updateEditor({ activeSettingsPrayer: val });
  const [draftPrayerSetting, setDraftPrayerSetting] = useState<PrayerNotifSetting | null>(null);

  const applyCalendar = useCallback((cal: PrayerYearCalendar) => {
    setCalendar(cal);
    const today = getTodayTimes(cal);
    if (today) setTimes(today);
    if (typeof cal.meta.latitude === "number" && typeof cal.meta.longitude === "number") {
      const computed = computeQiblaFromCoords(cal.meta.latitude, cal.meta.longitude);
      setQiblaState((prev) => ({
        ...prev,
        angle: computed.angle,
        distance: computed.distance,
        error: null,
      }));
    }
  }, []);

  const syncCalendar = useCallback(
    async (meta: PrayerLocationMeta) => {
      setLoading(true);
      setSyncMessage("جاري تحميل تقويم السنة...");
      try {
        const cal = await fetchFullCalendar(meta, (msg) => setSyncMessage(msg));
        applyCalendar(cal);
        setSyncMessage(`تم حفظ ${Object.keys(cal.days).length} يوم محلياً`);
      } catch (e) {
        console.error(e);
        setSyncMessage("فشل التحميل — يُستخدم التقويم المحفوظ");
        const cached = loadYearCalendar();
        if (cached) applyCalendar(cached);
      } finally {
        setLoading(false);
      }
    },
    [applyCalendar]
  );

  const fetchTimesQuiet = useCallback(async () => {
    const cached = loadYearCalendar();
    if (cached) {
      applyCalendar(cached);
      return getTodayTimes(cached);
    }
    const meta = loadLocationMeta() || { city: "Cairo", country: "Egypt", label: "القاهرة، مصر" };
    await syncCalendar(meta);
    return getTodayTimes(loadYearCalendar()!);
  }, [applyCalendar, syncCalendar]);

  const { settings: prayerSettings, updateSettings: setPrayerSettings } =
    usePrayerNotifications(calendar, fetchTimesQuiet);

  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlayingTest, setIsPlayingTest] = useState(false);
  const [nextPrayerId, setNextPrayerId] = useState("Fajr");

  useEffect(() => {
    const cached = loadYearCalendar();
    const meta = loadLocationMeta();
    if (cached) {
      applyCalendar(cached);
      setLoading(false);
      if (!meta || Date.now() - cached.fetchedAt > 7 * 86400000) {
        void syncCalendar(cached.meta);
        if (!meta && !localStorage.getItem("locationDetectionAttempted")) {
          localStorage.setItem("locationDetectionAttempted", "true");
          setTimeout(() => detectLocation(), 1000);
        }
      }
    } else {
      if (!localStorage.getItem("locationDetectionAttempted")) {
        localStorage.setItem("locationDetectionAttempted", "true");
        void detectLocation();
      } else {
        void syncCalendar({ city: "Cairo", country: "Egypt", label: "القاهرة، مصر" });
      }
    }
  }, [applyCalendar, syncCalendar]);

  useEffect(() => {
    if (!calendar) return;
    const tick = () => {
      const n = getNextPrayerFromCalendar(calendar, prayerSettings);
      if (n?.id) setNextPrayerId(n.id);
    };
    tick();
    const id = setInterval(tick, 10000);
    return () => clearInterval(id);
  }, [calendar, prayerSettings]);

  useEffect(() => {
    const tick = () => {
      const n = new Date();
      const hh = n.getHours().toString().padStart(2, "0");
      const mm = n.getMinutes().toString().padStart(2, "0");
      const ss = n.getSeconds().toString().padStart(2, "0");
      setClockParts({ hh, mm, ss });
      setClockLabel(`${hh}:${mm}:${ss}`);
      const nextDayKey = n.toDateString();
      setTodayKey((prev) => (prev === nextDayKey ? prev : nextDayKey));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!calendar) return;
    const today = getTodayTimes(calendar);
    if (today) setTimes(today);
  }, [todayKey, calendar]);

  useEffect(() => {
    if (typeof window !== "undefined" && navigator?.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" as any })
        .then((perm) => {
          perm.onchange = () => {
            if (perm.state === "granted") {
              void detectLocation();
            }
          };
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!activeSettingsPrayer || !prayerSettings[activeSettingsPrayer]) {
      setDraftPrayerSetting(null);
      return;
    }
    setDraftPrayerSetting({ ...prayerSettings[activeSettingsPrayer] });
  }, [activeSettingsPrayer, prayerSettings]);

  const detectLocation = async (retryCount = 0) => {
    setLoading(true);
    setSyncMessage("جاري تحديد موقعك...");
    try {
      let latitude = 0,
        longitude = 0;

      if (Capacitor.isNativePlatform()) {
        try {
          const permStatus = await Geolocation.checkPermissions();
          let finalPerm = permStatus.location;

          if (finalPerm !== "granted") {
            setSyncMessage("طلب إذن الوصول للموقع...");
            const r = await Geolocation.requestPermissions();
            finalPerm = r.location;
          }

          if (finalPerm !== "granted") {
            throw new Error("يرجى السماح بالوصول للموقع من إعدادات التطبيق");
          }

          setSyncMessage("جاري الحصول على الإحداثيات...");
          const pos = await Geolocation.getCurrentPosition({
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 60000,
          });
          latitude = pos.coords.latitude;
          longitude = pos.coords.longitude;
        } catch (permError: any) {
          console.error("Location permission error:", permError);
          if (retryCount < 2) {
            setSyncMessage(`محاولة ${retryCount + 2} من 3...`);
            await new Promise((resolve) => setTimeout(resolve, 1500));
            return await detectLocation(retryCount + 1);
          }
          throw new Error("فشل في الحصول على صلاحية الموقع");
        }
      } else {
        try {
          if (!navigator.geolocation) {
            throw new Error("متصفحك لا يدعم تحديد الموقع");
          }

          setSyncMessage("جاري التحديد التلقائي عبر الـ GPS...");
          const pos = await new Promise<GeolocationPosition>((res, rej) => {
            navigator.geolocation.getCurrentPosition(res, rej, {
              enableHighAccuracy: true,
              timeout: 7000,
              maximumAge: 0,
            });
          }).catch(() => {
            return new Promise<GeolocationPosition>((res, rej) => {
              navigator.geolocation.getCurrentPosition(res, rej, {
                enableHighAccuracy: false,
                timeout: 5000,
                maximumAge: 60000,
              });
            });
          });
          latitude = pos.coords.latitude;
          longitude = pos.coords.longitude;
        } catch (geoError: any) {
          console.warn("Browser GPS unavailable or denied, using auto network fallback:", geoError?.message || geoError);
          try {
            setSyncMessage("تحديد تلقائي عبر الشبكة...");
            const ipRes = await fetch("https://ipwho.is/", { signal: AbortSignal.timeout(4000) });
            if (ipRes.ok) {
              const ipData = await ipRes.json();
              if (ipData.latitude && ipData.longitude) {
                latitude = ipData.latitude;
                longitude = ipData.longitude;
              }
            }
          } catch {}
          if (!latitude || !longitude) {
            latitude = 30.0444;
            longitude = 31.2357;
          }
          setSyncMessage("فعّل خيار الموقع في المتصفح للحصول على دقة الشارع تلقائياً");
        }
      }

      setSyncMessage("جاري البحث عن المدينة...");
      let label = "موقعي الحالي";
      try {
        const geoRes = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&accept-language=ar`
        );
        const geoData = await geoRes.json();
        if (geoData?.address) {
          const name =
            geoData.address.city ||
            geoData.address.town ||
            geoData.address.village ||
            geoData.address.state ||
            "موقعي";
          label = `${name}، ${geoData.address.country || ""}`;
        }
      } catch {
        label = latitude === 30.0444 ? "القاهرة، مصر" : `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
      }

      setSyncMessage("جاري تحميل أوقات الصلاة...");
      await syncCalendar({ latitude, longitude, label });
      setSyncMessage(`تم التحديث: ${label}`);
    } catch (err: any) {
      console.warn("Location detection fallback:", err);
      await syncCalendar({ latitude: 30.0444, longitude: 31.2357, label: "القاهرة، مصر" });
      setSyncMessage("تم ضبط الموقع الافتراضي: القاهرة، مصر");
    } finally {
      setLoading(false);
    }
  };

  const requestQiblaLocation = useCallback(async () => {
    setQiblaState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      let lat = 0;
      let lng = 0;
      if (Capacitor.isNativePlatform()) {
        const perm = await Geolocation.checkPermissions();
        if (perm.location !== "granted") {
          const req = await Geolocation.requestPermissions();
          if (req.location !== "granted") {
            throw new Error("صلاحية الموقع غير مفعّلة");
          }
        }
        const pos = await Geolocation.getCurrentPosition();
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      } else {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 8000 });
        });
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      }
      const computed = computeQiblaFromCoords(lat, lng);
      setQiblaState({ angle: computed.angle, distance: computed.distance, loading: false, error: null });
    } catch (err: any) {
      if (typeof calendar?.meta.latitude === "number" && typeof calendar?.meta.longitude === "number") {
        const computed = computeQiblaFromCoords(calendar.meta.latitude, calendar.meta.longitude);
        setQiblaState({ angle: computed.angle, distance: computed.distance, loading: false, error: null });
      } else {
        setQiblaState((prev) => ({
          ...prev,
          loading: false,
          error: err?.message || "فشل تحديد الموقع لحساب القبلة",
        }));
      }
    }
  }, [calendar]);

  const locationLabel = calendar?.meta.label || "القاهرة، مصر";
  const dayCount = calendar ? Object.keys(calendar.days).length : 0;
  const isOfflineReady = dayCount > 300;

  const autoMoodId = useMemo(() => getAutoDayMood(times), [times, clockParts.mm]);
  const effectiveMoodId =
    (moodSetting === "auto" ? autoMoodId : moodSetting) in DAY_ATMOSPHERES
      ? moodSetting === "auto"
        ? autoMoodId
        : moodSetting
      : autoMoodId;

  const currentAtmosphere = DAY_ATMOSPHERES[effectiveMoodId] || DAY_ATMOSPHERES.isha;
  const activeNebula = isDark ? currentAtmosphere.darkNebula : currentAtmosphere.lightNebula;

  const prayerCards = useMemo(() => {
    if (!times) return null;
    return Object.entries(PRAYER_NAMES_AR).map(([id, name]) => {
      const isNext = nextPrayerId === id;
      const time = times[id as keyof PrayerTimesData];
      const enabled = prayerSettings[id]?.enabled;

      return (
        <button
          type="button"
          key={id}
          onClick={() => setActiveSettingsPrayer(id)}
          className={`sanctuary-card relative flex flex-col items-center gap-3 p-5 rounded-3xl transition-all duration-300 overflow-hidden group w-full ${
            isNext
              ? "!border-primary ring-1 ring-accent/45 bg-primary/[0.08] dark:bg-primary/[0.14] scale-[1.02] z-10 shadow-lg"
              : "hover:-translate-y-1"
          }`}
        >
          {isNext && (
            <span className="absolute top-2.5 inset-x-2 text-[9px] font-black text-primary tracking-wider text-center">
              القادمة
            </span>
          )}

          {/* Icon */}
          <div
            className={`w-10 h-10 mt-2 transition-transform duration-300 group-hover:scale-110 ${
              isNext ? "text-primary" : "text-accent/85 group-hover:text-primary"
            }`}
          >
            {PRAYER_ICONS[id] || <div className="w-full h-full rounded-full bg-secondary" />}
          </div>

          {/* Name */}
          <span
            className={`text-sm font-black font-arabic ${
              isNext ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"
            }`}
          >
            {name}
          </span>

          {/* Time */}
          <span
            className={`text-2xl font-black font-mono tracking-tight tabular-nums ${
              isNext ? "text-primary" : "text-foreground"
            }`}
            dir="ltr"
          >
            {formatTimeDisplay(time)}
          </span>

          {/* Notification Bell Status */}
          <div
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
              enabled
                ? isNext
                  ? "bg-primary/15 border-primary/30 text-primary"
                  : "bg-secondary/75 border-border text-muted-foreground"
                : "bg-transparent border-transparent text-muted-foreground/45"
            }`}
          >
            {enabled ? <Bell className="w-3 h-3" /> : <BellOff className="w-3 h-3" />}
            <span>{enabled ? "مفعّل" : "صامت"}</span>
          </div>
        </button>
      );
    });
  }, [times, nextPrayerId, prayerSettings]);

  const arabicTodayLabel = useMemo(
    () =>
      new Date().toLocaleDateString("ar-EG", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    [todayKey]
  );

  return (
    <div className="relative flex flex-col h-full overflow-y-auto overflow-x-hidden no-scrollbar font-arabic bg-background text-foreground">
      {/* ─── Subtle Sanctuary Atmospheric Backdrop ─── */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="sanctuary-canopy-glow absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[360px] rounded-full opacity-90" />
        <div
          className="absolute top-1/2 left-0 w-[340px] h-[340px] rounded-full blur-[120px] transition-all duration-1000"
          style={{ background: `radial-gradient(ellipse, ${activeNebula} 0%, transparent 70%)` }}
        />
        <div className="sanctuary-emerald-breath absolute bottom-0 right-0 w-[360px] h-[300px] rounded-full opacity-70" />
      </div>

      <div className="relative z-10 flex flex-col gap-6 p-4 md:p-8 pt-6 pb-28 max-w-5xl mx-auto w-full">
        {/* ─── Top Bar: Location + Atmosphere Selector + Offline Cache Badge ─── */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setShowLocationPicker(true)}
            disabled={loading}
            className="sanctuary-pill flex items-center gap-2 px-4 py-2 text-xs font-bold hover:border-primary/45 transition-all disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
            ) : (
              <Navigation className="w-3.5 h-3.5 text-primary" />
            )}
            <span className="font-arabic text-sm font-black">{locationLabel}</span>
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
          </button>

          <div className="flex items-center gap-2">
            {/* Day Atmosphere Selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMoodMenu(!showMoodMenu)}
                className="sanctuary-pill flex items-center gap-2 px-3.5 py-2 text-xs font-black hover:border-accent/50 transition-all"
                title="تغيير طور أجواء الصلاة (تلقائي حسب الوقت أو يدوي)"
              >
                <MoodIcon id={currentAtmosphere.id} className="w-3.5 h-3.5 text-accent" />
                <span>{moodSetting === "auto" ? `تلقائي: ${currentAtmosphere.tag}` : currentAtmosphere.tag}</span>
                <ChevronDown className="w-3 h-3 text-muted-foreground" />
              </button>

              {showMoodMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowMoodMenu(false)} aria-hidden />
                  <div className="sanctuary-modal absolute top-11 left-0 z-50 w-64 p-2 rounded-2xl animate-in zoom-in-95 duration-150">
                    <div className="p-2 border-b border-border mb-1 text-right">
                      <p className="text-[10px] font-black text-accent uppercase tracking-widest">
                        أطوار أجواء اليوم
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSetMood("auto")}
                      className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold transition-all ${
                        moodSetting === "auto"
                          ? "bg-primary text-primary-foreground font-black shadow-sm"
                          : "hover:bg-secondary text-foreground"
                      }`}
                    >
                      <span className="text-[10px] opacity-75">حسب الوقت الحالي</span>
                      <div className="flex items-center gap-1.5">
                        <span>تلقائي ديناميكي</span>
                        <Clock className="w-3.5 h-3.5" />
                      </div>
                    </button>

                    <div className="sanctuary-gold-hairline my-1.5" />

                    {Object.values(DAY_ATMOSPHERES).map((atm) => (
                      <button
                        type="button"
                        key={atm.id}
                        onClick={() => handleSetMood(atm.id)}
                        className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold transition-all my-0.5 ${
                          moodSetting === atm.id
                            ? "bg-secondary text-foreground font-black border border-accent/35"
                            : "hover:bg-secondary/60 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <span className="text-[10px] opacity-70">{atm.isLightDefault ? "نهاري" : "ليلي"}</span>
                        <div className="flex items-center gap-2">
                          <span>{atm.name}</span>
                          <MoodIcon id={atm.id} className="w-3.5 h-3.5 text-accent" />
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Offline Cache Status */}
            <div className="sanctuary-pill flex items-center gap-1.5 px-3 py-2 text-xs">
              {isOfflineReady ? (
                <WifiOff className="w-3.5 h-3.5 text-primary" />
              ) : (
                <Wifi className="w-3.5 h-3.5 text-accent animate-pulse" />
              )}
              <span className="font-black text-foreground">{dayCount} يوم</span>
            </div>
          </div>
        </div>

        {/* ─── Top Section Switcher (Prayers / 365-Day Calendar / Qibla) ─── */}
        <div className="sanctuary-surface p-1.5 rounded-2xl flex items-center gap-1.5 max-w-xl mx-auto w-full">
          {[
            { id: "prayers" as const, label: "المواقيت", icon: Clock },
            { id: "calendar" as const, label: "التقويم السنوي", icon: CalendarDays },
            { id: "qibla" as const, label: "القبلة", icon: Compass },
          ].map((tab) => {
            const active = activeSection === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-black transition-all ${
                  active
                    ? "bg-primary text-primary-foreground shadow-md"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary/65"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ─── SECTION 1: PRAYER HALL ─── */}
        {activeSection === "prayers" && (
          <div className="flex flex-col gap-6 animate-in fade-in duration-300">
            {/* Architectural Next-Prayer Mihrab Hero Centerpiece */}
            <section className="sanctuary-panel relative overflow-hidden border border-accent/35 p-6 sm:p-10 flex flex-col items-center text-center">
              {/* Subtle Mihrab Architectural Arch Hairline */}
              <div className="pointer-events-none absolute inset-3 sm:inset-4 rounded-t-[8rem] rounded-b-[1.5rem] border border-accent/25" />
              <div className="pointer-events-none absolute inset-5 sm:inset-6 rounded-t-[7.2rem] rounded-b-[1.25rem] border border-dashed border-border/60" />
              <div className="sanctuary-canopy-glow pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-80 h-56 rounded-full" />

              {/* Date Pill */}
              <div className="relative z-10 sanctuary-pill px-4 py-1.5 text-xs font-bold text-muted-foreground mb-4">
                {arabicTodayLabel}
              </div>

              {/* Live Sanctuary Clock */}
              <div className="relative z-10 flex items-baseline gap-1.5 my-1" dir="ltr" aria-label={clockLabel}>
                <span className="text-5xl sm:text-6xl font-black font-mono tracking-tight text-foreground tabular-nums leading-none">
                  {clockParts.hh}
                </span>
                <span className="text-3xl sm:text-4xl font-black font-mono text-accent/70 animate-pulse leading-none">
                  :
                </span>
                <span className="text-5xl sm:text-6xl font-black font-mono tracking-tight text-foreground tabular-nums leading-none">
                  {clockParts.mm}
                </span>
                <span className="text-3xl sm:text-4xl font-black font-mono text-accent/70 animate-pulse leading-none">
                  :
                </span>
                <span className="text-2xl sm:text-3xl font-black font-mono text-primary tabular-nums leading-none">
                  {clockParts.ss}
                </span>
              </div>

              <div className="sanctuary-gold-hairline w-48 my-3 relative z-10" />

              {/* Live Next Prayer Countdown */}
              <div className="relative z-10">
                {calendar ? (
                  <PrayerCountdown calendar={calendar} settings={prayerSettings} />
                ) : (
                  <div className="flex items-center gap-2 text-primary text-xs font-bold mt-2">
                    <Loader2 className="w-4 h-4 animate-spin text-primary" />
                    <span>جاري تحميل مواقيت الصلاة...</span>
                  </div>
                )}
              </div>
            </section>

            {/* Quick Action Bar */}
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => calendar && syncCalendar(calendar.meta)}
                disabled={loading}
                className="sanctuary-surface flex items-center justify-center gap-2 py-3.5 rounded-2xl text-xs font-black text-foreground hover:border-primary/40 transition-all disabled:opacity-40"
              >
                <RefreshCw className={`w-4 h-4 text-primary ${loading ? "animate-spin" : ""}`} />
                <span>تحديث</span>
              </button>
              <button
                type="button"
                onClick={() => detectLocation()}
                disabled={loading}
                className="sanctuary-surface flex items-center justify-center gap-2 py-3.5 rounded-2xl text-xs font-black text-foreground hover:border-accent/45 transition-all disabled:opacity-40"
              >
                <MapPin className="w-4 h-4 text-accent" />
                <span>موقعي</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAthanSettings(true)}
                className="sanctuary-btn-primary flex items-center justify-center gap-2 py-3.5 rounded-2xl text-xs font-black transition-all"
              >
                <Music className="w-4 h-4" />
                <span>الأذان</span>
              </button>
            </div>

            {/* Sync Status Pill */}
            {syncMessage && (
              <div className="text-center">
                <span className="text-xs font-bold text-primary bg-primary/10 px-4 py-1.5 rounded-full border border-primary/25 inline-block">
                  {syncMessage}
                </span>
              </div>
            )}

            {/* Unified Prayer Cards Grid */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-base font-black text-foreground">مواقيت صلوات اليوم</h2>
                <span className="text-[11px] font-bold text-muted-foreground">اضغط على أي صلاة لضبط التنبيه</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3.5">
                {prayerCards ?? (
                  <div className="col-span-full flex justify-center py-10">
                    <Loader2 className="w-8 h-8 text-primary/50 animate-spin" />
                  </div>
                )}
              </div>
            </div>

            {/* Integrated 365-Day Calendar Preview / Full View */}
            {calendar && (
              <div className="pt-2">
                <div className="sanctuary-gold-hairline mb-5" />
                <PrayerYearCalendarView calendar={calendar} />
              </div>
            )}
          </div>
        )}

        {/* ─── SECTION 2: DEDICATED 365-DAY CALENDAR ─── */}
        {activeSection === "calendar" && (
          <div className="animate-in fade-in duration-300">
            {calendar ? (
              <PrayerYearCalendarView calendar={calendar} />
            ) : (
              <div className="sanctuary-panel p-12 flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="w-8 h-8 text-primary animate-spin" />
                <p className="text-sm font-bold text-muted-foreground">جاري تحميل تقويم السنة الكامل...</p>
              </div>
            )}
          </div>
        )}

        {/* ─── SECTION 3: INTEGRATED QIBLA COMPASS ─── */}
        {activeSection === "qibla" && (
          <div className="animate-in fade-in duration-300 flex flex-col items-center gap-4">
            <div className="text-center max-w-md mx-auto">
              <p className="text-[11px] font-black text-accent tracking-[0.2em] mb-1">بوصلة القبلة</p>
              <h2 className="text-2xl sm:text-3xl font-black text-foreground">اتجاه الكعبة المشرفة</h2>
              <p className="text-xs font-bold text-muted-foreground mt-1">
                محسوبة بدقة من إحداثيات موقعك الحالي ({locationLabel})
              </p>
            </div>
            <QiblaCompass
              qiblaAngle={qiblaState.angle}
              distance={qiblaState.distance}
              onRequestLocation={requestQiblaLocation}
              isLoading={qiblaState.loading}
              error={qiblaState.error}
            />
          </div>
        )}
      </div>

      {/* ─── Athan Settings Dialog ─── */}
      {showAthanSettings && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/55 dark:bg-black/75 backdrop-blur-sm">
          <div className="absolute inset-0" onClick={() => setShowAthanSettings(false)} />
          <div className="sanctuary-modal relative w-full max-w-sm p-6 max-h-[80vh] overflow-y-auto no-scrollbar z-10">
            <button
              type="button"
              onClick={() => setShowAthanSettings(false)}
              className="absolute top-6 left-6 w-9 h-9 rounded-full bg-secondary/80 hover:bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
            <p className="text-[10px] font-black text-accent tracking-[0.2em] text-right mb-1">صوت الأذان العام</p>
            <h3 className="text-xl font-black text-foreground mb-5 text-right font-arabic">اختر المؤذن</h3>
            <div className="space-y-2.5">
              {MUEZZINS.map((m) => {
                const isSelected = (prayerSettings.Fajr?.muezzinId || "haram") === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      const newSet: PrayerSettingsMap = { ...prayerSettings };
                      Object.keys(newSet).forEach((k) => {
                        newSet[k] = { ...newSet[k], muezzinId: m.id };
                      });
                      void setPrayerSettings(newSet);
                      setShowAthanSettings(false);
                    }}
                    className={`w-full p-4 rounded-2xl text-right font-black text-sm transition-all flex items-center justify-between border ${
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary shadow-md"
                        : "bg-secondary/50 border-border text-foreground hover:border-accent/45 hover:bg-secondary"
                    }`}
                  >
                    <span>{m.name}</span>
                    {isSelected ? <Check className="w-4 h-4 shrink-0" /> : <Music className="w-4 h-4 text-accent shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ─── Modern Location & Governorate Picker Dialog ─── */}
      {showLocationPicker && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-4 bg-black/55 dark:bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="absolute inset-0" onClick={() => setShowLocationPicker(false)} />
          <div className="sanctuary-modal relative w-full max-w-lg p-5 sm:p-7 max-h-[90vh] flex flex-col overflow-hidden z-10">
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setShowLocationPicker(false)}
              className="absolute top-6 left-6 w-9 h-9 rounded-full bg-secondary/80 hover:bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Header */}
            <div className="text-right mb-4">
              <div className="flex items-center justify-end gap-2 text-accent mb-1">
                <MapPin className="w-4 h-4" />
                <span className="text-[10px] font-black tracking-wider">تحديد مكانك لمواقيت دقيقة</span>
              </div>
              <h3 className="text-xl font-black text-foreground">اختر محافظتك أو مدينتك</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                تُحسب مواقيت الصلاة بدقة بناءً على إحداثيات مدينتك
              </p>
            </div>

            {/* GPS Retry Button */}
            <div className="mb-4">
              <button
                type="button"
                onClick={async () => {
                  setShowLocationPicker(false);
                  await detectLocation();
                }}
                className="w-full py-2.5 px-4 rounded-2xl bg-primary/10 hover:bg-primary/15 border border-primary/30 text-primary font-black text-xs flex items-center justify-center gap-2 transition"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>تحديد الموقع تلقائياً عبر GPS</span>
              </button>
            </div>

            {/* Search Input */}
            <div className="relative mb-3">
              <input
                type="text"
                value={locationSearch}
                onChange={(e) => setLocationSearch(e.target.value)}
                placeholder="ابحث عن أي محافظة، مدينة، أو دولة..."
                className="sanctuary-input w-full py-3 pr-10 pl-12 text-xs font-bold placeholder:text-muted-foreground"
              />
              <Search className="w-4 h-4 text-muted-foreground absolute right-3.5 top-1/2 -translate-y-1/2" />
              {locationSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setLocationSearch("");
                    setOnlineResults([]);
                  }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-black text-muted-foreground hover:text-foreground"
                >
                  مسح
                </button>
              )}
            </div>

            {/* Category Tabs */}
            {!locationSearch && (
              <div className="flex items-center gap-1.5 p-1 bg-secondary/70 rounded-2xl mb-3 border border-border overflow-x-auto no-scrollbar shrink-0">
                {[
                  { id: "egypt", label: "مصر" },
                  { id: "saudi", label: "السعودية" },
                  { id: "arab", label: "العالم العربي" },
                  { id: "world", label: "دول العالم" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLocationCategory(tab.id as any)}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-black transition whitespace-nowrap ${
                      locationCategory === tab.id
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            {/* Scrollable Cities Grid */}
            <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 pr-0.5 mb-3">
              {locationSearch && onlineResults.length > 0 && (
                <div className="mb-3">
                  <p className="text-[10px] font-black text-primary mb-1.5 text-right">نتائج البحث من الخريطة:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {onlineResults.map((city, idx) => (
                      <button
                        key={`online-${idx}`}
                        type="button"
                        onClick={async () => {
                          setShowLocationPicker(false);
                          await syncCalendar({ latitude: city.lat, longitude: city.lng, label: city.label });
                        }}
                        className="p-3 rounded-2xl bg-primary/10 hover:bg-primary/15 border border-primary/25 text-right transition flex items-center justify-between"
                      >
                        <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-black text-foreground truncate">{city.name}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{city.label}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PRESET_CITIES.filter((c) => {
                  if (locationSearch.trim()) {
                    const q = locationSearch.toLowerCase().trim();
                    return (
                      c.name.toLowerCase().includes(q) ||
                      c.label.toLowerCase().includes(q) ||
                      c.country.toLowerCase().includes(q)
                    );
                  }
                  return c.category === locationCategory;
                }).map((city, idx) => {
                  const isCurrent = calendar?.meta.label?.includes(city.name);
                  return (
                    <button
                      key={`city-${idx}`}
                      type="button"
                      onClick={async () => {
                        setShowLocationPicker(false);
                        await syncCalendar({ latitude: city.lat, longitude: city.lng, label: city.label });
                      }}
                      className={`p-3 rounded-2xl border text-right transition flex flex-col justify-center ${
                        isCurrent
                          ? "bg-primary text-primary-foreground border-primary font-black shadow-md"
                          : "bg-secondary/45 hover:bg-secondary border-border text-foreground hover:border-accent/45"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        {isCurrent && <Check className="w-3.5 h-3.5 text-primary-foreground shrink-0" />}
                        <span className="text-xs font-black leading-tight">{city.name}</span>
                      </div>
                      <span
                        className={`text-[10px] font-bold ${
                          isCurrent ? "text-primary-foreground/80" : "text-muted-foreground"
                        }`}
                      >
                        {city.country}
                      </span>
                    </button>
                  );
                })}
              </div>

              {locationSearch && onlineResults.length === 0 && (
                <div className="text-center py-4">
                  <p className="text-xs text-muted-foreground mb-2">لم نجد مدينة مطابقة في القائمة السريعة</p>
                  <button
                    type="button"
                    onClick={() => searchOnlineLocation(locationSearch)}
                    disabled={isSearchingOnline}
                    className="sanctuary-btn-primary px-4 py-2 rounded-xl text-xs font-black"
                  >
                    {isSearchingOnline ? "جاري البحث..." : `البحث في خريطة العالم عن "${locationSearch}"`}
                  </button>
                </div>
              )}
            </div>

            {/* Custom City Fallback */}
            <div className="pt-3 border-t border-border text-right">
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer font-bold hover:text-foreground text-[11px]">
                  + كتابة اسم مدينة مخصصة يدوياً (بالإنجليزي)
                </summary>
                <div className="mt-2.5 space-y-2">
                  <div className="flex gap-2">
                    <input
                      value={customCountry}
                      onChange={(e) => setCustomCountry(e.target.value)}
                      placeholder="الدولة (مثال: Egypt)"
                      className="sanctuary-input flex-1 p-2.5 text-xs text-right"
                    />
                    <input
                      value={customCity}
                      onChange={(e) => setCustomCity(e.target.value)}
                      placeholder="المدينة (مثال: Cairo)"
                      className="sanctuary-input flex-1 p-2.5 text-xs text-right"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void syncCalendar({
                        city: customCity,
                        country: customCountry,
                        label: `${customCity}، ${customCountry}`,
                      });
                      setShowLocationPicker(false);
                    }}
                    className="sanctuary-btn-primary w-full py-2.5 rounded-xl font-black text-xs"
                  >
                    حفظ وتحديث
                  </button>
                </div>
              </details>
            </div>
          </div>
        </div>
      )}

      {/* ─── Prayer Settings Sheet ─── */}
      {activeSettingsPrayer && draftPrayerSetting && (
        <PrayerSettingsSheet
          prayerId={activeSettingsPrayer}
          draft={draftPrayerSetting}
          onChange={setDraftPrayerSetting}
          onClose={() => setActiveSettingsPrayer(null)}
          onSave={() => {
            void setPrayerSettings({ ...prayerSettings, [activeSettingsPrayer]: draftPrayerSetting });
            setActiveSettingsPrayer(null);
          }}
          onTestSound={(file) => {
            if (audioRef.current) {
              audioRef.current.src = file;
              setIsPlayingTest(true);
              void audioRef.current.play();
            }
          }}
        />
      )}

      <audio ref={audioRef} onEnded={() => setIsPlayingTest(false)} />
    </div>
  );
}
