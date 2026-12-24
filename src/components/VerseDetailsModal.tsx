"use client";

import React, { useState, useEffect, useRef } from "react";
import { X, BookOpen, Check, Copy, Volume2, Pause, Share2 } from "lucide-react";
import { fetchVerseTafsir, fetchVerseDetails, ARABIC_TAFSIRS, getAudioUrl } from "@/lib/quranUtils";
import { useEditor } from "@/store/useEditor";
import { ReflectionTab } from "./ReflectionTab";

interface VerseDetailsModalProps {
  verseKey: string;
  onClose: () => void;
  surahName: string;
}

const ALLOWED_TAFSIR_TAGS = new Set(["em", "b", "strong", "p", "br", "span", "mark"]);

function sanitizeSafeHtml(rawHtml: string): string {
  if (!rawHtml) return "";
  let clean = rawHtml.replace(
    /<(script|iframe|style|object|embed|svg|math|form|input|button|textarea|select|link|meta|base)[^>]*>[\s\S]*?<\/\1>/gi,
    ""
  );
  clean = clean.replace(
    /<\/?(script|iframe|style|object|embed|svg|math|form|input|button|textarea|select|link|meta|base)[^>]*>/gi,
    ""
  );
  clean = clean.replace(/<\/?([a-zA-Z0-9-]+)(?:\s+[^>]*)?\/?>/g, (match, tagName: string) => {
    const tag = tagName.toLowerCase();
    if (!ALLOWED_TAFSIR_TAGS.has(tag)) return "";
    if (tag === "br") return "<br />";
    return match.startsWith("</") ? `</${tag}>` : `<${tag}>`;
  });
  return clean.replace(/javascript\s*:/gi, "");
}

function renderVerseWithLafzAlJalalah(text: string) {
  if (!text) return null;
  return text.split(/(\s+)/).map((part, idx) => {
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

export function VerseDetailsModal({ verseKey, onClose, surahName }: VerseDetailsModalProps) {
  const { state } = useEditor();
  const [activeTab, setActiveTab] = useState<'tafsir' | 'reflection'>('tafsir');
  const [selectedTafsirId, setSelectedTafsirId] = useState<number>(16); // Default: السعدي
  const [loading, setLoading] = useState(true);
  const [tafsirLoading, setTafsirLoading] = useState(false);
  const [tafsirText, setTafsirText] = useState<string>("");
  const [verseData, setVerseData] = useState<any>(null);
  const [copied, setCopied] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Initial Load (Verse text & default tafsir)
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      setLoading(true);
      try {
        const [tafsirRes, vRes] = await Promise.all([
          fetchVerseTafsir(verseKey, selectedTafsirId),
          fetchVerseDetails(verseKey)
        ]);
        if (isMounted) {
          setTafsirText(tafsirRes?.text || "التفسير غير متوفر حالياً لهذه الآية");
          setVerseData(vRes);
        }
      } catch (err) {
        console.error("Error loading verse details:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadData();
    return () => {
      isMounted = false;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }
    };
  }, [verseKey]);

  // Handle Changing Tafsir Scholar
  const handleSelectTafsir = async (id: number) => {
    if (id === selectedTafsirId) return;
    setSelectedTafsirId(id);
    setTafsirLoading(true);
    try {
      const res = await fetchVerseTafsir(verseKey, id);
      setTafsirText(res?.text || "التفسير غير متوفر حالياً لهذه الآية");
    } catch (e) {
      console.error(e);
      setTafsirText("حدث خطأ أثناء تحميل التفسير");
    } finally {
      setTafsirLoading(false);
    }
  };

  const displaySurahName = surahName || verseData?.surah_name || "";
  const ayahNum = verseKey.split(':')[1] || verseData?.verse_number || "";
  const surahNum = parseInt(verseKey.split(':')[0] || "1", 10);

  const handleCopyVerse = async () => {
    const textToCopy = `${verseData?.text_uthmani || ""}\n— سورة ${displaySurahName}، الآية ${ayahNum}`;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Copy failed:", err);
    }
  };

  const handleToggleAudio = () => {
    if (!audioRef.current) return;
    if (isPlayingAudio) {
      audioRef.current.pause();
      setIsPlayingAudio(false);
      return;
    }
    const url = getAudioUrl(surahNum, parseInt(ayahNum || "1", 10), state.reciterId || "afasy");
    audioRef.current.src = url;
    setIsPlayingAudio(true);
    audioRef.current.play().catch(() => {
      if (audioRef.current) {
        audioRef.current.src = getAudioUrl(surahNum, parseInt(ayahNum || "1", 10), "afasy");
        audioRef.current.play().catch(() => setIsPlayingAudio(false));
      }
    });
  };

  const currentTafsirInfo = ARABIC_TAFSIRS.find(t => t.id === selectedTafsirId) || ARABIC_TAFSIRS[0];

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 md:p-6 bg-black/65 dark:bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
      <div className="absolute inset-0" onClick={onClose} />

      <audio
        ref={audioRef}
        onEnded={() => setIsPlayingAudio(false)}
        onError={() => setIsPlayingAudio(false)}
      />

      <div className="sanctuary-modal relative w-full max-w-2xl overflow-hidden z-10 flex flex-col max-h-[88vh] animate-in zoom-in-95 duration-300">

        {/* Subtle Geometric Pattern */}
        <div className="absolute inset-0 pointer-events-none opacity-45">
            <div className="absolute inset-0 islamic-pattern" />
        </div>

        {/* Header */}
        <div className="relative z-10 px-5 md:px-7 py-4 md:py-5 border-b border-border flex items-center justify-between bg-secondary/35">
          <div className="flex flex-col text-right">
            <div className="flex items-center gap-2 mb-1">
                <div className="h-px w-6 bg-accent/60" />
                <span className="text-[10px] font-bold text-accent tracking-widest">التفسير والتدبر</span>
            </div>
            <h2 className="font-['Amiri'] text-2xl md:text-3xl font-bold text-foreground leading-tight">
              سورة {displaySurahName}
            </h2>
            <div className="flex items-center gap-2 mt-1">
                <span className="sanctuary-pill px-2.5 py-0.5 text-[11px] font-bold text-muted-foreground">
                  الآية رقم {ayahNum}
                </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="sanctuary-pill w-10 h-10 flex items-center justify-center hover:border-accent/50 hover:text-primary transition-all group shrink-0"
            title="إغلاق"
          >
            <X className="w-4 h-4 text-muted-foreground group-hover:text-foreground group-hover:rotate-90 transition-all duration-300" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="relative z-10 px-5 md:px-7 py-3 bg-background/60 border-b border-border">
          <div className="flex p-1 gap-1.5 rounded-2xl bg-secondary/70 border border-border">
            {[
              { id: 'tafsir', label: 'تفسير الآية', icon: BookOpen },
              { id: 'reflection', label: 'تدبر وبطاقة الآية', icon: Share2 },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as 'tafsir' | 'reflection')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl transition-all font-bold text-xs md:text-sm ${
                  activeTab === tab.id
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-card/60'
                }`}
              >
                <tab.icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Content Area */}
        <div className="relative z-10 flex-1 overflow-y-auto p-5 md:p-7 pb-8 no-scrollbar">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <div className="w-10 h-10 border-4 border-accent/25 border-t-primary rounded-full animate-spin" />
              <span className="text-xs font-bold text-muted-foreground">جاري جلب التفسير المعتمد...</span>
            </div>
          ) : (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 space-y-6">

              {/* Elevated Verse Calligraphy Box */}
              <div className="sanctuary-panel border-accent/35 text-center p-5 md:p-7 relative">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-card px-4 py-0.5 rounded-full border border-accent/45 text-[10px] font-bold text-accent z-10 whitespace-nowrap shadow-xs">
                  نص الآية الكريمة
                </div>

                <p
                  className="font-uthman-taha font-['Uthman_Taha_Naskh',_'Amiri'] text-2xl md:text-3xl font-bold text-foreground leading-[2.2] pt-2"
                  dir="rtl"
                >
                  {renderVerseWithLafzAlJalalah(verseData?.text_uthmani || "")}
                </p>

                {/* Golden Hairline Divider */}
                <div className="flex items-center justify-center gap-2 my-4">
                  <div className="sanctuary-gold-hairline flex-1" />
                  <div className="w-2 h-2 rotate-45 border border-accent/60 bg-accent/25" />
                  <div className="sanctuary-gold-hairline flex-1" />
                </div>

                {/* Copy / Audio / Card Actions */}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    onClick={handleToggleAudio}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold transition-all active:scale-95 ${
                      isPlayingAudio
                        ? 'bg-primary border-primary text-primary-foreground shadow-sm'
                        : 'sanctuary-pill hover:border-accent/50 hover:text-primary'
                    }`}
                  >
                    {isPlayingAudio ? <Pause className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-primary" />}
                    <span>{isPlayingAudio ? 'إيقاف التلاوة' : 'استماع للآية'}</span>
                  </button>

                  <button
                    onClick={handleCopyVerse}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold transition-all active:scale-95 ${
                      copied
                        ? 'bg-primary border-primary text-primary-foreground shadow-sm'
                        : 'sanctuary-pill hover:border-accent/50 hover:text-primary'
                    }`}
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 text-primary" />}
                    <span>{copied ? 'تم النسخ' : 'نسخ الآية'}</span>
                  </button>

                  <button
                    onClick={() => setActiveTab(activeTab === 'reflection' ? 'tafsir' : 'reflection')}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold transition-all active:scale-95 ${
                      activeTab === 'reflection'
                        ? 'bg-primary border-primary text-primary-foreground shadow-sm'
                        : 'sanctuary-pill hover:border-accent/50 hover:text-primary'
                    }`}
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{activeTab === 'reflection' ? 'عرض التفسير' : 'بطاقة الآية'}</span>
                  </button>
                </div>
              </div>

              {/* Tab: Tafsir */}
              {activeTab === 'tafsir' && (
                <div dir="rtl" className="space-y-4">
                  {/* Crisp Tafsir Selector Pills */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {ARABIC_TAFSIRS.map((t) => {
                      const isSelected = selectedTafsirId === t.id;
                      return (
                        <button
                          key={t.id}
                          onClick={() => handleSelectTafsir(t.id)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border shrink-0 flex items-center gap-1.5 ${
                            isSelected
                              ? "bg-primary border-primary text-primary-foreground shadow-sm"
                              : "sanctuary-pill text-muted-foreground hover:text-foreground hover:border-accent/45"
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                          <span>{t.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Tafsir Content Box */}
                  <div className="sanctuary-panel p-5 md:p-6 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-border">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-primary/12 border border-primary/25 flex items-center justify-center text-primary shrink-0">
                          <BookOpen className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-foreground">{currentTafsirInfo.name}</h3>
                          <p className="text-[11px] text-muted-foreground">{currentTafsirInfo.author}</p>
                        </div>
                      </div>
                    </div>

                    {tafsirLoading ? (
                      <div className="py-10 flex items-center justify-center gap-2.5 text-muted-foreground text-xs font-bold">
                        <div className="w-4 h-4 border-2 border-accent/25 border-t-primary rounded-full animate-spin" />
                        <span>جاري تحميل {currentTafsirInfo.name}...</span>
                      </div>
                    ) : (
                      <div
                        className="text-base md:text-lg leading-[2.15] text-foreground/90 font-arabic font-normal text-justify"
                        dangerouslySetInnerHTML={{ __html: sanitizeSafeHtml(tafsirText) }}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Tab: Reflection */}
              {activeTab === 'reflection' && (
                <ReflectionTab
                  verseText={verseData?.text_uthmani || ""}
                  verseKey={verseKey}
                  surahName={surahName}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
