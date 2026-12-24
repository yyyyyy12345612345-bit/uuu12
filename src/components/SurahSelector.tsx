"use client";

import React, { useEffect, useState, useMemo } from "react";
import surahsData from "@/data/surahs.json";
import { useEditor } from "@/store/useEditor";
import {
  ChevronDown,
  Search,
  Lock,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Scissors,
  BookOpen,
  Plus,
  Minus,
  Loader2,
} from "lucide-react";
import { AyahSearchModal } from "./AyahSearchModal";
import { useUserPlan } from "@/hooks/useUserPlan";
import { useSurahData } from "@/hooks/useSurahData";
import {
  fetchBatchVerseDurations,
  estimateVerseDurationFallback,
  getShortsDurationInfo,
  findShortsOptimalEndAyah,
} from "@/lib/quranUtils";
import { normalizeArabicSearch } from "@/data/studioPresets";

export function SurahSelector() {
  const { state, updateState } = useEditor();
  const { data: surahData } = useSurahData(state.surahId);
  const [maxVerses, setMaxVerses] = useState(7);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const { isFeatureLocked } = useUserPlan();

  const [measuredDurations, setMeasuredDurations] = useState<Record<string, number>>({});
  const [isLoadingDurations, setIsLoadingDurations] = useState(false);

  const isSearchLocked = isFeatureLocked("search");

  useEffect(() => {
    const surah = surahsData.find((s) => s.id.toString() === state.surahId);
    if (surah) {
      setMaxVerses(surah.total_verses);
      if (state.startAyah > surah.total_verses) updateState({ startAyah: 1 });
      if (state.endAyah > surah.total_verses) updateState({ endAyah: surah.total_verses });
    }
  }, [state.surahId, state.startAyah, state.endAyah, updateState]);

  const [startInput, setStartInput] = useState(state.startAyah.toString());
  const [endInput, setEndInput] = useState(state.endAyah.toString());
  const [surahSearch, setSurahSearch] = useState("");

  const filteredSurahs = useMemo(() => {
    const cleanSearch = normalizeArabicSearch(surahSearch);
    if (!cleanSearch) return surahsData;
    return surahsData.filter((s) => {
      const cleanName = normalizeArabicSearch(s.name);
      const cleanEnglish = (s.transliteration || "").toLowerCase();
      return (
        cleanName.includes(cleanSearch) ||
        cleanEnglish.includes(cleanSearch) ||
        s.id.toString() === cleanSearch
      );
    });
  }, [surahSearch]);

  useEffect(() => {
    setStartInput(state.startAyah.toString());
    setEndInput(state.endAyah.toString());
  }, [state.startAyah, state.endAyah]);

  // Live Duration Calculation — BATCH API
  useEffect(() => {
    let isMounted = true;
    if (!surahData?.verses) return;
    const surahId = Number(state.surahId);
    if (!surahId || surahId <= 0) return;

    setIsLoadingDurations(true);
    (async () => {
      try {
        const result = await fetchBatchVerseDurations(
          surahId,
          state.startAyah,
          state.endAyah,
          state.reciterId
        );
        if (!isMounted) return;
        const newDurations: Record<string, number> = {};
        for (const [ayahIdStr, dur] of Object.entries(result.durations)) {
          const cacheKey = `${state.reciterId}_${state.surahId}_${ayahIdStr}`;
          newDurations[cacheKey] = dur as number;
        }
        setMeasuredDurations((prev) => ({ ...prev, ...newDurations }));
      } catch (e) {
        console.warn("[SurahSelector] Batch duration fetch failed:", e);
      } finally {
        if (isMounted) setIsLoadingDurations(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [state.surahId, state.startAyah, state.endAyah, state.reciterId, surahData]);

  const { durationInfo, optimalEndAyah } = useMemo(() => {
    const versesInRange =
      surahData?.verses?.filter((v) => v.id >= state.startAyah && v.id <= state.endAyah) || [];
    let sec = 0;
    if (versesInRange.length === 0) {
      sec =
        Math.max(1, state.endAyah - state.startAyah + 1) *
        (state.reciterId.includes("mjwd") ? 35 : 12);
    } else {
      versesInRange.forEach((v) => {
        const cacheKey = `${state.reciterId}_${state.surahId}_${v.id}`;
        const measured = measuredDurations[cacheKey];
        if (measured) sec += measured;
        else sec += estimateVerseDurationFallback(v.text, state.reciterId);
      });
    }

    const info = getShortsDurationInfo(sec);
    const { optimalEndAyah: optEnd } = findShortsOptimalEndAyah(
      surahData?.verses || [],
      state.startAyah,
      state.reciterId,
      measuredDurations,
      179
    );

    return {
      durationInfo: info,
      optimalEndAyah: optEnd,
    };
  }, [surahData, state.startAyah, state.endAyah, state.reciterId, state.surahId, measuredDurations]);

  const handleAutoFitShorts = () => {
    if (optimalEndAyah >= state.startAyah) {
      updateState({ endAyah: optimalEndAyah });
      setEndInput(optimalEndAyah.toString());
    }
  };

  const versesCount = Math.max(1, state.endAyah - state.startAyah + 1);

  return (
    <div className="flex flex-col gap-3.5 font-arabic">
      <AyahSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />

      {/* Quranic Ayah Search Bar */}
      <button
        type="button"
        onClick={() => !isSearchLocked && setIsSearchOpen(true)}
        className={`group w-full flex items-center justify-between p-3.5 rounded-2xl border transition-all active:scale-[0.99] ${
          isSearchLocked
            ? "bg-secondary/40 border-border opacity-55 cursor-not-allowed"
            : "bg-primary/10 hover:bg-primary/14 border-primary/25 hover:border-primary/50"
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform ${
              isSearchLocked
                ? "bg-secondary text-muted-foreground"
                : "bg-primary text-primary-foreground shadow-2xs group-hover:scale-105"
            }`}
          >
            {isSearchLocked ? (
              <Lock className="w-4 h-4" />
            ) : (
              <Search className="w-4 h-4" strokeWidth={2.2} />
            )}
          </div>
          <div className="text-right">
            <span className="block text-xs font-black text-foreground">
              {isSearchLocked ? "البحث النصي في الآيات" : "بحث سريع بنص الآية"}
            </span>
            <span className="block text-[10px] text-muted-foreground mt-0.5">
              اكتب أي كلمة من القرآن لتحديد السورة والآية فوراً
            </span>
          </div>
        </div>
        {!isSearchLocked && (
          <ChevronDown className="w-4 h-4 -rotate-90 text-primary shrink-0" />
        )}
      </button>

      {/* Surah & Ayah Range Card */}
      <div className="rounded-2xl bg-card border border-border p-3.5 space-y-3.5">
        {/* Surah Picker */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-black text-foreground flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-primary" />
              <span>السورة الكريمة</span>
            </label>
            <span className="text-[10px] font-bold text-muted-foreground">
              {maxVerses} آية
            </span>
          </div>

          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="ابحث باسم السورة أو رقمها..."
              value={surahSearch}
              onChange={(e) => setSurahSearch(e.target.value)}
              className="w-full bg-background border border-border pr-9 pl-3 py-2 rounded-xl outline-none text-xs text-foreground placeholder:text-muted-foreground focus:border-primary transition-colors"
            />
          </div>

          <div className="relative">
            <select
              value={state.surahId}
              onChange={(e) => updateState({ surahId: e.target.value })}
              className="w-full bg-secondary/60 hover:bg-secondary border border-border px-3.5 py-2.5 rounded-xl outline-none appearance-none cursor-pointer text-xs font-black text-foreground focus:border-primary transition-colors"
            >
              {filteredSurahs.map((s) => (
                <option
                  key={s.id}
                  value={s.id.toString()}
                  className="bg-card text-foreground"
                >
                  {s.id}. {s.name} ({s.total_verses} آية)
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* Start / End Ayah Steppers */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="text-[10.5px] font-bold text-muted-foreground block">
              من الآية
            </label>
            <div className="flex items-center bg-background border border-border rounded-xl overflow-hidden focus-within:border-primary">
              <button
                type="button"
                onClick={() =>
                  updateState({ startAyah: Math.max(1, state.startAyah - 1) })
                }
                className="px-3 py-2.5 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                aria-label="تقليل آية البداية"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                value={startInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartInput(val);
                  const value = parseInt(val, 10);
                  if (!Number.isNaN(value)) {
                    updateState({
                      startAyah: Math.max(1, Math.min(maxVerses, value)),
                    });
                  }
                }}
                onBlur={() => {
                  const valNum = parseInt(startInput, 10);
                  if (!startInput || isNaN(valNum) || valNum < 1) {
                    setStartInput("1");
                    updateState({ startAyah: 1 });
                  } else if (valNum > maxVerses) {
                    setStartInput(maxVerses.toString());
                    updateState({ startAyah: maxVerses });
                  }
                }}
                className="w-full bg-transparent py-2 outline-none text-sm font-black font-mono text-foreground text-center"
              />
              <button
                type="button"
                onClick={() =>
                  updateState({
                    startAyah: Math.min(maxVerses, state.startAyah + 1),
                  })
                }
                className="px-3 py-2.5 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                aria-label="زيادة آية البداية"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10.5px] font-bold text-muted-foreground block">
              إلى الآية
            </label>
            <div className="flex items-center bg-background border border-border rounded-xl overflow-hidden focus-within:border-primary">
              <button
                type="button"
                onClick={() =>
                  updateState({
                    endAyah: Math.max(state.startAyah, state.endAyah - 1),
                  })
                }
                className="px-3 py-2.5 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                aria-label="تقليل آية النهاية"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                value={endInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setEndInput(val);
                  const value = parseInt(val, 10);
                  if (!Number.isNaN(value)) {
                    updateState({
                      endAyah: Math.max(1, Math.min(maxVerses, value)),
                    });
                  }
                }}
                onBlur={() => {
                  const valNum = parseInt(endInput, 10);
                  if (!endInput || isNaN(valNum) || valNum < 1) {
                    setEndInput(maxVerses.toString());
                    updateState({ endAyah: maxVerses });
                  } else if (valNum > maxVerses) {
                    setEndInput(maxVerses.toString());
                    updateState({ endAyah: maxVerses });
                  } else if (valNum < state.startAyah) {
                    setEndInput(state.startAyah.toString());
                    updateState({ endAyah: state.startAyah });
                  }
                }}
                className="w-full bg-transparent py-2 outline-none text-sm font-black font-mono text-foreground text-center"
              />
              <button
                type="button"
                onClick={() =>
                  updateState({
                    endAyah: Math.min(maxVerses, state.endAyah + 1),
                  })
                }
                className="px-3 py-2.5 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                aria-label="زيادة آية النهاية"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Live Duration + Shorts Gauge */}
        <div className="rounded-xl bg-secondary/50 border border-border p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-foreground flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-primary" />
              <span>{versesCount} آيات مختارة</span>
            </span>
            <div className="flex items-center gap-1.5">
              {isLoadingDurations && (
                <Loader2 className="w-3 h-3 text-muted-foreground animate-spin" />
              )}
              <span className="px-2 py-0.5 rounded-md bg-primary/12 text-primary font-mono font-black text-xs">
                {durationInfo.formattedTime}
              </span>
            </div>
          </div>

          <div className="w-full h-1.5 bg-background rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                durationInfo.isOverThreeMinutes ? "bg-amber-500" : "bg-primary"
              }`}
              style={{
                width: `${Math.min(100, (durationInfo.totalSeconds / 180) * 100)}%`,
              }}
            />
          </div>

          {!durationInfo.isOverThreeMinutes ? (
            <div className="flex items-center justify-between text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>متوافق مع YouTube Shorts</span>
              </span>
              <span className="font-mono text-[10px] opacity-80">
                {durationInfo.totalSeconds}/180ث
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-start gap-2 text-[10.5px] font-bold text-amber-900 dark:text-amber-300 leading-relaxed">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  المدة ({durationInfo.formattedArabic}) تتجاوز 3 دقائق — سينشر كفيديو طويل.
                </span>
              </div>
              {optimalEndAyah >= state.startAyah && optimalEndAyah < state.endAyah && (
                <button
                  type="button"
                  onClick={handleAutoFitShorts}
                  className="w-full py-2 px-3 bg-amber-500/18 hover:bg-amber-500/28 border border-amber-500/35 text-amber-900 dark:text-amber-200 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition-all active:scale-95"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span>ضبط تلقائي لـ Shorts (آية {optimalEndAyah})</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
