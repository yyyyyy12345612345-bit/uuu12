"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import { useEditor } from "@/store/useEditor";
import { useTheme } from "@/components/ThemeProvider";
import { RECITERS } from "@/data/reciters";
import {
  STUDIO_SOLID_COLORS,
  STUDIO_GRADIENTS,
  STUDIO_FILTERS,
  STUDIO_OVERLAYS,
  STUDIO_ANIMATIONS,
  STUDIO_FONTS,
  STUDIO_TEMPLATES,
  STUDIO_TEXT_COLORS,
  STUDIO_AYAH_DECORATIONS,
  STUDIO_BG_CATEGORIES,
  STUDIO_CATEGORY_MAP,
  normalizeArabicSearch,
  getTemplateStateUpdates,
} from "@/data/studioPresets";
import { useCustomBackgrounds } from "@/hooks/useCustomBackgrounds";
import { useUserPlan } from "@/hooks/useUserPlan";
import surahsData from "@/data/surahs.json";
import { VideoPreview } from "@/components/VideoPreview";
import { AyahSearchModal } from "./AyahSearchModal";
import { useSurahData } from "@/hooks/useSurahData";
import {
  fetchBatchVerseDurations,
  estimateVerseDurationFallback,
} from "@/lib/quranUtils";
import { auth } from "@/lib/firebase";
import { onAuthStateChanged, type User as FirebaseUser } from "firebase/auth";
import {
  ImageIcon,
  SlidersHorizontal,
  Type,
  LayoutTemplate,
  Music,
  ArrowLeftRight,
  FileText,
  Bookmark,
  Sun,
  Moon,
  Cloud,
  RotateCcw,
  RotateCw,
  Play,
  Pause,
  Heart,
  Volume2,
  Scissors,
  Layers,
  Plus,
  Minus,
  Lock,
  Search,
  Loader2,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Clock,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Film,
  Smartphone,
  Monitor,
  SkipBack,
  SkipForward,
  Maximize2,
  Minimize2,
  Zap,
  RefreshCw,
  BookOpen,
  AudioLines,
  Palette,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
} from "lucide-react";

interface TimelineVideoEditorProps {
  onOpenSubscription: () => void;
  onOpenRender: () => void;
}

const FILTER_PREVIEW_THUMB =
  "https://images.unsplash.com/photo-1519817650390-64a93db51149?auto=format&fit=crop&w=220&h=140&q=70";

export function TimelineVideoEditor({
  onOpenSubscription,
  onOpenRender,
}: TimelineVideoEditorProps) {
  const { state, updateState } = useEditor();
  const { theme, toggleTheme } = useTheme();
  const { isFeatureLocked } = useUserPlan();
  const { backgrounds, videos } = useCustomBackgrounds();

  // Verified Admin Access (canonical emails + verified or custom claim)
  const [currentAuthUser, setCurrentAuthUser] = useState<FirebaseUser | null>(
    () => auth?.currentUser || null
  );
  const [hasAdminClaim, setHasAdminClaim] = useState(false);

  useEffect(() => {
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, (u) => setCurrentAuthUser(u));
    return () => unsub();
  }, []);

  useEffect(() => {
    let active = true;
    if (!currentAuthUser) {
      setHasAdminClaim(false);
      return;
    }
    currentAuthUser
      .getIdTokenResult()
      .then((res) => {
        if (active) setHasAdminClaim(res?.claims?.admin === true);
      })
      .catch(() => {
        if (active) setHasAdminClaim(false);
      });
    return () => {
      active = false;
    };
  }, [currentAuthUser]);

  const isAdmin = useMemo(() => {
    if (!currentAuthUser) return false;
    if (hasAdminClaim) return true;
    const email = (currentAuthUser.email || "").toLowerCase();
    return Boolean(
      currentAuthUser.emailVerified &&
        ["youssefosama@gmail.com", "youssef@yaqeen.app"].includes(email)
    );
  }, [currentAuthUser, hasAdminClaim]);

  // Real Undo/Redo History Stack (30 steps)
  const historyRef = useRef<string[]>([]);
  const futureRef = useRef<string[]>([]);
  const isRestoringRef = useRef(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  useEffect(() => {
    if (isRestoringRef.current) {
      isRestoringRef.current = false;
      return;
    }
    const snap = JSON.stringify({
      surahId: state.surahId,
      startAyah: state.startAyah,
      endAyah: state.endAyah,
      reciterId: state.reciterId,
      backgroundUrl: state.backgroundUrl,
      backgroundFit: state.backgroundFit,
      videoTemplate: state.videoTemplate,
      textColor: state.textColor,
      fontSize: state.fontSize,
      fontWeight: state.fontWeight,
      fontFamily: state.fontFamily,
      filter: state.filter,
      overlay: state.overlay,
      animation: state.animation,
      textPosition: state.textPosition,
      textVerticalOffset: state.textVerticalOffset,
      ayahDecoration: state.ayahDecoration,
      aspectRatio: state.aspectRatio,
      showVerseText: state.showVerseText,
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
    state.surahId,
    state.startAyah,
    state.endAyah,
    state.reciterId,
    state.backgroundUrl,
    state.backgroundFit,
    state.videoTemplate,
    state.textColor,
    state.fontSize,
    state.fontWeight,
    state.fontFamily,
    state.filter,
    state.overlay,
    state.animation,
    state.textPosition,
    state.textVerticalOffset,
    state.ayahDecoration,
    state.aspectRatio,
    state.showVerseText,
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

  // Playback & Live Timeline Sync with VideoPreview
  const [isPlaying, setIsPlaying] = useState(false);
  const [activePreviewAyah, setActivePreviewAyah] = useState(state.startAyah);
  const [ayahCurrentTime, setAyahCurrentTime] = useState(0);
  const [ayahDuration, setAyahDuration] = useState(0);
  const [isTimelineCollapsed, setIsTimelineCollapsed] = useState(false);

  useEffect(() => {
    setActivePreviewAyah(state.startAyah);
    setAyahCurrentTime(0);
  }, [state.startAyah, state.surahId]);

  useEffect(() => {
    const handlePlayState = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail && typeof detail.isPlaying === "boolean") {
        setIsPlaying(detail.isPlaying);
      }
    };
    const handleAyahChanged = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail) return;
      if (typeof detail.ayahId === "number") setActivePreviewAyah(detail.ayahId);
      if (typeof detail.currentTime === "number") setAyahCurrentTime(detail.currentTime);
      if (typeof detail.duration === "number") setAyahDuration(detail.duration);
    };
    window.addEventListener("preview_play_state_changed", handlePlayState);
    window.addEventListener("preview_ayah_changed", handleAyahChanged);
    return () => {
      window.removeEventListener("preview_play_state_changed", handlePlayState);
      window.removeEventListener("preview_ayah_changed", handleAyahChanged);
    };
  }, []);

  // Studio Keyboard Shortcuts (Ctrl+Z, Ctrl+Shift+Z, Space)
  const undoRef = useRef(handleUndo);
  const redoRef = useRef(handleRedo);
  undoRef.current = handleUndo;
  redoRef.current = handleRedo;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redoRef.current();
        else undoRef.current();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redoRef.current();
      } else if (e.code === "Space") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("toggle_preview_play"));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Surah search & active surah metadata
  const [isAyahSearchOpen, setIsAyahSearchOpen] = useState(false);
  const [surahQuery, setSurahQuery] = useState("");
  const currentSurahMeta = useMemo(
    () => surahsData.find((s) => s.id.toString() === state.surahId) || surahsData[0],
    [state.surahId]
  );

  const filteredSurahs = useMemo(() => {
    const cleanSearch = normalizeArabicSearch(surahQuery);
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
  }, [surahQuery]);

  // Navigation & Inspector States
  const [activeLeftTab, setActiveLeftTab] = useState<string>("bg");
  const [activeRightTab, setActiveRightTab] = useState<"settings" | "project">("settings");
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    content: true,
    templates: true,
    bg: false,
    audio: false,
    font: false,
    effects: false,
    visualizer: false,
    branding: false,
    advanced: false,
  });

  // Backgrounds filter states
  const [bgMode, setBgMode] = useState<"library" | "videos" | "colors">("library");
  const [librarySearch, setLibrarySearch] = useState("");
  const [libraryCategory, setLibraryCategory] = useState("الكل");
  const [bgVisibleLimit, setBgVisibleLimit] = useState(48);

  useEffect(() => {
    setBgVisibleLimit(48);
  }, [bgMode, libraryCategory, librarySearch]);

  const isVideoLocked = isFeatureLocked("video_bg");

  const filteredLibrary = useMemo(() => {
    if (bgMode === "colors") return [];
    const normalizedSearch = normalizeArabicSearch(librarySearch);
    const sourceList = bgMode === "library" ? backgrounds : videos;
    return sourceList.filter((item) => {
      const itemTags = item.tags?.map((t) => normalizeArabicSearch(t)) || [];
      const matchesCategory =
        libraryCategory === "الكل" ||
        item.tags?.some((tag) =>
          (STUDIO_CATEGORY_MAP[libraryCategory] || []).some((catTag) =>
            normalizeArabicSearch(tag).includes(normalizeArabicSearch(catTag))
          )
        );
      const matchesSearch =
        !normalizedSearch || itemTags.some((tag) => tag.includes(normalizedSearch));
      return matchesCategory && matchesSearch;
    });
  }, [libraryCategory, librarySearch, bgMode, backgrounds, videos]);

  const isPlayerTemplate =
    ["dossary_player", "minshawi_player", "youssef_player", "basit_player"].includes(
      state.videoTemplate || ""
    ) || (state.videoTemplate || "").endsWith("_player");

  // Filter Preview Thumbnail (uses active image bg if available, else crisp mosque fallback)
  const filterPreviewImg = useMemo(() => {
    const url = state.backgroundUrl || "";
    if (
      url &&
      !url.startsWith("color:") &&
      !url.startsWith("gradient:") &&
      !url.match(/\.(mp4|webm|mov)(\?|$)/i)
    ) {
      return url.includes("pexels.com")
        ? `${url.split("?")[0]}?auto=compress&cs=tinysrgb&fit=crop&h=140&w=220`
        : url;
    }
    return FILTER_PREVIEW_THUMB;
  }, [state.backgroundUrl]);

  // Reciters filter
  const [reciterSearch, setReciterSearch] = useState("");
  const videoReciters = useMemo(() => {
    const cleanSearch = normalizeArabicSearch(reciterSearch);
    return RECITERS.filter((r) => {
      const isAvailable =
        !!r.everyAyahFolder || r.id === "omar_diaa" || (isAdmin && r.isSpecialAdmin);
      if (!isAvailable) return false;
      if (!cleanSearch) return true;
      return normalizeArabicSearch(r.name).includes(cleanSearch);
    });
  }, [reciterSearch, isAdmin]);

  const activeReciter = useMemo(
    () => RECITERS.find((r) => r.id === state.reciterId),
    [state.reciterId]
  );

  // Sync maxVerses bounds
  const [maxVerses, setMaxVerses] = useState(7);
  useEffect(() => {
    const surah = surahsData.find((s) => s.id.toString() === state.surahId);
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

  // Live Verse Audio Durations & YouTube Shorts Check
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
        setVerseDurations((prev) => ({ ...prev, ...newDurations }));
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

  // Verse clips array for the interactive NLE Timeline
  const timelineClips = useMemo(() => {
    const start = state.startAyah;
    const end = Math.max(start, state.endAyah);
    const versesMap = new Map((surahData?.verses || []).map((v) => [v.id, v]));
    const clips: Array<{ id: number; text: string; duration: number; startOffset: number }> = [];
    let offset = 0;
    for (let id = start; id <= end; id++) {
      const v = versesMap.get(id);
      const cacheKey = `${state.reciterId}_${state.surahId}_${id}`;
      const dur =
        verseDurations[cacheKey] ||
        (v
          ? estimateVerseDurationFallback(v.text, state.reciterId)
          : state.reciterId.includes("mjwd")
          ? 24
          : 10);
      clips.push({ id, text: v?.text || "", duration: Math.max(1.5, dur), startOffset: offset });
      offset += Math.max(1.5, dur);
    }
    return clips;
  }, [surahData, state.startAyah, state.endAyah, state.reciterId, state.surahId, verseDurations]);

  const { totalDurationSeconds, isOverThreeMinutes, suggestedEndAyah, versesCount } =
    useMemo(() => {
      const vCount = Math.max(1, state.endAyah - state.startAyah + 1);
      const totalSec = timelineClips.reduce((acc, c) => acc + c.duration, 0);

      let runningSec = 0;
      let suggested = state.startAyah;
      for (const c of timelineClips) {
        if (runningSec + c.duration <= 179) {
          runningSec += c.duration;
          suggested = c.id;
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
    }, [timelineClips, state.startAyah, state.endAyah]);

  // Live Elapsed Time across timeline
  const totalElapsedSeconds = useMemo(() => {
    const activeClip = timelineClips.find((c) => c.id === activePreviewAyah);
    if (!activeClip) return 0;
    return Math.min(totalDurationSeconds, activeClip.startOffset + ayahCurrentTime);
  }, [timelineClips, activePreviewAyah, ayahCurrentTime, totalDurationSeconds]);

  const formatDurationDisplay = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    if (mins === 0) return `${secs} ثانية`;
    if (secs === 0) return `${mins} دقيقة`;
    return `${mins}د ${secs}ث`;
  };

  const formatDurationClock = (totalSec: number) => {
    const s = Math.max(0, Math.round(totalSec));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const toggleSection = (section: string) => {
    setOpenSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const handleResetDesign = () => {
    updateState({
      videoTemplate: "default",
      filter: "none",
      overlay: "none",
      animation: "fade",
      fontFamily: "Amiri",
      fontSize: 50,
      fontWeight: 700,
      textColor: "#ffffff",
      textPosition: "center",
      textVerticalOffset: 0,
      ayahDecoration: "bracket1",
      showVerseText: true,
      showVisualizer: true,
      visualizerStyle: "bars",
      visualizerColor: "#D4AF37",
      backgroundFit: "cover",
    });
  };

  const leftTabs = [
    ...(isAdmin ? [{ id: "admin_studio", label: "الإدمن", icon: ShieldCheck }] : []),
    { id: "bg", label: "الخلفيات", icon: ImageIcon },
    { id: "templates", label: "القوالب", icon: LayoutTemplate },
    { id: "audio", label: "القراء", icon: Music },
    { id: "texts", label: "النصوص", icon: FileText },
    { id: "fonts", label: "الخطوط", icon: Type },
    { id: "effects", label: "المؤثرات", icon: SlidersHorizontal },
    { id: "transitions", label: "الحركة", icon: ArrowLeftRight },
    { id: "elements", label: "الزخارف", icon: Layers },
    { id: "branding", label: "الهوية", icon: Bookmark },
    { id: "donation", label: "دعم", icon: Heart },
  ];

  const isWide = state.aspectRatio === "16:9";
  const activeFilterLabel =
    STUDIO_FILTERS.find((f) => f.id === state.filter)?.label || "أصلي";
  const activeOverlayLabel =
    STUDIO_OVERLAYS.find((o) => o.id === state.overlay)?.label || "بدون";
  const activeAnimationLabel =
    STUDIO_ANIMATIONS.find((a) => a.id === state.animation)?.label || "تلاشي ناعم";
  const activeTemplateMeta =
    STUDIO_TEMPLATES.find((t) => t.id === (state.videoTemplate || "default")) ||
    STUDIO_TEMPLATES[0];

  return (
    <div className="flex flex-col w-full h-full bg-background text-foreground font-arabic overflow-hidden select-none transition-colors duration-300">
      <AyahSearchModal
        isOpen={isAyahSearchOpen}
        onClose={() => setIsAyahSearchOpen(false)}
      />

      {/* ════════════════════════════════════════════════════════════════
          1. TOP STUDIO COMMAND BAR (Precision Broadcast Sanctuary HUD)
         ════════════════════════════════════════════════════════════════ */}
      <header className="h-14 shrink-0 bg-card/95 backdrop-blur-xl border-b border-border flex items-center justify-between px-4 xl:px-5 z-[100] gap-3">
        {/* Right: Brand + Active Project Context + History */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
              <Film className="w-4 h-4" strokeWidth={2} />
            </div>
            <div className="text-right hidden xl:block">
              <span className="text-xs font-black text-foreground block leading-tight">
                استوديو يقين
              </span>
              <span className="text-[10px] font-bold text-muted-foreground flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-primary inline-block" />
                حفظ تلقائي نشط
              </span>
            </div>
          </div>

          <div className="h-5 w-px bg-border shrink-0" />

          {/* Active Surah Pill -> Opens Ayah Search */}
          <button
            type="button"
            onClick={() => setIsAyahSearchOpen(true)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-secondary/80 hover:bg-secondary border border-border text-xs font-bold text-foreground transition-all active:scale-[0.98] max-w-[210px]"
            title="بحث نصي داخل آيات القرآن الكريم"
          >
            <Search className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="truncate">
              {currentSurahMeta?.name} · {state.startAyah}–{state.endAyah}
            </span>
          </button>

          {/* Undo / Redo */}
          <div className="flex items-center bg-secondary/70 border border-border rounded-xl p-0.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              title="تراجع (Ctrl+Z)"
              className="p-1.5 rounded-lg text-foreground/75 hover:text-foreground hover:bg-card disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-3.5 bg-border" />
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              title="إعادة (Ctrl+Shift+Z)"
              className="p-1.5 rounded-lg text-foreground/75 hover:text-foreground hover:bg-card disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition-all"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center: Format Switcher + Resolution + Live Shorts Clock */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center bg-secondary/80 border border-border rounded-xl p-0.5">
            <button
              type="button"
              onClick={() => updateState({ aspectRatio: "9:16" })}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black transition-all ${
                !isWide
                  ? "bg-card text-foreground shadow-2xs border border-border/80"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="طولي 9:16 (شورتس / ريلز / تيك توك)"
            >
              <Smartphone className="w-3.5 h-3.5 text-accent" />
              <span>9:16</span>
            </button>
            <button
              type="button"
              onClick={() => updateState({ aspectRatio: "16:9" })}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black transition-all ${
                isWide
                  ? "bg-card text-foreground shadow-2xs border border-border/80"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="عرضي 16:9 (يوتيوب كامل)"
            >
              <Monitor className="w-3.5 h-3.5 text-primary" />
              <span>16:9</span>
            </button>
          </div>

          <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-secondary/60 border border-border text-[11px] font-mono font-bold text-muted-foreground">
            <span>{isWide ? "1920×1080" : "720×1280"}</span>
          </div>

          <div className="flex items-center gap-2 bg-secondary/80 px-3 py-1.5 rounded-xl border border-border text-[11px]">
            <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="font-mono font-black text-foreground">
              {formatDurationClock(totalDurationSeconds)}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${
                isOverThreeMinutes
                  ? "bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/30"
                  : "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
              }`}
            >
              {isOverThreeMinutes ? "فيديو طويل" : "Shorts"}
            </span>
          </div>
        </div>

        {/* Left: Preview + Theme + Primary Export */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("toggle_preview_play"))}
            className="flex items-center gap-1.5 px-3 py-2 bg-secondary hover:bg-secondary/80 border border-border rounded-xl text-xs font-black text-foreground transition-all active:scale-95"
            title="تشغيل / إيقاف المعاينة (Space)"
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
            onClick={toggleTheme}
            className="p-2 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-foreground transition-all active:scale-95"
            title={theme === "dark" ? "تفعيل الوضع النهاري" : "تفعيل الوضع الليلي"}
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-accent" />
            ) : (
              <Moon className="w-4 h-4 text-primary" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenRender}
            className="flex items-center gap-2 px-4 py-2 bg-primary hover:brightness-110 text-primary-foreground rounded-xl text-xs font-black shadow-sm active:scale-[0.98] transition-all whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>تصدير الفيديو</span>
          </button>
        </div>
      </header>

      {/* ════════════════════════════════════════════════════════════════
          2. MAIN WORKSPACE: TOOL RAIL + ASSET DRAWER + STAGE/TIMELINE + INSPECTOR
         ════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 min-h-0 flex w-full overflow-hidden relative">
        {/* 2A. PRECISION ICON RAIL */}
        <aside className="w-[70px] shrink-0 bg-card border-l border-border flex flex-col items-center py-2.5 gap-1.5 z-40 min-h-0 overflow-y-auto overscroll-contain no-scrollbar">
          {leftTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeLeftTab === tab.id;
            const isAdminTab = tab.id === "admin_studio";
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
                className={`relative w-[56px] h-[54px] shrink-0 rounded-xl flex flex-col items-center justify-center gap-1 transition-all active:scale-95 ${
                  isActive
                    ? "bg-primary/12 text-primary border border-primary/30 shadow-2xs"
                    : isAdminTab
                    ? "text-accent hover:bg-accent/10 border border-transparent"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary/80 border border-transparent"
                }`}
                title={tab.label}
              >
                {isActive && (
                  <span className="absolute right-0 top-2.5 bottom-2.5 w-[3px] rounded-l-full bg-primary" />
                )}
                <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.2 : 1.75} />
                <span className="text-[9.5px] font-black leading-none tracking-tight">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </aside>

        {/* 2B. ASSETS & DESIGN DRAWER */}
        <section className="w-[272px] xl:w-[308px] shrink-0 bg-card/85 border-l border-border flex flex-col min-h-0 overflow-hidden relative z-30">
          {/* Drawer Header */}
          <div className="h-12 shrink-0 px-4 border-b border-border flex items-center justify-between bg-card/90">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-4 rounded-full bg-accent" />
              <h2 className="text-xs font-black text-foreground">
                {leftTabs.find((t) => t.id === activeLeftTab)?.label || "الأدوات"}
              </h2>
            </div>
            <span className="text-[10px] font-bold text-muted-foreground">
              {activeLeftTab === "bg"
                ? bgMode === "colors"
                  ? `${STUDIO_SOLID_COLORS.length + STUDIO_GRADIENTS.length} لون`
                  : `${filteredLibrary.length} مشهد`
                : activeLeftTab === "audio"
                ? `${videoReciters.length} قارئ`
                : activeLeftTab === "effects"
                ? "24 فلتر · 12 تأثير"
                : activeLeftTab === "fonts"
                ? `${STUDIO_FONTS.length} خط`
                : activeLeftTab === "transitions"
                ? `${STUDIO_ANIMATIONS.length} حركة`
                : "مكتبة يقين"}
            </span>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar p-3.5 space-y-4">
            {/* ── TAB: ADMIN STUDIO (Multi-Video Sequencer + Safe Reciters) ── */}
            {activeLeftTab === "admin_studio" && isAdmin && (
              <div className="flex flex-col gap-4">
                <div className="p-3.5 rounded-2xl bg-accent/10 border border-accent/25">
                  <div className="flex items-center gap-2 text-accent font-black text-xs mb-1">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>استوديو المسؤولين</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    تسلسل خلفيات فيديو متعددة وقراء آمنين لإنتاج مقاطع طويلة بدون تكرار أو قيود Content ID.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-foreground flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5 text-primary" />
                      تسلسل خلفيات الفيديو
                    </span>
                    <span className="text-[10px] bg-primary/12 text-primary border border-primary/25 px-2 py-0.5 rounded-lg font-mono font-black">
                      {(state.backgroundUrls || []).length} مختار
                    </span>
                  </div>

                  {(state.backgroundUrls || []).length > 0 && (
                    <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-secondary border border-border text-[11px]">
                      <span className="text-muted-foreground font-bold">التسلسل مفعّل بالرندر</span>
                      <button
                        type="button"
                        onClick={() => updateState({ backgroundUrls: [] })}
                        className="text-destructive hover:underline font-black"
                      >
                        مسح الكل
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 max-h-[36vh] overflow-y-auto no-scrollbar">
                    {videos.map((vid, idx) => {
                      const selectedList = state.backgroundUrls || [];
                      const isSelected = selectedList.includes(vid.src);
                      const orderNum = selectedList.indexOf(vid.src) + 1;
                      return (
                        <button
                          key={`multi-${vid.src}-${idx}`}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              const updated = selectedList.filter((u) => u !== vid.src);
                              updateState({
                                backgroundUrls: updated,
                                backgroundUrl: updated[0] || state.backgroundUrl,
                              });
                            } else {
                              const updated = [...selectedList, vid.src];
                              updateState({
                                backgroundUrls: updated,
                                backgroundUrl: updated[0],
                              });
                            }
                          }}
                          className={`force-dark relative h-28 rounded-xl overflow-hidden border-2 cursor-pointer transition-all ${
                            isSelected
                              ? "border-accent ring-2 ring-accent/25"
                              : "border-border hover:border-primary/50"
                          }`}
                        >
                          <video
                            src={vid.src}
                            muted
                            loop
                            playsInline
                            preload="metadata"
                            className="h-full w-full object-cover"
                          />
                          <div className={`absolute inset-0 ${isSelected ? "bg-black/15" : "bg-black/35"}`} />
                          {isSelected ? (
                            <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-accent text-accent-foreground flex items-center justify-center font-mono font-black text-xs shadow-sm">
                              {orderNum}
                            </span>
                          ) : (
                            <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-black/60 border border-white/25 flex items-center justify-center text-white">
                              <Plus className="w-3 h-3" />
                            </span>
                          )}
                          <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[9px] font-bold text-white">
                            مقطع #{idx + 1}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-3 border-t border-border">
                  <span className="text-xs font-black text-foreground flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-accent" />
                    قراء بدون حقوق ملكية
                  </span>
                  <div className="flex flex-col gap-1.5 max-h-[28vh] overflow-y-auto no-scrollbar">
                    {RECITERS.filter((r) => r.isSpecialAdmin).map((r) => {
                      const isSelected = state.reciterId === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => updateState({ reciterId: r.id })}
                          className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-right transition-all ${
                            isSelected
                              ? "bg-accent/12 border-accent text-foreground"
                              : "bg-secondary/60 border-border text-foreground/85 hover:bg-secondary"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                            <span className="text-xs font-bold truncate">{r.name}</span>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-accent shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB: BACKGROUNDS (Images, Videos, Solid/Gradients + Fit) ── */}
            {activeLeftTab === "bg" && (
              <div className="flex flex-col gap-3.5">
                {/* 3-Way Segmented Switcher */}
                <div className="grid grid-cols-3 p-1 bg-secondary rounded-xl border border-border gap-1">
                  {[
                    { id: "library", label: "صور" },
                    { id: "videos", label: "فيديوهات" },
                    { id: "colors", label: "ألوان" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setBgMode(m.id as any)}
                      className={`py-1.5 text-[11px] font-black rounded-lg transition-all ${
                        bgMode === m.id
                          ? "bg-card text-primary shadow-2xs border border-border/80"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Background Fit Quick Toggle */}
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-secondary/50 border border-border">
                  <span className="text-[11px] font-bold text-muted-foreground">تناسب الخلفية</span>
                  <div className="flex items-center gap-1 bg-background p-0.5 rounded-lg border border-border">
                    <button
                      type="button"
                      onClick={() => updateState({ backgroundFit: "cover" })}
                      className={`px-2 py-1 rounded-md text-[10px] font-black transition-all ${
                        (state.backgroundFit || "cover") === "cover"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      ملء
                    </button>
                    <button
                      type="button"
                      onClick={() => updateState({ backgroundFit: "contain" })}
                      className={`px-2 py-1 rounded-md text-[10px] font-black transition-all ${
                        state.backgroundFit === "contain"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      احتواء
                    </button>
                  </div>
                </div>

                {bgMode !== "colors" ? (
                  <>
                    <div className="space-y-2.5">
                      <div className="relative">
                        <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground w-3.5 h-3.5" />
                        <input
                          value={librarySearch}
                          onChange={(e) => setLibrarySearch(e.target.value)}
                          placeholder="ابحث (مساجد، بحر، جبال، غروب...)"
                          className="w-full rounded-xl bg-background border border-border pr-9 pl-3 py-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-all"
                        />
                      </div>

                      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        {STUDIO_BG_CATEGORIES.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setLibraryCategory(cat)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black whitespace-nowrap transition-all border ${
                              libraryCategory === cat
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-secondary/70 text-muted-foreground border-border hover:text-foreground"
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {filteredLibrary.length === 0 ? (
                        <div className="col-span-2 py-12 text-center text-muted-foreground text-xs">
                          لا توجد خلفيات مطابقة
                        </div>
                      ) : (
                        <>
                          {filteredLibrary.slice(0, bgVisibleLimit).map((item, idx) => {
                            const active = state.backgroundUrl === item.src;
                            return (
                              <button
                                key={`${item.src}-${idx}`}
                                type="button"
                                onClick={() => {
                                  if (item.type === "video" && isVideoLocked) {
                                    onOpenSubscription();
                                    return;
                                  }
                                  updateState({
                                    backgroundUrl: item.src,
                                    backgroundFit: (item as any).fit || "cover",
                                  });
                                }}
                                className={`force-dark group relative h-32 rounded-xl overflow-hidden border-2 transition-all active:scale-[0.98] ${
                                  active
                                    ? "border-primary ring-2 ring-primary/25 shadow-sm"
                                    : "border-border hover:border-primary/50"
                                }`}
                              >
                                {item.type === "video" ? (
                                  <video
                                    src={item.src}
                                    muted
                                    loop
                                    playsInline
                                    preload="none"
                                    poster={item.src.replace(/\.(mp4|webm|mov)$/i, ".jpg")}
                                    onMouseEnter={(e) => e.currentTarget.play().catch(() => {})}
                                    onMouseLeave={(e) => {
                                      e.currentTarget.pause();
                                      e.currentTarget.currentTime = 0;
                                    }}
                                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                  />
                                ) : (
                                  <img
                                    src={
                                      item.src.includes("pexels.com")
                                        ? `${item.src.split("?")[0]}?auto=compress&cs=tinysrgb&fit=crop&h=280&w=180`
                                        : item.src
                                    }
                                    alt="خلفية"
                                    loading="lazy"
                                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                  />
                                )}
                                <div
                                  className={`absolute inset-0 transition-colors ${
                                    active
                                      ? "bg-black/5"
                                      : "bg-black/25 group-hover:bg-black/10"
                                  }`}
                                />

                                {active && (
                                  <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-sm">
                                    <Check className="w-3 h-3 stroke-[3px]" />
                                  </span>
                                )}

                                {item.type === "video" && (
                                  <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[9px] font-bold text-white border border-white/10">
                                    {isVideoLocked ? (
                                      <Lock className="w-2.5 h-2.5 text-accent" />
                                    ) : (
                                      <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                                    )}
                                    <span>{isVideoLocked ? "بريميوم" : "فيديو"}</span>
                                  </span>
                                )}
                              </button>
                            );
                          })}

                          {filteredLibrary.length > bgVisibleLimit && (
                            <button
                              type="button"
                              onClick={() => setBgVisibleLimit((n) => n + 48)}
                              className="col-span-2 py-2.5 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-xs font-black text-foreground transition-all"
                            >
                              عرض المزيد ({filteredLibrary.length - bgVisibleLimit} متبقية)
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <span className="text-[11px] font-black text-muted-foreground block">
                        ألوان ثابتة
                      </span>
                      <div className="grid grid-cols-4 gap-2">
                        {STUDIO_SOLID_COLORS.map((col) => {
                          const active = state.backgroundUrl === col.id;
                          return (
                            <button
                              key={col.id}
                              type="button"
                              onClick={() => updateState({ backgroundUrl: col.id })}
                              className={`force-dark relative h-14 rounded-xl overflow-hidden border-2 transition-all ${
                                active
                                  ? "border-primary ring-2 ring-primary/25"
                                  : "border-border hover:border-primary/40"
                              }`}
                              style={{ backgroundColor: col.color }}
                            >
                              {active && (
                                <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                                  <Check className="w-2.5 h-2.5 stroke-[3px]" />
                                </span>
                              )}
                              <span className="absolute bottom-1 inset-x-1 text-[9px] font-bold text-white bg-black/55 rounded px-1 truncate">
                                {col.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="text-[11px] font-black text-muted-foreground block">
                        تدرّجات لونية
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {STUDIO_GRADIENTS.map((grad) => {
                          const active = state.backgroundUrl === grad.id;
                          return (
                            <button
                              key={grad.id}
                              type="button"
                              onClick={() => updateState({ backgroundUrl: grad.id })}
                              className={`force-dark relative h-16 rounded-xl overflow-hidden border-2 transition-all ${
                                active
                                  ? "border-primary ring-2 ring-primary/25"
                                  : "border-border hover:border-primary/40"
                              }`}
                              style={{ background: grad.style }}
                            >
                              {active && (
                                <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                                  <Check className="w-2.5 h-2.5 stroke-[3px]" />
                                </span>
                              )}
                              <span className="absolute bottom-1.5 right-1.5 text-[9.5px] font-bold text-white bg-black/55 backdrop-blur-xs px-2 py-0.5 rounded-md">
                                {grad.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── TAB: TEMPLATES (All 6 Templates + Inline Detox Controls) ── */}
            {activeLeftTab === "templates" && (
              <div className="flex flex-col gap-3">
                {STUDIO_TEMPLATES.map((t) => {
                  const active = (state.videoTemplate || "default") === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        updateState(getTemplateStateUpdates(t.id, state.backgroundUrl))
                      }
                      className={`group flex items-center gap-3 p-2.5 rounded-2xl border-2 text-right transition-all active:scale-[0.99] ${
                        active
                          ? "bg-primary/10 border-primary shadow-2xs"
                          : "bg-secondary/50 border-border hover:border-primary/40 hover:bg-secondary/80"
                      }`}
                    >
                      <div className="force-dark relative w-16 h-14 rounded-xl overflow-hidden shrink-0 border border-border">
                        <img
                          src={t.img}
                          alt={t.label}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-black/25" />
                        {active && (
                          <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3px]" />
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-black text-foreground truncate">
                            {t.label}
                          </span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-accent/15 text-accent shrink-0">
                            {t.tag}
                          </span>
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                          {t.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* ── TAB: AUDIO RECITERS ── */}
            {activeLeftTab === "audio" && (
              <div className="flex flex-col gap-3">
                <div className="relative">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground w-3.5 h-3.5" />
                  <input
                    type="text"
                    placeholder="ابحث عن القارئ..."
                    value={reciterSearch}
                    onChange={(e) => setReciterSearch(e.target.value)}
                    className="w-full bg-background border border-border pr-9 pl-3 py-2 rounded-xl outline-none text-xs text-foreground placeholder:text-muted-foreground focus:border-primary transition-all"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  {videoReciters.map((r) => {
                    const active = state.reciterId === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          updateState({ reciterId: r.id });
                          if (r.id === "omar_diaa") {
                            window.alert(
                              "تنبيه: القارئ عمر ضياء الدين لا تتوفر له تلاوة مقسمة آية بآية. سيتم استخدام صوت العفاسي كبديل في الفيديو."
                            );
                          }
                        }}
                        className={`flex items-center justify-between p-2.5 rounded-xl border transition-all text-right active:scale-[0.99] ${
                          active
                            ? "bg-primary/10 border-primary"
                            : "bg-secondary/50 border-border hover:bg-secondary"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              active
                                ? "bg-primary text-primary-foreground"
                                : "bg-card border border-border text-muted-foreground"
                            }`}
                          >
                            <AudioLines className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-bold block text-foreground truncate">
                              {r.name}
                            </span>
                            <span className="text-[9.5px] text-muted-foreground block mt-0.5">
                              {r.isPremiumSync
                                ? "تزامن كلمات فائق الدقة"
                                : "تلاوة نقية متزامنة بالآية"}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {r.isPremiumSync && (
                            <span className="px-1.5 py-0.5 rounded bg-accent/15 text-accent text-[8.5px] font-black">
                              HD
                            </span>
                          )}
                          {active && (
                            <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                              <Check className="w-3 h-3 stroke-[3px]" />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── TAB: EFFECTS (ALL 24 Visual Color-Grade Swatches + ALL 12 Overlays) ── */}
            {activeLeftTab === "effects" && (
              <div className="flex flex-col gap-5">
                {isPlayerTemplate ? (
                  <div className="flex flex-col items-center justify-center py-10 gap-3 text-center bg-secondary/40 rounded-2xl border border-border p-5">
                    <div className="w-11 h-11 rounded-xl bg-primary/12 flex items-center justify-center border border-primary/25">
                      <Layers className="w-5 h-5 text-primary" />
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      الفلاتر والمؤثرات مخصصة للتصميم الكلاسيكي فقط.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        updateState(getTemplateStateUpdates("default", state.backgroundUrl))
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-[11px] font-black"
                    >
                      التبديل للتصميم الكلاسيكي
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black text-foreground">
                          فلاتر الألوان السينمائية
                        </span>
                        <span className="text-[10px] font-bold text-primary">
                          {activeFilterLabel}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {STUDIO_FILTERS.map((f) => {
                          const active = state.filter === f.id;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => updateState({ filter: f.id })}
                              className={`group flex flex-col rounded-xl overflow-hidden border-2 transition-all active:scale-95 ${
                                active
                                  ? "border-primary ring-2 ring-primary/20"
                                  : "border-border hover:border-primary/40"
                              }`}
                            >
                              <div className="relative h-12 w-full overflow-hidden bg-black">
                                <img
                                  src={filterPreviewImg}
                                  alt={f.label}
                                  loading="lazy"
                                  className="w-full h-full object-cover"
                                  style={{ filter: f.cssFilter }}
                                />
                                {active && (
                                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                                    <Check className="w-2.5 h-2.5 stroke-[3px]" />
                                  </span>
                                )}
                              </div>
                              <span
                                className={`py-1 px-1 text-[9.5px] font-black text-center truncate w-full ${
                                  active
                                    ? "bg-primary/12 text-primary"
                                    : "bg-secondary/70 text-foreground/80"
                                }`}
                              >
                                {f.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-border">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black text-foreground">
                          تأثيرات الإضاءة والأجواء
                        </span>
                        <span className="text-[10px] font-bold text-accent">
                          {activeOverlayLabel}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {STUDIO_OVERLAYS.map((o) => {
                          const active = state.overlay === o.id;
                          return (
                            <button
                              key={o.id}
                              type="button"
                              onClick={() => updateState({ overlay: o.id as any })}
                              className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-right transition-all active:scale-[0.98] ${
                                active
                                  ? "bg-primary/12 border-primary text-primary font-black"
                                  : "bg-secondary/50 border-border text-foreground/80 hover:bg-secondary font-bold"
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: o.accent }}
                              />
                              <span className="text-[10.5px] truncate">{o.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ── TAB: FONTS (All 16 with Calligraphy Specimen) ── */}
            {activeLeftTab === "fonts" && (
              <div className="grid grid-cols-1 gap-2">
                {STUDIO_FONTS.map((f) => {
                  const active = state.fontFamily === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => updateState({ fontFamily: f.id })}
                      className={`p-3 rounded-xl border-2 text-right transition-all active:scale-[0.99] ${
                        active
                          ? "bg-primary/10 border-primary shadow-2xs"
                          : "bg-secondary/45 border-border hover:border-primary/40 hover:bg-secondary/75"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[10.5px] font-black text-foreground">
                          {f.label}
                        </span>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-card border border-border text-muted-foreground">
                          {f.category}
                        </span>
                      </div>
                      <span
                        className="text-xl block truncate text-foreground/95 leading-relaxed"
                        style={{
                          fontFamily: `"${f.id}", Amiri, serif`,
                          direction: "rtl",
                        }}
                      >
                        بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* ── TAB: TRANSITIONS (All 16 Animations) ── */}
            {activeLeftTab === "transitions" && (
              <div className="grid grid-cols-2 gap-2">
                {STUDIO_ANIMATIONS.map((a) => {
                  const active = state.animation === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => updateState({ animation: a.id as any })}
                      className={`p-2.5 rounded-xl border text-right transition-all active:scale-95 ${
                        active
                          ? "bg-primary/12 border-primary text-primary"
                          : "bg-secondary/50 border-border text-foreground hover:bg-secondary"
                      }`}
                    >
                      <span className="text-[11px] font-black block">{a.label}</span>
                      <span className="text-[9px] text-muted-foreground font-bold block mt-0.5">
                        {a.tag}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* ── TAB: AYAH ORNAMENTS / ELEMENTS ── */}
            {activeLeftTab === "elements" && (
              <div className="space-y-3">
                <span className="text-[11px] text-muted-foreground font-bold block">
                  اختر زخرفة فواصل وأرقام الآيات:
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {STUDIO_AYAH_DECORATIONS.map((w) => {
                    const active = state.ayahDecoration === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => updateState({ ayahDecoration: w.id as any })}
                        className={`p-3.5 rounded-xl border-2 text-center transition-all active:scale-95 ${
                          active
                            ? "bg-primary/10 border-primary text-primary"
                            : "bg-secondary/45 border-border text-foreground hover:bg-secondary"
                        }`}
                      >
                        <span
                          className="text-lg font-bold block text-accent mb-1"
                          style={{ fontFamily: "Amiri, serif" }}
                        >
                          {w.preview}
                        </span>
                        <span className="text-[10.5px] font-black block">{w.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── TAB: TEXTS & TYPOGRAPHY ── */}
            {activeLeftTab === "texts" && (
              <div className="flex flex-col gap-4">
                {/* Show/Hide Verse Text */}
                <div className="flex items-center justify-between p-3 bg-secondary/60 border border-border rounded-xl gap-2">
                  <div className="text-right">
                    <span className="text-xs font-black text-foreground block">
                      إظهار نصوص الآيات
                    </span>
                    <span className="text-[10px] text-muted-foreground block mt-0.5">
                      إخفاؤها يسرّع التصدير للخلفيات الصافية
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateState({
                        showVerseText: state.showVerseText !== false ? false : true,
                      })
                    }
                    className={`w-11 h-6 rounded-full p-0.5 transition-all flex items-center shrink-0 ${
                      state.showVerseText !== false
                        ? "bg-primary justify-end"
                        : "bg-muted border border-border justify-start"
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                  </button>
                </div>

                {/* Font Size */}
                <div className="space-y-2 p-3 rounded-xl bg-secondary/40 border border-border">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-black text-foreground">حجم الخط</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateState({ fontSize: Math.max(24, state.fontSize - 4) })
                        }
                        className="w-6 h-6 rounded-md bg-card border border-border flex items-center justify-center text-foreground hover:border-primary"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-black font-mono text-primary min-w-[42px] text-center">
                        {state.fontSize}px
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateState({ fontSize: Math.min(180, state.fontSize + 4) })
                        }
                        className="w-6 h-6 rounded-md bg-card border border-border flex items-center justify-center text-foreground hover:border-primary"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="24"
                    max="180"
                    step="2"
                    value={state.fontSize}
                    onChange={(e) => updateState({ fontSize: Number(e.target.value) })}
                    className="w-full h-1.5 bg-border rounded-full appearance-none cursor-pointer accent-primary"
                  />
                </div>

                {/* Text Color */}
                <div className="space-y-2.5 p-3 rounded-xl bg-secondary/40 border border-border">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-foreground flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-accent" />
                      لون النص
                    </span>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {state.textColor}
                      </span>
                      <input
                        type="color"
                        value={state.textColor}
                        onChange={(e) => updateState({ textColor: e.target.value })}
                        className="w-6 h-6 rounded-md bg-transparent border border-border cursor-pointer"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-7 gap-2">
                    {STUDIO_TEXT_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => updateState({ textColor: color })}
                        style={{ backgroundColor: color }}
                        className={`w-7 h-7 rounded-full border-2 transition-all ${
                          state.textColor.toLowerCase() === color.toLowerCase()
                            ? "border-primary scale-110 ring-2 ring-primary/25"
                            : "border-border hover:scale-105"
                        }`}
                        title={color}
                      />
                    ))}
                  </div>
                </div>

                {/* Position */}
                <div className="space-y-2 p-3 rounded-xl bg-secondary/40 border border-border">
                  <span className="text-[11px] font-black text-foreground block">
                    تموضع النص
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "top", label: "أعلى", Icon: AlignVerticalJustifyStart },
                      { id: "center", label: "وسط", Icon: AlignVerticalJustifyCenter },
                      { id: "bottom", label: "أسفل", Icon: AlignVerticalJustifyEnd },
                    ].map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateState({ textPosition: id as any })}
                        className={`flex flex-col items-center gap-1 py-2 rounded-xl border text-[10.5px] font-black transition-all ${
                          state.textPosition === id
                            ? "bg-primary/12 border-primary text-primary"
                            : "bg-card border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Vertical Offset */}
                <div className="space-y-2 p-3 rounded-xl bg-secondary/40 border border-border">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-black text-foreground">إزاحة رأسية دقيقة</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono font-black text-primary">
                        {state.textVerticalOffset > 0 ? "+" : ""}
                        {state.textVerticalOffset}px
                      </span>
                      {state.textVerticalOffset !== 0 && (
                        <button
                          type="button"
                          onClick={() => updateState({ textVerticalOffset: 0 })}
                          className="text-[9.5px] font-black text-muted-foreground hover:text-primary"
                        >
                          تصفير
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="range"
                    min="-350"
                    max="350"
                    step="5"
                    value={state.textVerticalOffset}
                    onChange={(e) =>
                      updateState({ textVerticalOffset: Number(e.target.value) })
                    }
                    className="w-full h-1.5 bg-border rounded-full appearance-none cursor-pointer accent-primary"
                  />
                </div>

                {/* Font Weight */}
                <div className="space-y-2 p-3 rounded-xl bg-secondary/40 border border-border">
                  <span className="text-[11px] font-black text-foreground block">وزن الخط</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 400, label: "خفيف" },
                      { id: 700, label: "متوسط" },
                      { id: 900, label: "عريض" },
                    ].map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => updateState({ fontWeight: w.id })}
                        className={`py-2 rounded-xl border text-center transition-all ${
                          Number(state.fontWeight) === w.id
                            ? "bg-primary/12 border-primary text-primary"
                            : "bg-card border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <span
                          className="block text-sm"
                          style={{
                            fontWeight: w.id,
                            fontFamily: state.fontFamily || "Amiri",
                          }}
                        >
                          بسم
                        </span>
                        <span className="text-[9.5px] font-black">{w.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ── TAB: BRANDING WATERMARKS ── */}
            {activeLeftTab === "branding" && (
              <div className="flex flex-col gap-3.5">
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  أضف معرفات حساباتك لتظهر كعلامة مائية أنيقة أسفل الفيديو تلقائياً.
                </p>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-foreground block">
                    حساب تيك توك
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-muted-foreground">
                      @
                    </span>
                    <input
                      type="text"
                      placeholder="yaqeen.app"
                      value={state.tiktokHandle}
                      onChange={(e) => updateState({ tiktokHandle: e.target.value })}
                      className="w-full bg-background border border-border rounded-xl pl-8 pr-3.5 py-2.5 text-xs font-mono text-foreground outline-none focus:border-primary"
                      dir="ltr"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-foreground block">
                    حساب انستقرام
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-muted-foreground">
                      @
                    </span>
                    <input
                      type="text"
                      placeholder="yaqeen.app"
                      value={state.instaHandle}
                      onChange={(e) => updateState({ instaHandle: e.target.value })}
                      className="w-full bg-background border border-border rounded-xl pl-8 pr-3.5 py-2.5 text-xs font-mono text-foreground outline-none focus:border-primary"
                      dir="ltr"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 2C. CENTER BROADCAST STAGE + LIVE INTERACTIVE NLE TIMELINE */}
        <div className="flex-1 min-w-0 flex flex-col h-full bg-background overflow-hidden relative">
          {/* Architectural Drafting Grid Backdrop */}
          <div
            className="absolute inset-0 pointer-events-none opacity-45 dark:opacity-25"
            style={{
              backgroundImage:
                "radial-gradient(hsl(var(--border)) 1px, transparent 1px)",
              backgroundSize: "20px 20px",
            }}
          />

          {/* Stage Viewport */}
          <div className="flex-1 flex flex-col items-center justify-center p-3 xl:p-5 relative min-h-0 z-10">
            {/* Compact Stage Status Bar */}
            <div className="w-full max-w-[540px] flex items-center justify-between mb-2 px-1 text-[10.5px] text-muted-foreground font-bold">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-card border border-border text-foreground truncate">
                  <BookOpen className="w-3 h-3 text-primary shrink-0" />
                  <span className="truncate">{currentSurahMeta?.name}</span>
                </span>
                <span className="px-2 py-0.5 rounded-md bg-card border border-border text-muted-foreground truncate hidden xl:inline">
                  {activeTemplateMeta.shortLabel}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                <span>معاينة حية</span>
              </div>
            </div>

            {/* Live Preview Container */}
            <div className="w-full flex-1 flex items-center justify-center relative min-h-0">
              <VideoPreview hideAspectToggle />
            </div>
          </div>

          {/* ── LIVE INTERACTIVE NLE MULTI-TRACK TIMELINE DOCK ── */}
          <div className="shrink-0 bg-card/95 backdrop-blur-xl border-t border-border z-20 transition-all">
            {/* Timeline Transport Header */}
            <div className="h-10 px-4 border-b border-border/70 flex items-center justify-between gap-3">
              {/* Right: Transport Controls */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent("preview_seek_ayah", { detail: { delta: -1 } })
                    )
                  }
                  disabled={activePreviewAyah <= state.startAyah}
                  title="الآية السابقة"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary disabled:opacity-30 transition-all"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent("toggle_preview_play"))
                  }
                  title="تشغيل / إيقاف (Space)"
                  className="w-7 h-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center hover:brightness-110 active:scale-95 transition-all"
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current mr-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent("preview_seek_ayah", { detail: { delta: 1 } })
                    )
                  }
                  disabled={activePreviewAyah >= state.endAyah}
                  title="الآية التالية"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary disabled:opacity-30 transition-all"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>

                <div className="h-4 w-px bg-border mx-1" />

                <span className="text-[11px] font-mono font-black text-foreground">
                  {formatDurationClock(totalElapsedSeconds)}
                  <span className="text-muted-foreground font-normal">
                    {" "}
                    / {formatDurationClock(totalDurationSeconds)}
                  </span>
                </span>

                <span className="hidden xl:inline-flex items-center px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[10px] font-black">
                  آية {activePreviewAyah} من {state.endAyah}
                </span>
              </div>

              {/* Left: Fit Quick Toggle + Collapse Timeline */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateState({
                      backgroundFit:
                        (state.backgroundFit || "cover") === "cover"
                          ? "contain"
                          : "cover",
                    })
                  }
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-secondary/80 hover:bg-secondary border border-border text-[10px] font-bold text-foreground transition-all"
                  title="تبديل تناسب الخلفية"
                >
                  {(state.backgroundFit || "cover") === "cover" ? (
                    <>
                      <Maximize2 className="w-3 h-3 text-primary" />
                      <span>ملء الشاشة</span>
                    </>
                  ) : (
                    <>
                      <Minimize2 className="w-3 h-3 text-accent" />
                      <span>احتواء كامل</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsTimelineCollapsed((v) => !v)}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold text-muted-foreground hover:text-foreground hover:bg-secondary transition-all"
                  title={isTimelineCollapsed ? "إظهار الخط الزمني" : "طي الخط الزمني"}
                >
                  <span>الخط الزمني</span>
                  {isTimelineCollapsed ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Multi-Track Lanes */}
            {!isTimelineCollapsed && (
              <div className="px-3.5 py-2.5 space-y-2 bg-background/50">
                {/* Lane 1: Verse Clips Track */}
                <div className="flex items-center gap-2.5">
                  <div className="w-16 shrink-0 flex items-center gap-1 text-[10px] font-black text-muted-foreground">
                    <FileText className="w-3 h-3 text-primary" />
                    <span>الآيات</span>
                  </div>
                  <div className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                    {timelineClips.slice(0, 60).map((clip) => {
                      const isCurrent = clip.id === activePreviewAyah;
                      const pct =
                        isCurrent && ayahDuration > 0
                          ? Math.min(100, (ayahCurrentTime / ayahDuration) * 100)
                          : 0;
                      const widthPx = Math.max(
                        52,
                        Math.min(180, Math.round(clip.duration * 9))
                      );
                      return (
                        <button
                          key={clip.id}
                          type="button"
                          onClick={() =>
                            window.dispatchEvent(
                              new CustomEvent("preview_seek_ayah", {
                                detail: { ayahId: clip.id },
                              })
                            )
                          }
                          style={{ minWidth: `${widthPx}px` }}
                          className={`relative h-8 rounded-lg border px-2 flex items-center justify-between gap-1.5 overflow-hidden text-right transition-all shrink-0 ${
                            isCurrent
                              ? "bg-primary/14 border-primary text-foreground shadow-2xs"
                              : "bg-card border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                          }`}
                          title={clip.text || `الآية ${clip.id}`}
                        >
                          {isCurrent && (
                            <span
                              className="absolute inset-y-0 right-0 bg-primary/15 pointer-events-none transition-all duration-150"
                              style={{ width: `${pct}%` }}
                            />
                          )}
                          <span className="relative z-10 text-[10px] font-black truncate">
                            آية {clip.id}
                          </span>
                          <span className="relative z-10 text-[9px] font-mono opacity-75">
                            {Math.round(clip.duration)}ث
                          </span>
                        </button>
                      );
                    })}
                    {timelineClips.length > 60 && (
                      <span className="px-2.5 py-1 rounded-lg bg-secondary border border-border text-[10px] font-bold text-muted-foreground shrink-0">
                        +{timelineClips.length - 60} آية
                      </span>
                    )}
                  </div>
                </div>

                {/* Lane 2: Audio & Scene Track Chips */}
                <div className="flex items-center gap-2.5">
                  <div className="w-16 shrink-0 flex items-center gap-1 text-[10px] font-black text-muted-foreground">
                    <AudioLines className="w-3 h-3 text-accent" />
                    <span>المسارات</span>
                  </div>
                  <div className="flex-1 grid grid-cols-2 gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setActiveLeftTab("audio")}
                      className="h-7 px-2.5 rounded-lg bg-accent/10 hover:bg-accent/15 border border-accent/25 flex items-center justify-between gap-2 text-[10px] transition-all min-w-0"
                    >
                      <span className="font-black text-foreground truncate flex items-center gap-1.5">
                        <Music className="w-3 h-3 text-accent shrink-0" />
                        <span className="truncate">
                          {activeReciter?.name || state.reciterId}
                        </span>
                      </span>
                      <span className="font-mono text-[9.5px] text-accent font-bold shrink-0">
                        {formatDurationClock(totalDurationSeconds)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveLeftTab("effects")}
                      className="h-7 px-2.5 rounded-lg bg-secondary/70 hover:bg-secondary border border-border flex items-center justify-between gap-2 text-[10px] transition-all min-w-0"
                    >
                      <span className="font-bold text-foreground truncate flex items-center gap-1.5">
                        <ImageIcon className="w-3 h-3 text-primary shrink-0" />
                        <span className="truncate">
                          {(state.backgroundUrls || []).length > 1
                            ? `تسلسل ${state.backgroundUrls?.length} مقاطع`
                            : state.backgroundUrl?.startsWith("color:")
                            ? "خلفية لون"
                            : state.backgroundUrl?.startsWith("gradient:")
                            ? "تدرج لوني"
                            : state.backgroundUrl?.match(/\.(mp4|webm|mov)/i)
                            ? "فيديو متحرك"
                            : "صورة ثابتة"}
                        </span>
                      </span>
                      <span className="text-[9.5px] text-muted-foreground truncate shrink-0">
                        {activeFilterLabel} · {activeAnimationLabel}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 2D. RIGHT PRECISION INSPECTOR PANEL */}
        <aside className="w-[280px] xl:w-[310px] shrink-0 bg-card border-r border-border flex flex-col min-h-0 overflow-hidden relative z-40">
          {/* Inspector Segmented Header */}
          <div className="h-12 shrink-0 border-b border-border flex items-center px-3 bg-card">
            <div className="w-full grid grid-cols-2 bg-secondary p-1 rounded-xl border border-border gap-1">
              {[
                { id: "settings", label: "الآيات والخصائص" },
                { id: "project", label: "ملخص المشروع" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveRightTab(tab.id as any)}
                  className={`py-1 rounded-lg text-[11px] font-black transition-all ${
                    activeRightTab === tab.id
                      ? "bg-card text-primary shadow-2xs border border-border/70"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Inspector Scroll Body — block flow + min-h-0 prevents Flexbox from shrinking overflow-hidden cards */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar p-3.5 space-y-3">
            {activeRightTab === "settings" ? (
              <>
                {/* 1. Content & Ayah Range Card */}
                <div className="shrink-0 border border-border rounded-2xl overflow-hidden bg-secondary/25">
                  <button
                    type="button"
                    onClick={() => toggleSection("content")}
                    className="w-full flex items-center justify-between px-3.5 py-3 bg-secondary/45 text-right font-black text-xs text-foreground"
                  >
                    <span className="flex items-center gap-2">
                      <BookOpen className="w-3.5 h-3.5 text-primary" />
                      السورة ونطاق الآيات
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-muted-foreground transition-transform ${
                        openSections.content ? "" : "rotate-180"
                      }`}
                    />
                  </button>

                  {openSections.content && (
                    <div className="p-3.5 flex flex-col gap-3 border-t border-border">
                      {/* Surah Search + Dropdown */}
                      <div className="space-y-1.5">
                        <div className="relative">
                          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                          <input
                            type="text"
                            placeholder="بحث باسم السورة أو رقمها..."
                            value={surahQuery}
                            onChange={(e) => setSurahQuery(e.target.value)}
                            className="w-full bg-background border border-border pr-8 pl-3 py-2 rounded-xl text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
                          />
                        </div>
                        <select
                          value={state.surahId}
                          onChange={(e) => updateState({ surahId: e.target.value })}
                          className="w-full bg-background border border-border px-3 py-2.5 rounded-xl text-xs font-black text-foreground outline-none focus:border-primary cursor-pointer"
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
                      </div>

                      {/* Start / End Ayah Steppers */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[10px] text-muted-foreground font-bold block">
                            من الآية
                          </label>
                          <div className="flex items-center bg-background border border-border rounded-xl overflow-hidden">
                            <button
                              type="button"
                              onClick={() =>
                                updateState({
                                  startAyah: Math.max(1, state.startAyah - 1),
                                })
                              }
                              className="px-2.5 py-2 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              value={state.startAyah}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                if (!isNaN(v))
                                  updateState({
                                    startAyah: Math.max(1, Math.min(maxVerses, v)),
                                  });
                              }}
                              className="w-full text-center bg-transparent outline-none text-xs font-black font-mono text-foreground"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateState({
                                  startAyah: Math.min(maxVerses, state.startAyah + 1),
                                })
                              }
                              className="px-2.5 py-2 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] text-muted-foreground font-bold block">
                            إلى الآية
                          </label>
                          <div className="flex items-center bg-background border border-border rounded-xl overflow-hidden">
                            <button
                              type="button"
                              onClick={() =>
                                updateState({
                                  endAyah: Math.max(state.startAyah, state.endAyah - 1),
                                })
                              }
                              className="px-2.5 py-2 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              value={state.endAyah}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                if (!isNaN(v))
                                  updateState({
                                    endAyah: Math.max(
                                      state.startAyah,
                                      Math.min(maxVerses, v)
                                    ),
                                  });
                              }}
                              className="w-full text-center bg-transparent outline-none text-xs font-black font-mono text-foreground"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateState({
                                  endAyah: Math.min(maxVerses, state.endAyah + 1),
                                })
                              }
                              className="px-2.5 py-2 text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Shorts 3:00 Gauge Card */}
                      <div className="bg-card border border-border rounded-xl p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10.5px] font-black text-foreground flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-primary" />
                            المدة المقدرة ({versesCount} آية)
                          </span>
                          <div className="flex items-center gap-1.5">
                            {isLoadingDuration && (
                              <Loader2 className="w-3 h-3 text-muted-foreground animate-spin" />
                            )}
                            <span className="text-[11px] font-mono font-black text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                              {formatDurationClock(totalDurationSeconds)}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-500 rounded-full ${
                                isOverThreeMinutes ? "bg-amber-500" : "bg-primary"
                              }`}
                              style={{
                                width: `${Math.min(
                                  100,
                                  (totalDurationSeconds / 180) * 100
                                )}%`,
                              }}
                            />
                          </div>
                          <div className="flex justify-between text-[9.5px] font-bold text-muted-foreground">
                            <span>{formatDurationDisplay(totalDurationSeconds)}</span>
                            <span>
                              حد Shorts: 03:00 (
                              {Math.min(100, Math.round((totalDurationSeconds / 180) * 100))}
                              %)
                            </span>
                          </div>
                        </div>

                        {!isOverThreeMinutes ? (
                          <div className="px-2.5 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>متوافق مع YouTube Shorts و Reels</span>
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 space-y-2">
                            <div className="flex items-start gap-2 text-[10px] font-bold text-amber-900 dark:text-amber-300 leading-relaxed">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                              <span>
                                تتجاوز 3 دقائق — سينشر كفيديو يوتيوب طويل كامل.
                              </span>
                            </div>
                            {suggestedEndAyah >= state.startAyah &&
                              suggestedEndAyah < state.endAyah && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateState({ endAyah: suggestedEndAyah })
                                  }
                                  className="w-full py-1.5 px-2.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-900 dark:text-amber-200 rounded-lg text-[10px] font-black flex items-center justify-center gap-1.5 transition-all active:scale-95"
                                >
                                  <Scissors className="w-3 h-3" />
                                  <span>
                                    ضبط تلقائي لـ Shorts (آية {suggestedEndAyah})
                                  </span>
                                </button>
                              )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Quick Templates 2x3 Grid */}
                <div className="shrink-0 border border-border rounded-2xl overflow-hidden bg-secondary/25">
                  <button
                    type="button"
                    onClick={() => toggleSection("templates")}
                    className="w-full flex items-center justify-between px-3.5 py-3 bg-secondary/45 text-right font-black text-xs text-foreground"
                  >
                    <span className="flex items-center gap-2">
                      <LayoutTemplate className="w-3.5 h-3.5 text-accent" />
                      القوالب الجاهزة
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-muted-foreground transition-transform ${
                        openSections.templates ? "" : "rotate-180"
                      }`}
                    />
                  </button>
                  {openSections.templates && (
                    <div className="p-3 border-t border-border space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        {STUDIO_TEMPLATES.map((temp) => {
                          const active =
                            (state.videoTemplate || "default") === temp.id;
                          return (
                            <button
                              key={temp.id}
                              type="button"
                              onClick={() =>
                                updateState(
                                  getTemplateStateUpdates(
                                    temp.id,
                                    state.backgroundUrl
                                  )
                                )
                              }
                              className={`force-dark group relative h-14 rounded-xl overflow-hidden border-2 transition-all active:scale-95 ${
                                active
                                  ? "border-primary ring-2 ring-primary/25"
                                  : "border-border hover:border-accent/60"
                              }`}
                            >
                              <img
                                src={temp.img}
                                alt={temp.shortLabel}
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/15" />
                              <span className="absolute bottom-1.5 right-2 left-2 text-[10px] font-black text-white text-right truncate">
                                {temp.shortLabel}
                              </span>
                              {active && (
                                <span className="absolute top-1.5 left-1.5 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                                  <Check className="w-2.5 h-2.5 stroke-[3px]" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Brainrot Detox Inline Toggles */}
                      {state.videoTemplate === "brainrot_detox" && (
                        <div className="bg-primary/8 border border-primary/25 rounded-xl p-3 space-y-2.5">
                          <span className="text-[10.5px] font-black text-primary block border-b border-primary/20 pb-1.5">
                            خيارات «علاج التعفن الدماغي»
                          </span>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[10.5px] font-bold text-foreground">
                                إظهار العنوان العلوي
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateState({
                                    showDetoxTitle:
                                      state.showDetoxTitle === false ? true : false,
                                  })
                                }
                                className={`w-9 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                                  state.showDetoxTitle !== false
                                    ? "bg-primary justify-end"
                                    : "bg-secondary border border-border justify-start"
                                }`}
                              >
                                <span className="w-3.5 h-3.5 rounded-full bg-white shadow-2xs" />
                              </button>
                            </div>
                            {state.showDetoxTitle !== false && (
                              <input
                                type="text"
                                value={state.detoxTitleText || "علاج التعفن الدماغي"}
                                onChange={(e) =>
                                  updateState({ detoxTitleText: e.target.value })
                                }
                                className="w-full bg-background border border-border rounded-lg px-2.5 py-1.5 text-[11px] text-foreground outline-none focus:border-primary"
                              />
                            )}
                          </div>

                          {[
                            {
                              label: "العدّاد التنازلي بالثواني",
                              checked: state.showDetoxTimer !== false,
                              onToggle: () =>
                                updateState({
                                  showDetoxTimer:
                                    state.showDetoxTimer === false ? true : false,
                                }),
                            },
                            {
                              label: "شريط تقدم الوقت",
                              checked: state.showDetoxProgressBar !== false,
                              onToggle: () =>
                                updateState({
                                  showDetoxProgressBar:
                                    state.showDetoxProgressBar === false
                                      ? true
                                      : false,
                                }),
                            },
                            {
                              label: "إظهار نص الآيات بالأسفل",
                              checked: Boolean(state.showVerseText),
                              onToggle: () =>
                                updateState({
                                  showVerseText: !state.showVerseText,
                                }),
                            },
                          ].map((row) => (
                            <div
                              key={row.label}
                              className="flex items-center justify-between pt-2 border-t border-border/60"
                            >
                              <span className="text-[10.5px] font-bold text-foreground">
                                {row.label}
                              </span>
                              <button
                                type="button"
                                onClick={row.onToggle}
                                className={`w-9 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                                  row.checked
                                    ? "bg-primary justify-end"
                                    : "bg-secondary border border-border justify-start"
                                }`}
                              >
                                <span className="w-3.5 h-3.5 rounded-full bg-white shadow-2xs" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 3. Audio Visualizer Section */}
                <div className="shrink-0 border border-border rounded-2xl overflow-hidden bg-secondary/25">
                  <button
                    type="button"
                    onClick={() => toggleSection("visualizer")}
                    className="w-full flex items-center justify-between px-3.5 py-3 bg-secondary/45 text-right font-black text-xs text-foreground"
                  >
                    <span className="flex items-center gap-2">
                      <AudioLines className="w-3.5 h-3.5 text-primary" />
                      الموجة الصوتية (Visualizer)
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-muted-foreground transition-transform ${
                        openSections.visualizer ? "" : "rotate-180"
                      }`}
                    />
                  </button>
                  {openSections.visualizer && (
                    <div className="p-3.5 flex flex-col gap-3 border-t border-border">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-foreground">
                          تفعيل ذبذبة الصوت
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateState({ showVisualizer: !state.showVisualizer })
                          }
                          className={`w-10 h-5.5 rounded-full p-0.5 flex items-center transition-colors ${
                            state.showVisualizer
                              ? "bg-primary justify-end"
                              : "bg-secondary border border-border justify-start"
                          }`}
                        >
                          <span className="w-4 h-4 rounded-full bg-white shadow-2xs" />
                        </button>
                      </div>

                      {state.showVisualizer && (
                        <>
                          <div className="grid grid-cols-3 gap-1.5">
                            {[
                              { id: "bars", label: "أعمدة" },
                              { id: "wave", label: "موجة" },
                              { id: "dots", label: "نقاط" },
                            ].map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() =>
                                  updateState({ visualizerStyle: s.id as any })
                                }
                                className={`py-1.5 rounded-lg border text-[10px] font-black transition-all ${
                                  state.visualizerStyle === s.id
                                    ? "bg-primary/12 border-primary text-primary"
                                    : "bg-card border-border text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                {s.label}
                              </button>
                            ))}
                          </div>

                          <div className="flex items-center gap-2">
                            {[
                              "#ffffff",
                              "#FFD700",
                              "#D4AF37",
                              "#21B07C",
                              "#00E5FF",
                              "#F43F5E",
                            ].map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => updateState({ visualizerColor: c })}
                                style={{ backgroundColor: c }}
                                className={`w-6 h-6 rounded-full border-2 transition-all ${
                                  state.visualizerColor === c
                                    ? "border-primary scale-110"
                                    : "border-border hover:scale-105"
                                }`}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* 4. Quick Hyper-Render Fast Mode Toggle */}
                <div className="shrink-0 border border-border rounded-2xl p-3.5 bg-secondary/25 flex items-center justify-between gap-2.5">
                  <div className="text-right">
                    <span className="text-xs font-black text-foreground flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-accent" />
                      وضع «خلفية فقط» السريع
                    </span>
                    <span className="text-[10px] text-muted-foreground block mt-0.5">
                      رندرة فائقة السرعة بدون طبقة نصوص
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateState({ backgroundOnly: !state.backgroundOnly })
                    }
                    className={`w-10 h-5.5 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                      state.backgroundOnly
                        ? "bg-accent justify-end"
                        : "bg-secondary border border-border justify-start"
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-2xs" />
                  </button>
                </div>
              </>
            ) : (
              /* ── PROJECT SUMMARY TAB (Live Config + Quick Reset) ── */
              <div className="flex flex-col gap-3">
                <div className="p-3.5 rounded-2xl bg-secondary/40 border border-border space-y-2.5 text-xs">
                  <span className="text-[11px] font-black text-foreground block border-b border-border pb-2">
                    بطاقة إعدادات العمل الحالية
                  </span>
                  {[
                    {
                      k: "السورة والآيات",
                      v: `${currentSurahMeta?.name} (${state.startAyah}–${state.endAyah})`,
                    },
                    { k: "القارئ", v: activeReciter?.name || state.reciterId },
                    { k: "القالب", v: activeTemplateMeta.label },
                    {
                      k: "الأبعاد",
                      v: isWide ? "16:9 (1920×1080)" : "9:16 (720×1280)",
                    },
                    { k: "الخط", v: `${state.fontFamily} · ${state.fontSize}px` },
                    { k: "الفلتر", v: activeFilterLabel },
                    { k: "الإضاءة", v: activeOverlayLabel },
                    { k: "الحركة", v: activeAnimationLabel },
                  ].map((item) => (
                    <div
                      key={item.k}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="text-muted-foreground font-bold">{item.k}</span>
                      <span className="font-black text-foreground truncate max-w-[165px]">
                        {item.v}
                      </span>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleResetDesign}
                  className="w-full py-2.5 px-3 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-xs font-black text-foreground flex items-center justify-center gap-2 transition-all active:scale-95"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" />
                  <span>إعادة ضبط تنسيقات التصميم</span>
                </button>
              </div>
            )}
          </div>

          {/* Pinned Export Summary Footer */}
          <div className="shrink-0 p-3.5 border-t border-border bg-card/95 space-y-2.5">
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="py-1.5 px-1 rounded-lg bg-secondary/70 border border-border">
                <span className="text-[9px] text-muted-foreground font-bold block">
                  المدة
                </span>
                <span className="text-[11px] font-mono font-black text-foreground">
                  {formatDurationClock(totalDurationSeconds)}
                </span>
              </div>
              <div className="py-1.5 px-1 rounded-lg bg-secondary/70 border border-border">
                <span className="text-[9px] text-muted-foreground font-bold block">
                  الدقة
                </span>
                <span className="text-[11px] font-mono font-black text-foreground">
                  {isWide ? "1080p" : "720p"}
                </span>
              </div>
              <div className="py-1.5 px-1 rounded-lg bg-secondary/70 border border-border">
                <span className="text-[9px] text-muted-foreground font-bold block">
                  الحجم
                </span>
                <span className="text-[11px] font-mono font-black text-primary">
                  ~{Math.max(3, Math.round(totalDurationSeconds * 0.35))}MB
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenRender}
              className="w-full py-3 bg-primary hover:brightness-110 text-primary-foreground font-black text-xs rounded-xl shadow-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
            >
              <Download className="w-4 h-4" />
              <span>بدء تصدير الفيديو</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
