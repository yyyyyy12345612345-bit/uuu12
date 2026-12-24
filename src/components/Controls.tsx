"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useEditor } from "@/store/useEditor";
import { RECITERS } from "@/data/reciters";
import { useUserPlan } from "@/hooks/useUserPlan";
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
import {
  Crown,
  Lock,
  SlidersHorizontal,
  Search,
  Image as ImageIcon,
  Music,
  Type,
  MessageSquare,
  Check,
  Heart,
  Clock,
  LayoutTemplate,
  AudioLines,
  Maximize2,
  Minimize2,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  Palette,
  Zap,
} from "lucide-react";
import { useCustomBackgrounds } from "@/hooks/useCustomBackgrounds";

const FILTER_PREVIEW_THUMB =
  "https://images.unsplash.com/photo-1519817650390-64a93db51149?auto=format&fit=crop&w=200&h=130&q=70";

interface ControlsProps {
  onOpenSubscription: () => void;
  initialTab?: string;
}

export function Controls({ onOpenSubscription, initialTab }: ControlsProps) {
  const [activeTab, setActiveTab] = useState(initialTab || "bg");
  const [bgMode, setBgMode] = useState<"library" | "videos" | "colors">("library");
  const [librarySearch, setLibrarySearch] = useState("");
  const [reciterSearch, setReciterSearch] = useState("");
  const [libraryCategory, setLibraryCategory] = useState("الكل");
  const [bgVisibleLimit, setBgVisibleLimit] = useState(40);
  const { state, updateState } = useEditor();
  const { userPlan, isFeatureLocked } = useUserPlan();
  const { backgrounds, videos } = useCustomBackgrounds();

  useEffect(() => {
    if (initialTab && initialTab !== "surah") {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    setBgVisibleLimit(40);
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

  const filterPreviewImg = useMemo(() => {
    const url = state.backgroundUrl || "";
    if (
      url &&
      !url.startsWith("color:") &&
      !url.startsWith("gradient:") &&
      !url.match(/\.(mp4|webm|mov)(\?|$)/i)
    ) {
      return url.includes("pexels.com")
        ? `${url.split("?")[0]}?auto=compress&cs=tinysrgb&fit=crop&h=130&w=200`
        : url;
    }
    return FILTER_PREVIEW_THUMB;
  }, [state.backgroundUrl]);

  const videoReciters = useMemo(() => {
    const cleanSearch = normalizeArabicSearch(reciterSearch);
    return RECITERS.filter((r) => {
      const isAvailable = !!r.everyAyahFolder || r.id === "omar_diaa";
      if (!isAvailable) return false;
      if (!cleanSearch) return true;
      return normalizeArabicSearch(r.name).includes(cleanSearch);
    });
  }, [reciterSearch]);

  const tabs = [
    { id: "bg", label: "الخلفية", icon: ImageIcon },
    { id: "templates", label: "القوالب", icon: LayoutTemplate },
    { id: "reciter", label: "القارئ", icon: Music },
    { id: "style", label: "التصميم", icon: Type },
    { id: "advanced", label: "متقدم", icon: SlidersHorizontal },
    { id: "support", label: "الدعم", icon: MessageSquare },
  ];

  return (
    <div className="flex flex-col gap-4 font-arabic">
      {/* Compact Support Banner */}
      <button
        type="button"
        onClick={onOpenSubscription}
        className="group p-3.5 rounded-2xl border border-primary/25 bg-primary/8 hover:bg-primary/14 transition-all flex items-center justify-between active:scale-[0.99]"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shadow-2xs shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div className="text-right">
            <span className="block text-xs font-black text-foreground">
              ادعم منصة يقين القرآن
            </span>
            <span className="block text-[10px] text-primary font-bold mt-0.5">
              {userPlan?.plan === "free"
                ? "افتح خلفيات الفيديو وسرّع التصدير"
                : "شكراً لدعمك المستمر للمنصة"}
            </span>
          </div>
        </div>
        <div className="w-8 h-8 rounded-xl bg-card border border-border flex items-center justify-center text-accent group-hover:bg-primary group-hover:text-primary-foreground transition-colors shrink-0">
          <Heart className="w-4 h-4" />
        </div>
      </button>

      {/* Main Navigation Tabs */}
      <div className="grid grid-cols-6 p-1 bg-secondary/80 rounded-2xl border border-border gap-1">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl transition-all active:scale-95 ${
                active
                  ? "bg-card text-primary border border-border shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <tab.icon className="w-4 h-4" strokeWidth={active ? 2.2 : 1.75} />
              <span className="text-[9.5px] font-black whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Panel Surface */}
      <div className="rounded-2xl bg-card border border-border p-4">
        {/* ── TAB 1: BACKGROUNDS (Images, Videos, Solid & Gradients) ── */}
        {activeTab === "bg" && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-3 p-1 bg-secondary rounded-xl border border-border gap-1">
              {[
                { id: "library", label: "صور (3000+)" },
                { id: "videos", label: "فيديوهات" },
                { id: "colors", label: "ألوان وتدرجات" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setBgMode(m.id as any)}
                  className={`py-2 text-[10.5px] font-black rounded-lg transition-all ${
                    bgMode === m.id
                      ? "bg-card text-primary shadow-2xs border border-border/80"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {bgMode !== "colors" ? (
              <>
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                    <input
                      value={librarySearch}
                      onChange={(e) => setLibrarySearch(e.target.value)}
                      placeholder="ابحث في المكتبة (مساجد، بحر، جبال، غروب...)"
                      className="w-full rounded-xl bg-background border border-border pr-10 pl-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-all"
                    />
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {STUDIO_BG_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setLibraryCategory(cat)}
                        className={`px-3 py-1 rounded-lg text-[10.5px] font-black whitespace-nowrap transition-all border ${
                          libraryCategory === cat
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {filteredLibrary.length === 0 ? (
                    <div className="col-span-2 py-12 flex flex-col items-center gap-2 text-center">
                      <Search className="w-8 h-8 text-muted-foreground/30" />
                      <p className="text-xs text-muted-foreground">
                        لا توجد نتائج مطابقة، جرب كلمة بحث أخرى
                      </p>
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
                            className={`force-dark group relative h-40 rounded-2xl overflow-hidden border-2 transition-all active:scale-[0.98] ${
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
                                    ? `${item.src.split("?")[0]}?auto=compress&cs=tinysrgb&fit=crop&h=360&w=220`
                                    : item.src
                                }
                                alt="خلفية"
                                loading="lazy"
                                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            )}
                            <div
                              className={`absolute inset-0 transition-colors ${
                                active ? "bg-black/5" : "bg-black/25 group-hover:bg-black/10"
                              }`}
                            />
                            {active && (
                              <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-sm">
                                <Check className="w-3.5 h-3.5 stroke-[3px]" />
                              </span>
                            )}
                            {item.type === "video" && (
                              <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-lg bg-black/70 px-2 py-0.5 text-[9.5px] font-black text-white border border-white/10">
                                {isVideoLocked ? (
                                  <Lock className="w-3 h-3 text-accent" />
                                ) : (
                                  <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                                )}
                                <span>{isVideoLocked ? "بريميوم" : "متحرك"}</span>
                              </span>
                            )}
                          </button>
                        );
                      })}
                      {filteredLibrary.length > bgVisibleLimit && (
                        <button
                          type="button"
                          onClick={() => setBgVisibleLimit((n) => n + 40)}
                          className="col-span-2 py-2.5 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-xs font-black text-foreground"
                        >
                          عرض المزيد ({filteredLibrary.length - bgVisibleLimit})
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
                              : "border-border"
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
                              : "border-border"
                          }`}
                          style={{ background: grad.style }}
                        >
                          {active && (
                            <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3px]" />
                            </span>
                          )}
                          <span className="absolute bottom-1.5 right-1.5 text-[9.5px] font-bold text-white bg-black/55 px-2 py-0.5 rounded-md">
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

        {/* ── TAB 2: TEMPLATES (All 6 + Brainrot Detox Controls) ── */}
        {activeTab === "templates" && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                        : "bg-secondary/45 border-border hover:border-primary/40"
                    }`}
                  >
                    <div className="force-dark relative w-16 h-14 rounded-xl overflow-hidden shrink-0 border border-border">
                      <img
                        src={t.img}
                        alt={t.label}
                        className="w-full h-full object-cover"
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
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-accent/15 text-accent shrink-0">
                          {t.tag}
                        </span>
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-2">
                        {t.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {state.videoTemplate === "brainrot_detox" && (
              <div className="p-4 rounded-2xl bg-primary/8 border border-primary/25 space-y-3 mt-1">
                <span className="text-xs font-black text-primary flex items-center gap-2 border-b border-primary/20 pb-2">
                  <Clock className="w-4 h-4" />
                  خيارات تخصيص «علاج التعفن الدماغي»
                </span>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground">
                      إظهار العنوان العلوي
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateState({
                          showDetoxTitle: state.showDetoxTitle === false ? true : false,
                        })
                      }
                      className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                        state.showDetoxTitle !== false
                          ? "bg-primary justify-end"
                          : "bg-secondary border border-border justify-start"
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                    </button>
                  </div>
                  {state.showDetoxTitle !== false && (
                    <input
                      type="text"
                      value={state.detoxTitleText || "علاج التعفن الدماغي"}
                      onChange={(e) => updateState({ detoxTitleText: e.target.value })}
                      placeholder="اكتب العنوان المخصص..."
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                    />
                  )}
                </div>

                {[
                  {
                    title: "العدّاد التنازلي الضخم بالثواني",
                    desc: "إظهار أو إخفاء التايمر من الفيديو",
                    checked: state.showDetoxTimer !== false,
                    onToggle: () =>
                      updateState({
                        showDetoxTimer: state.showDetoxTimer === false ? true : false,
                      }),
                  },
                  {
                    title: "شريط تقدم الوقت",
                    desc: "مؤشر التقدم الانسيابي الهادئ",
                    checked: state.showDetoxProgressBar !== false,
                    onToggle: () =>
                      updateState({
                        showDetoxProgressBar:
                          state.showDetoxProgressBar === false ? true : false,
                      }),
                  },
                  {
                    title: "إظهار نص الآيات القرآني",
                    desc: "عرض الآيات المقروءة أسفل التايمر",
                    checked: Boolean(state.showVerseText),
                    onToggle: () =>
                      updateState({ showVerseText: !state.showVerseText }),
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="flex items-center justify-between pt-2.5 border-t border-border/60 gap-2"
                  >
                    <div>
                      <span className="text-xs font-bold text-foreground block">
                        {item.title}
                      </span>
                      <span className="text-[10px] text-muted-foreground block">
                        {item.desc}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={item.onToggle}
                      className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                        item.checked
                          ? "bg-primary justify-end"
                          : "bg-secondary border border-border justify-start"
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 3: RECITERS ── */}
        {activeTab === "reciter" && (
          <div className="flex flex-col gap-3">
            <div className="relative">
              <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="ابحث عن القارئ..."
                value={reciterSearch}
                onChange={(e) => setReciterSearch(e.target.value)}
                className="w-full bg-background border border-border pr-10 pl-3.5 py-2.5 rounded-xl outline-none text-xs text-foreground placeholder:text-muted-foreground focus:border-primary"
              />
            </div>

            <div className="flex flex-col gap-2 max-h-[56vh] overflow-y-auto no-scrollbar">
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
                    className={`flex items-center justify-between p-3 rounded-2xl border-2 transition-all active:scale-[0.99] text-right ${
                      active
                        ? "bg-primary/10 border-primary"
                        : r.isPremiumSync
                        ? "bg-accent/5 border-accent/25 hover:border-accent/50"
                        : "bg-secondary/40 border-border hover:bg-secondary/75"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          active
                            ? "bg-primary text-primary-foreground"
                            : r.isPremiumSync
                            ? "bg-accent/15 text-accent"
                            : "bg-card border border-border text-muted-foreground"
                        }`}
                      >
                        <AudioLines className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-foreground truncate">
                            {r.name}
                          </span>
                          {r.isPremiumSync && (
                            <span className="px-1.5 py-0.5 rounded bg-accent/15 text-accent text-[8.5px] font-black shrink-0">
                              SYNC
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-muted-foreground block mt-0.5">
                          {r.isPremiumSync
                            ? "تزامن كلمات فائق الدقة"
                            : "تلاوة نقية عالية الجودة"}
                        </span>
                      </div>
                    </div>
                    {active && (
                      <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3px]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── TAB 4: STYLE (Fonts, 24 Visual Filters, 12 Overlays, 16 Animations, Typography) ── */}
        {activeTab === "style" && (
          <div className="flex flex-col gap-6">
            {/* Show/Hide Verse Text */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-secondary/50 border border-border">
              <div className="text-right">
                <span className="text-xs font-black text-foreground block">
                  إظهار نصوص الآيات
                </span>
                <span className="text-[10px] text-muted-foreground">
                  عرض النص القرآني فوق الخلفية
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateState({
                    showVerseText: state.showVerseText !== false ? false : true,
                  })
                }
                className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                  state.showVerseText !== false
                    ? "bg-primary justify-end"
                    : "bg-muted border border-border justify-start"
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
              </button>
            </div>

            {/* Fonts (16) */}
            <div className="space-y-2.5">
              <span className="text-xs font-black text-foreground block">
                الخطوط القرآنية والعربية (16)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {STUDIO_FONTS.map((font) => {
                  const active = state.fontFamily === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() => updateState({ fontFamily: font.id })}
                      className={`p-3 rounded-xl border-2 text-center transition-all active:scale-95 ${
                        active
                          ? "bg-primary/10 border-primary text-foreground"
                          : "bg-secondary/40 border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span className="text-[10px] font-black block mb-1 truncate">
                        {font.label}
                      </span>
                      <span
                        className="text-lg block truncate text-foreground"
                        style={{
                          fontFamily: `"${font.id}", Amiri, serif`,
                          direction: "rtl",
                        }}
                      >
                        بسم الله
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filters (24 Visual Color-Graded Swatches) */}
            <div className="space-y-2.5">
              <span className="text-xs font-black text-foreground block">
                فلاتر الألوان السينمائية (24)
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {STUDIO_FILTERS.map((f) => {
                  const active = state.filter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => updateState({ filter: f.id })}
                      className={`flex flex-col rounded-xl overflow-hidden border-2 transition-all active:scale-95 ${
                        active
                          ? "border-primary ring-2 ring-primary/20"
                          : "border-border hover:border-primary/40"
                      }`}
                    >
                      <div className="relative h-12 w-full bg-black overflow-hidden">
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
                        className={`py-1 px-1 text-[9.5px] font-black truncate w-full text-center ${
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

            {/* Overlays (12) */}
            <div className="space-y-2.5">
              <span className="text-xs font-black text-foreground block">
                تأثيرات الإضاءة والأجواء (12)
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {STUDIO_OVERLAYS.map((o) => {
                  const active = state.overlay === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => updateState({ overlay: o.id as any })}
                      className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-right transition-all ${
                        active
                          ? "bg-primary/12 border-primary text-primary font-black"
                          : "bg-secondary/45 border-border text-foreground/80 font-bold"
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: o.accent }}
                      />
                      <span className="text-[10px] truncate">{o.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Animations (16) */}
            <div className="space-y-2.5">
              <span className="text-xs font-black text-foreground block">
                انتقالات النص (16 حركة)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {STUDIO_ANIMATIONS.map((a) => {
                  const active = state.animation === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => updateState({ animation: a.id as any })}
                      className={`p-2.5 rounded-xl border text-right transition-all ${
                        active
                          ? "bg-primary/12 border-primary text-primary"
                          : "bg-secondary/45 border-border text-foreground"
                      }`}
                    >
                      <span className="text-[10.5px] font-black block">{a.label}</span>
                      <span className="text-[9px] text-muted-foreground font-bold block">
                        {a.tag}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Typography Details */}
            <div className="space-y-4 pt-2 border-t border-border">
              {/* Color Picker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-foreground flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-accent" />
                    لون النص
                  </span>
                  <input
                    type="color"
                    value={state.textColor}
                    onChange={(e) => updateState({ textColor: e.target.value })}
                    className="w-7 h-7 rounded-lg bg-transparent border border-border cursor-pointer"
                  />
                </div>
                <div className="grid grid-cols-7 gap-2.5">
                  {STUDIO_TEXT_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => updateState({ textColor: color })}
                      style={{ backgroundColor: color }}
                      className={`w-8 h-8 rounded-full border-2 transition-all ${
                        state.textColor.toLowerCase() === color.toLowerCase()
                          ? "border-primary scale-115 ring-2 ring-primary/25"
                          : "border-border hover:scale-105"
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Font Size */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-black text-foreground">حجم الخط</span>
                  <span className="text-xs font-black text-primary font-mono">
                    {state.fontSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min="24"
                  max="200"
                  step="2"
                  value={state.fontSize}
                  onChange={(e) => updateState({ fontSize: Number(e.target.value) })}
                  className="w-full h-1.5 bg-border rounded-full appearance-none cursor-pointer accent-primary"
                />
              </div>

              {/* Text Position */}
              <div className="space-y-2">
                <span className="text-xs font-black text-foreground block">
                  تموضع النص
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "top", label: "أعلى", Icon: AlignVerticalJustifyStart },
                    { id: "center", label: "وسط", Icon: AlignVerticalJustifyCenter },
                    { id: "bottom", label: "أسفل", Icon: AlignVerticalJustifyEnd },
                  ].map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateState({ textPosition: id as any })}
                      className={`flex flex-col items-center gap-1 py-2.5 rounded-xl border text-[11px] font-black transition-all ${
                        state.textPosition === id
                          ? "border-primary bg-primary/12 text-primary"
                          : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Vertical Offset */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-black text-foreground">
                    الإزاحة الرأسية الدقيقة
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-primary font-mono">
                      {state.textVerticalOffset > 0 ? "+" : ""}
                      {state.textVerticalOffset}px
                    </span>
                    {state.textVerticalOffset !== 0 && (
                      <button
                        type="button"
                        onClick={() => updateState({ textVerticalOffset: 0 })}
                        className="text-[10px] font-black text-muted-foreground hover:text-primary"
                      >
                        تصفير
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="range"
                  min="-400"
                  max="400"
                  step="5"
                  value={state.textVerticalOffset}
                  onChange={(e) =>
                    updateState({ textVerticalOffset: Number(e.target.value) })
                  }
                  className="w-full h-1.5 bg-border rounded-full appearance-none cursor-pointer accent-primary"
                />
              </div>

              {/* Font Weight */}
              <div className="space-y-2">
                <span className="text-xs font-black text-foreground block">
                  سُمك الخط
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 400, label: "خفيف" },
                    { id: 700, label: "عادي" },
                    { id: 900, label: "عريض" },
                  ].map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => updateState({ fontWeight: w.id })}
                      className={`py-2.5 rounded-xl border text-center transition-all ${
                        Number(state.fontWeight) === w.id
                          ? "border-primary bg-primary/12 text-primary"
                          : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span
                        className="block text-base"
                        style={{
                          fontWeight: w.id,
                          fontFamily: state.fontFamily || "Amiri",
                        }}
                      >
                        بسم
                      </span>
                      <span className="text-[10px] font-black">{w.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Ayah Decoration */}
              <div className="space-y-2">
                <span className="text-xs font-black text-foreground block">
                  زخرفة رقم الآية
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {STUDIO_AYAH_DECORATIONS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => updateState({ ayahDecoration: w.id as any })}
                      className={`flex flex-col items-center gap-1 py-2.5 rounded-xl border transition-all ${
                        state.ayahDecoration === w.id
                          ? "border-primary bg-primary/12 text-primary"
                          : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span
                        className="text-sm font-bold text-accent"
                        style={{ fontFamily: "Amiri, serif" }}
                      >
                        {w.preview}
                      </span>
                      <span className="text-[10px] font-black">{w.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 5: ADVANCED (Visualizer, Fit, Hyper Render, Branding) ── */}
        {activeTab === "advanced" && (
          <div className="flex flex-col gap-5">
            {/* Visualizer */}
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-secondary/50 border border-border">
                <div className="text-right">
                  <span className="block text-xs font-black text-foreground">
                    الموجات الصوتية التفاعلية
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    تتحرك تلقائياً مع صوت التلاوة
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateState({ showVisualizer: !state.showVisualizer })
                  }
                  className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                    state.showVisualizer
                      ? "bg-primary justify-end"
                      : "bg-muted border border-border justify-start"
                  }`}
                >
                  <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                </button>
              </div>

              {state.showVisualizer && (
                <div className="p-3.5 rounded-2xl bg-secondary/35 border border-border space-y-3">
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "bars", label: "أعمدة" },
                      { id: "wave", label: "موجة" },
                      { id: "dots", label: "نقاط" },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => updateState({ visualizerStyle: s.id as any })}
                        className={`py-1.5 rounded-lg border text-[10.5px] font-black transition-all ${
                          state.visualizerStyle === s.id
                            ? "bg-primary/12 border-primary text-primary"
                            : "bg-card border-border text-muted-foreground"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {[
                      "#ffffff",
                      "#FFD700",
                      "#D4AF37",
                      "#21B07C",
                      "#00E5FF",
                      "#F43F5E",
                    ].map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => updateState({ visualizerColor: color })}
                        style={{ backgroundColor: color }}
                        className={`w-7 h-7 rounded-full border-2 transition-all ${
                          state.visualizerColor === color
                            ? "border-primary scale-115"
                            : "border-border hover:scale-105"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Background Fit */}
            <div className="space-y-2">
              <span className="text-xs font-black text-foreground block">
                تناسب الخلفية
              </span>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "cover", label: "ملء الشاشة", sub: "قص الأطراف تلقائياً", Icon: Maximize2 },
                  { id: "contain", label: "احتواء كامل", sub: "بدون قص المشهد", Icon: Minimize2 },
                ].map(({ id, label, sub, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      updateState({ backgroundFit: id as "cover" | "contain" })
                    }
                    className={`flex flex-col items-center gap-1 py-3 px-2 rounded-2xl border-2 transition-all ${
                      (state.backgroundFit || "cover") === id
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-xs font-black">{label}</span>
                    <span className="text-[9.5px] opacity-75">{sub}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Hyper Render Background Only */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-secondary/50 border border-border gap-3">
              <div className="text-right">
                <span className="text-xs font-black text-foreground flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-accent" />
                  وضع «خلفية فقط» السريع
                </span>
                <span className="text-[10px] text-muted-foreground block mt-0.5">
                  دمج الخلفية بالصوت مباشرة بسرعة فائقة
                </span>
              </div>
              <button
                type="button"
                onClick={() => updateState({ backgroundOnly: !state.backgroundOnly })}
                className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                  state.backgroundOnly
                    ? "bg-accent justify-end"
                    : "bg-muted border border-border justify-start"
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
              </button>
            </div>

            {/* Social Branding */}
            <div className="space-y-2.5">
              <span className="text-xs font-black text-foreground block">
                العلامة المائية للشبكات
              </span>
              <div className="relative">
                <span className="absolute right-3 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md bg-secondary border border-border text-[10px] font-black text-foreground">
                  TikTok
                </span>
                <input
                  type="text"
                  placeholder="yaqeen.app"
                  value={state.tiktokHandle}
                  onChange={(e) => updateState({ tiktokHandle: e.target.value })}
                  className="w-full bg-background border border-border rounded-xl py-2.5 pr-18 pl-3.5 text-xs text-foreground font-mono text-left outline-none focus:border-primary"
                  dir="ltr"
                />
              </div>
              <div className="relative">
                <span className="absolute right-3 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md bg-secondary border border-border text-[10px] font-black text-foreground">
                  Insta
                </span>
                <input
                  type="text"
                  placeholder="yaqeen.app"
                  value={state.instaHandle}
                  onChange={(e) => updateState({ instaHandle: e.target.value })}
                  className="w-full bg-background border border-border rounded-xl py-2.5 pr-18 pl-3.5 text-xs text-foreground font-mono text-left outline-none focus:border-primary"
                  dir="ltr"
                />
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 6: SUPPORT ── */}
        {activeTab === "support" && (
          <div className="p-5 rounded-2xl bg-secondary/40 border border-border space-y-4 text-center">
            <div className="w-14 h-14 bg-primary/12 border border-primary/25 rounded-2xl flex items-center justify-center mx-auto">
              <MessageSquare className="w-7 h-7 text-primary" />
            </div>
            <div>
              <h3 className="text-base font-black text-foreground">
                مركز المقترحات والتحسين
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed mt-1.5">
                ملاحظاتك ومقترحاتك تساعدنا على تطوير استوديو يقين باستمرار.
              </p>
            </div>
            <a
              href="https://www.instagram.com/youssef_osama04/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-primary hover:brightness-110 text-primary-foreground font-black text-xs transition-all active:scale-95"
            >
              <span>تواصل معنا على انستجرام</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
