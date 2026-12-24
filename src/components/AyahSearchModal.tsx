"use client";

import React, { useState } from "react";
import { Search, X, Check, ArrowRight, Loader2 } from "lucide-react";
import { useEditor } from "@/store/useEditor";
import surahsData from "@/data/surahs.json";

/**
 * AyahSearchModal
 * Provides search functionality to find specific verses for video rendering
 */

const ALLOWED_INLINE_TAGS = new Set(["em", "b", "strong", "p", "br", "span", "mark"]);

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
    if (!ALLOWED_INLINE_TAGS.has(tag)) return "";
    if (tag === "br") return "<br />";
    return match.startsWith("</") ? `</${tag}>` : `<${tag}>`;
  });
  return clean.replace(/javascript\s*:/gi, "");
}

export function AyahSearchModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const { updateState } = useEditor();

  const normalizeArabic = (text: string) => {
    return text
      .replace(/[ًٌٍَُِّْ]/g, "") // إزالة التشكيل
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي");
  };

  const handleSearch = async () => {
    if (!query.trim()) return;
    setIsLoading(true);
    setResults([]);
    setError("");

    try {
      // 1. Try Quran.com v4 Search API (Primary)
      const url = `https://api.quran.com/api/v4/search?q=${encodeURIComponent(query)}&size=20&language=ar`;
      const response = await fetch(url);
      const data = await response.json();

      let searchResults = data.search?.results || [];

      // 2. Fallback: If no results, try without language param or different pattern
      if (searchResults.length === 0) {
        const fallbackUrl = `https://api.quran.com/api/v4/search?q=${encodeURIComponent(query)}&size=20`;
        const fbRes = await fetch(fallbackUrl);
        const fbData = await fbRes.json();
        searchResults = fbData.search?.results || [];
      }

      if (searchResults.length === 0) {
        setError("لا توجد نتائج.. حاول كتابة الكلمة بشكل مختلف");
        return;
      }

      const formattedResults = searchResults.map((res: any) => {
        // Extract text from highlighted words if text is missing
        let verseText = res.text;
        if (!verseText && res.words) {
          verseText = res.words.map((w: any) => w.text).join(" ");
        }

        return {
          verse_key: res.verse_key,
          renderedText: verseText || "آية قرآنية",
          surahName: surahsData.find(s => s.id === parseInt(res.verse_key.split(":")[0]))?.name || "سورة"
        };
      });

      setResults(formattedResults);
    } catch (err) {
      console.error("Ayah search error:", err);
      setError("حدث خطأ أثناء البحث. يرجى المحاولة مرة أخرى.");
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4" dir="rtl">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-md animate-in fade-in duration-300" onClick={onClose} />
      
      {/* Modal Card */}
      <div className="sanctuary-modal relative w-full max-w-2xl rounded-[2rem] shadow-2xl flex flex-col max-h-[85vh] overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-6 duration-300">
        <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />
        
        {/* Header */}
        <div className="p-6 md:p-7 border-b border-border bg-secondary/40 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-xl md:text-2xl font-black font-arabic mb-0.5 text-foreground">محرك بحث الآيات</h3>
            <p className="text-[11px] text-accent font-bold">اختر أي آية من القرآن الكريم للاستوديو</p>
          </div>
          <button 
                onClick={onClose} 
                className="w-10 h-10 flex items-center justify-center bg-secondary border border-border rounded-xl hover:bg-secondary/80 transition-all group"
          >
                <X className="w-5 h-5 text-muted-foreground group-hover:text-foreground" />
          </button>
        </div>

        {/* Search Input */}
        <div className="p-6 shrink-0 border-b border-border">
          <div className="relative">
            <input 
               autoFocus
               value={query}
               onChange={(e) => setQuery(e.target.value)}
               onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
               placeholder="اكتب كلمة من الآية... (مثلاً: الرحمن)"
               className="sanctuary-input w-full rounded-2xl py-4.5 pr-14 pl-6 outline-none font-arabic text-lg font-bold"
            />
            <button 
                onClick={handleSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-primary text-primary-foreground rounded-xl flex items-center justify-center shadow-sm hover:opacity-90 transition-all"
            >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
            </button>
          </div>
          {error && <p className="text-xs font-bold text-destructive mt-2.5 px-1">{error}</p>}
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto px-6 py-5 custom-scrollbar">
           {isLoading ? (
             <div className="flex flex-col items-center justify-center py-16 gap-4">
                <div className="w-10 h-10 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
                <span className="text-xs font-bold text-primary">جاري البحث في المصحف...</span>
             </div>
           ) : results.length > 0 ? (
             <div className="flex flex-col gap-3.5">
                {results.map((res: any, idx: number) => {
                    const [surahId, ayahId] = res.verse_key.split(':');
                    const surahName = surahsData.find(s => s.id === parseInt(surahId))?.name;
                    
                    return (
                        <div key={idx} className="sanctuary-surface p-5 rounded-2xl hover:border-primary/35 transition-all group">
                            <div className="flex items-center justify-between mb-3 border-b border-border/60 pb-2.5">
                                <span className="text-xs text-primary font-black">سورة {surahName}</span>
                                <span className="text-[11px] text-accent font-mono font-bold">{res.verse_key}</span>
                            </div>

                            <p 
                                className="text-right text-lg md:text-xl font-arabic mb-5 leading-[2.1] text-foreground" 
                                dangerouslySetInnerHTML={{ __html: sanitizeSafeHtml(res.renderedText) }} 
                            />
                            
                            <div className="flex items-center gap-3">
                                <button 
                                    onClick={() => {
                                        updateState({ surahId: surahId.toString(), startAyah: parseInt(ayahId), endAyah: parseInt(ayahId) });
                                        onClose();
                                    }}
                                    className="sanctuary-btn-primary flex-1 py-2.5 rounded-xl text-xs font-black"
                                >
                                    اختيار هذه الآية
                                </button>
                            </div>
                        </div>
                    );
                })}
             </div>
           ) : query && !isLoading ? (
             <div className="flex flex-col items-center justify-center py-16 text-muted-foreground text-center">
                <Search className="w-10 h-10 mb-3 opacity-30" />
                <p className="text-sm font-arabic font-bold">لا توجد نتائج.. حاول كتابة الكلمة بشكل مختلف</p>
             </div>
           ) : null}
        </div>
      </div>
    </div>
  );
}
