"use client";

import React, { useState, useEffect } from "react";
import { Search, ChevronLeft, ChevronRight, BookOpen, Share2, Copy, Heart, Bookmark, ArrowLeft, LayoutDashboard } from "lucide-react";
import { startThikrTimer, endThikrTimer } from "@/lib/points";

interface Category {
  ID: string;
  TITLE: string;
  AUDIO_URL: string;
}

interface Thikr {
  ID: string;
  ARABIC_TEXT: string;
  REPEAT: string;
  TRANSLATED_TEXT: string;
}

const CATEGORY_DESCRIPTIONS: Record<string, string> = {
    "1": "ابدأ يومك بنور الذكر وطمأنينة القلب",
    "2": "طمأنينة المساء وحفظ الله في الليل",
    "3": "لحفظ النفس عند المنام وراحة الروح",
    "4": "الذكر عند الاستيقاظ وشكر النعمة",
    "5": "جوامع الكلم من التنزيل الحكيم",
    "6": "ما صح عن خير الأنام في كل حال",
};

export function AthkarLibrary() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [filteredCategories, setFilteredCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [athkar, setAthkar] = useState<Thikr[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const res = await fetch("https://www.hisnmuslim.com/api/ar/husn_ar.json");
      const data = await res.json();
      const langKey = Object.keys(data)[0];
      setCategories(data[langKey]);
      setFilteredCategories(data[langKey]);
    } catch (err) {
      console.error("Failed to fetch Athkar categories", err);
    }
    setLoading(false);
  };

  const fetchAthkar = async (categoryId: string) => {
    setLoading(true);
    try {
      const res = await fetch(`https://www.hisnmuslim.com/api/ar/${categoryId}.json`);
      const data = await res.json();
      const catKey = Object.keys(data)[0];
      setAthkar(data[catKey]);
    } catch (err) {
      console.error("Failed to fetch Athkar list", err);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  useEffect(() => {
    if (search) {
      setFilteredCategories(categories.filter(c => c.TITLE.includes(search)));
    } else {
      setFilteredCategories(categories);
    }
  }, [search, categories]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const thikrId = entry.target.getAttribute("data-thikr-id");
            if (thikrId) {
              endThikrTimer(0.5).then((res) => {
                if (res?.success) console.log("Earned points for Thikr");
              });
              startThikrTimer(thikrId);
            }
          }
        });
      },
      { threshold: 0.6 }
    );

    const elements = document.querySelectorAll("[data-thikr-id]");
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [athkar, selectedCategory]);

  if (selectedCategory) {
    return (
      <div className="flex flex-col gap-8 animate-in fade-in duration-700 pb-40 font-arabic">
        {/* Detail Header */}
        <div className="flex flex-col gap-6">
            <button 
                onClick={() => { setSelectedCategory(null); setAthkar([]); }}
                className="flex items-center gap-3 text-primary font-black hover:opacity-70 transition-all self-start bg-primary/10 px-6 py-3 rounded-2xl"
            >
                <ArrowLeft className="w-5 h-5" />
                <span>العودة للمكتبة</span>
            </button>

            <div className="sanctuary-card relative rounded-[2.25rem] p-8 md:p-10 shadow-xl overflow-hidden">
                <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />
                <div className="sanctuary-canopy-glow" />
                <div className="absolute inset-0 islamic-pattern opacity-[0.04] pointer-events-none" />
                <div className="relative z-10 flex flex-col items-center text-center">
                    <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-accent/10 border border-accent/25 text-accent font-black text-[11px] mb-3">
                        حصن المسلم الشريف
                    </span>
                    <h3 className="text-3xl md:text-4xl font-black text-foreground">{selectedCategory.TITLE}</h3>
                </div>
            </div>
        </div>

        {loading ? (
            <div className="flex justify-center py-20"><div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>
        ) : (
            <div className="space-y-5">
                {athkar.map((t, idx) => (
                    <div 
                      key={idx} 
                      data-thikr-id={`${selectedCategory.ID}-${idx}`}
                      className="sanctuary-card rounded-[2rem] p-7 md:p-10 transition-all relative group overflow-hidden"
                    >
                        <div className="sanctuary-gold-hairline absolute top-0 inset-x-0 opacity-60" />
                        <div className="absolute top-0 left-0 p-8 opacity-[0.03] group-hover:opacity-[0.06] transition-opacity pointer-events-none">
                            <BookOpen className="w-36 h-36 text-primary" />
                        </div>
                        <div className="flex items-center justify-between mb-7 relative z-10">
                            <span className="text-[11px] font-black text-primary bg-primary/10 px-4 py-1.5 rounded-full border border-primary/20">الذكر {idx + 1}</span>
                            <div className="flex gap-2">
                                <button onClick={() => navigator.clipboard?.writeText(t.ARABIC_TEXT)} className="p-2.5 rounded-xl bg-secondary/70 border border-border text-muted-foreground hover:text-primary hover:border-primary/30 transition-all" title="نسخ الذكر"><Copy className="w-4 h-4" /></button>
                                <button onClick={() => navigator.share?.({ title: selectedCategory.TITLE, text: t.ARABIC_TEXT }).catch(() => {})} className="p-2.5 rounded-xl bg-secondary/70 border border-border text-muted-foreground hover:text-primary hover:border-primary/30 transition-all" title="مشاركة"><Share2 className="w-4 h-4" /></button>
                            </div>
                        </div>
                        <p className="text-2xl md:text-4xl font-black leading-[1.9] md:leading-[2.1] text-foreground text-center mb-8 relative z-10 font-arabic">
                            {t.ARABIC_TEXT}
                        </p>
                        <div className="flex flex-col md:flex-row items-center justify-between gap-5 pt-7 border-t border-border/60 relative z-10">
                             <div className="flex items-center gap-4">
                                <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/25 flex flex-col items-center justify-center text-primary shadow-sm">
                                    <span className="text-[9px] font-black uppercase text-accent">تكرار</span>
                                    <span className="text-2xl font-black font-mono">{t.REPEAT || "١"}</span>
                                </div>
                                {t.TRANSLATED_TEXT && <p className="text-xs md:text-sm text-muted-foreground font-medium max-w-sm leading-relaxed">{t.TRANSLATED_TEXT}</p>}
                             </div>
                             <button className="sanctuary-btn-primary flex items-center gap-2.5 px-7 py-3.5 rounded-2xl font-black text-sm">
                                <Bookmark className="w-4 h-4" />
                                <span>تم القراءة</span>
                             </button>
                        </div>
                    </div>
                ))}
            </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-10 animate-in fade-in duration-700 font-arabic pb-40">
      {/* Search Header */}
      <div className="flex flex-col items-center gap-6 text-center max-w-2xl mx-auto">
          <div className="space-y-2.5">
              <span className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-accent/10 border border-accent/25 text-accent text-[11px] font-black">
                حصن المسلم · صحيح السنة النبوية
              </span>
              <h2 className="text-3xl md:text-4xl font-black text-foreground">مكتبة الأذكار الشاملة</h2>
              <p className="text-muted-foreground font-medium text-sm md:text-base leading-relaxed">ابحث في كنوز الأذكار والأدعية اليومية لراحة القلب وطمأنينة الروح</p>
          </div>
          <div className="relative w-full group">
              <Search className="w-5 h-5 absolute right-5 top-1/2 -translate-y-1/2 text-muted-foreground group-focus-within:text-primary transition-colors" />
              <input 
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث عن موضوع أو ذكر..."
                className="sanctuary-input w-full rounded-2xl py-4.5 pr-14 pl-6 text-base md:text-lg font-bold"
              />
          </div>
      </div>

      {loading && categories.length === 0 ? (
        <div className="flex justify-center py-20"><div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCategories.slice(0, 100).map((c) => (
            <button 
              key={c.ID}
              onClick={() => { setSelectedCategory(c); fetchAthkar(c.ID); }}
              className="sanctuary-card flex items-center justify-between p-5 md:p-6 rounded-2xl hover:border-primary/40 transition-all group text-right active:scale-[0.985]"
            >
              <div className="flex items-center gap-4">
                 <div className="w-13 h-13 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center group-hover:bg-primary transition-all shrink-0">
                    <BookOpen className="w-6 h-6 text-primary group-hover:text-primary-foreground transition-all" />
                 </div>
                 <div className="text-right">
                    <h3 className="text-base md:text-lg font-black text-foreground group-hover:text-primary transition-colors mb-0.5">{c.TITLE}</h3>
                    <p className="text-xs text-muted-foreground font-medium">{CATEGORY_DESCRIPTIONS[c.ID] || "حصن المسلم الشريف"}</p>
                 </div>
              </div>
              <div className="w-9 h-9 rounded-full bg-secondary flex items-center justify-center group-hover:bg-primary/15 transition-all shrink-0">
                <ChevronLeft className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-all" />
              </div>
            </button>
          ))}

        </div>
      )}
    </div>
  );
}
