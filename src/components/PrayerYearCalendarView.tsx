"use client";

import React, { useMemo, useState } from "react";
import { 
  ChevronLeft, ChevronRight, CalendarDays, CheckCircle2, 
  Clock, Sun, Moon, Sunrise, Sunset, Compass
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import {
  type PrayerYearCalendar,
  getMonthDayKeys,
  getTimesForDate,
  formatTimeDisplay,
  getTodayKey,
  AR_MONTHS,
} from "@/lib/prayerCalendar";
import { PRAYER_KEYS, PRAYER_NAMES_AR } from "@/lib/prayerNotifications";

interface Props {
  calendar: PrayerYearCalendar;
}

const PRAYER_ICONS: Record<string, React.ReactNode> = {
  Fajr: <Moon className="w-4 h-4 text-sky-400" />,
  Sunrise: <Sunrise className="w-4 h-4 text-amber-400" />,
  Dhuhr: <Sun className="w-4 h-4 text-yellow-400" />,
  Asr: <Sun className="w-4 h-4 text-orange-400" />,
  Maghrib: <Sunset className="w-4 h-4 text-rose-400" />,
  Isha: <Moon className="w-4 h-4 text-indigo-300" />,
};

const WEEKDAY_NAMES = [
  { short: "أحد", full: "الأحد" },
  { short: "إثن", full: "الإثنين" },
  { short: "ثلا", full: "الثلاثاء" },
  { short: "أرب", full: "الأربعاء" },
  { short: "خمي", full: "الخميس" },
  { short: "جمع", full: "الجمعة", isJumua: true },
  { short: "سبت", full: "السبت" },
];

export function PrayerYearCalendarView({ calendar }: Props) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const today = getTodayKey();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth());
  const [selectedDay, setSelectedDay] = useState<string>(today);

  const dayKeys = useMemo(() => getMonthDayKeys(year, month), [year, month]);
  const firstWeekday = useMemo(() => new Date(year, month, 1).getDay(), [year, month]);

  const selectedTimings = useMemo(
    () => (selectedDay ? getTimesForDate(calendar, selectedDay) : null),
    [calendar, selectedDay]
  );

  const prevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else setMonth((m) => m - 1);
  };

  const nextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else setMonth((m) => m + 1);
  };

  const jumpToToday = () => {
    const now = new Date();
    setYear(now.getFullYear());
    setMonth(now.getMonth());
    setSelectedDay(today);
  };

  const blanks = Array.from({ length: firstWeekday }, (_, i) => i);

  // Selected Day detailed date
  const selectedDateObj = useMemo(() => {
    if (!selectedDay) return new Date();
    const [y, m, d] = selectedDay.split("-").map(Number);
    return new Date(y, m - 1, d);
  }, [selectedDay]);

  const selectedDayArabicName = selectedDateObj.toLocaleDateString("ar-EG", { weekday: "long" });
  const selectedFullDate = selectedDateObj.toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" });

  return (
    <section className="relative w-full max-w-4xl mx-auto my-4 font-arabic select-none">
      {/* ─── Hanging Sanctuary Oud Brass Top Bar ─── */}
      <div className="relative mx-auto w-[92%] h-7 rounded-t-2xl bg-gradient-to-r from-[#2D2218] via-[#4A3623] to-[#2D2218] border-t border-x border-accent/40 shadow-md flex items-center justify-between px-8 z-10">
        <div className="w-3 h-3 rounded-full bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700 shadow-inner border border-amber-800/60" />
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
          <span className="text-[10px] font-black text-amber-100/95 tracking-wide">تقويم مواقيت الصلاة السنوي</span>
        </div>
        <div className="w-3 h-3 rounded-full bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700 shadow-inner border border-amber-800/60" />
      </div>

      {/* ─── Main Calendar Sheet (Sanctuary Parchment / Midnight Velvet) ─── */}
      <div className="sanctuary-card rounded-3xl p-5 md:p-8 shadow-xl transition-all duration-300 relative overflow-hidden">
        <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />

        {/* Header: Month, Year, Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border/60 mb-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={prevMonth}
              className="w-9 h-9 rounded-xl bg-secondary/80 hover:bg-secondary border border-border text-foreground flex items-center justify-center transition-all"
              title="الشهر السابق"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-primary/10 text-primary border border-primary/25 hover:bg-primary/20 transition-all"
            >
              اليوم
            </button>
            <button
              type="button"
              onClick={nextMonth}
              className="w-9 h-9 rounded-xl bg-secondary/80 hover:bg-secondary border border-border text-foreground flex items-center justify-center transition-all"
              title="الشهر القادم"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>

          <div className="text-right">
            <div className="flex items-center justify-end gap-2 text-accent mb-1">
              <CalendarDays className="w-4 h-4 text-primary" />
              <span className="text-[11px] font-black uppercase tracking-wider">تقويم المواقيت الشهرية</span>
            </div>
            <h3 className="text-2xl md:text-3xl font-black text-foreground">
              {AR_MONTHS[month]} {year}
            </h3>
            <p className="text-[11px] font-bold text-muted-foreground flex items-center justify-end gap-1.5 mt-0.5">
              <span className="w-2 h-2 rounded-full bg-primary inline-block" />
              محفوظ محلياً — يعمل بدون إنترنت
            </p>
          </div>
        </div>

        {/* ─── Day-of-Week Row ─── */}
        <div className="grid grid-cols-7 gap-1.5 text-center mb-3">
          {WEEKDAY_NAMES.map((d) => (
            <div
              key={d.short}
              className={`py-2 rounded-xl text-xs font-black transition-colors ${
                d.isJumua
                  ? "bg-primary/10 text-primary border border-primary/25"
                  : "text-muted-foreground bg-secondary/60 border border-border/50"
              }`}
            >
              <span>{d.short}</span>
              {d.isJumua && <span className="block text-[8px] text-accent font-bold">مباركة</span>}
            </div>
          ))}
        </div>

        {/* ─── Days Grid ─── */}
        <div className="grid grid-cols-7 gap-1.5 md:gap-2 mb-6 auto-rows-[62px] md:auto-rows-[70px]">
          {blanks.map((b) => (
            <div
              key={`b-${b}`}
              className="rounded-2xl border border-dashed border-border/40 bg-secondary/20"
            />
          ))}

          {dayKeys.map((key) => {
            const dayNum = parseInt(key.split("-")[2], 10);
            const hasData = !!calendar.days[key];
            const isToday = key === today;
            const isSelected = key === selectedDay;

            return (
              <button
                type="button"
                key={key}
                onClick={() => setSelectedDay(key)}
                disabled={!hasData}
                className={`relative w-full h-full rounded-2xl text-base font-black transition-all duration-200 flex flex-col items-center justify-center group ${
                  !hasData
                    ? "bg-secondary/30 text-muted-foreground/40 cursor-not-allowed"
                    : isSelected
                      ? "bg-primary text-primary-foreground shadow-lg shadow-primary/25 scale-[1.03] z-10 ring-2 ring-accent/60"
                      : isToday
                        ? "bg-primary/15 text-primary border-2 border-primary shadow-sm"
                        : "bg-secondary/50 hover:bg-secondary text-foreground border border-border/70"
                }`}
              >
                <span className="leading-none text-lg md:text-xl font-mono">{dayNum}</span>

                {isToday && (
                  <span className={`text-[8px] font-black px-1.5 py-0.5 rounded-full mt-1 ${
                    isSelected ? "bg-primary-foreground/20 text-primary-foreground" : "bg-primary text-primary-foreground"
                  }`}>
                    اليوم
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ─── Selected Day Timings Slip ─── */}
        {selectedTimings && selectedDay && (
          <div className="pt-5 border-t border-border/60">
            <div className="flex items-center justify-between mb-4">
              <span className={`text-xs font-black px-3 py-1 rounded-full ${
                selectedDay === today
                  ? "bg-primary/12 text-primary border border-primary/25"
                  : "bg-secondary text-muted-foreground border border-border"
              }`}>
                {selectedDay === today ? "مواقيت اليوم الحالي" : "يوم محدد"}
              </span>

              <div className="text-right">
                <p className="text-sm md:text-base font-black text-foreground">
                  {selectedDayArabicName}، {selectedFullDate}
                </p>
                <p className="text-[10px] font-bold text-muted-foreground">
                  مواقيت الأذان الدقيقة المحسوبة
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
              {PRAYER_KEYS.map((id) => (
                <div
                  key={id}
                  className="sanctuary-surface p-3.5 rounded-2xl text-center transition-all flex flex-col items-center justify-center gap-1.5"
                >
                  <div className="flex items-center gap-1.5">
                    {PRAYER_ICONS[id] || <Clock className="w-3.5 h-3.5 text-primary" />}
                    <p className="text-[11px] font-black text-foreground">
                      {PRAYER_NAMES_AR[id]}
                    </p>
                  </div>
                  <p className="text-lg md:text-xl font-mono font-black text-primary tracking-tight" dir="ltr">
                    {formatTimeDisplay(selectedTimings[id as keyof typeof selectedTimings])}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </section>
  );
}
