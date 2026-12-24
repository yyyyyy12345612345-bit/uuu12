"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Loader2, Play, Search, User, X,
  ChevronRight, ChevronLeft, BookOpen,
  Menu, Layers, Pause
} from "lucide-react";
import { navigateInstantly } from "@/lib/navigation";
import surahsData from "@/data/surahs.json";
import { RECITERS } from "@/data/reciters";
import { useEditor } from "@/store/useEditor";
import { getAudioUrl, fetchVerseTafsir } from "@/lib/quranUtils";
import { logAppEvent } from "@/lib/firebase";
import { setupMediaSession, setPlaybackState } from "@/lib/mediaSession";
import { startPageTimer, endPageTimer } from "@/lib/points";
import { VerseDetailsModal } from "./VerseDetailsModal";

const API_ROOT = "https://api.quran.com/api/v4";

const SURAH_START_PAGES: Record<number, number> = {
  1:1, 2:2, 3:50, 4:77, 5:106, 6:128, 7:151, 8:177, 9:187, 10:208, 11:221, 12:235, 13:249, 14:255, 15:262, 16:267, 17:282, 18:293, 19:305, 20:312,
  21:322, 22:332, 23:342, 24:350, 25:359, 26:367, 27:377, 28:385, 29:396, 30:404, 31:411, 32:415, 33:418, 34:428, 35:434, 36:440, 37:446, 38:453, 39:458, 40:467,
  41:477, 42:483, 43:489, 44:496, 45:499, 46:502, 47:507, 48:511, 49:515, 50:518, 51:520, 52:523, 53:526, 54:528, 55:531, 56:534, 57:537, 58:542, 59:545, 60:549,
  61:551, 62:553, 63:554, 64:556, 65:558, 66:560, 67:562, 68:564, 69:566, 70:568, 71:570, 72:572, 73:574, 74:575, 75:577, 76:578, 77:580, 78:582, 79:583, 80:585,
  81:586, 82:587, 83:587, 84:589, 85:590, 86:591, 87:591, 88:592, 89:593, 90:594, 91:595, 92:595, 93:596, 94:596, 95:597, 96:597, 97:598, 98:598, 99:599, 100:599,
  101:600, 102:600, 103:601, 104:601, 105:601, 106:602, 107:602, 108:602, 109:603, 110:603, 111:603, 112:604, 113:604, 114:604
};

function renderWithLafzAlJalalah(text: string) {
  if (!text) return null;
  const parts = text.split(/(\s+)/);
  return parts.map((part, idx) => {
    const isAllah =
      part.includes("للَّ") ||
      part.includes("اللَّ") ||
      part.includes("لِلَّ") ||
      part.includes("اللّٰ") ||
      part.includes("للّٰ");
    if (isAllah) {
      return (
        <span key={idx} className="text-red-700 dark:text-red-400">
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function sanitizeTajweedHtml(rawHtml: string): string {
  if (!rawHtml) return "";
  // Strip trailing end-of-verse marker spans
  const withoutEnd = rawHtml.replace(/\s*<span\s+class=["']?end["']?[^>]*>.*?<\/span>/gi, "");
  // Strip dangerous tag blocks completely
  const strippedBlocks = withoutEnd.replace(/<(script|style|iframe|object|embed|svg|math)[^>]*>[\s\S]*?<\/\1>/gi, "");
  // Strictly whitelist ONLY <tajweed class="...">, <span>, </tajweed>, </span>, <bdi>, </bdi>
  return strippedBlocks.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (match, tagName: string, attrs: string) => {
    const tag = tagName.toLowerCase();
    const isClosing = match.startsWith("</");
    if (tag === "tajweed") {
      if (isClosing) return "</tajweed>";
      const classMatch = attrs.match(/\bclass\s*=\s*(?:"([a-zA-Z0-9_\-\s]+)"|'([a-zA-Z0-9_\-\s]+)'|([a-zA-Z0-9_\-]+))/i);
      const safeClass = classMatch ? (classMatch[1] || classMatch[2] || classMatch[3] || "").trim() : "";
      return safeClass ? `<tajweed class="${safeClass}">` : "<tajweed>";
    }
    if (tag === "span") {
      return isClosing ? "</span>" : "<span>";
    }
    if (tag === "bdi") {
      return isClosing ? "</bdi>" : "<bdi>";
    }
    return "";
  });
}

export function DigitalMushaf({ isTafseerMode = false }: { isTafseerMode?: boolean }) {
  const { state, updateState } = useEditor();
  const [pages, setPages] = useState<any[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [maxLoadedPage, setMaxLoadedPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [isPlayingPage, setIsPlayingPage] = useState(false);
  const [currentPlayingVerse, setCurrentPlayingVerse] = useState<{pageIndex: number, verseIndex: number} | null>(null);
  const [showReciterPicker, setShowReciterPicker] = useState(false);
  const [isIndexOpen, setIsIndexOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedVerseForDetail, setSelectedVerseForDetail] = useState<{verseKey: string, surahName: string} | null>(null);
  const [showTafseerDrawer, setShowTafseerDrawer] = useState(true);
  const [quickTafseerText, setQuickTafseerText] = useState<string>("");

  useEffect(() => {
    if (currentPlayingVerse && pages[currentPlayingVerse.pageIndex]?.verses[currentPlayingVerse.verseIndex]) {
      setShowTafseerDrawer(true);
      const verse = pages[currentPlayingVerse.pageIndex].verses[currentPlayingVerse.verseIndex];
      if (verse?.verse_key) {
        setQuickTafseerText("جاري جلب التفسير الميسر...");
        fetchVerseTafsir(verse.verse_key, 14).then(res => {
          if (res?.text) setQuickTafseerText(res.text.replace(/<[^>]*>?/gm, ''));
          else setQuickTafseerText("التفسير غير متوفر حالياً");
        }).catch(() => setQuickTafseerText(""));
      }
    }
  }, [currentPlayingVerse, pages]);

  const audioRef = useRef<HTMLAudioElement>(null);
  const observerTarget = useRef(null);
  const loadingRef = useRef(false);
  const consecutiveAudioErrorsRef = useRef(0);

  async function fetchPageBatch(startPage: number, clear = false) {
    if (loadingRef.current || startPage > 604) return;
    loadingRef.current = true;
    setIsLoading(true);
    try {
        const batchSize = 3;
        const newPagesData: { page: number; verses: unknown[] }[] = [];
        const quranComIds: Record<string, number> = {
            'basit': 1, 'basit_m': 2, 'sds': 3, 'shur': 4, 'husr': 5, 'afasy': 7,
            'abkr': 8, 'shatree': 9, 'minsh': 10, 'jbr': 11, 'yasser': 12, 'maher': 12,
            'ajm': 54, 's_gmd': 55, 'qtm': 56, 'lhdan': 61, 'ayyub': 113, 'jleel': 41, 'hazza': 128
        };
        const recitationId = quranComIds[state.reciterId] || 7;

        for (let i = 0; i < batchSize; i++) {
            const pageNum = startPage + i;
            if (pageNum > 604) break;
            try {
              const resCloud = await fetch(`https://api.alquran.cloud/v1/page/${pageNum}/quran-uthmani`);
              if (resCloud.ok) {
                const cloudJson = await resCloud.json();
                if (cloudJson?.data?.ayahs) {
                  const formattedVerses = cloudJson.data.ayahs.map((a: any) => ({
                    id: a.numberInSurah,
                    verse_key: `${a.surah.number}:${a.numberInSurah}`,
                    text_uthmani: a.text,
                    text: a.text,
                    juz_number: a.juz,
                    page_number: a.page,
                    surah: a.surah
                  }));
                  newPagesData.push({ page: pageNum, verses: formattedVerses });
                  continue;
                }
              }
            } catch (cloudErr) {
              console.warn("AlQuran Cloud fallback to API_ROOT", cloudErr);
            }

            const response = await fetch(`${API_ROOT}/verses/by_page/${pageNum}?language=ar&words=true&word_fields=text_uthmani,char_type_name&fields=text_uthmani,verse_key,text_uthmani_tajweed&audio=${recitationId}`);
            const data = await response.json();
            if (data.verses) newPagesData.push({ page: pageNum, verses: data.verses });
        }
        if (clear) {
            setPages(newPagesData);
        } else {
            setPages(prev => {
                const existingPageNums = new Set(prev.map(p => p.page));
                const uniqueNewPages = newPagesData.filter(p => !existingPageNums.has(p.page));
                const combined = [...prev, ...uniqueNewPages];
                return combined.length > 6 ? combined.slice(combined.length - 6) : combined;
            });
        }
        if (newPagesData.length > 0) {
            const lastPageInBatch = newPagesData[newPagesData.length - 1].page;
            if (clear) {
                setCurrentPage(startPage);
                setMaxLoadedPage(lastPageInBatch);
                localStorage.setItem("last_read_page", startPage.toString());
                logAppEvent("change_page", { page: startPage });
            } else {
                setMaxLoadedPage(prev => Math.max(prev, lastPageInBatch));
            }
        }
    } catch (error) {
        console.error('Error fetching pages:', error);
    } finally {
        setIsLoading(false);
        loadingRef.current = false;
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sId = params.get('surahId');
    const pId = params.get('page');

    let initialPage = 1;
    if (pId) {
      initialPage = parseInt(pId);
    } else if (sId) {
      initialPage = SURAH_START_PAGES[parseInt(sId)] || 1;
    } else {
      const savedPage = localStorage.getItem("last_read_page");
      initialPage = savedPage ? parseInt(savedPage) : 1;
    }
    fetchPageBatch(initialPage, true);

    // Cleanup: pause audio on unmount to avoid "play() interrupted" errors
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }
    };
  }, []);

  // Update URL when page changes to support sharing/deep-linking
  useEffect(() => {
    if (currentPage > 0) {
        const url = new URL(window.location.href);
        url.searchParams.set('page', currentPage.toString());
        url.searchParams.delete('surahId'); // Prioritize page for accuracy
        window.history.replaceState(null, '', url.toString());
    }
  }, [currentPage]);

  useEffect(() => {
    fetchPageBatch(pages[0]?.page || currentPage, true);
  }, [state.reciterId]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting && !loadingRef.current && maxLoadedPage < 604) {
          fetchPageBatch(maxLoadedPage + 1);
        }
      },
      { threshold: 0.1, rootMargin: '1500px' }
    );
    if (observerTarget.current) observer.observe(observerTarget.current);
    return () => observer.disconnect();
  }, [maxLoadedPage]);

  useEffect(() => {
    const pointsObserver = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const pageId = entry.target.getAttribute("data-page");
            if (pageId) {
              const pointsToAward = isPlayingPage ? 6 : 3;
              endPageTimer(pointsToAward).then(res => {
                if (res.success) console.log(`Earned ${pointsToAward} points for a page`);
              });
              startPageTimer(pageId);
            }
          }
        });
      },
      { threshold: 0.7 }
    );
    const pageElements = document.querySelectorAll("[data-page]");
    pageElements.forEach(el => pointsObserver.observe(el));
    return () => pointsObserver.disconnect();
  }, [pages, isPlayingPage]);

  const playVerse = (pIdx: number, vIdx: number, isAutoAdvance = false) => {
    const verse = pages[pIdx]?.verses[vIdx];
    if (!verse) return;
    if (isTafseerMode) {
        const [sId] = verse.verse_key.split(':');
        const sName = surahsData.find(s => s.id === parseInt(sId))?.name || "";
        setSelectedVerseForDetail({ verseKey: verse.verse_key, surahName: sName });
        return;
    }

    if (!isAutoAdvance) {
        consecutiveAudioErrorsRef.current = 0;
    }

    const isSameVerse = currentPlayingVerse?.pageIndex === pIdx && currentPlayingVerse?.verseIndex === vIdx;
    if (isSameVerse && isPlayingPage) {
        setIsPlayingPage(false);
        if (audioRef.current) {
            audioRef.current.pause();
        }
        setPlaybackState('paused');
        return;
    }

    setCurrentPlayingVerse({ pageIndex: pIdx, verseIndex: vIdx });
    setIsPlayingPage(true);
    if (audioRef.current) {
        const [sura, ayah] = verse.verse_key.split(':');
        const audioUrl = getAudioUrl(parseInt(sura), parseInt(ayah), state.reciterId, verse.id);
        audioRef.current.src = audioUrl;
        audioRef.current.play().catch(err => {
            console.error("Playback failed", err);
        });
        const surahName = surahsData.find(s => s.id === parseInt(sura))?.name || "";
        setupMediaSession(
            { title: `سورة ${surahName} - آية ${ayah}`, artist: RECITERS.find(r => r.id === state.reciterId)?.name || "قارئ", album: 'المصحف المرتل' },
            {
              onPlay: () => { audioRef.current?.play(); setIsPlayingPage(true); },
              onPause: () => { audioRef.current?.pause(); setIsPlayingPage(false); },
              onNext: () => { if (vIdx + 1 < pages[pIdx].verses.length) playVerse(pIdx, vIdx + 1); else if (pIdx + 1 < pages.length) playVerse(pIdx + 1, 0); },
              onPrev: () => { if (vIdx > 0) playVerse(pIdx, vIdx - 1); else if (pIdx > 0) playVerse(pIdx - 1, pages[pIdx-1].verses.length - 1); },
            }
        );
        setPlaybackState('playing');
        logAppEvent("play_verse", { surah: sura, verse: ayah, reciter: state.reciterId });
    }
  };

  const handleAudioEnd = () => {
    consecutiveAudioErrorsRef.current = 0;
    if (isPlayingPage && currentPlayingVerse) {
        const { pageIndex, verseIndex } = currentPlayingVerse;
        if (verseIndex + 1 < pages[pageIndex].verses.length) playVerse(pageIndex, verseIndex + 1, true);
        else if (pageIndex + 1 < pages.length) playVerse(pageIndex + 1, 0, true);
    }
  };

  const handleAudioError = () => {
    if (!isPlayingPage || !currentPlayingVerse) return;
    consecutiveAudioErrorsRef.current += 1;
    if (consecutiveAudioErrorsRef.current >= 2) {
        setIsPlayingPage(false);
        setCurrentPlayingVerse(null);
        setPlaybackState('paused');
        if (audioRef.current) {
            audioRef.current.pause();
        }
        return;
    }
    const { pageIndex, verseIndex } = currentPlayingVerse;
    if (verseIndex + 1 < pages[pageIndex].verses.length) playVerse(pageIndex, verseIndex + 1, true);
    else if (pageIndex + 1 < pages.length) playVerse(pageIndex + 1, 0, true);
  };

  const filteredSurahs = surahsData.filter(s =>
    (s.name || "").includes(searchQuery) ||
    (s.transliteration || "").toLowerCase().includes((searchQuery || "").toLowerCase()) ||
    s.id.toString() === searchQuery.trim()
  );

  const activePlayingVerseObj =
    currentPlayingVerse && pages[currentPlayingVerse.pageIndex]?.verses[currentPlayingVerse.verseIndex]
      ? pages[currentPlayingVerse.pageIndex].verses[currentPlayingVerse.verseIndex]
      : null;

  const activePlayingSurahName = activePlayingVerseObj
    ? surahsData.find(s => s.id === parseInt(activePlayingVerseObj.verse_key.split(':')[0]))?.name || ""
    : "";

  return (
    <div className="h-full w-full flex flex-col bg-background text-foreground font-['Tajawal'] relative overflow-hidden">

      {/* Spiritual Sanctuary Ambient Atmosphere */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[340px] sanctuary-canopy-glow rounded-full blur-3xl opacity-75" />
          <div className="absolute inset-0 islamic-pattern opacity-45" />
      </div>

      <audio
        ref={audioRef}
        onPlay={() => { consecutiveAudioErrorsRef.current = 0; }}
        onEnded={handleAudioEnd}
        onError={handleAudioError}
      />

      {/* Architectural Sanctuary Header Bar */}
      <header className="sanctuary-header-bar h-14 md:h-16 shrink-0 px-3 md:px-8 flex items-center justify-between z-[100]">
          {/* Right: Index, Search, Change Mushaf */}
          <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => setIsIndexOpen(true)}
                className="sanctuary-pill w-9 h-9 flex items-center justify-center text-foreground hover:border-accent/45 hover:text-primary transition-all active:scale-95"
                title="فهرس السور"
              >
                  <Menu className="w-4 h-4" />
              </button>
              <button
                onClick={() => setIsIndexOpen(true)}
                className="sanctuary-pill hidden sm:flex w-9 h-9 items-center justify-center text-muted-foreground hover:border-accent/45 hover:text-primary transition-all active:scale-95"
                title="بحث في السور"
              >
                  <Search className="w-4 h-4" />
              </button>
              <button
                onClick={() => navigateInstantly('/mushaf-choice')}
                className="sanctuary-pill flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold hover:border-accent/45 hover:bg-secondary active:scale-95 transition-all font-arabic"
                title="تغيير نوع المصحف"
              >
                  <Layers className="w-3.5 h-3.5 text-primary" />
                  <span className="hidden xs:inline sm:inline">تغيير المصحف</span>
              </button>
          </div>

          {/* Center: Title with Oud-Gold Accent */}
          <div className="flex flex-col items-center select-none">
              <h1 className="font-['Amiri'] text-lg md:text-2xl font-bold text-foreground leading-none">
                {isTafseerMode ? 'مصحف التفسير' : 'المصحف الشريف'}
              </h1>
              <div className="flex items-center gap-2 mt-1">
                  <div className="h-px w-6 bg-gradient-to-r from-transparent to-accent/55" />
                  <div className="w-1.5 h-1.5 rounded-full bg-accent" />
                  <div className="h-px w-6 bg-gradient-to-l from-transparent to-accent/55" />
              </div>
          </div>

          {/* Left: Font Controls & Reciter Picker */}
          <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="hidden md:flex items-center sanctuary-pill p-0.5 gap-0.5">
                  <button
                    onClick={() => updateState({ mushafFontSize: Math.max(16, state.mushafFontSize - 2) })}
                    className="w-7 h-7 rounded-full hover:bg-card text-foreground flex items-center justify-center font-bold text-[11px] transition-colors"
                    title="تصغير الخط"
                  >
                    A-
                  </button>
                  <button
                    onClick={() => updateState({ mushafFontSize: Math.min(60, state.mushafFontSize + 2) })}
                    className="w-7 h-7 rounded-full hover:bg-card text-foreground flex items-center justify-center font-bold text-[11px] transition-colors"
                    title="تكبير الخط"
                  >
                    A+
                  </button>
              </div>
              <button
                onClick={() => setShowReciterPicker(!showReciterPicker)}
                className={`sanctuary-pill w-9 h-9 flex items-center justify-center transition-all relative active:scale-95 ${
                  showReciterPicker ? 'border-primary text-primary' : 'text-foreground hover:border-accent/45 hover:text-primary'
                }`}
                title="اختيار القارئ"
              >
                  <User className="w-4 h-4" />
                  {showReciterPicker && <div className="absolute top-1.5 right-1.5 w-2 h-2 bg-accent rounded-full" />}
              </button>
          </div>
      </header>

      {/* Backdrop for Reciter Picker */}
      {showReciterPicker && (
          <div
            className="fixed inset-0 z-[190] bg-black/20 backdrop-blur-[2px]"
            onClick={() => setShowReciterPicker(false)}
          />
      )}

      {/* Reciter Picker Popover */}
      {showReciterPicker && (
          <div className="sanctuary-surface border-accent/35 absolute top-18 left-4 md:left-8 w-80 rounded-3xl shadow-2xl z-[200] p-5 animate-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-bold text-accent tracking-wide">اختر قارئ المصحف</p>
                  <button
                    onClick={() => setShowReciterPicker(false)}
                    className="w-7 h-7 rounded-full bg-secondary hover:bg-primary hover:text-primary-foreground flex items-center justify-center text-muted-foreground transition-colors"
                  >
                      <X className="w-3.5 h-3.5" />
                  </button>
              </div>
              <div className="sanctuary-gold-hairline mb-3" />
              <div className="flex flex-col gap-1.5 max-h-[50vh] overflow-y-auto no-scrollbar">
                  {RECITERS.map(reciter => {
                      const isSelected = state.reciterId === reciter.id;
                      return (
                        <button
                          key={reciter.id}
                          onClick={() => { updateState({ reciterId: reciter.id }); setShowReciterPicker(false); }}
                          className={`flex items-center gap-3 p-3 rounded-2xl transition-all ${
                            isSelected
                              ? 'bg-primary text-primary-foreground shadow-sm'
                              : 'hover:bg-secondary text-foreground/85'
                          }`}
                        >
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              isSelected ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-secondary text-primary'
                            }`}>
                                <User className="w-4 h-4" />
                            </div>
                            <span className="font-bold text-xs sm:text-sm text-right flex-1 truncate">{reciter.name}</span>
                        </button>
                      );
                  })}
              </div>
          </div>
      )}

      {/* Side Surah Index Drawer */}
      {isIndexOpen && (
          <div className="absolute inset-0 z-[2000] flex animate-in fade-in duration-200">
              <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" onClick={() => setIsIndexOpen(false)} />
              <div className="relative w-full max-w-sm bg-card border-l border-border shadow-2xl flex flex-col p-5 md:p-6 animate-in slide-in-from-right duration-300 overflow-hidden">
                  <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />
                  <div className="flex items-center justify-between mb-4">
                      <div>
                          <span className="text-[10px] font-bold text-accent tracking-wider">التنقل السريع</span>
                          <h3 className="font-['Amiri'] text-xl font-bold text-foreground">فهرس السور</h3>
                      </div>
                      <button
                        onClick={() => setIsIndexOpen(false)}
                        className="w-8 h-8 bg-secondary rounded-xl flex items-center justify-center text-muted-foreground hover:bg-primary hover:text-primary-foreground transition-all border border-border"
                      >
                          <X className="w-4 h-4" />
                      </button>
                  </div>

                  <div className="relative mb-4 group">
                      <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors w-4 h-4" />
                      <input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="ابحث عن السورة بالاسم أو الرقم..."
                        className="sanctuary-input w-full py-2.5 pr-10 pl-4 text-sm text-right font-arabic placeholder:text-muted-foreground/70"
                      />
                  </div>

                  <div className="sanctuary-gold-hairline mb-3" />

                  <div className="flex-1 overflow-y-auto no-scrollbar space-y-2">
                      {filteredSurahs.map(s => (
                          <button
                            key={s.id}
                            onClick={() => { setPages([]); fetchPageBatch(SURAH_START_PAGES[s.id] || 1, true); setIsIndexOpen(false); }}
                            className="w-full p-3 rounded-2xl bg-secondary/45 border border-border hover:border-accent/50 hover:bg-secondary transition-all group flex items-center justify-between text-right"
                          >
                              <div className="flex items-center gap-3">
                                  <div className="w-9 h-9 rounded-xl bg-card border border-accent/35 group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary flex items-center justify-center text-primary font-mono text-xs font-bold transition-colors">
                                      {s.id}
                                  </div>
                                  <div>
                                      <h4 className="font-['Amiri'] text-base font-bold text-foreground group-hover:text-primary transition-colors">سورة {s.name}</h4>
                                      <p className="text-[10px] font-bold text-muted-foreground">صفحة {SURAH_START_PAGES[s.id] || 1}</p>
                                  </div>
                              </div>
                              <div className="text-left">
                                  <p className="text-xs font-bold text-primary">{s.total_verses} آية</p>
                                  <p className="text-[10px] font-bold text-muted-foreground">{s.type === 'meccan' ? 'مكية' : 'مدنية'}</p>
                              </div>
                          </button>
                      ))}
                  </div>
              </div>
          </div>
      )}

      {/* Main Mushaf Content (Preserves overflow-y-auto & IntersectionObserver 100%) */}
      <main className="relative z-10 flex-1 flex flex-col items-center overflow-y-auto no-scrollbar py-8 md:py-12 px-3 sm:px-4 md:px-6 scroll-smooth gpu-layer">
          <div className={`max-w-4xl w-full flex flex-col items-center gap-10 md:gap-12 transition-all duration-300 ${currentPlayingVerse && showTafseerDrawer ? 'xl:pr-0 xl:pl-72' : ''}`}>
              {pages.length > 0 ? (
                  pages.map((pData, pIdx) => (
                      <div key={`p-${pData.page}`} className="w-full relative gpu-layer">
                          <MushafPage
                              pData={pData}
                              pIdx={pIdx}
                              currentPlayingVerse={currentPlayingVerse}
                              playVerse={playVerse}
                              mushafFontSize={state.mushafFontSize}
                              onShowDetail={(verseKey: string, surahName: string) => setSelectedVerseForDetail({ verseKey, surahName })}
                          />
                      </div>
                  ))
              ) : (
                  <div className="flex flex-col items-center gap-6 py-36 text-center">
                      <div className="w-16 h-16 border-4 border-accent/25 border-t-primary rounded-full animate-spin" />
                      <p className="text-muted-foreground font-bold text-sm tracking-widest">جاري تهيئة صفحات المصحف...</p>
                  </div>
              )}
              <div ref={observerTarget} className="h-40 w-full" />
          </div>
      </main>

      {/* Adaptive Light/Dark Floating Sanctuary Navigation Pill */}
      <footer className="sanctuary-surface border-accent/35 fixed bottom-20 md:bottom-7 left-1/2 -translate-x-1/2 rounded-full px-3.5 sm:px-4 py-2 flex items-center gap-2.5 sm:gap-3 z-[100]">
          <div className="flex items-center gap-1">
              <button
                onClick={() => updateState({ mushafFontSize: Math.max(16, state.mushafFontSize - 2) })}
                className="w-7 h-7 rounded-full bg-secondary hover:bg-secondary/80 border border-border text-foreground flex items-center justify-center font-bold transition-all text-[10px]"
                title="تصغير الخط"
              >A-</button>
              <button
                onClick={() => updateState({ mushafFontSize: Math.min(60, state.mushafFontSize + 2) })}
                className="w-7 h-7 rounded-full bg-secondary hover:bg-secondary/80 border border-border text-foreground flex items-center justify-center font-bold transition-all text-[10px]"
                title="تكبير الخط"
              >A+</button>
          </div>

          <div className="w-px h-5 bg-border" />

          <div className="flex items-center gap-2">
              <button
                disabled={isLoading}
                onClick={() => {
                    const p = pages[0]?.page || currentPage;
                    const target = Math.max(1, p - 1);
                    if (target !== p) {
                        setPages([]);
                        fetchPageBatch(target, true);
                    }
                }}
                className={`w-7 h-7 rounded-full bg-secondary hover:bg-secondary/80 border border-border text-foreground flex items-center justify-center transition-all ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
                title="الصفحة السابقة"
              >
                  {isLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <ChevronRight className="w-4 h-4" />}
              </button>
              <div className="text-center min-w-[78px] px-1">
                  <p className="text-[10px] font-bold text-primary font-arabic leading-none truncate max-w-[96px]">
                    {(() => {
                      const vKey = pages[0]?.verses[0]?.verse_key || pages[pages.length-1]?.verses[0]?.verse_key;
                      if (!vKey) return "سورة ...";
                      const sId = parseInt(vKey.split(':')[0]);
                      return `سورة ${surahsData.find(s => s.id === sId)?.name || ""}`;
                    })()}
                  </p>
                  <p className="text-[10px] font-bold text-muted-foreground leading-none mt-1">
                    ص {toArabicNumerals(pages[0]?.page || currentPage || 1)}
                  </p>
              </div>
              <button
                disabled={isLoading}
                onClick={() => {
                    const p = pages[0]?.page || currentPage;
                    const target = Math.min(604, p + 1);
                    if (target <= 604 && target !== p) {
                        setPages([]);
                        fetchPageBatch(target, true);
                    }
                }}
                className={`sanctuary-btn-primary w-7 h-7 rounded-full hover:scale-105 flex items-center justify-center transition-all ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
                title="الصفحة التالية"
              >
                  {isLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
          </div>

          <div className="w-px h-5 bg-border" />

          <button
            onClick={() => {
                if(isPlayingPage) {
                    setIsPlayingPage(false);
                    audioRef.current?.pause();
                } else {
                    setIsPlayingPage(true);
                    playVerse(0, 0);
                }
            }}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-all shadow-sm ${
              isPlayingPage
                ? 'bg-destructive text-destructive-foreground'
                : 'sanctuary-btn-primary hover:scale-105'
            }`}
            title={isPlayingPage ? 'إيقاف التلاوة' : 'تشغيل تلاوة الصفحة'}
          >
              {isPlayingPage ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
          </button>
      </footer>

      {/* Serene Side Tafsir Panel (Desktop Side Panel / Mobile Floating Sheet) */}
      {currentPlayingVerse && showTafseerDrawer && (
          <aside className="fixed bottom-36 left-1/2 -translate-x-1/2 w-[90%] max-w-md xl:left-6 xl:translate-x-0 xl:top-22 xl:bottom-24 xl:w-80 z-[90] animate-in fade-in slide-in-from-bottom-6 duration-300 flex flex-col">
              <div className="sanctuary-surface border-accent/35 rounded-3xl p-4 xl:p-5 relative flex flex-col xl:h-full overflow-hidden">
                  <div className="sanctuary-gold-hairline absolute top-0 inset-x-6" />

                  {/* Header */}
                  <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
                      <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-xl bg-primary/12 border border-primary/25 text-primary flex items-center justify-center">
                              <BookOpen className="w-3.5 h-3.5" />
                          </span>
                          <div className="text-right">
                              <p className="text-[10px] font-bold text-accent leading-none">التفسير الميسر</p>
                              {activePlayingSurahName && (
                                  <p className="text-xs font-bold text-foreground mt-0.5">
                                      سورة {activePlayingSurahName} — آية {activePlayingVerseObj?.verse_key?.split(':')[1]}
                                  </p>
                              )}
                          </div>
                      </div>
                      <button
                        onClick={() => setShowTafseerDrawer(false)}
                        className="w-7 h-7 rounded-full bg-secondary hover:bg-primary hover:text-primary-foreground flex items-center justify-center text-muted-foreground transition-all shrink-0"
                        title="إغلاق التفسير"
                      >
                          <X className="w-3.5 h-3.5" />
                      </button>
                  </div>

                  <div className="sanctuary-gold-hairline mb-3 shrink-0" />

                  {/* Tafsir body */}
                  <div className="overflow-y-auto no-scrollbar max-h-36 xl:max-h-none xl:flex-1">
                      <p className="text-xs md:text-sm text-foreground/90 font-arabic font-medium text-right leading-[1.95]">
                          {quickTafseerText || "جاري جلب التفسير..."}
                      </p>
                  </div>

                  {/* Full details CTA */}
                  <button
                    onClick={() => {
                        const verse = pages[currentPlayingVerse.pageIndex].verses[currentPlayingVerse.verseIndex];
                        const [sId] = verse.verse_key.split(':');
                        setSelectedVerseForDetail({ verseKey: verse.verse_key, surahName: surahsData.find(s => s.id === parseInt(sId))?.name || "" });
                    }}
                    className="mt-3.5 pt-3 border-t border-border w-full flex items-center justify-center gap-1.5 text-primary hover:text-accent transition-colors text-xs font-bold shrink-0"
                  >
                      <span>عرض التفسير الكامل والتدبر</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
              </div>
          </aside>
      )}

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

function toArabicNumerals(numStr: string | number) {
  const arabicChars = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return numStr.toString().replace(/[0-9]/g, (w) => arabicChars[parseInt(w)]);
}

const SurahHeaderLine = ({ isLeft }: { isLeft: boolean }) => (
    <svg
        width="120"
        height="20"
        viewBox="0 0 120 20"
        fill="none"
        className={`text-accent opacity-65 hidden md:block ${isLeft ? '' : 'scale-x-[-1]'}`}
    >
        <line x1="0" y1="10" x2="45" y2="10" stroke="currentColor" strokeWidth="1" />
        <circle cx="51" cy="10" r="1.8" fill="currentColor" />
        <line x1="57" y1="10" x2="67" y2="10" stroke="currentColor" strokeWidth="1" />
        <circle cx="76" cy="10" r="4.2" stroke="currentColor" strokeWidth="1" fill="none" />
        <circle cx="76" cy="10" r="1.4" fill="currentColor" />
        <line x1="85" y1="10" x2="95" y2="10" stroke="currentColor" strokeWidth="1" />
        <circle cx="101" cy="10" r="1.8" fill="currentColor" />
        <line x1="107" y1="10" x2="120" y2="10" stroke="currentColor" strokeWidth="1" />
    </svg>
);

const MushafPage = React.memo(({ pData, pIdx, currentPlayingVerse, playVerse, mushafFontSize, onShowDetail }: any) => {
    const firstVerse = pData.verses[0];
    const sId = firstVerse ? parseInt(firstVerse.verse_key.split(':')[0]) : 1;
    const surahInfo = surahsData.find(s => s.id === sId);
    const pageNum = pData.page;

    return (
        <div
            data-page={pData.page}
            className="sanctuary-panel flex flex-col relative w-full min-h-[900px] md:min-h-[1100px] border-accent/35 rounded-[2rem] overflow-hidden transition-colors duration-300"
        >
            {/* Subtle Parchment / Velvet Grain */}
            <div className="absolute inset-0 z-0 pointer-events-none opacity-[0.025] bg-[radial-gradient(hsl(var(--foreground))_0.75px,transparent_0.75px)] [background-size:18px_18px]" />

            {/* Double-Hairline Golden Sanctuary Page Border */}
            <div className="absolute inset-0 z-10 pointer-events-none">
                <svg className="absolute inset-0 w-full h-full text-accent/45 dark:text-accent/35" preserveAspectRatio="none" viewBox="0 0 800 1200">
                    {/* Outer golden hairline */}
                    <path
                      d="M 50 20 L 750 20 A 30 30 0 0 0 780 50 L 780 1150 A 30 30 0 0 0 750 1180 L 50 1180 A 30 30 0 0 0 20 1150 L 20 50 A 30 30 0 0 0 50 20 Z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      opacity="0.85"
                    />

                    {/* Inner golden hairline */}
                    <path
                      d="M 54 28 L 746 28 A 26 26 0 0 0 772 54 L 772 1146 A 26 26 0 0 0 746 1172 L 54 1172 A 26 26 0 0 0 28 1146 L 28 54 A 26 26 0 0 0 54 28 Z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="0.9"
                      opacity="0.55"
                    />

                    {/* Subtle Corner Ornaments */}
                    <circle cx="50" cy="50" r="2.8" fill="currentColor" />
                    <circle cx="50" cy="50" r="6" stroke="currentColor" strokeWidth="0.7" fill="none" />
                    <circle cx="750" cy="50" r="2.8" fill="currentColor" />
                    <circle cx="750" cy="50" r="6" stroke="currentColor" strokeWidth="0.7" fill="none" />
                    <circle cx="50" cy="1150" r="2.8" fill="currentColor" />
                    <circle cx="50" cy="1150" r="6" stroke="currentColor" strokeWidth="0.7" fill="none" />
                    <circle cx="750" cy="1150" r="2.8" fill="currentColor" />
                    <circle cx="750" cy="1150" r="6" stroke="currentColor" strokeWidth="0.7" fill="none" />
                </svg>
            </div>

            {/* Page Header (Surah Name Pill) */}
            <div className="relative h-20 flex items-center justify-center px-10 md:px-16 z-20 mt-6 pointer-events-none select-none" dir="rtl">
                <SurahHeaderLine isLeft={true} />

                <div className="flex items-center justify-center bg-secondary/75 border border-accent/35 rounded-full px-7 py-1.5 shadow-xs min-w-[200px] mx-4">
                    <span className="font-['Amiri'] text-lg font-bold text-foreground leading-none">
                        سورة {surahInfo?.name} {toArabicNumerals(sId)}
                    </span>
                </div>

                <SurahHeaderLine isLeft={false} />
            </div>

            {/* Quran Text Area */}
            <div className="relative z-10 w-full flex flex-col items-center px-6 sm:px-[12%] md:px-[15%] pt-6 pb-28 flex-1">
                <div className="w-full text-justify [text-align-last:justify] leading-[3] md:leading-[3.6] text-foreground" style={{ textJustify: 'inter-word', wordSpacing: '0.35em' }}>
                    {pData.verses.map((verse: any, vIdx: number) => {
                        const [sIdStr, vId] = verse.verse_key.split(':');
                        const verseSurahId = parseInt(sIdStr);
                        const isFirstVerse = vId === "1";
                        const verseSurahInfo = surahsData.find(s => s.id === verseSurahId) || surahInfo;
                        const surahName = verseSurahInfo?.name;
                        const isPlaying = currentPlayingVerse?.pageIndex === pIdx && currentPlayingVerse?.verseIndex === vIdx;
                        const plainVerseText =
                            verse.text_uthmani ||
                            verse.text ||
                            verse.words?.filter((w: any) => w.char_type_name === 'word').map((w: any) => w.text_uthmani).join(" ") ||
                            "";

                        return (
                            <React.Fragment key={verse.id || `${sIdStr}-${vId}`}>
                                {isFirstVerse && (
                                    <div className="w-full flex flex-col items-center gap-4 my-8 animate-in fade-in duration-700 select-none">
                                        {/* Ornate Surah Title Header Banner */}
                                        <div className="relative w-full max-w-[620px] min-h-[70px] flex items-center justify-between px-4 sm:px-8 py-2 bg-secondary/60 border-4 border-double border-accent/45 rounded-2xl my-4">
                                            {/* Right/Start Box: Verse count */}
                                            <div className="flex items-center justify-center border border-accent/35 rounded-lg px-2.5 sm:px-3 py-1 bg-card/85 min-w-[78px] sm:min-w-[92px]">
                                                <span className="font-['Amiri'] text-xs font-bold text-muted-foreground">
                                                    آيَاتُهَا {toArabicNumerals(verseSurahInfo?.total_verses || 0)}
                                                </span>
                                            </div>

                                            {/* Center: Surah Title */}
                                            <div className="flex-1 text-center px-2">
                                                <h3 className="font-['Amiri'] text-xl sm:text-2xl font-bold text-foreground">
                                                    سُورَةُ {surahName}
                                                </h3>
                                            </div>

                                            {/* Left/End Box: Revelation Type */}
                                            <div className="flex items-center justify-center border border-accent/35 rounded-lg px-2.5 sm:px-3 py-1 bg-card/85 min-w-[78px] sm:min-w-[92px]">
                                                <span className="font-['Amiri'] text-xs font-bold text-muted-foreground">
                                                    {verseSurahInfo?.type === 'meccan' ? 'مَكِّيَّةٌ' : 'مَدَنِيَّةٌ'}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Basmalah */}
                                        {verseSurahId !== 1 && verseSurahId !== 9 && (
                                            <div className="font-['Amiri'] text-3xl md:text-4xl py-3 font-bold text-foreground opacity-95 text-center">
                                                بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ
                                            </div>
                                        )}
                                    </div>
                                )}

                                <span
                                    onClick={() => playVerse(pIdx, vIdx)}
                                    className={`inline transition-all duration-300 rounded-xl cursor-pointer py-1 px-1.5 ${
                                      isPlaying
                                        ? 'bg-primary/14 ring-1 ring-primary/35 text-foreground shadow-xs font-bold'
                                        : 'hover:bg-accent/10 text-foreground'
                                    }`}
                                >
                                    <span className="font-uthman-taha font-['Uthman_Taha_Naskh',_'Amiri'] inline font-bold antialiased leading-[3] md:leading-[3.6]" style={{ fontSize: `${mushafFontSize}px` }}>
                                        {verse.text_uthmani_tajweed ? (
                                            <span dangerouslySetInnerHTML={{ __html: sanitizeTajweedHtml(verse.text_uthmani_tajweed) }} />
                                        ) : (
                                            renderWithLafzAlJalalah(plainVerseText)
                                        )}

                                        {/* Ornate End-of-Verse Marker */}
                                        <span
                                            onClick={(e) => { e.stopPropagation(); onShowDetail(verse.verse_key, surahName); }}
                                            className="inline-block mx-1.5 relative cursor-help select-none align-middle"
                                            style={{ width: `${mushafFontSize * 1.15}px`, height: `${mushafFontSize * 1.15}px` }}
                                            title="اضغط لعرض التفسير والتدبر"
                                        >
                                            <svg className={`absolute inset-0 w-full h-full transition-colors ${isPlaying ? 'text-primary' : 'text-accent/70'}`} viewBox="0 0 100 100" fill="none">
                                                <rect x="23" y="23" width="54" height="54" rx="4" fill="currentColor" />
                                                <rect x="23" y="23" width="54" height="54" rx="4" fill="currentColor" transform="rotate(45 50 50)" />
                                                <circle cx="50" cy="50" r="21" style={{ fill: 'hsl(var(--card))' }} stroke="currentColor" strokeWidth="2.5" />
                                            </svg>
                                            <span className={`absolute inset-0 flex items-center justify-center font-bold font-arabic transition-colors ${isPlaying ? 'text-primary font-black' : 'text-foreground'}`} style={{ fontSize: `${mushafFontSize * 0.42}px`, fontFamily: 'Amiri, serif' }}>
                                              {toArabicNumerals(vId)}
                                            </span>
                                        </span>
                                    </span>
                                </span>
                            </React.Fragment>
                        );
                    })}
                </div>
            </div>

            {/* Page Number Pill at bottom center */}
            <div className="absolute bottom-5 left-0 right-0 z-20 flex justify-center items-center pointer-events-none select-none">
                <div className="flex items-center justify-center bg-secondary/80 border border-accent/35 rounded-full px-5 py-1 shadow-xs min-w-[54px]">
                    <span className="font-['Amiri'] text-xs font-bold text-foreground">{toArabicNumerals(pageNum)}</span>
                </div>
            </div>
        </div>
    );
});
MushafPage.displayName = "MushafPage";
