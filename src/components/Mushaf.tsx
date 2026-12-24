"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Play, Pause, ChevronRight, Search, Bookmark,
  User, BookOpen, ChevronLeft, Menu, Layers, ChevronDown, Volume2, X
} from "lucide-react";
import { navigateInstantly } from "@/lib/navigation";
import { RECITERS } from "@/data/reciters";
import { useEditor } from "@/store/useEditor";
import surahsData from "@/data/surahs.json";
import { getAudioUrl } from "@/lib/quranUtils";
import { startAyahTimer, endAyahTimer } from "@/lib/points";
import { VerseDetailsModal } from "./VerseDetailsModal";
import { useTheme } from "@/components/ThemeProvider";
import { motion, AnimatePresence } from "framer-motion";

const slideVariants = {
    enter: (dir: number) => ({
        x: dir > 0 ? 100 : dir < 0 ? -100 : 0,
        opacity: 0,
        scale: 0.98
    }),
    center: {
        x: 0,
        opacity: 1,
        scale: 1
    },
    exit: (dir: number) => ({
        x: dir > 0 ? -100 : dir < 0 ? 100 : 0,
        opacity: 0,
        scale: 0.98
    })
};

export function Mushaf() {
    const { theme } = useTheme();
    const { state, updateState } = useEditor();

    // Core states
    const [selectedSurah, setSelectedSurah] = useState<string | null>(null);
    const [surahContent, setSurahContent] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [playingAyah, setPlayingAyah] = useState<number | null>(null);
    const [search, setSearch] = useState("");
    const [surahPickerSearch, setSurahPickerSearch] = useState("");
    const [showReciterPicker, setShowReciterPicker] = useState(false);
    const [showSurahPicker, setShowSurahPicker] = useState(false);
    const [selectedVerseForDetail, setSelectedVerseForDetail] = useState<{verseKey: string, surahName: string} | null>(null);
    const [activeVerseId, setActiveVerseId] = useState<number>(1);
    const [direction, setDirection] = useState<number>(0);

    const navigateAyah = (newId: number) => {
        if (newId > activeVerseId) {
            setDirection(1);
        } else if (newId < activeVerseId) {
            setDirection(-1);
        } else {
            setDirection(0);
        }
        setActiveVerseId(newId);
    };

    const audioRef = useRef<HTMLAudioElement>(null);
    const selectedReciter = RECITERS.find(r => r.id === state.reciterId) || RECITERS[0];

    // Load surahId from URL query param on mount
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const sId = params.get('surahId');
        if (sId) setSelectedSurah(sId);
    }, []);

    // Sync surahId with URL query params
    useEffect(() => {
        const url = new URL(window.location.href);
        if (selectedSurah) {
            url.searchParams.set('surahId', selectedSurah);
        } else {
            url.searchParams.delete('surahId');
        }
        window.history.replaceState(null, '', url.toString());
    }, [selectedSurah]);

    // Reset active verse & pause audio when surah changes
    useEffect(() => {
        setActiveVerseId(1);
        setPlayingAyah(null);
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.src = "";
        }
    }, [selectedSurah]);

    // Unmount cleanup: pause & clear audio so recitation stops when leaving Mushaf
    useEffect(() => {
        return () => {
            if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current.src = "";
            }
        };
    }, []);

    // Fetch surah content
    useEffect(() => {
        if (!selectedSurah) return;
        async function fetchSurah() {
            setLoading(true);
            setSurahContent(null);
            try {
                let formattedVerses: any[] = [];
                try {
                  const resCloud = await fetch(`https://api.alquran.cloud/v1/surah/${selectedSurah}/quran-uthmani`);
                  if (resCloud.ok) {
                    const cloudJson = await resCloud.json();
                    if (cloudJson?.data?.ayahs) {
                      formattedVerses = cloudJson.data.ayahs.map((a: any) => ({
                        id: a.numberInSurah,
                        text: a.text,
                        translation: "",
                        words: a.text.split(" ").map((w: string) => ({ text_uthmani: w, char_type_name: "word" }))
                      }));
                    }
                  }
                } catch (cErr) {
                  console.warn("AlQuran Cloud surah fallback", cErr);
                }

                if (formattedVerses.length === 0) {
                  const response = await fetch(`https://api.quran.com/api/v4/verses/by_chapter/${selectedSurah}?language=ar&words=true&word_fields=text_uthmani,audio_url,char_type_name&fields=text_uthmani&translations=131&per_page=500`);
                  const data = await response.json();
                  if (!data.verses || data.verses.length === 0) throw new Error("No verses found");
                  formattedVerses = data.verses.map((v: any) => ({
                      id: v.verse_number,
                      text: v.text_uthmani || v.text_indopak || "نص الآية غير متوفر",
                      words: v.words || [],
                      translation: v.translations?.[0]?.text.replace(/<[^>]*>?/gm, '') || ""
                  }));
                }

                const sData = surahsData.find(s => s.id.toString() === selectedSurah);
                setSurahContent({
                    name: sData?.name,
                    transliteration: sData?.transliteration,
                    verses: formattedVerses
                });
            } catch (err) {
                console.error("Failed to fetch surah", err);
            } finally {
                setLoading(false);
            }
        }
        fetchSurah();
    }, [selectedSurah]);

    // Points timer awarding points when viewing/listening to active verse
    useEffect(() => {
        if (!selectedSurah || !surahContent) return;
        const pointsToAward = playingAyah === activeVerseId ? 0.2 : 0.1;
        endAyahTimer(pointsToAward).then(res => {
            if (res?.success) console.log(`Earned ${pointsToAward} points for an Ayah`);
        });
        startAyahTimer(activeVerseId.toString());
    }, [selectedSurah, surahContent, activeVerseId, playingAyah]);

    const lastScrollTime = useRef<number>(0);
    const scrollCooldown = 800; // ms cooldown
    const touchStart = useRef<{ x: number, y: number } | null>(null);

    // Wheel navigation (scroll down -> next, scroll up -> prev)
    useEffect(() => {
        const handleWheel = (e: WheelEvent) => {
            if (!selectedSurah || loading || !surahContent) return;
            if (showReciterPicker || showSurahPicker || selectedVerseForDetail) return;

            const now = Date.now();
            if (now - lastScrollTime.current < scrollCooldown) return;

            const total = surahContent?.verses?.length || 0;

            // Threshold deltaY to prevent tiny scrolls
            if (e.deltaY > 30) {
                if (activeVerseId < total) {
                    navigateAyah(activeVerseId + 1);
                    lastScrollTime.current = now;
                }
            } else if (e.deltaY < -30) {
                if (activeVerseId > 1) {
                    navigateAyah(activeVerseId - 1);
                    lastScrollTime.current = now;
                }
            }
        };

        window.addEventListener("wheel", handleWheel, { passive: true });
        return () => window.removeEventListener("wheel", handleWheel);
    }, [selectedSurah, activeVerseId, loading, surahContent, showReciterPicker, showSurahPicker, selectedVerseForDetail]);

    // Touch Swipe navigation
    useEffect(() => {
        const handleTouchStart = (e: TouchEvent) => {
            if (!selectedSurah || loading || !surahContent) return;
            if (showReciterPicker || showSurahPicker || selectedVerseForDetail) return;

            const touch = e.touches[0];
            touchStart.current = { x: touch.clientX, y: touch.clientY };
        };

        const handleTouchEnd = (e: TouchEvent) => {
            if (!selectedSurah || loading || !surahContent || !touchStart.current) return;
            if (showReciterPicker || showSurahPicker || selectedVerseForDetail) return;

            const now = Date.now();
            if (now - lastScrollTime.current < scrollCooldown) return;

            const touch = e.changedTouches[0];
            const diffX = touch.clientX - touchStart.current.x;
            const diffY = touch.clientY - touchStart.current.y;
            const total = surahContent?.verses?.length || 0;

            // Swipe threshold of 50px
            if (Math.abs(diffY) > 50 || Math.abs(diffX) > 50) {
                if (Math.abs(diffY) > Math.abs(diffX)) {
                    // Vertical Swipe: Swipe up (diffY < 0) -> Next, Swipe down (diffY > 0) -> Prev
                    if (diffY < 0) {
                        if (activeVerseId < total) {
                            navigateAyah(activeVerseId + 1);
                            lastScrollTime.current = now;
                        }
                    } else {
                        if (activeVerseId > 1) {
                            navigateAyah(activeVerseId - 1);
                            lastScrollTime.current = now;
                        }
                    }
                } else {
                    // Horizontal Swipe: Swipe left (diffX < 0) -> Next, Swipe right (diffX > 0) -> Prev (Arabic RTL flow)
                    if (diffX < 0) {
                        if (activeVerseId < total) {
                            navigateAyah(activeVerseId + 1);
                            lastScrollTime.current = now;
                        }
                    } else {
                        if (activeVerseId > 1) {
                            navigateAyah(activeVerseId - 1);
                            lastScrollTime.current = now;
                        }
                    }
                }
            }
            touchStart.current = null;
        };

        window.addEventListener("touchstart", handleTouchStart, { passive: true });
        window.addEventListener("touchend", handleTouchEnd, { passive: true });
        return () => {
            window.removeEventListener("touchstart", handleTouchStart);
            window.removeEventListener("touchend", handleTouchEnd);
        };
    }, [selectedSurah, activeVerseId, loading, surahContent, showReciterPicker, showSurahPicker, selectedVerseForDetail]);


    const toggleAudio = (ayahId: number) => {
        if (playingAyah === ayahId) {
            audioRef.current?.pause();
            setPlayingAyah(null);
        } else {
            setPlayingAyah(ayahId);
            navigateAyah(ayahId);
            if (audioRef.current) {
                const audioUrl = getAudioUrl(Number(selectedSurah), ayahId, state.reciterId);
                audioRef.current.src = audioUrl;
                audioRef.current.play().catch(e => {
                    console.warn("Primary audio failed, trying fallback...", e);
                    if (audioRef.current) {
                        audioRef.current.src = getAudioUrl(Number(selectedSurah), ayahId, "afasy");
                        audioRef.current.play().catch(console.error);
                    }
                });
            }
        }
    };

    const handleAudioEnded = () => {
        const total = surahContent?.verses.length || 0;
        if (playingAyah && playingAyah < total) {
            const nextAyah = playingAyah + 1;
            navigateAyah(nextAyah);
            toggleAudio(nextAyah);
        } else {
            setPlayingAyah(null);
        }
    };

    const filteredSurahs = surahsData.filter(s =>
        (s.name || "").includes(search) ||
        (s.transliteration || "").toLowerCase().includes((search || "").toLowerCase()) ||
        s.id.toString() === search.trim()
    );

    const pickerSurahs = surahsData.filter(s =>
        (s.name || "").includes(surahPickerSearch) ||
        (s.transliteration || "").toLowerCase().includes((surahPickerSearch || "").toLowerCase()) ||
        s.id.toString() === surahPickerSearch.trim()
    );

    const ayahFontSizePx = Math.max(22, Math.min(48, (state.mushafFontSize || 22) + 8));

    // ── SURAH INDEX VIEW (if !selectedSurah) ──
    if (!selectedSurah) {
        return (
            <div className="relative w-full h-full overflow-hidden flex flex-col bg-background text-foreground font-arabic select-none" data-theme={theme}>

                {/* Spiritual Bakhoor & Oud Sanctuary Atmosphere */}
                <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
                    <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[360px] sanctuary-canopy-glow rounded-full blur-3xl opacity-80" />
                    <div className="absolute bottom-0 right-0 w-[460px] h-[460px] sanctuary-emerald-breath rounded-full blur-3xl opacity-70" />
                    <div className="absolute inset-0 islamic-pattern opacity-60" />
                </div>

                {/* Subtle Architectural Arch Silhouette */}
                <div className="absolute bottom-0 left-0 w-[240px] h-[360px] pointer-events-none opacity-25 dark:opacity-20 z-0 hidden lg:block select-none">
                    <svg viewBox="0 0 280 450" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full text-accent">
                        <path d="M0 450 V 120 C0 80, 40 40, 100 40 C160 40, 180 80, 180 120 V 450" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 4" />
                        <path d="M0 450 V 100 C0 60, 60 20, 120 20 C180 20, 200 60, 200 100 V 450" stroke="currentColor" strokeWidth="1.2" />
                        <line x1="120" y1="20" x2="120" y2="100" stroke="currentColor" strokeWidth="1.2" />
                        <path d="M105 100 H135 L127 125 H113 Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.2" />
                        <circle cx="120" cy="112" r="2.5" fill="currentColor" />
                    </svg>
                </div>

                {/* Architectural Top Header Bar */}
                <header className="sanctuary-header-bar relative z-20 w-full shrink-0 flex items-center justify-between px-4 md:px-8 h-16">
                    {/* Right: Change Mushaf Button */}
                    <button
                        onClick={() => navigateInstantly('/mushaf-choice')}
                        className="sanctuary-pill flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold hover:border-accent/45 hover:bg-secondary active:scale-95 transition-all font-arabic shrink-0"
                        title="تغيير نوع المصحف"
                    >
                        <Layers className="w-3.5 h-3.5 text-primary" />
                        <span>تغيير المصحف</span>
                    </button>

                    {/* Center: Editorial Title & Subtitle */}
                    <div className="flex flex-col items-center select-none text-center">
                        <div className="flex items-center gap-2 text-foreground font-['Amiri'] font-bold text-lg md:text-xl leading-none">
                            <BookOpen className="w-4 h-4 text-primary" />
                            <span>المصحف الشريف</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                            <span className="h-px w-6 bg-gradient-to-r from-transparent to-accent/50" />
                            <span className="text-[10px] font-bold text-muted-foreground">اقرأ وتدبر كلام الله عز وجل</span>
                            <span className="h-px w-6 bg-gradient-to-l from-transparent to-accent/50" />
                        </div>
                    </div>

                    {/* Left: Menu Toggle */}
                    <button
                      onClick={() => { window.location.hash = 'menu'; }}
                      className="sanctuary-pill w-9 h-9 flex items-center justify-center text-foreground/80 hover:border-accent/45 hover:text-primary active:scale-95 transition-all shrink-0"
                      title="القائمة"
                    >
                        <Menu className="w-4 h-4" />
                    </button>
                </header>

                {/* Search & Sanctuary Filter Strip */}
                <div className="relative z-10 w-full max-w-xl mx-auto shrink-0 px-4 pt-4 pb-2">
                    <div className="relative w-full group">
                        <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors w-4 h-4" />
                        <input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="ابحث عن سورة بالاسم أو الرقم..."
                            className="sanctuary-input w-full py-2.5 pr-11 pl-4 text-sm text-right font-arabic placeholder:text-muted-foreground/70 shadow-xs"
                        />
                    </div>
                </div>

                {/* Main Content Area */}
                <div className="relative z-10 flex-1 w-full flex flex-col items-center min-h-0 px-4 md:px-8 pt-2">

                    {/* Scrollable Surah Grid */}
                    <div className="flex-1 w-full overflow-y-auto no-scrollbar pb-8 max-w-6xl">
                        {state.bookmark && (
                            <div className="sanctuary-panel border-accent/35 mb-5 p-4 flex flex-col sm:flex-row items-center justify-between gap-3 max-w-4xl mx-auto relative overflow-hidden">
                                <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />
                                <div className="flex items-center gap-3.5">
                                    <div className="w-10 h-10 rounded-xl bg-primary/12 border border-primary/25 text-primary flex items-center justify-center shrink-0">
                                        <Bookmark className="w-4 h-4 fill-current" />
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[10px] font-bold text-accent tracking-wide">وردك المحفوظ</p>
                                        <p className="text-sm font-bold text-foreground mt-0.5">
                                            سورة {surahsData.find(s => s.id.toString() === state.bookmark?.surahId)?.name} — الآية {state.bookmark.ayahId}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => {
                                        const bSurah = state.bookmark?.surahId || "1";
                                        const bAyah = state.bookmark?.ayahId || 1;
                                        setSelectedSurah(bSurah);
                                        setTimeout(() => setActiveVerseId(bAyah), 100);
                                    }}
                                    className="sanctuary-btn-primary px-5 py-2 rounded-xl font-bold text-xs active:scale-95 transition-all shrink-0"
                                >
                                    مواصلة القراءة
                                </button>
                            </div>
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                            {filteredSurahs.map((surah) => (
                                <button
                                    key={surah.id}
                                    onClick={() => setSelectedSurah(surah.id.toString())}
                                    className="sanctuary-card group relative p-3.5 rounded-2xl hover:-translate-y-0.5 active:scale-[0.98] flex items-center justify-between gap-3 text-right"
                                >
                                    {/* Left Side: Architectural Surah Index Badge */}
                                    <div className="w-9 h-9 rounded-xl bg-secondary border border-border group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary flex items-center justify-center font-mono font-black text-xs text-primary transition-all duration-300 shrink-0 select-none">
                                        {surah.id.toString().padStart(2, '0')}
                                    </div>

                                    {/* Right Side: Details */}
                                    <div className="text-right flex-1 min-w-0 pr-0.5 space-y-0.5">
                                        <h3 className="font-['Amiri'] text-base md:text-lg font-bold text-foreground group-hover:text-primary transition-colors truncate">
                                            سورة {surah.name}
                                        </h3>
                                        <div className="flex items-center justify-end gap-1.5 text-[10px] font-bold text-muted-foreground">
                                            <span>{surah.total_verses} آية</span>
                                            <span className="text-accent/60">•</span>
                                            <span>{surah.type === 'meccan' ? 'مكية' : 'مدنية'}</span>
                                        </div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // ── SELECTED SURAH / AYAH-BY-AYAH SANCTUARY READER ──
    const currentVerse = surahContent?.verses.find((v: any) => v.id === activeVerseId) || surahContent?.verses[0];
    const totalVerses = surahContent?.verses?.length || 0;
    const isBookmarked = Boolean(
        currentVerse &&
        state.bookmark?.surahId === selectedSurah &&
        state.bookmark?.ayahId === currentVerse.id
    );
    const isCurrentPlaying = Boolean(currentVerse && playingAyah === currentVerse.id);

    return (
        <div className="relative w-full min-h-full flex flex-col justify-between bg-background text-foreground font-arabic overflow-hidden" data-theme={theme}>

            {/* Spiritual Bakhoor & Oud Sanctuary Atmosphere */}
            <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
                <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[360px] sanctuary-canopy-glow rounded-full blur-3xl opacity-80" />
                <div className="absolute bottom-0 right-1/4 w-[480px] h-[360px] sanctuary-emerald-breath rounded-full blur-3xl opacity-65" />
                <div className="absolute inset-0 islamic-pattern opacity-50" />
            </div>

            {/* Architectural Top Bar */}
            <header className="sanctuary-header-bar relative z-30 w-full shrink-0 px-3 md:px-6 py-2.5">
                <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
                    {/* Right: Back to Index & Mushaf Switch */}
                    <div className="flex items-center gap-1.5 sm:gap-2">
                        <button
                            onClick={() => setSelectedSurah(null)}
                            className="sanctuary-pill flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold hover:border-accent/45 hover:bg-secondary active:scale-95 transition-all font-arabic"
                        >
                            <ChevronRight className="w-3.5 h-3.5 text-primary" />
                            <span>الفهرس</span>
                        </button>
                        <button
                            onClick={() => navigateInstantly('/mushaf-choice')}
                            className="sanctuary-pill hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold hover:border-accent/45 hover:bg-secondary active:scale-95 transition-all font-arabic"
                            title="تغيير نوع المصحف"
                        >
                            <Layers className="w-3.5 h-3.5 text-primary" />
                            <span>المصاحف</span>
                        </button>
                    </div>

                    {/* Center: Interactive Surah Selector */}
                    <button
                        onClick={() => {
                            setShowSurahPicker(!showSurahPicker);
                            setShowReciterPicker(false);
                        }}
                        className="group flex flex-col items-center px-4 py-1 rounded-2xl hover:bg-secondary/70 border border-transparent hover:border-accent/35 transition-all select-none text-center"
                        title="اختيار السورة"
                    >
                        <span className="text-[9px] font-bold text-accent tracking-[0.22em] leading-none">سُورَةُ</span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                            <h2 className="font-['Amiri'] text-lg md:text-2xl font-bold text-foreground group-hover:text-primary transition-colors leading-none">
                                {surahContent?.name || "..."}
                            </h2>
                            <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground transition-transform duration-200 ${showSurahPicker ? 'rotate-180 text-primary' : ''}`} />
                        </div>
                    </button>

                    {/* Left: Font Controls, Bookmark, Reciter Picker */}
                    <div className="flex items-center gap-1.5">
                        {/* Font size controls */}
                        <div className="hidden md:flex items-center sanctuary-pill p-0.5 gap-0.5">
                            <button
                                onClick={() => updateState({ mushafFontSize: Math.max(16, (state.mushafFontSize || 22) - 2) })}
                                className="w-7 h-7 rounded-full hover:bg-card text-foreground flex items-center justify-center font-bold text-[11px] transition-colors"
                                title="تصغير الخط"
                            >
                                A-
                            </button>
                            <button
                                onClick={() => updateState({ mushafFontSize: Math.min(44, (state.mushafFontSize || 22) + 2) })}
                                className="w-7 h-7 rounded-full hover:bg-card text-foreground flex items-center justify-center font-bold text-[11px] transition-colors"
                                title="تكبير الخط"
                            >
                                A+
                            </button>
                        </div>

                        {/* Quick Bookmark Toggle */}
                        {currentVerse && (
                            <button
                                onClick={() => updateState({ bookmark: { surahId: selectedSurah, ayahId: currentVerse.id } })}
                                className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all active:scale-95 ${
                                    isBookmarked
                                        ? 'bg-primary border-primary text-primary-foreground shadow-sm'
                                        : 'sanctuary-pill text-muted-foreground hover:text-primary hover:border-accent/45'
                                }`}
                                title={isBookmarked ? 'وردك المحفوظ' : 'حفظ كورد'}
                            >
                                <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                            </button>
                        )}

                        {/* Reciter Selection button */}
                        <button
                            onClick={() => {
                                setShowReciterPicker(!showReciterPicker);
                                setShowSurahPicker(false);
                            }}
                            className={`sanctuary-pill flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold transition-all active:scale-95 font-arabic ${
                                showReciterPicker ? 'border-primary text-primary' : 'hover:border-accent/45'
                            }`}
                        >
                            <User className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span className="max-w-[74px] sm:max-w-[96px] truncate">
                                {selectedReciter.name.split(" ").slice(0, 2).join(" ")}
                            </span>
                        </button>
                    </div>
                </div>
            </header>

            {/* Backdrop for open popovers */}
            {(showReciterPicker || showSurahPicker) && (
                <div
                    className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[2px]"
                    onClick={() => {
                        setShowReciterPicker(false);
                        setShowSurahPicker(false);
                    }}
                />
            )}

            {/* Surah Quick-Switcher Popover */}
            {showSurahPicker && (
                <div className="sanctuary-surface border-accent/35 fixed top-18 left-1/2 -translate-x-1/2 w-[90vw] max-w-sm rounded-3xl z-50 p-4 animate-in zoom-in-95 duration-200">
                    <div className="flex items-center justify-between mb-3">
                        <p className="text-xs font-bold text-foreground">الانتقال إلى سورة</p>
                        <button
                            onClick={() => setShowSurahPicker(false)}
                            className="w-7 h-7 rounded-full bg-secondary hover:bg-primary hover:text-primary-foreground flex items-center justify-center text-muted-foreground transition-colors"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>
                    <div className="relative mb-3">
                        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                        <input
                            value={surahPickerSearch}
                            onChange={(e) => setSurahPickerSearch(e.target.value)}
                            placeholder="ابحث عن السورة..."
                            className="sanctuary-input w-full py-2 pr-9 pl-3 text-xs text-right font-arabic"
                        />
                    </div>
                    <div className="sanctuary-gold-hairline mb-2.5" />
                    <div className="flex flex-col gap-1 max-h-[42vh] overflow-y-auto no-scrollbar">
                        {pickerSurahs.map(s => {
                            const isSelected = s.id.toString() === selectedSurah;
                            return (
                                <button
                                    key={s.id}
                                    onClick={() => {
                                        setSelectedSurah(s.id.toString());
                                        setShowSurahPicker(false);
                                        setSurahPickerSearch("");
                                    }}
                                    className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl transition-all text-right ${
                                        isSelected
                                            ? 'bg-primary text-primary-foreground shadow-sm'
                                            : 'hover:bg-secondary text-foreground/85'
                                    }`}
                                >
                                    <div className="flex items-center gap-2.5">
                                        <span className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono text-[11px] font-bold ${
                                            isSelected ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-secondary text-primary'
                                        }`}>
                                            {s.id}
                                        </span>
                                        <span className="font-['Amiri'] font-bold text-sm">سورة {s.name}</span>
                                    </div>
                                    <span className={`text-[10px] font-bold ${isSelected ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                                        {s.total_verses} آية
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Reciter Picker Popover */}
            {showReciterPicker && (
                <div className="sanctuary-surface border-accent/35 fixed top-18 left-4 md:left-8 w-72 rounded-3xl z-50 p-4 animate-in zoom-in-95 duration-200">
                    <div className="flex items-center justify-between mb-2.5">
                        <p className="text-xs font-bold text-accent tracking-wide">اختر قارئ المصحف</p>
                        <button
                            onClick={() => setShowReciterPicker(false)}
                            className="w-7 h-7 rounded-full bg-secondary hover:bg-primary hover:text-primary-foreground flex items-center justify-center text-muted-foreground transition-colors"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>
                    <div className="sanctuary-gold-hairline mb-3" />
                    <div className="flex flex-col gap-1 max-h-[42vh] overflow-y-auto no-scrollbar">
                        {RECITERS.map(reciter => {
                            const isSelected = state.reciterId === reciter.id;
                            return (
                                <button
                                    key={reciter.id}
                                    onClick={() => { updateState({ reciterId: reciter.id }); setShowReciterPicker(false); }}
                                    className={`flex items-center gap-2.5 p-2.5 rounded-xl transition-all ${
                                        isSelected
                                            ? 'bg-primary text-primary-foreground shadow-sm'
                                            : 'hover:bg-secondary text-foreground/85'
                                    }`}
                                >
                                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                        isSelected ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-secondary text-primary'
                                    }`}>
                                        <User className="w-3.5 h-3.5" />
                                    </div>
                                    <span className="font-bold text-xs text-right flex-1 truncate">{reciter.name}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Main Interactive Ayah Sanctuary Card Container */}
            <div className="relative z-10 flex-1 w-full max-w-3xl mx-auto flex items-center justify-center py-5 px-4 min-h-0">
                {loading ? (
                    <div className="flex flex-col items-center justify-center p-16 gap-4 text-center">
                        <div className="w-11 h-11 border-3 border-accent/25 border-t-primary rounded-full animate-spin" />
                        <p className="text-muted-foreground font-bold tracking-wider text-xs">جاري جلب الآيات الكريمة...</p>
                    </div>
                ) : (
                    <AnimatePresence mode="wait" custom={direction}>
                        {currentVerse ? (
                            <motion.div
                                key={currentVerse.id}
                                custom={direction}
                                variants={slideVariants}
                                initial="enter"
                                animate="center"
                                exit="exit"
                                transition={{
                                    x: { type: "spring", stiffness: 300, damping: 30 },
                                    opacity: { duration: 0.15 }
                                }}
                                className={`sanctuary-panel relative w-full p-6 md:p-9 flex flex-col justify-between min-h-[340px] md:min-h-[430px] max-h-[540px] overflow-hidden transition-all duration-300 ${
                                    isCurrentPlaying
                                        ? 'ring-2 ring-primary/50 border-primary/50 shadow-[0_20px_50px_-14px_hsl(var(--primary)/0.25)]'
                                        : 'border-accent/30'
                                }`}
                            >
                                {/* Top Oud-Gold Architectural Hairline */}
                                <div className="sanctuary-gold-hairline absolute top-0 inset-x-8" />

                                {/* Card Top Actions */}
                                <div className="flex items-center justify-between shrink-0 mb-4 gap-2">
                                    {/* Bookmark Action */}
                                    <button
                                        onClick={() => {
                                            updateState({ bookmark: { surahId: selectedSurah, ayahId: currentVerse.id } });
                                        }}
                                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-[11px] font-bold transition-all ${
                                            isBookmarked
                                                ? 'bg-primary border-primary text-primary-foreground shadow-xs'
                                                : 'sanctuary-pill text-muted-foreground hover:text-foreground hover:border-accent/45'
                                        }`}
                                    >
                                        <Bookmark className={`w-3 h-3 ${isBookmarked ? 'fill-current' : ''}`} />
                                        <span>{isBookmarked ? 'وردك المحفوظ' : 'حفظ كورد'}</span>
                                    </button>

                                    {/* Center subtle playing status */}
                                    {isCurrentPlaying && (
                                        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/12 border border-primary/25 text-primary text-[10px] font-bold">
                                            <Volume2 className="w-3 h-3 animate-pulse" />
                                            <span>جاري التلاوة</span>
                                        </div>
                                    )}

                                    {/* Ayah Number Medallion */}
                                    <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/12 border border-accent/35">
                                        <span className="text-[10px] font-bold text-accent">آية</span>
                                        <span className="text-xs font-black text-foreground font-mono">{currentVerse.id}</span>
                                    </div>
                                </div>

                                {/* Arabic Verse Text - Flex-1 Scrollable */}
                                <div
                                    onClick={() => toggleAudio(currentVerse.id)}
                                    className="flex-1 flex items-center justify-center overflow-y-auto no-scrollbar py-5 px-2 md:px-6 min-h-0 text-center cursor-pointer group/verse"
                                    title="اضغط للاستماع إلى الآية"
                                >
                                    <div
                                        className="flex flex-wrap justify-center gap-x-2.5 gap-y-4 text-center"
                                        style={{ lineHeight: 2.1 }}
                                    >
                                        {currentVerse.words?.filter((w: any) => w.char_type_name === 'word').map((word: any, wIdx: number) => {
                                            const isAllah = word.text_uthmani?.includes('للَّ') || word.text_uthmani?.includes('اللَّ') || word.text_uthmani?.includes('لِلَّ');
                                            return (
                                                <span
                                                    key={word.id || wIdx}
                                                    style={{ fontSize: `${ayahFontSizePx}px` }}
                                                    className={`font-uthman-taha font-['Uthman_Taha_Naskh',_'Amiri'] px-0.5 transition-colors ${
                                                        isAllah
                                                            ? 'text-red-700 dark:text-red-400 font-bold'
                                                            : isCurrentPlaying
                                                                ? 'text-primary'
                                                                : 'text-foreground group-hover/verse:text-foreground/90'
                                                    }`}
                                                >
                                                    {word.text_uthmani}
                                                </span>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Oud-Gold Geometric Ornament Divider */}
                                <div className="flex items-center justify-center gap-2 my-3 shrink-0">
                                    <div className="h-px w-16 bg-gradient-to-r from-transparent to-accent/45" />
                                    <div className="w-2.5 h-2.5 rounded-xs border border-accent/55 flex items-center justify-center rotate-45">
                                        <div className="w-1 h-1 bg-accent" />
                                    </div>
                                    <div className="h-px w-16 bg-gradient-to-l from-transparent to-accent/45" />
                                </div>

                                {/* Translation / Tafsir Trigger Section */}
                                <div className="shrink-0">
                                    <div
                                        onClick={() => {
                                            setSelectedVerseForDetail({
                                                verseKey: `${selectedSurah}:${currentVerse.id}`,
                                                surahName: surahContent.name
                                            });
                                        }}
                                        className="p-3.5 rounded-2xl bg-secondary/55 hover:bg-secondary border border-border hover:border-accent/45 cursor-pointer transition-all text-right group/tafsir"
                                    >
                                        {currentVerse.translation && (
                                            <p className="text-xs text-muted-foreground leading-relaxed font-arabic font-medium truncate mb-1.5">
                                                {currentVerse.translation}
                                            </p>
                                        )}
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[11px] font-bold text-primary flex items-center gap-1.5">
                                                <BookOpen className="w-3.5 h-3.5" />
                                                <span>عرض التفسير والتدبر الكامل</span>
                                            </span>
                                            <ChevronLeft className="w-4 h-4 text-accent group-hover/tafsir:-translate-x-1 transition-transform" />
                                        </div>
                                    </div>
                                </div>

                                {/* Bottom Oud-Gold Architectural Hairline */}
                                <div className="sanctuary-gold-hairline absolute bottom-0 inset-x-8" />
                            </motion.div>
                        ) : (
                            <p className="text-muted-foreground text-xs font-bold">لا تتوفر تفاصيل للآية</p>
                        )}
                    </AnimatePresence>
                )}
            </div>

            {/* Refined Floating Sanctuary Audio & Paginator Bar */}
            <div className="relative z-20 w-full max-w-xl mx-auto px-4 pb-4 shrink-0 flex flex-col items-center gap-2.5">
                <div className="sanctuary-surface border-accent/30 w-full rounded-3xl p-3 flex flex-col gap-3">
                    {/* Hairline Progress Bar */}
                    <div className="w-full bg-secondary h-1.5 rounded-full overflow-hidden">
                        <div
                            className="bg-gradient-to-r from-primary to-accent h-full rounded-full transition-all duration-300"
                            style={{ width: `${(activeVerseId / (totalVerses || 1)) * 100}%` }}
                        />
                    </div>

                    <div className="w-full flex items-center justify-between gap-2">
                        {/* Next Button */}
                        <button
                            onClick={() => {
                                if (activeVerseId < totalVerses) {
                                    navigateAyah(activeVerseId + 1);
                                }
                            }}
                            disabled={activeVerseId >= totalVerses || loading}
                            className="sanctuary-pill flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold disabled:opacity-35 disabled:cursor-not-allowed hover:border-accent/45 hover:bg-secondary active:scale-95 transition-all select-none font-arabic"
                        >
                            <ChevronRight className="w-3.5 h-3.5 text-primary" />
                            <span>الآية التالية</span>
                        </button>

                        {/* Play / Pause Sanctuary CTA */}
                        <div className="flex flex-col items-center gap-1">
                            <button
                                onClick={() => currentVerse && toggleAudio(currentVerse.id)}
                                disabled={loading}
                                className={`sanctuary-btn-primary w-11 h-11 rounded-full flex items-center justify-center hover:scale-105 active:scale-95 disabled:opacity-50 transition-all ${
                                    isCurrentPlaying ? 'ring-4 ring-primary/25' : ''
                                }`}
                                title={isCurrentPlaying ? 'إيقاف التلاوة' : 'تشغيل التلاوة'}
                            >
                                {isCurrentPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                            </button>
                        </div>

                        {/* Prev Button */}
                        <button
                            onClick={() => {
                                if (activeVerseId > 1) {
                                    navigateAyah(activeVerseId - 1);
                                }
                            }}
                            disabled={activeVerseId <= 1 || loading}
                            className="sanctuary-pill flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold disabled:opacity-35 disabled:cursor-not-allowed hover:border-accent/45 hover:bg-secondary active:scale-95 transition-all select-none font-arabic"
                        >
                            <span>الآية السابقة</span>
                            <ChevronLeft className="w-3.5 h-3.5 text-primary" />
                        </button>
                    </div>
                </div>

                {/* Progress caption */}
                <span className="text-[11px] text-muted-foreground font-bold font-arabic select-none">
                    الآية {activeVerseId} من {totalVerses}
                </span>
            </div>

            {/* Audio engine */}
            <audio
                ref={audioRef}
                onEnded={handleAudioEnded}
            />

            {/* Verse details popup */}
            {selectedVerseForDetail && (
                <VerseDetailsModal
                    verseKey={selectedVerseForDetail.verseKey}
                    surahName={selectedVerseForDetail.surahName}
                    onClose={() => setSelectedVerseForDetail(null)}
                />
            )}
        </div>
    );
}
