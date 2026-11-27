"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useEditor } from "@/store/useEditor";
import { useTheme } from "@/components/ThemeProvider";
import { RECITERS } from "@/data/reciters";
import { STATIC_BACKGROUNDS, STATIC_VIDEOS } from "@/data/backgrounds";
import { useCustomBackgrounds } from "@/hooks/useCustomBackgrounds";
import { useUserPlan } from "@/hooks/useUserPlan";
import surahsData from "@/data/surahs.json";
import { VideoPreview } from "@/components/VideoPreview";
import { AyahSearchModal } from "./AyahSearchModal";
import { useSurahData } from "@/hooks/useSurahData";
import { getAudioUrl, fetchBatchVerseDurations, estimateVerseDurationFallback } from "@/lib/quranUtils";
import { auth } from "@/lib/firebase";
import { 
  FolderOpen, ImageIcon, Wand2, Type, Layout, Music, 
  ArrowLeftRight, FileText, Bookmark, 
  Sun, Cloud, RotateCcw, RotateCw, 
  Play, Pause, Heart, Volume2, Maximize2, Trash2, Pin, Scissors, 
  Copy, Layers, Plus, Eye, Lock, Search, 
  Loader2, Check, ChevronDown, Sliders, Info, Download,
  Briefcase, Moon, Clock, AlertTriangle, CheckCircle2, ShieldCheck, Film
} from "lucide-react";

interface TimelineVideoEditorProps {
  onOpenSubscription: () => void;
  onOpenRender: () => void;
}

const SOLID_COLORS = [
  { id: "color:#000000", label: "أسود", color: "#000000" },
  { id: "color:#ffffff", label: "أبيض", color: "#ffffff" },
  { id: "color:#000080", label: "كحلي", color: "#000080" },
  { id: "color:#800020", label: "خمري", color: "#800020" },
  { id: "color:#228B22", label: "غابة", color: "#228B22" },
  { id: "color:#800080", label: "بنفسجي", color: "#800080" },
  { id: "color:#0c0d10", label: "فارغ", color: "#0c0d10" },
];

const GRADIENTS = [
  { id: "gradient:linear-gradient(to bottom, #111111, #000000)", label: "داكن", style: "linear-gradient(to bottom, #111111, #000000)" },
  { id: "gradient:linear-gradient(to bottom, #020024, #090979, #00d4ff)", label: "تلاشي ليلي", style: "linear-gradient(to bottom, #020024, #090979, #00d4ff)" },
  { id: "gradient:linear-gradient(to bottom, #ff7e5f, #feb47b)", label: "غروب", style: "linear-gradient(to bottom, #ff7e5f, #feb47b)" },
  { id: "gradient:linear-gradient(to bottom, #2b5876, #4e4376)", label: "محيط", style: "linear-gradient(to bottom, #2b5876, #4e4376)" },
  { id: "gradient:linear-gradient(to bottom, #bf953f, #fcf6ba, #b38728, #fcf6ba, #aa771c)", label: "ذهبي", style: "linear-gradient(to bottom, #bf953f, #fcf6ba, #b38728, #fcf6ba, #aa771c)" },
  { id: "gradient:linear-gradient(to bottom, #f3904f, #3b4371)", label: "فجر", style: "linear-gradient(to bottom, #f3904f, #3b4371)" },
  { id: "gradient:linear-gradient(to bottom, #ffd89b, #19547b)", label: "غسق", style: "linear-gradient(to bottom, #ffd89b, #19547b)" },
  { id: "gradient:linear-gradient(to bottom, #0575e6, #00f260)", label: "زمردي", style: "linear-gradient(to bottom, #0575e6, #00f260)" },
  { id: "gradient:linear-gradient(to bottom, #f857a6, #ff5858)", label: "وردي", style: "linear-gradient(to bottom, #f857a6, #ff5858)" },
  { id: "gradient:linear-gradient(to bottom, #757f9a, #d7dde8)", label: "رمادي", style: "linear-gradient(to bottom, #757f9a, #d7dde8)" },
  { id: "gradient:linear-gradient(to bottom, #0f2027, #203a43, #2c5364)", label: "منتصف الليل", style: "linear-gradient(to bottom, #0f2027, #203a43, #2c5364)" },
  { id: "gradient:linear-gradient(to bottom, #ffe259, #ffa751)", label: "رملي", style: "linear-gradient(to bottom, #ffe259, #ffa751)" },
  { id: "gradient:linear-gradient(to bottom, #11998e, #38ef7d)", label: "شفق", style: "linear-gradient(to bottom, #11998e, #38ef7d)" },
  { id: "gradient:linear-gradient(to bottom, #f12711, #f5af19)", label: "جمر", style: "linear-gradient(to bottom, #f12711, #f5af19)" },
  { id: "gradient:linear-gradient(to bottom, #3a7bd5, #3a6073)", label: "ضباب", style: "linear-gradient(to bottom, #3a7bd5, #3a6073)" },
  { id: "gradient:linear-gradient(to bottom, #5B6346, #323624)", label: "زيتوني", style: "linear-gradient(to bottom, #5B6346, #323624)" },
  { id: "gradient:linear-gradient(to bottom, #4e54c8, #8f94fb)", label: "برقوقي", style: "linear-gradient(to bottom, #4e54c8, #8f94fb)" },
  { id: "gradient:linear-gradient(to bottom, #b87333, #5c3a21)", label: "نحاسي", style: "linear-gradient(to bottom, #b87333, #5c3a21)" },
  { id: "gradient:linear-gradient(to bottom, #e0eafc, #cfdef3)", label: "جليدي", style: "linear-gradient(to bottom, #e0eafc, #cfdef3)" },
  { id: "gradient:linear-gradient(to bottom, #9CAF88, #556B2F)", label: "Sage", style: "linear-gradient(to bottom, #9CAF88, #556B2F)" },
  { id: "gradient:linear-gradient(to bottom, #00c6ff, #0072ff)", label: "أفق", style: "linear-gradient(to bottom, #00c6ff, #0072ff)" },
];

export function TimelineVideoEditor({ onOpenSubscription, onOpenRender }: TimelineVideoEditorProps) {
  const { state, updateState } = useEditor();
  const { theme, toggleTheme } = useTheme();
  const { isFeatureLocked } = useUserPlan();
  const { backgrounds, videos } = useCustomBackgrounds();
  // Check Admin Access strictly on verified admin emails (security fix: no displayName/substring match)
  const isAdmin = useMemo(() => {
    const email = auth?.currentUser?.email?.toLowerCase() || "";
    return email === "youssefosama@gmail.com" || email === "youssef@yaqeen.app";
  }, [auth?.currentUser]);

  // Real Undo/Redo History Stack for Studio Edits
  const historyRef = React.useRef<string[]>([]);
  const futureRef = React.useRef<string[]>([]);
  const isRestoringRef = React.useRef(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  useEffect(() => {
    if (isRestoringRef.current) {
      isRestoringRef.current = false;
      return;
    }
    const snap = JSON.stringify({
      surahId: state.surahId, startAyah: state.startAyah, endAyah: state.endAyah,
      reciterId: state.reciterId, backgroundUrl: state.backgroundUrl, backgroundFit: state.backgroundFit,
      videoTemplate: state.videoTemplate, textColor: state.textColor, fontSize: state.fontSize,
      fontFamily: state.fontFamily, filter: state.filter, overlay: state.overlay, animation: state.animation,
      aspectRatio: state.aspectRatio, showVerseText: state.showVerseText,
    });
    const last = historyRef.current[historyRef.current.length - 1];
    if (snap !== last) {
      historyRef.current.push(snap);
      if (historyRef.current.length > 30) historyRef.current.shift();
      futureRef.current = [];
      setCanUndo(historyRef.current.length > 1);
      setCanRedo(false);
    }
  }, [
    state.surahId, state.startAyah, state.endAyah, state.reciterId, state.backgroundUrl,
    state.backgroundFit, state.videoTemplate, state.textColor, state.fontSize, state.fontFamily,
    state.filter, state.overlay, state.animation, state.aspectRatio, state.showVerseText,
  ]);

  const handleUndo = () => {
    if (historyRef.current.length <= 1) return;
    const current = historyRef.current.pop()!;
    futureRef.current.push(current);
    const prev = historyRef.current[historyRef.current.length - 1];
    if (prev) {
      isRestoringRef.current = true;
      updateState(JSON.parse(prev));
    }
    setCanUndo(historyRef.current.length > 1);
    setCanRedo(futureRef.current.length > 0);
  };

  const handleRedo = () => {
    if (futureRef.current.length === 0) return;
    const next = futureRef.current.pop()!;
    historyRef.current.push(next);
    isRestoringRef.current = true;
    updateState(JSON.parse(next));
    setCanUndo(historyRef.current.length > 1);
    setCanRedo(futureRef.current.length > 0);
  };

  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const handlePlayState = (e: any) => {
      setIsPlaying(e.detail.isPlaying);
    };
    window.addEventListener("preview_play_state_changed", handlePlayState);
    return () => {
      window.removeEventListener("preview_play_state_changed", handlePlayState);
    };
  }, []);

  const [isAyahSearchOpen, setIsAyahSearchOpen] = useState(false);
  const [surahQuery, setSurahQuery] = useState("");
  const filteredSurahs = useMemo(() => {
    const cleanSearch = surahQuery.trim().toLowerCase()
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/[ًٌٍَُِّْ]/g, "");
    if (!cleanSearch) return surahsData;
    return surahsData.filter(s => {
      const cleanName = s.name
        .replace(/[أإآ]/g, "ا")
        .replace(/ة/g, "ه")
        .replace(/ى/g, "ي")
        .replace(/[ًٌٍَُِّْ]/g, "")
        .toLowerCase();
      const cleanEnglish = (s.transliteration || "").toLowerCase();
      return cleanName.includes(cleanSearch) || cleanEnglish.includes(cleanSearch) || s.id.toString() === cleanSearch;
    });
  }, [surahQuery]);

  // Navigation states
  const [activeLeftTab, setActiveLeftTab] = useState<string>("bg");
  const [activeRightTab, setActiveRightTab] = useState<string>("settings"); // settings, layers, project
  
  // Right sidebar collapsible sections
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    content: true,
    bg: false,
    audio: false,
    font: false,
    effects: false,
    visualizer: false,
    branding: false,
    advanced: false,
  });

  // Background search states
  const [bgMode, setBgMode] = useState<"library" | "videos" | "colors">("library");
  const [librarySearch, setLibrarySearch] = useState("");
  const [libraryCategory, setLibraryCategory] = useState("الكل");

  const isVideoLocked = isFeatureLocked("video_bg");

  const categories = ["الكل", "مساجد", "بحار", "جبال", "غابات", "الثلج", "غروب", "سماء"];
  
  const normalizeForSearch = (text: string) => {
    return text.toLowerCase()
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/[ًٌٍَُِّْ]/g, "");
  };

  const categoryMap: Record<string, string[]> = {
    "الكل": [],
    "مساجد": ["islamic", "مساجد", "مسجد", "مكة", "كعبة", "mosque", "islam", "prayer"],
    "بحار": ["sea", "بحر", "محيط", "شاطئ", "ماء", "ocean", "water", "beach", "waves"],
    "جبال": ["mountain", "جبال", "جبل", "صخور", "rocks", "peaks"],
    "غابات": ["forest", "غابة", "أشجار", "شجر", "نبات", "أخضر", "nature", "طبيعة", "jungle"],
    "الثلج": ["arctic", "ثلج", "جليد", "شتاء", "قطب", "snow", "ice", "winter", "cold", "تلج"],
    "غروب": ["sunset", "غروب", "شمس", "أفق", "sun", "dawn", "dusk"],
    "سماء": ["sky", "سماء", "نجوم", "ليل", "سحب", "غيوم", "clouds", "stars", "night", "سما"]
  };

  const filteredLibrary = useMemo(() => {
    if (bgMode === "colors") return [];
    const normalizedSearch = normalizeForSearch(librarySearch);
    const sourceList = bgMode === "library" ? backgrounds : videos;
    return sourceList.filter(item => {
      const itemTags = item.tags?.map(t => normalizeForSearch(t)) || [];
      const matchesCategory = libraryCategory === "الكل" || 
        item.tags?.some(tag => categoryMap[libraryCategory].some(catTag => normalizeForSearch(tag).includes(normalizeForSearch(catTag))));
      
      const matchesSearch = !librarySearch || itemTags.some(tag => tag.includes(normalizedSearch));
      return matchesCategory && matchesSearch;
    });
  }, [libraryCategory, librarySearch, bgMode, backgrounds, videos]);

  const displayMedia = filteredLibrary;
  const isPlayerTemplate = ["dossary_player", "minshawi_player", "youssef_player", "basit_player"].includes(state.videoTemplate || "") || (state.videoTemplate || "").endsWith("_player");

  const [reciterSearch, setReciterSearch] = useState("");
  const videoReciters = useMemo(() => {
    const cleanSearch = reciterSearch.trim().toLowerCase()
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/[ًٌٍَُِّْ]/g, "");

    return RECITERS.filter(r => {
      const isAvailable = !!r.everyAyahFolder || r.id === "omar_diaa" || (isAdmin && r.isSpecialAdmin);
      if (!isAvailable) return false;
      if (!cleanSearch) return true;
      const cleanName = r.name.toLowerCase()
        .replace(/[أإآ]/g, "ا")
        .replace(/ة/g, "ه")
        .replace(/ى/g, "ي")
        .replace(/[ًٌٍَُِّْ]/g, "");
      return cleanName.includes(cleanSearch);
    });
  }, [reciterSearch, isAdmin]);

  const [maxVerses, setMaxVerses] = useState(7);
  useEffect(() => {
    const surah = surahsData.find(s => s.id.toString() === state.surahId);
    if (surah) {
      const total = surah.total_verses;
      setMaxVerses(total);
      let correctedStart = state.startAyah;
      let correctedEnd = state.endAyah;
      let needsUpdate = false;
      
      if (state.startAyah > total) {
        correctedStart = 1;
        needsUpdate = true;
      }
      if (state.endAyah > total) {
        correctedEnd = total;
        needsUpdate = true;
      }
      if (correctedEnd < correctedStart) {
        correctedEnd = correctedStart;
        needsUpdate = true;
      }
      
      if (needsUpdate) {
        updateState({ startAyah: correctedStart, endAyah: correctedEnd });
      }
    }
  }, [state.surahId, state.startAyah, state.endAyah, updateState]);

  // Quran Verse Audio Durations & YouTube Shorts Duration Calculation (Reciter-Aware)
  const { data: surahData } = useSurahData(state.surahId);
  const [verseDurations, setVerseDurations] = useState<Record<string, number>>({});
  const [isLoadingDuration, setIsLoadingDuration] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (!surahData?.verses) return;

    const surahId = Number(state.surahId);
    if (!surahId || surahId <= 0) return;

    setIsLoadingDuration(true);

    (async () => {
      try {
        const result = await fetchBatchVerseDurations(surahId, state.startAyah, state.endAyah, state.reciterId);
        if (!isMounted) return;

        const newDurations: Record<string, number> = {};
        for (const [ayahIdStr, dur] of Object.entries(result.durations)) {
          const cacheKey = `${state.reciterId}_${state.surahId}_${ayahIdStr}`;
          newDurations[cacheKey] = dur as number;
        }
        setVerseDurations(prev => ({ ...prev, ...newDurations }));
      } catch (e) {
        console.warn("[TimelineVideoEditor] Batch duration fetch failed:", e);
      } finally {
        if (isMounted) setIsLoadingDuration(false);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [state.surahId, state.startAyah, state.endAyah, state.reciterId, surahData]);

  const { totalDurationSeconds, isOverThreeMinutes, suggestedEndAyah, versesCount } = useMemo(() => {
    const vCount = Math.max(1, state.endAyah - state.startAyah + 1);
    if (!surahData?.verses) {
      const estimated = vCount * (state.reciterId.includes("mjwd") ? 35 : 12);
      return {
        totalDurationSeconds: estimated,
        isOverThreeMinutes: estimated > 180,
        suggestedEndAyah: Math.max(state.startAyah, state.startAyah + Math.floor(180 / 30) - 1),
        versesCount: vCount,
      };
    }

    const versesInRange = surahData.verses.filter(v => v.id >= state.startAyah && v.id <= state.endAyah);
    let totalSec = 0;
    versesInRange.forEach(v => {
      const cacheKey = `${state.reciterId}_${state.surahId}_${v.id}`;
      const measured = verseDurations[cacheKey];
      if (measured) {
        totalSec += measured;
      } else {
        totalSec += estimateVerseDurationFallback(v.text, state.reciterId);
      }
    });

    // Determine max endAyah that fits within YouTube Shorts limit (179s / safe 3 minutes margin)
    let runningSec = 0;
    let suggested = state.startAyah;
    for (const v of surahData.verses) {
      if (v.id < state.startAyah) continue;
      const cacheKey = `${state.reciterId}_${state.surahId}_${v.id}`;
      const dur = verseDurations[cacheKey] || estimateVerseDurationFallback(v.text, state.reciterId);
      if (runningSec + dur <= 179) {
        runningSec += dur;
        suggested = v.id;
      } else {
        break;
      }
    }

    const roundedSec = Math.round(totalSec);
    return {
      totalDurationSeconds: roundedSec,
      isOverThreeMinutes: roundedSec > 180,
      suggestedEndAyah: Math.max(state.startAyah, suggested),
      versesCount: vCount,
    };
  }, [surahData, state.startAyah, state.endAyah, state.reciterId, verseDurations]);

  const formatDurationDisplay = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    if (mins === 0) return `${secs} ثانية`;
    if (secs === 0) return `${mins} دقيقة`;
    return `${mins} دقيقة و ${secs} ثانية`;
  };

  const formatDurationClock = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const toggleSection = (section: string) => {
    setOpenSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  // Left Sidebar Tabs
  const leftTabs = [
    ...(isAdmin ? [{ id: "admin_studio", label: "استوديو الإدمن 🛡️", icon: ShieldCheck }] : []),
    { id: "donation", label: "تبرع لدعمنا", icon: Heart },
    { id: "bg", label: "الخلفيات", icon: ImageIcon },
    { id: "effects", label: "المؤثرات", icon: Wand2 },
    { id: "fonts", label: "الخطوط", icon: Type },
    { id: "templates", label: "القوالب", icon: Layout },
    { id: "audio", label: "الصوتيات", icon: Music },
    { id: "transitions", label: "الانتقالات", icon: ArrowLeftRight },
    { id: "elements", label: "العناصر", icon: Layers },
    { id: "texts", label: "النصوص", icon: FileText },
    { id: "branding", label: "الشعارات", icon: Bookmark },
  ];

  return (
    <div className="flex flex-col w-full h-full bg-background text-foreground font-arabic overflow-hidden select-none transition-colors duration-300">
      <AyahSearchModal isOpen={isAyahSearchOpen} onClose={() => setIsAyahSearchOpen(false)} />
      
      {/* ── TOP STUDIO CONTROL BAR (Spiritual Sanctuary Workstation) ── */}
      <header className="h-14 shrink-0 bg-card/95 backdrop-blur-xl border-b border-border flex items-center justify-between px-4 xl:px-6 z-[100] gap-3">
        
        {/* Right Info / Auto Save / Undo-Redo */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center text-primary-foreground shadow-sm">
              <span className="font-black text-xs">يقين</span>
            </span>
            <div className="text-right hidden xl:block">
              <span className="text-xs font-black text-foreground font-arabic block leading-tight">استوديو الفيديو</span>
              <span className="text-[10px] font-bold text-muted-foreground flex items-center gap-1">
                <Cloud className="w-3 h-3 text-primary" />
                تم الحفظ تلقائياً
              </span>
            </div>
          </div>
          
          <div className="h-4 w-px bg-border" />

          {/* Wired Undo/Redo */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              title="تراجع"
              className="p-2 rounded-lg text-foreground/70 hover:text-foreground hover:bg-secondary disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition-all"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              title="إعادة"
              className="p-2 rounded-lg text-foreground/70 hover:text-foreground hover:bg-secondary disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition-all"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsAyahSearchOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-xs font-bold text-foreground transition-all active:scale-95"
            title="البحث النصي داخل آيات القرآن الكريم"
          >
            <Search className="w-3.5 h-3.5 text-primary" />
            <span className="hidden xl:inline">بحث بالآية</span>
          </button>
        </div>

        {/* Center Live Shorts Duration Pill */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 bg-secondary/80 px-3 py-1.5 rounded-full border border-border text-[11px]">
            <Clock className="w-3.5 h-3.5 text-primary" />
            <span className="font-mono font-black text-foreground">{formatDurationClock(totalDurationSeconds)}</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
              isOverThreeMinutes 
                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35' 
                : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/35'
            }`}>
              {isOverThreeMinutes ? 'فيديو طويل (>3د)' : 'Shorts (≤3د)'}
            </span>
          </div>
        </div>

        {/* Left Tools / Preview / Export / Theme */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("toggle_preview_play"))}
            className="flex items-center gap-2 px-3.5 py-2 bg-secondary hover:bg-secondary/80 border border-border rounded-xl text-xs font-bold text-foreground transition-all active:scale-95"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current text-primary" />
                <span>إيقاف</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current text-primary" />
                <span>معاينة</span>
              </>
            )}
          </button>
          
          <button
            type="button"
            onClick={onOpenRender}
            className="flex items-center gap-2 px-4 py-2 bg-primary hover:brightness-110 text-primary-foreground rounded-xl text-xs font-black shadow-sm active:scale-95 transition-all"
          >
            <Download className="w-4 h-4" />
            <span>تصدير الفيديو</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-foreground transition-colors"
            title={theme === "dark" ? "الوضع النهاري" : "الوضع الليلي"}
          >
            {theme === "dark" ? <Sun className="w-4 h-4 text-accent" /> : <Moon className="w-4 h-4 text-primary" />}
          </button>
        </div>
      </header>

      {/* ── MAIN WORKSPACE CONTAINER (Scrollable Icon Rail + Responsive Sidebars) ── */}
      <div className="flex-1 flex w-full overflow-hidden relative">

        {/* 1. ICON RAIL SIDEBAR (Scrollable so bottom tabs NEVER clip on laptops!) */}
        <aside className="w-[68px] shrink-0 bg-card/90 border-l border-border flex flex-col items-center py-3 gap-2 z-40 overflow-y-auto no-scrollbar">
          {leftTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeLeftTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id === "donation") {
                    onOpenSubscription();
                  } else {
                    setActiveLeftTab(tab.id);
                  }
                }}
                className={`w-14 h-14 shrink-0 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all ${
                  isActive 
                    ? "bg-primary text-primary-foreground shadow-sm scale-[1.02]" 
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                }`}
                title={tab.label}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[9px] font-black leading-none">{tab.label}</span>
              </button>
            );
          })}
        </aside>

        {/* 2. INNER ASSETS DRAWER PANEL */}
        <div className="w-[255px] xl:w-[290px] shrink-0 bg-card/85 border-l border-border flex flex-col overflow-hidden relative z-30">
          <div className="flex-1 overflow-y-auto no-scrollbar p-4 relative z-10 flex flex-col gap-5">
            
            {/* Header of assets drawer */}
            <div className="flex items-center justify-between pb-2.5 border-b border-border">
              <h3 className="text-sm font-black text-foreground">
                {leftTabs.find(t => t.id === activeLeftTab)?.label || "العناصر"}
              </h3>
              <span className="text-[10px] text-accent font-black">مكتبة يقين</span>
            </div>

            {/* TAB CONTENT: استوديو الإدمن الحصري (Admin Safe Reciters & Multi-Video Backgrounds) */}
            {activeLeftTab === "admin_studio" && isAdmin && (
              <div className="flex flex-col gap-5">
                <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-500/10 via-primary/10 to-transparent border border-amber-500/20">
                  <div className="flex items-center gap-2 text-amber-400 font-bold text-xs mb-1">
                    <ShieldCheck className="w-4 h-4" />
                    <span>ميزة حصرية للمسؤولين</span>
                  </div>
                  <p className="text-[10px] text-white/60 leading-relaxed">
                    صناعة فيديوهات يوتيوب آمنة 100% ضد حقوق الطبع والنشر بتسلسل خلفيات متعددة وقراء بدون Content ID.
                  </p>
                </div>

                {/* 1. قسم تتابع الخلفيات المتعددة (Multi-Background Selector) */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5 text-primary" />
                      <span className="text-xs font-bold text-white">خلفيات الفيديو المتعددة</span>
                    </div>
                    <span className="text-[10px] bg-primary/20 text-primary px-2 py-0.5 rounded-full font-mono font-bold">
                      {(state.backgroundUrls || []).length} مختار
                    </span>
                  </div>

                  <p className="text-[10px] text-white/40">
                    حدد أي عدد تريده من الفيديوهات (5، 10، 20 أو أكثر) لتعمل بالتسلسل وراء الصوت دون تكرار فيديو واحد:
                  </p>

                  {(state.backgroundUrls || []).length > 0 && (
                    <div className="flex items-center justify-between p-2 rounded-lg bg-white/5 border border-white/5 text-[10px]">
                      <span className="text-white/60">تطبيق التسلسل في الرندر:</span>
                      <button
                        onClick={() => updateState({ backgroundUrls: [] })}
                        className="text-red-400 hover:text-red-300 font-bold"
                      >
                        إلغاء التحديد الكل
                      </button>
                    </div>
                  )}

                  {/* Multi-Select Video Grid */}
                  <div className="grid grid-cols-2 gap-2 max-h-[35vh] overflow-y-auto no-scrollbar p-1">
                    {videos.map((vid, idx) => {
                      const selectedList = state.backgroundUrls || [];
                      const isSelected = selectedList.includes(vid.src);
                      const orderNum = selectedList.indexOf(vid.src) + 1;

                      return (
                        <div
                          key={`multi-${vid.src}-${idx}`}
                          onClick={() => {
                            if (isSelected) {
                              const updated = selectedList.filter(u => u !== vid.src);
                              updateState({
                                backgroundUrls: updated,
                                backgroundUrl: updated[0] || state.backgroundUrl
                              });
                            } else {
                              const updated = [...selectedList, vid.src];
                              updateState({
                                backgroundUrls: updated,
                                backgroundUrl: updated[0]
                              });
                            }
                          }}
                          className={`relative h-28 rounded-xl overflow-hidden border cursor-pointer transition-all ${
                            isSelected 
                              ? 'border-amber-400 ring-2 ring-amber-400/30 shadow-lg shadow-amber-400/10' 
                              : 'border-white/5 hover:border-white/20'
                          }`}
                        >
                          <video 
                            src={vid.src}
                            muted 
                            loop 
                            playsInline 
                            className="h-full w-full object-cover" 
                          />
                          <div className={`absolute inset-0 bg-black/40 ${isSelected ? 'bg-black/10' : ''}`} />
                          
                          {isSelected ? (
                            <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-amber-400 text-black flex items-center justify-center font-bold text-xs shadow-md">
                              {orderNum}
                            </div>
                          ) : (
                            <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-white/50">
                              <Plus className="w-3 h-3" />
                            </div>
                          )}

                          <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[8px] font-bold text-white">
                            <span>فيديو #{idx + 1}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 2. قسم شيوخ بدون حقوق (Safe Reciters) */}
                <div className="flex flex-col gap-2.5 pt-3 border-t border-white/5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                    <span>قراء آمنون ضد حقوق الملكية (No-Copyright)</span>
                  </div>
                  <div className="flex flex-col gap-1.5 max-h-[30vh] overflow-y-auto no-scrollbar">
                    {RECITERS.filter(r => r.isSpecialAdmin).map((r) => {
                      const isSelected = state.reciterId === r.id;
                      return (
                        <button
                          key={r.id}
                          onClick={() => updateState({ reciterId: r.id })}
                          className={`flex items-center justify-between p-2.5 rounded-xl border text-right transition-all ${
                            isSelected 
                              ? 'bg-amber-400/10 border-amber-400 text-amber-300' 
                              : 'bg-white/5 border-white/5 text-white/80 hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                            <span className="text-xs font-bold">{r.name}</span>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-amber-400" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT: الخلفيات / المكتبة */}
            {activeLeftTab === "bg" && (
              <div className="flex flex-col gap-4">
                {/* Search mode toggle */}
                <div className="flex p-1 bg-white/5 rounded-xl border border-white/5 gap-1.5">
                  <button
                    onClick={() => setBgMode("library")}
                    className={`flex-1 py-2 text-[10px] font-black rounded-lg transition-all ${
                      bgMode === "library" ? "bg-primary text-primary-foreground shadow-md" : "text-white/40 hover:text-white/70"
                    }`}
                  >
                    المكتبة الذكية
                  </button>
                  <button
                    onClick={() => setBgMode("videos")}
                    className={`flex-1 py-2 text-[10px] font-black rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                      bgMode === "videos" ? "bg-primary text-primary-foreground shadow-md" : "text-white/40 hover:text-white/70"
                    }`}
                  >
                    فيديوهات
                  </button>
                  <button
                    onClick={() => setBgMode("colors")}
                    className={`flex-1 py-2 text-[10px] font-black rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                      bgMode === "colors" ? "bg-primary text-primary-foreground shadow-md" : "text-white/40 hover:text-white/70"
                    }`}
                  >
                    ألوان وتدرجات
                  </button>
                </div>

                {bgMode !== "colors" ? (
                  <>
                    <div className="flex flex-col gap-4">
                      <div className="relative">
                        <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 w-3.5 h-3.5" />
                        <input
                          value={librarySearch}
                          onChange={(e) => setLibrarySearch(e.target.value)}
                          placeholder="ابحث في التصنيفات..."
                          className="w-full rounded-xl bg-white/5 border border-white/10 pr-9 pl-4 py-2 text-[11px] text-white outline-none focus:border-primary/40 transition-all font-arabic"
                        />
                      </div>
                      {/* Category List */}
                      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                        {categories.map(cat => (
                          <button
                            key={cat}
                            onClick={() => setLibraryCategory(cat)}
                            className={`px-3 py-1 rounded-full text-[9px] font-black whitespace-nowrap transition-all border ${
                              libraryCategory === cat 
                                ? 'bg-primary/20 text-primary border-primary/30' 
                                : 'bg-white/5 text-white/40 border-transparent hover:border-white/10'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Media Grid */}
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      {displayMedia.length === 0 ? (
                        <div className="col-span-2 py-10 text-center text-white/30 text-[10px]">
                          لا توجد نتائج مطابقة
                        </div>
                      ) : (
                        displayMedia.map((item, idx) => (
                          <button
                            key={`${item.src}-${idx}`}
                            onClick={() => {
                              if (item.type === 'video' && isVideoLocked) return;
                              updateState({ backgroundUrl: item.src, backgroundFit: item.fit || 'cover' });
                            }}
                            className={`group relative h-32 rounded-xl overflow-hidden border transition-all ${
                              state.backgroundUrl === item.src 
                                ? 'border-primary shadow-lg shadow-primary/10' 
                                : 'border-white/5 hover:border-white/20'
                            }`}
                          >
                            {item.type === 'video' ? (
                              <video 
                                src={item.src}
                                muted 
                                loop 
                                playsInline 
                                className="h-full w-full object-cover" 
                              />
                            ) : (
                              <img 
                                src={item.src.includes('pexels.com') ? `${item.src.split('?')[0]}?auto=compress&cs=tinysrgb&fit=crop&h=300&w=200` : item.src} 
                                alt="bg" 
                                className="h-full w-full object-cover" 
                              />
                            )}
                            <div className={`absolute inset-0 bg-black/40 group-hover:bg-black/10 transition-colors ${state.backgroundUrl === item.src ? 'bg-transparent' : ''}`} />
                            
                            {state.backgroundUrl === item.src && (
                              <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-primary flex items-center justify-center text-black">
                                <Check className="w-3.5 h-3.5 stroke-[3.5px]" />
                              </div>
                            )}

                            {item.type === "video" && (
                              <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[8px] font-bold text-white border border-white/5">
                                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                                <span>متحرك</span>
                              </div>
                            )}

                            {item.type === 'video' && isVideoLocked && (
                              <div className="absolute top-2 left-2 w-5 h-5 rounded-full bg-black/60 flex items-center justify-center text-white">
                                <Lock className="w-2.5 h-2.5" />
                              </div>
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  </>
                ) : (
                  <div className="space-y-4 max-h-[65vh] overflow-y-auto no-scrollbar pr-1">
                    {/* Solid Colors */}
                    <div className="space-y-2">
                      <span className="text-[10px] text-white/40 block font-bold">ألوان ثابتة</span>
                      <div className="grid grid-cols-4 gap-2">
                        {SOLID_COLORS.map((col) => (
                          <button
                            key={col.id}
                            onClick={() => updateState({ backgroundUrl: col.id })}
                            className={`group relative h-16 rounded-xl overflow-hidden border transition-all flex flex-col items-center justify-center gap-1 ${
                              state.backgroundUrl === col.id 
                                ? 'border-primary shadow-lg shadow-primary/10' 
                                : 'border-white/5 hover:border-white/20'
                            }`}
                            style={{ backgroundColor: col.color }}
                          >
                            {state.backgroundUrl === col.id && (
                              <div className="absolute inset-0 bg-black/20 flex items-center justify-center text-primary">
                                <Check className="w-5 h-5 stroke-[3.5px] drop-shadow" />
                              </div>
                            )}
                            <span className="text-[9px] font-bold text-white drop-shadow bg-black/40 px-1 rounded absolute bottom-1">{col.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Gradients */}
                    <div className="space-y-2">
                      <span className="text-[10px] text-white/40 block font-bold">تدرّجات</span>
                      <div className="grid grid-cols-2 gap-2">
                        {GRADIENTS.map((grad) => (
                          <button
                            key={grad.id}
                            onClick={() => updateState({ backgroundUrl: grad.id })}
                            className={`group relative h-20 rounded-xl overflow-hidden border transition-all flex flex-col items-center justify-center gap-1 ${
                              state.backgroundUrl === grad.id 
                                ? 'border-primary shadow-lg shadow-primary/10' 
                                : 'border-white/5 hover:border-white/20'
                            }`}
                            style={{ background: grad.style }}
                          >
                            {state.backgroundUrl === grad.id && (
                              <div className="absolute inset-0 bg-black/20 flex items-center justify-center text-primary">
                                <Check className="w-5 h-5 stroke-[3.5px] drop-shadow" />
                              </div>
                            )}
                            <span className="text-[9px] font-bold text-white drop-shadow bg-black/40 px-2 py-0.5 rounded absolute bottom-2">{grad.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB CONTENT: الصوتيات */}
            {activeLeftTab === "audio" && (
              <div className="flex flex-col gap-3">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="ابحث عن القارئ..."
                    value={reciterSearch}
                    onChange={(e) => setReciterSearch(e.target.value)}
                    className="w-full bg-white/5 border border-white/5 p-3 px-4 rounded-xl outline-none text-xs text-white placeholder-white/30 transition-all duration-300 focus:border-primary/30 focus:bg-white/10 mb-1"
                  />
                </div>
                <span className="text-[10px] text-white/40 block mb-2">اختر قارئ الآيات للمقطع:</span>
                {videoReciters.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => {
                      updateState({ reciterId: r.id });
                      if (r.id === "omar_diaa") {
                        window.alert("تنبيه: القارئ عمر ضياء الدين لا تتوفر له تلاوة مقسمة آية بآية. سيتم استخدام صوت العفاسي كبديل في الفيديو.");
                      }
                    }}
                    className={`flex items-center justify-between p-3.5 rounded-xl border transition-all text-right ${
                      state.reciterId === r.id 
                        ? 'bg-primary/10 border-primary' 
                        : 'bg-white/5 border-white/5 hover:border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                        state.reciterId === r.id ? 'bg-primary text-primary-foreground' : 'bg-white/5 text-white/40'
                      }`}>
                        <Music className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold block text-white">{r.name}</span>
                        <span className="text-[8px] text-white/40 mt-0.5 block">تزامن عالي الدقة</span>
                      </div>
                    </div>
                    {state.reciterId === r.id && (
                      <div className="w-4 h-4 rounded-full bg-primary flex items-center justify-center text-primary-foreground">
                        <Check className="w-3 h-3 stroke-[3px]" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* TAB CONTENT: القوالب */}
            {activeLeftTab === "templates" && (
              <div className="grid grid-cols-1 gap-3">
                {[
                  { id: "default", label: "التصميم الافتراضي", desc: "آيات مع ترجمة منسقة", icon: Type },
                  { id: "minshawi_player", label: "تصميم زياد", desc: "مشغل زياد المخصص", icon: Music },
                  { id: "dossary_player", label: "تصميم 2", desc: "مشغل 2 المخصص", icon: Music },
                  { id: "youssef_player", label: "تصميم يوسف", desc: "مشغل يوسف الفاخر", icon: Music }
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => updateState({ videoTemplate: t.id as any })}
                    className={`flex items-center gap-4 p-4 rounded-xl border text-right transition-all ${
                      state.videoTemplate === t.id 
                        ? 'bg-primary/10 border-primary shadow-md' 
                        : 'bg-white/5 border-white/5 hover:border-white/10'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      state.videoTemplate === t.id ? 'bg-primary text-primary-foreground' : 'bg-white/5 text-white/40'
                    }`}>
                      <t.icon className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-xs font-black block text-white">{t.label}</span>
                      <span className="text-[9px] text-white/40 mt-0.5 block">{t.desc}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* TAB CONTENT: المؤثرات */}
            {activeLeftTab === "effects" && (
              <div className="flex flex-col gap-6">
                
                {isPlayerTemplate ? (
                  <div className="flex flex-col items-center justify-center py-10 gap-3 text-center">
                    <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20">
                      <Layers className="w-6 h-6 text-primary" />
                    </div>
                    <p className="text-white/50 text-xs leading-relaxed px-4">
                      الفلاتر والمؤثرات غير متاحة مع التصميمات الجاهزة.
                      <br />
                      <span className="text-primary/70">اختر تصميم كلاسيك لتفعيلها.</span>
                    </p>
                  </div>
                ) : (
                  <>
                {/* 1. Filters */}
                <div className="space-y-3">
                  <span className="text-[10px] font-black text-primary tracking-widest block uppercase border-b border-white/5 pb-1">الفلاتر السينمائية</span>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: "none", label: "بدون" },
                      { id: "cinematic", label: "سينما" },
                      { id: "vintage", label: "قديم" },
                      { id: "cool", label: "بارد" },
                      { id: "warm", label: "دافئ" },
                      { id: "bw", label: "أبيض وأسود" },
                      { id: "dramatic", label: "درامي" },
                      { id: "golden", label: "ذهبي" }
                    ].map((f) => (
                      <button
                        key={f.id}
                        onClick={() => updateState({ filter: f.id })}
                        className={`py-2 px-3 rounded-lg border text-[10px] font-bold text-center transition-all ${
                          state.filter === f.id 
                            ? 'bg-primary/10 border-primary text-primary' 
                            : 'bg-white/5 border-transparent text-white/50 hover:bg-white/10'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Overlays */}
                <div className="space-y-3">
                  <span className="text-[10px] font-black text-primary tracking-widest block uppercase border-b border-white/5 pb-1">تأثيرات الجسيمات والإضاءة</span>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: "none", label: "بدون" },
                      { id: "dust", label: "غبار" },
                      { id: "rays", label: "أشعة" },
                      { id: "bokeh", label: "بوكيه" },
                      { id: "snow", label: "ثلج" },
                      { id: "rain", label: "مطر" },
                      { id: "fireflies", label: "يراعات" },
                      { id: "smoke", label: "دخان" }
                    ].map((o) => (
                      <button
                        key={o.id}
                        onClick={() => updateState({ overlay: o.id as any })}
                        className={`py-2 px-3 rounded-lg border text-[10px] font-bold text-center transition-all ${
                          state.overlay === o.id 
                            ? 'bg-primary/10 border-primary text-primary' 
                            : 'bg-white/5 border-transparent text-white/50 hover:bg-white/10'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
                  </>
                )}
              </div>
            )}

            {/* TAB CONTENT: الخطوط */}
            {activeLeftTab === "fonts" && (
              <div className="grid grid-cols-2 gap-2 max-h-[60vh] overflow-y-auto no-scrollbar pr-1">
                {[
                  { id: "Uthman Taha Naskh", label: "عثمان طه (المصحف)" },
                  { id: "Scheherazade New", label: "شهرزاد (قرآني)" },
                  { id: "Amiri", label: "أميري (نسخ فاخر)" },
                  { id: "Noto Naskh Arabic", label: "نوتو نسخ" },
                  { id: "Lateef", label: "لطيف (قرآني مغربي)" },
                  { id: "Aref Ruqaa", label: "عارف رقعة" },
                  { id: "Noto Kufi Arabic", label: "نوتو كوفي" },
                  { id: "Reem Kufi", label: "ريم كوفي" },
                  { id: "Katibeh", label: "كتيبة (عربي)" },
                  { id: "Harmattan", label: "هرمتان (إسلامي)" },
                  { id: "Cairo", label: "القاهرة" },
                  { id: "Tajawal", label: "تجوال" },
                  { id: "El Messiri", label: "المسيري" },
                  { id: "Lalezar", label: "لاليزار" },
                  { id: "Changa", label: "تشانغا" },
                  { id: "Mada", label: "مدى" },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => updateState({ fontFamily: f.id })}
                    className={`p-3 rounded-xl border text-center transition-all ${
                      state.fontFamily === f.id 
                        ? 'bg-primary/10 border-primary text-primary shadow-sm' 
                        : 'bg-white/5 border-transparent text-white/40 hover:bg-white/10'
                    }`}
                  >
                    <span className="text-[10px] font-black block mb-1">{f.label}</span>
                    <span className="text-lg block truncate" style={{ fontFamily: `"${f.id}", Amiri, serif`, direction: 'rtl' }}>بسم الله</span>
                  </button>
                ))}
              </div>
            )}

            {/* TAB CONTENT: الانتقالات */}
            {activeLeftTab === "transitions" && (
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "fade", label: "ظهور" },
                  { id: "scale", label: "تكبير" },
                  { id: "slide", label: "انزلاق" },
                  { id: "blur", label: "ضبابي" },
                  { id: "zoom", label: "زووم" },
                  { id: "flip", label: "قلب" },
                  { id: "bounce", label: "قفز" },
                  { id: "glitch", label: "تشويش" },
                  { id: "typewriter", label: "طباعة" },
                  { id: "wave", label: "موجة" }
                ].map((a) => (
                  <button
                    key={a.id}
                    onClick={() => updateState({ animation: a.id as any })}
                    className={`py-2.5 px-3 rounded-xl border text-[10px] font-bold text-center transition-all ${
                      state.animation === a.id 
                        ? 'bg-primary/10 border-primary text-primary' 
                        : 'bg-white/5 border-transparent text-white/50 hover:bg-white/10'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            )}

            {/* TAB CONTENT: العناصر */}
            {activeLeftTab === "elements" && (
              <div className="space-y-4">
                <span className="text-[10px] text-white/40 block mb-2">زخرفة الآية ورقم الآية:</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "none", label: "بدون" },
                    { id: "bracket1", label: "أقواس ﴿ ﴾" },
                    { id: "bracket2", label: "معكوس ﴾ ﴿" },
                    { id: "star", label: "نجوم ✧" },
                    { id: "diamond", label: "ماسة ✥" },
                    { id: "ornament", label: "زخرفة ۞" },
                  ].map((w) => (
                    <button
                      key={w.id}
                      onClick={() => updateState({ ayahDecoration: w.id as any })}
                      className={`p-3.5 rounded-xl border text-center transition-all ${
                        state.ayahDecoration === w.id 
                          ? 'bg-primary/10 border-primary text-primary' 
                          : 'bg-white/5 border-transparent text-white/40 hover:bg-white/10'
                      }`}
                    >
                      <span className="text-xs font-bold block">{w.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeLeftTab === "texts" && (
              <div className="flex flex-col gap-5">
                {/* Show/Hide Verse Text Toggle */}
                <div className="flex items-center justify-between p-3.5 bg-white/5 border border-white/5 rounded-xl">
                  <div className="flex flex-col gap-0.5 text-right">
                    <span className="text-xs font-bold text-white">إظهار نصوص الآيات</span>
                    <span className="text-[9px] text-white/40">تعطيله يسرّع رندرة الفيديو بشكل كبير</span>
                  </div>
                  <button
                    onClick={() => updateState({ showVerseText: state.showVerseText !== false ? false : true })}
                    className={`w-10 h-6 rounded-full p-1 transition-all duration-300 ${
                      state.showVerseText !== false ? 'bg-primary' : 'bg-white/10'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full bg-black transition-all duration-300 ${
                      state.showVerseText !== false ? 'translate-x-4' : 'translate-x-0'
                    }`} />
                  </button>
                </div>

                {/* FontSize */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-[10px]">
                    <span className="text-white/40 font-bold">حجم خط الآيات</span>
                    <span className="text-primary font-bold font-mono">{state.fontSize}px</span>
                  </div>
                  <input
                    type="range" min="24" max="150" step="2"
                    value={state.fontSize}
                    onChange={(e) => updateState({ fontSize: Number(e.target.value) })}
                    className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer accent-primary"
                  />
                </div>

                {/* Text Color */}
                <div className="space-y-2">
                  <span className="text-[10px] text-white/40 block font-bold">لون النص</span>
                  <div className="grid grid-cols-7 gap-2">
                    {[
                      '#ffffff', '#FFD700', '#D4AF37', '#C0C0C0', '#F5F5DC', '#FFFDD0', '#E6E6FA',
                      '#00FFC2', '#00E5FF', '#3B82F6', '#8B5CF6', '#F43F5E', '#FB923C', '#22C55E',
                      '#1E293B', '#F8FAFC', '#E2E8F0', '#94A3B8', '#64748B', '#475569', '#334155'
                    ].map((color) => (
                      <button
                        key={color}
                        onClick={() => updateState({ textColor: color })}
                        style={{ backgroundColor: color }}
                        className={`w-6 h-6 rounded-full border transition-all ${
                          state.textColor === color 
                            ? 'border-primary scale-110 ring-2 ring-primary/20' 
                            : 'border-white/10 hover:scale-105'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Text Position */}
                <div className="space-y-2">
                  <span className="text-[10px] text-white/40 block font-bold">تموضع النص</span>
                  <div className="grid grid-cols-3 gap-2">
                    {["top", "center", "bottom"].map((pos) => (
                      <button
                        key={pos}
                        onClick={() => updateState({ textPosition: pos as any })}
                        className={`py-2 rounded-lg border text-[10px] font-bold text-center transition-all ${
                          state.textPosition === pos 
                            ? 'bg-primary/10 border-primary text-primary' 
                            : 'bg-white/5 border-transparent text-white/40 hover:bg-white/10'
                        }`}
                      >
                        {pos === "top" ? "أعلى" : pos === "center" ? "وسط" : "أسفل"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Vertical Offset */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-[10px]">
                    <span className="text-white/40 font-bold">إزاحة إضافية</span>
                    <span className="text-primary font-bold font-mono">{state.textVerticalOffset}px</span>
                  </div>
                  <input
                    type="range" min="-300" max="300" step="5"
                    value={state.textVerticalOffset}
                    onChange={(e) => updateState({ textVerticalOffset: Number(e.target.value) })}
                    className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer accent-primary"
                  />
                </div>

                {/* Font Weight */}
                <div className="space-y-2">
                  <span className="text-[10px] text-white/40 block font-bold">وزن الخط</span>
                  <div className="grid grid-cols-3 gap-2">
                    {[400, 700, 900].map((w) => (
                      <button
                        key={w}
                        onClick={() => updateState({ fontWeight: w })}
                        className={`py-2 rounded-lg border text-[10px] font-bold text-center transition-all ${
                          Number(state.fontWeight) === w 
                            ? 'bg-primary/10 border-primary text-primary' 
                            : 'bg-white/5 border-transparent text-white/40 hover:bg-white/10'
                        }`}
                      >
                        {w === 400 ? "خفيف" : w === 700 ? "عادي" : "عريض"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT: الشعارات وهوايات التواصل */}
            {activeLeftTab === "branding" && (
              <div className="flex flex-col gap-4">
                <span className="text-[10px] text-white/40 block mb-2">إعدادات العلامة المائية للشبكات:</span>
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-white/50 font-bold">حساب تيك توك</label>
                    <input 
                      type="text" 
                      placeholder="yaqeen.app"
                      value={state.tiktokHandle}
                      onChange={(e) => updateState({ tiktokHandle: e.target.value })}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-primary/50"
                      dir="ltr"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-white/50 font-bold">حساب انستقرام</label>
                    <input 
                      type="text" 
                      placeholder="yaqeen.app"
                      value={state.instaHandle}
                      onChange={(e) => updateState({ instaHandle: e.target.value })}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white outline-none focus:border-primary/50"
                      dir="ltr"
                    />
                  </div>
                </div>
              </div>
            )}
            
          </div>
        </div>

        {/* 3. CENTER VIEWPORT STAGE (Spacious, Centered, Oud-Amber Rim Atmosphere) */}
        <div className="flex-1 min-w-0 flex flex-col h-full bg-background/60 overflow-hidden relative">
          
          {/* Main Visual Preview Window wrapper */}
          <div className="flex-1 flex flex-col items-center justify-center p-4 xl:p-6 relative min-h-0">
            
            {/* Aspect Ratio Display and Time */}
            <div className="w-full max-w-[460px] flex items-center justify-between mb-2 text-[10px] text-muted-foreground font-bold px-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-1.5 py-0.5 bg-card border border-border rounded text-[9px] text-foreground">
                  {state.aspectRatio === "16:9" ? "1920 × 1080" : "720 × 1280"}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                  isOverThreeMinutes 
                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35' 
                    : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/35'
                }`}>
                  {formatDurationClock(totalDurationSeconds)} · {isOverThreeMinutes ? 'فيديو طويل (>3د)' : 'Shorts (≤3د)'}
                </span>
              </div>
              <span className="hidden xl:inline">معاينة حية</span>
            </div>

            {/* Video preview render container */}
            <div className="w-full flex-1 flex items-center justify-center relative min-h-0">
              <VideoPreview />
            </div>

          </div>
        </div>

        {/* 4. INSPECTOR PROPERTIES PANEL */}
        <aside className="w-[265px] xl:w-[300px] shrink-0 bg-card/95 border-r border-border flex flex-col overflow-hidden relative z-40">
          
          {/* Tabs at the top */}
          <div className="h-11 shrink-0 border-b border-border flex bg-secondary/60 p-1 gap-1">
            {[
              { id: "settings", label: "الإعدادات" },
              { id: "project", label: "المشروع" }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveRightTab(tab.id)}
                className={`flex-1 py-1 rounded-lg text-xs font-black transition-all ${
                  activeRightTab === tab.id 
                    ? "bg-card text-primary border border-border shadow-2xs" 
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Properties content area */}
          <div className="flex-1 overflow-y-auto no-scrollbar p-4 pb-16 flex flex-col gap-3.5">
            
            {activeRightTab === "settings" && (
              <div className="flex flex-col gap-3">
                
                {/* 1. Accordion Section: المحتوى */}
                <div className="border border-white/5 rounded-2xl overflow-hidden bg-white/[0.01]">
                  <button 
                    onClick={() => toggleSection("content")}
                    className="w-full flex items-center justify-between px-4 py-3.5 bg-white/[0.02] text-right font-black text-xs text-white"
                  >
                    <span>المحتوى والآيات</span>
                    <ChevronDown className={`w-4 h-4 text-white/40 transition-transform ${openSections.content ? "" : "rotate-180"}`} />
                  </button>
                  {openSections.content && (
                    <div className="p-4 flex flex-col gap-4 border-t border-white/5 bg-black/10">
                      {/* Surah dropdown */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] text-white/30 font-bold block">ابحث عن سورة</label>
                        <input
                          type="text"
                          placeholder="ابحث باسم السورة أو رقمها..."
                          value={surahQuery}
                          onChange={(e) => setSurahQuery(e.target.value)}
                          className="w-full bg-white/5 border border-white/10 p-3 rounded-xl text-xs text-white placeholder-white/30 outline-none focus:border-primary/30 mb-2"
                        />
                        <label className="text-[10px] text-white/30 font-bold block">السورة الكريمة</label>
                        <select 
                          value={state.surahId}
                          onChange={(e) => updateState({ surahId: e.target.value })}
                          className="w-full bg-white/5 border border-white/10 p-3 rounded-xl text-xs font-bold text-white outline-none"
                        >
                          {filteredSurahs.map((s) => (
                            <option key={s.id} value={s.id.toString()} className="bg-card text-foreground">
                              {s.id}. {s.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Start / End Ayahs */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="text-[10px] text-white/30 font-bold block">آية البداية</label>
                          <div className="flex items-center bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                            <button 
                              onClick={() => updateState({ startAyah: Math.max(1, state.startAyah - 1) })}
                              className="px-3 py-2 text-white/50 hover:text-white"
                            >
                              -
                            </button>
                            <input 
                              type="number" 
                              value={state.startAyah} 
                              onChange={(e) => { const v = Number(e.target.value); if (!isNaN(v)) updateState({ startAyah: Math.max(1, Math.min(maxVerses, v)) }); }}
                              className="w-full text-center bg-transparent outline-none text-xs font-bold font-mono text-white"
                            />
                            <button 
                              onClick={() => updateState({ startAyah: Math.min(maxVerses, state.startAyah + 1) })}
                              className="px-3 py-2 text-white/50 hover:text-white"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[10px] text-white/30 font-bold block">آية النهاية</label>
                          <div className="flex items-center bg-white/5 border border-white/10 rounded-xl overflow-hidden">
                            <button 
                              onClick={() => updateState({ endAyah: Math.max(state.startAyah, state.endAyah - 1) })}
                              className="px-3 py-2 text-white/50 hover:text-white"
                            >
                              -
                            </button>
                            <input 
                              type="number" 
                              value={state.endAyah} 
                              onChange={(e) => { const v = Number(e.target.value); if (!isNaN(v)) updateState({ endAyah: Math.max(state.startAyah, Math.min(maxVerses, v)) }); }}
                              className="w-full text-center bg-transparent outline-none text-xs font-bold font-mono text-white"
                            />
                            <button 
                              onClick={() => updateState({ endAyah: Math.min(maxVerses, state.endAyah + 1) })}
                              className="px-3 py-2 text-white/50 hover:text-white"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* ⏱️ بطاقة المدة الزمنية وتوافق يوتيوب شورتس (YouTube Shorts) */}
                      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-3.5 space-y-3 shadow-inner">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-primary" />
                            <span className="text-[11px] font-black text-white">مدة الفيديو المقدرة</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-mono font-black text-primary bg-primary/10 px-2 py-0.5 rounded-lg border border-primary/20">
                              {formatDurationClock(totalDurationSeconds)}
                            </span>
                            {isLoadingDuration && (
                              <Loader2 className="w-3 h-3 text-white/40 animate-spin" />
                            )}
                          </div>
                        </div>

                        {/* شريط قياس حد الـ 3 دقائق (180 ثانية) ليوتيوب شورتس */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[9px] font-bold">
                            <span className="text-white/40">{versesCount} آيات مختارة ({formatDurationDisplay(totalDurationSeconds)})</span>
                            <span className={isOverThreeMinutes ? "text-amber-400 font-black" : "text-emerald-400 font-bold"}>
                              حد شورتس: 03:00 ({Math.min(100, Math.round((totalDurationSeconds / 180) * 100))}%)
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden relative">
                            <div 
                              className={`h-full transition-all duration-500 rounded-full ${
                                isOverThreeMinutes ? "bg-amber-500" : "bg-emerald-500"
                              }`}
                              style={{ width: `${Math.min(100, (totalDurationSeconds / 180) * 100)}%` }}
                            />
                          </div>
                        </div>

                        {/* حالة التوافق مع YouTube Shorts */}
                        {!isOverThreeMinutes ? (
                          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            <div className="flex flex-col gap-0.5">
                              <span className="text-[10px] font-black text-emerald-300">
                                ✅ متوافق تماماً مع YouTube Shorts
                              </span>
                              <span className="text-[8.5px] text-emerald-400/80 leading-relaxed">
                                أقل من 3 دقائق ({formatDurationDisplay(totalDurationSeconds)}) — سينتشر كفيديو Short طولي مع أعلى تفاعل.
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-2">
                            <div className="flex items-start gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                              <div className="flex flex-col gap-0.5">
                                <span className="text-[10px] font-black text-amber-300">
                                  {versesCount >= 50 ? "🎥 فيديو طويل كامل لليوتيوب (+50 آية متاح بنجاح)" : "🎥 فيديو طويل لليوتيوب (أكثر من 3 دقائق)"}
                                </span>
                                <span className="text-[8.5px] text-amber-400/90 leading-relaxed">
                                  {versesCount >= 50 
                                    ? `تم اختيار ${versesCount} آية (${formatDurationDisplay(totalDurationSeconds)}). يدعم النظام إنتاج سور وتلاوات كاملة طويلة لليوتيوب بجودة عالية وبدون تقييد.`
                                    : `حد YouTube Shorts هو 3 دقائق. هذا الفيديو مدته ${formatDurationDisplay(totalDurationSeconds)} وسينشر كفيديو يوتيوب كامل.`}
                                </span>
                              </div>
                            </div>

                            {suggestedEndAyah >= state.startAyah && suggestedEndAyah < state.endAyah && (
                              <button
                                type="button"
                                onClick={() => updateState({ endAyah: suggestedEndAyah })}
                                className="w-full py-2 px-3 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 rounded-xl text-[10px] font-black flex items-center justify-center gap-1.5 transition-all active:scale-95 shadow-sm cursor-pointer"
                              >
                                <Scissors className="w-3.5 h-3.5" />
                                <span>✂️ تقليص تلقائي لـ Shorts (ضبط النهاية لآية {suggestedEndAyah})</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Accordion Section: الخلفية والمشهد */}
                <div className="border border-white/5 rounded-2xl overflow-hidden bg-white/[0.01]">
                  <button 
                    onClick={() => toggleSection("bg")}
                    className="w-full flex items-center justify-between px-4 py-3.5 bg-white/[0.02] text-right font-black text-xs text-white"
                  >
                    <span>الخلفية والمشهد</span>
                    <ChevronDown className={`w-4 h-4 text-white/40 transition-transform ${openSections.bg ? "" : "rotate-180"}`} />
                  </button>
                  {openSections.bg && (
                    <div className="p-4 flex flex-col gap-3 border-t border-white/5 bg-black/10 text-xs text-white/60">
                      <div className="flex justify-between items-center bg-white/5 p-2 rounded-xl border border-white/5">
                        <span>نوع المشهد:</span>
                        <span className="text-primary font-bold">
                          {(state.backgroundUrls || []).length > 1
                            ? `تتابع (${state.backgroundUrls?.length} مقاطع فيديو)`
                            : state.backgroundUrl.includes('.mp4') ? 'مقطع متحرك' : 'صورة ثابتة'}
                        </span>
                      </div>
                      {(state.backgroundUrls || []).length > 1 && (
                        <div className="p-2 rounded-lg bg-amber-400/10 border border-amber-400/20 text-[10px] text-amber-300 font-bold">
                          🛡️ نظام تسلسل الخلفيات نشط: سيتم تتابع {state.backgroundUrls?.length} فيديو تلقائياً طوال التلاوة.
                        </div>
                      )}
                      <button 
                        onClick={() => setActiveLeftTab(isAdmin ? "admin_studio" : "bg")}
                        className="w-full py-2 bg-primary/10 border border-primary/20 text-primary text-[10px] font-black rounded-lg"
                      >
                        {isAdmin ? "إدارة الخلفيات والتسلسل ←" : "تغيير الخلفية من المكتبة ←"}
                      </button>
                    </div>
                  )}
                </div>

                {/* 3. Accordion Section: الصوت والتلاوة */}
                <div className="border border-white/5 rounded-2xl overflow-hidden bg-white/[0.01]">
                  <button 
                    onClick={() => toggleSection("audio")}
                    className="w-full flex items-center justify-between px-4 py-3.5 bg-white/[0.02] text-right font-black text-xs text-white"
                  >
                    <span>الصوت والتلاوة</span>
                    <ChevronDown className={`w-4 h-4 text-white/40 transition-transform ${openSections.audio ? "" : "rotate-180"}`} />
                  </button>
                  {openSections.audio && (
                    <div className="p-4 flex flex-col gap-3 border-t border-white/5 bg-black/10 text-xs">
                      <div className="bg-white/5 p-3 rounded-xl border border-white/5 flex items-center justify-between">
                        <span className="text-white/40 font-bold">القارئ النشط:</span>
                        <span className="text-white font-bold">
                          {RECITERS.find(r => r.id === state.reciterId)?.name || state.reciterId}
                        </span>
                      </div>
                      <button 
                        onClick={() => setActiveLeftTab("audio")}
                        className="w-full py-2 bg-primary/10 border border-primary/20 text-primary text-[10px] font-black rounded-lg"
                      >
                        قائمة القراء الصوتيّة ←
                      </button>
                    </div>
                  )}
                </div>

                {/* 4. Accordion Section: تنسيق الخط والآيات */}
                <div className="border border-white/5 rounded-2xl overflow-hidden bg-white/[0.01]">
                  <button 
                    onClick={() => toggleSection("font")}
                    className="w-full flex items-center justify-between px-4 py-3.5 bg-white/[0.02] text-right font-black text-xs text-white"
                  >
                    <span>تنسيق الخط والآيات</span>
                    <ChevronDown className={`w-4 h-4 text-white/40 transition-transform ${openSections.font ? "" : "rotate-180"}`} />
                  </button>
                  {openSections.font && (
                    <div className="p-4 flex flex-col gap-4 border-t border-white/5 bg-black/10 text-xs text-white/70">
                      {/* Font family */}
                      <div className="space-y-1">
                        <label className="text-[10px] text-white/30 font-bold block">الخط المستخدم</label>
                        <span className="block font-bold text-white px-2 py-1 bg-white/5 rounded-lg border border-white/5 text-center font-arabic">
                          {state.fontFamily || "Amiri"}
                        </span>
                      </div>

                      {/* Font Color */}
                      <div className="space-y-2">
                        <label className="text-[10px] text-white/30 font-bold block">لون الخط</label>
                        <div className="flex items-center gap-3">
                          <input 
                            type="color" 
                            value={state.textColor}
                            onChange={(e) => updateState({ textColor: e.target.value })}
                            className="w-10 h-8 rounded-lg bg-transparent border border-white/10 cursor-pointer"
                          />
                          <input 
                            type="text" 
                            value={state.textColor}
                            onChange={(e) => updateState({ textColor: e.target.value })}
                            className="bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 w-full text-xs font-mono text-white outline-none"
                            dir="ltr"
                          />
                        </div>
                      </div>

                      <button 
                        onClick={() => setActiveLeftTab("texts")}
                        className="w-full py-2 bg-primary/10 border border-primary/20 text-primary text-[10px] font-black rounded-lg"
                      >
                        لوحة تعديل النصوص الكاملة ←
                      </button>
                    </div>
                  )}
                </div>

                {/* 5. Accordion Section: المؤثرات والحركة */}
                <div className="border border-white/5 rounded-2xl overflow-hidden bg-white/[0.01]">
                  <button 
                    onClick={() => toggleSection("effects")}
                    className="w-full flex items-center justify-between px-4 py-3.5 bg-white/[0.02] text-right font-black text-xs text-white"
                  >
                    <span>المؤثرات والحركة</span>
                    <ChevronDown className={`w-4 h-4 text-white/40 transition-transform ${openSections.effects ? "" : "rotate-180"}`} />
                  </button>
                  {openSections.effects && (
                    <div className="p-4 flex flex-col gap-2.5 border-t border-white/5 bg-black/10 text-xs">
                      <div className="flex justify-between items-center bg-white/5 p-2 rounded-xl">
                        <span className="text-white/40">الفلتر:</span>
                        <span className="text-white font-bold">{state.filter}</span>
                      </div>
                      <div className="flex justify-between items-center bg-white/5 p-2 rounded-xl">
                        <span className="text-white/40">حركة النص:</span>
                        <span className="text-white font-bold">{state.animation}</span>
                      </div>
                      <button 
                        onClick={() => setActiveLeftTab("effects")}
                        className="w-full py-2 bg-primary/10 border border-primary/20 text-primary text-[10px] font-black rounded-lg mt-1"
                      >
                        مكتبة المؤثرات الحركية ←
                      </button>
                    </div>
                  )}
                </div>

                {/* 6. Accordion Section: الموجة الصوتية */}
                <div className="border border-white/5 rounded-2xl overflow-hidden bg-white/[0.01]">
                  <button 
                    onClick={() => toggleSection("visualizer")}
                    className="w-full flex items-center justify-between px-4 py-3.5 bg-white/[0.02] text-right font-black text-xs text-white"
                  >
                    <span>الموجة الصوتية (Visualizer)</span>
                    <ChevronDown className={`w-4 h-4 text-white/40 transition-transform ${openSections.visualizer ? "" : "rotate-180"}`} />
                  </button>
                  {openSections.visualizer && (
                    <div className="p-4 flex flex-col gap-4 border-t border-white/5 bg-black/10 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-white/50 font-bold">تفعيل ذبذبة الصوت</span>
                        <button 
                          onClick={() => updateState({ showVisualizer: !state.showVisualizer })}
                          className={`w-11 h-6 rounded-full transition-colors relative border border-white/5 ${state.showVisualizer ? 'bg-primary' : 'bg-white/10'}`}
                        >
                          <div className={`w-4 h-4 rounded-full bg-white absolute top-0.5 transition-all ${state.showVisualizer ? 'left-1' : 'left-5'}`} />
                        </button>
                      </div>

                      {state.showVisualizer && (
                        <div className="space-y-3 animate-in fade-in duration-300">
                          {/* Visualizer Style */}
                          <div className="space-y-1">
                            <label className="text-[10px] text-white/30 font-bold block">شكل الذبذبات</label>
                            <div className="grid grid-cols-3 gap-2">
                              {["bars", "wave", "dots"].map((s) => (
                                <button
                                  key={s}
                                  onClick={() => updateState({ visualizerStyle: s as any })}
                                  className={`py-1 rounded border text-[9px] font-bold text-center transition-all ${
                                    state.visualizerStyle === s 
                                      ? 'bg-primary/20 border-primary text-primary' 
                                      : 'bg-white/5 border-transparent text-white/40'
                                  }`}
                                >
                                  {s === "bars" ? "أعمدة" : s === "wave" ? "موجة" : "نقاط"}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Visualizer Color */}
                          <div className="space-y-2">
                            <label className="text-[10px] text-white/30 font-bold block font-arabic">لون الموجات</label>
                            <div className="flex gap-2">
                              {['#ffffff', '#FFD700', '#D4AF37', '#00E5FF', '#F43F5E', '#22C55E'].map((c) => (
                                <button
                                  key={c}
                                  onClick={() => updateState({ visualizerColor: c })}
                                  style={{ backgroundColor: c }}
                                  className={`w-6 h-6 rounded-full border transition-all ${
                                    state.visualizerColor === c 
                                      ? 'border-white scale-110 ring-2 ring-white/10' 
                                      : 'border-transparent hover:scale-105'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 7. Accordion Section: الهوية والعلامة المائية */}
                <div className="border border-white/5 rounded-2xl overflow-hidden bg-white/[0.01]">
                  <button 
                    onClick={() => toggleSection("branding")}
                    className="w-full flex items-center justify-between px-4 py-3.5 bg-white/[0.02] text-right font-black text-xs text-white"
                  >
                    <span>الهوية والعلامة المائية</span>
                    <ChevronDown className={`w-4 h-4 text-white/40 transition-transform ${openSections.branding ? "" : "rotate-180"}`} />
                  </button>
                  {openSections.branding && (
                    <div className="p-4 flex flex-col gap-2 border-t border-white/5 bg-black/10 text-xs">
                      {state.tiktokHandle && (
                        <div className="flex justify-between items-center bg-white/5 p-2 rounded-lg">
                          <span className="text-white/40">تيك توك:</span>
                          <span className="text-white font-mono">@{state.tiktokHandle}</span>
                        </div>
                      )}
                      {state.instaHandle && (
                        <div className="flex justify-between items-center bg-white/5 p-2 rounded-lg">
                          <span className="text-white/40">انستقرام:</span>
                          <span className="text-white font-mono">@{state.instaHandle}</span>
                        </div>
                      )}
                      <button 
                        onClick={() => setActiveLeftTab("branding")}
                        className="w-full py-2 bg-primary/10 border border-primary/20 text-primary text-[10px] font-black rounded-lg mt-1"
                      >
                        تعديل يوزرات التواصل ←
                      </button>
                    </div>
                  )}
                </div>

                {/* 8. Accordion Section: إعدادات متقدمة */}
                <div className="border border-white/5 rounded-2xl overflow-hidden bg-white/[0.01]">
                  <button 
                    onClick={() => toggleSection("advanced")}
                    className="w-full flex items-center justify-between px-4 py-3.5 bg-white/[0.02] text-right font-black text-xs text-white"
                  >
                    <span>إعدادات متقدمة</span>
                    <ChevronDown className={`w-4 h-4 text-white/40 transition-transform ${openSections.advanced ? "" : "rotate-180"}`} />
                  </button>
                  {openSections.advanced && (
                    <div className="p-4 flex flex-col gap-3 border-t border-white/5 bg-black/10 text-xs text-white/40">
                      <div className="flex items-center gap-2">
                        <Info className="w-4 h-4 text-primary shrink-0" />
                        <span>تقنية تسريع تصدير الفيديوهات الحية مُفعلة تلقائياً.</span>
                      </div>
                    </div>
                  )}
                </div>

              </div>
            )}



            {activeRightTab === "project" && (
              <div className="flex flex-col gap-4 text-xs">
                <div className="space-y-1.5">
                  <span className="text-[10px] text-white/40 font-bold block font-arabic">اسم المشروع</span>
                  <input 
                    type="text" 
                    defaultValue="مشروع قرآن تيك توك 1" 
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white outline-none focus:border-primary/50"
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-[10px] text-white/40 font-bold block font-arabic">الوصف المرجعي</span>
                  <textarea 
                    defaultValue="مقطع دعوي مخصص لمنصة تيك توك وتويتر مع تلاوة الشيخ المنشاوي." 
                    rows={4}
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-4 text-white outline-none focus:border-primary/50"
                  />
                </div>
              </div>
            )}

            {/* Bottom Templates Showcase (Clean 2-Column Sanctuary Grid) */}
            <div className="mt-4 pt-4 border-t border-border space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black text-muted-foreground">القوالب السريعة</span>
                <button
                  type="button"
                  onClick={() => setActiveLeftTab("templates")}
                  className="text-[10px] text-primary font-black hover:underline"
                >
                  عرض الكل
                </button>
              </div>
              
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "brainrot_detox", name: "علاج التعفن الدماغي", active: state.videoTemplate === "brainrot_detox", img: "https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=200&h=150&q=80" },
                  { id: "minshawi_player", name: "تصميم المنشاوي", active: state.videoTemplate === "minshawi_player", img: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782848606/%D9%85%D9%86%D8%B4%D8%A7%D9%88%D9%8A_filgf2.jpg" },
                  { id: "dossary_player", name: "تصميم الدوسري", active: state.videoTemplate === "dossary_player", img: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782863138/Sheikh_Yasser_Al_Dosari_qm0gsf.jpg" },
                  { id: "basit_player", name: "تصميم عبد الباسط", active: state.videoTemplate === "basit_player", img: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782848606/%D9%85%D9%86%D8%B4%D8%A7%D9%88%D9%8A_filgf2.jpg" },
                  { id: "youssef_player", name: "تصميم يوسف", active: state.videoTemplate === "youssef_player", img: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1783004228/Untitled_design_zawi7h.png" },
                  { id: "default", name: "كلاسيك", active: state.videoTemplate === "default" || !state.videoTemplate, img: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=200&h=150&q=80" }
                ].map((temp) => (
                  <button
                    key={temp.id}
                    type="button"
                    onClick={() => {
                      if (temp.id === "brainrot_detox") {
                        updateState({
                          videoTemplate: "brainrot_detox",
                          textColor: "#ffffff",
                          fontFamily: "Amiri",
                          filter: "none",
                          overlay: "none",
                          showVisualizer: false,
                          backgroundUrl: state.backgroundUrl || "/mushaf-bg.jpg.png",
                        });
                      } else if (temp.id === "minshawi_player") {
                        updateState({
                          videoTemplate: "minshawi_player",
                          textColor: "#FFD700",
                          fontFamily: "Amiri",
                          filter: "none",
                          overlay: "none",
                          backgroundUrl: state.backgroundUrl || "",
                        });
                      } else if (temp.id === "dossary_player") {
                        updateState({
                          videoTemplate: "dossary_player",
                          textColor: "#ffffff",
                          fontFamily: "Noto Naskh Arabic",
                          filter: "none",
                          overlay: "none",
                          backgroundUrl: state.backgroundUrl || "",
                        });
                      } else if (temp.id === "basit_player") {
                        updateState({
                          videoTemplate: "basit_player",
                          textColor: "#ffffff",
                          fontFamily: "Noto Naskh Arabic",
                          filter: "none",
                          overlay: "none",
                          backgroundUrl: state.backgroundUrl || "",
                        });
                      } else if (temp.id === "youssef_player") {
                        updateState({
                          videoTemplate: "youssef_player",
                          textColor: "#1a0f00",
                          fontFamily: "Amiri",
                          filter: "none",
                          overlay: "none",
                          backgroundUrl: state.backgroundUrl || "",
                        });
                      } else {
                        updateState({
                          videoTemplate: "default",
                          fontFamily: "Amiri",
                          backgroundUrl: state.backgroundUrl || "/mushaf-bg.jpg.png",
                        });
                      }
                    }}
                    className={`force-dark group relative h-16 rounded-xl overflow-hidden border transition-all ${
                      temp.active 
                        ? "border-accent ring-1 ring-accent/50 shadow-sm" 
                        : "border-border hover:border-accent/50"
                    }`}
                  >
                    <img src={temp.img} alt={temp.name} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/60 group-hover:bg-black/45 transition-colors" />
                    <span className="absolute bottom-1.5 right-2 left-2 text-[10px] font-black text-white text-right truncate">{temp.name}</span>
                    {temp.active && (
                      <div className="absolute top-1.5 left-1.5 w-4 h-4 rounded-full bg-primary flex items-center justify-center text-primary-foreground">
                        <Check className="w-2.5 h-2.5 stroke-[3.5px]" />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Brainrot Detox Options in Timeline Editor */}
            {state.videoTemplate === "brainrot_detox" && (
              <div className="bg-primary/8 border border-primary/25 rounded-2xl p-3.5 mt-2 space-y-3">
                <div className="flex items-center justify-between pb-1.5 border-b border-primary/20">
                  <span className="text-[11px] font-black text-primary font-arabic">خيارات علاج التعفن الدماغي</span>
                </div>

                {/* 1. Toggle Title */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-foreground font-arabic">إظهار كلمة (علاج التعفن الدماغي)</span>
                    <button
                      type="button"
                      onClick={() => updateState({ showDetoxTitle: state.showDetoxTitle === false ? true : false })}
                      className={`w-10 h-5 rounded-full transition-colors p-0.5 flex items-center ${state.showDetoxTitle !== false ? 'bg-primary justify-end' : 'bg-secondary border border-border justify-start'}`}
                    >
                      <div className="w-3.5 h-3.5 rounded-full bg-white shadow-sm" />
                    </button>
                  </div>
                  {state.showDetoxTitle !== false && (
                    <input
                      type="text"
                      value={state.detoxTitleText || "علاج التعفن الدماغي"}
                      onChange={(e) => updateState({ detoxTitleText: e.target.value })}
                      className="w-full bg-background border border-border rounded-lg px-2.5 py-1.5 text-[11px] text-foreground font-arabic outline-none focus:border-primary"
                    />
                  )}
                </div>

                {/* 2. Toggle Timer */}
                <div className="flex items-center justify-between pt-1.5 border-t border-border/60">
                  <span className="text-[11px] text-foreground font-arabic">إظهار العدّاد التنازلي بالثواني</span>
                  <button
                    type="button"
                    onClick={() => updateState({ showDetoxTimer: state.showDetoxTimer === false ? true : false })}
                    className={`w-10 h-5 rounded-full transition-colors p-0.5 flex items-center ${state.showDetoxTimer !== false ? 'bg-primary justify-end' : 'bg-secondary border border-border justify-start'}`}
                  >
                    <div className="w-3.5 h-3.5 rounded-full bg-white shadow-sm" />
                  </button>
                </div>

                {/* 3. Toggle Progress Bar */}
                <div className="flex items-center justify-between pt-1.5 border-t border-border/60">
                  <span className="text-[11px] text-foreground font-arabic">إظهار شريط تقدم الوقت</span>
                  <button
                    type="button"
                    onClick={() => updateState({ showDetoxProgressBar: state.showDetoxProgressBar === false ? true : false })}
                    className={`w-10 h-5 rounded-full transition-colors p-0.5 flex items-center ${state.showDetoxProgressBar !== false ? 'bg-primary justify-end' : 'bg-secondary border border-border justify-start'}`}
                  >
                    <div className="w-3.5 h-3.5 rounded-full bg-white shadow-sm" />
                  </button>
                </div>

                {/* 4. Toggle Verses */}
                <div className="flex items-center justify-between pt-1.5 border-t border-border/60">
                  <span className="text-[11px] text-foreground font-arabic">إظهار نص الآيات القرآني بالأسفل</span>
                  <button
                    type="button"
                    onClick={() => updateState({ showVerseText: state.showVerseText ? false : true })}
                    className={`w-10 h-5 rounded-full transition-colors p-0.5 flex items-center ${state.showVerseText ? 'bg-primary justify-end' : 'bg-secondary border border-border justify-start'}`}
                  >
                    <div className="w-3.5 h-3.5 rounded-full bg-white shadow-sm" />
                  </button>
                </div>
              </div>
            )}

            {/* Live Export Details & Primary Export CTA */}
            <div className="bg-secondary/60 border border-border rounded-2xl p-4 mt-3 space-y-3.5">
              <span className="text-[11px] font-black text-muted-foreground block border-b border-border pb-1.5">معلومات التصدير الفعلية</span>
              
              <div className="grid grid-cols-2 gap-y-2 text-[11px] text-muted-foreground">
                <div className="flex justify-between pl-2">
                  <span>المدة:</span>
                  <span className="font-bold text-foreground font-mono">{formatDurationClock(totalDurationSeconds)}</span>
                </div>
                <div className="flex justify-between pr-2 border-r border-border">
                  <span>الدقة:</span>
                  <span className="font-bold text-foreground font-mono">
                    {state.aspectRatio === "16:9" ? "1920×1080" : "720×1280"}
                  </span>
                </div>
                <div className="flex justify-between pl-2">
                  <span>الإطارات:</span>
                  <span className="font-bold text-foreground font-mono">30 FPS</span>
                </div>
                <div className="flex justify-between pr-2 border-r border-border">
                  <span>الحجم التقريبي:</span>
                  <span className="font-bold text-primary font-mono">
                    ~ {Math.max(3, Math.round(totalDurationSeconds * 0.35))} MB
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenRender}
                className="w-full py-3.5 bg-primary hover:brightness-110 text-primary-foreground font-black text-xs rounded-xl shadow-sm flex items-center justify-center gap-2 transition-all active:scale-95"
              >
                <Download className="w-4 h-4" />
                <span>بدء تصدير الفيديو</span>
              </button>
            </div>

          </div>

        </aside>

      </div>

    </div>
  );
}
