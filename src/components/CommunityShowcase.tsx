"use client";

import React, { useState, useEffect } from "react";
import { ArrowUpRight, Play, Users, Plus, X, Video, Loader2 } from "lucide-react";
import { db, auth } from "@/lib/firebase";
import { collection, getDocs, query, orderBy, limit, addDoc, serverTimestamp } from "firebase/firestore";

export function CommunityShowcase() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Form states
  const [showModal, setShowModal] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [surahName, setSurahName] = useState("");
  const [userName, setUserName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchShowcase = async () => {
    if (!db) return;
    try {
      const q = query(collection(db, "showcase"), orderBy("createdAt", "desc"), limit(12));
      const snapshot = await getDocs(q);
      setItems(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchShowcase();
  }, []);

  // Prefill user name on modal open if logged in
  useEffect(() => {
    if (showModal && auth?.currentUser) {
      setUserName(auth.currentUser.displayName || "");
    }
  }, [showModal]);

  const handleAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !videoUrl.trim() || !surahName.trim() || !userName.trim()) return;

    setSubmitting(true);
    try {
      await addDoc(collection(db, "showcase"), {
        videoUrl: videoUrl.trim(),
        userName: userName.trim(),
        surahName: surahName.trim(),
        createdAt: serverTimestamp()
      });
      alert("✅ تم نشر الفيديو الخاص بك بنجاح في المعرض!");
      setShowModal(false);
      setVideoUrl("");
      setSurahName("");
      setUserName("");
      fetchShowcase();
    } catch (e) {
      console.error(e);
      alert("حدث خطأ أثناء إضافة الفيديو");
    } finally {
      setSubmitting(false);
    }
  };

  const triggerAddClick = () => {
    if (!auth?.currentUser) {
      alert("⚠️ يجب عليك تسجيل الدخول أولاً لتتمكن من إضافة فيديو إلى المعرض.");
      window.dispatchEvent(new CustomEvent("show_auth_gate"));
      return;
    }
    setShowModal(true);
  };

  if (loading) return null;

  return (
    <section className="py-16 md:py-24 relative overflow-hidden text-right font-arabic" dir="rtl">
      {/* Subtle Sanctuary Canopy Glow */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 sanctuary-canopy-glow opacity-65" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
        {/* Architectural Gallery Header */}
        <div className="sanctuary-panel p-6 md:p-10 mb-10 md:mb-14 relative overflow-hidden">
          <div className="absolute inset-0 islamic-pattern opacity-[0.04] pointer-events-none" />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 sanctuary-pill px-3.5 py-1.5 text-[11px] font-black text-accent border-accent/35">
                <Video className="w-3.5 h-3.5 text-primary" />
                <span>معرض المجتمع القرآني</span>
              </div>
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-foreground tracking-tight">
                معرض المبدعين
              </h2>
              <p className="text-muted-foreground font-bold text-sm sm:text-base leading-relaxed">
                مختارات مرئية من إبداعات مجتمع يقين في نشر كتاب الله وتدبّر آياته.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0">
              <div className="sanctuary-pill px-5 py-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
                  <Users className="w-4 h-4" />
                </div>
                <div className="text-right">
                  <span className="block text-lg font-black text-foreground leading-none tabular-nums">
                    {items.length}
                  </span>
                  <span className="text-[10px] font-bold text-muted-foreground">
                    فيديو منشور
                  </span>
                </div>
              </div>

              <button
                onClick={triggerAddClick}
                className="sanctuary-btn-primary px-6 py-3.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>مشاركة فيديو</span>
              </button>
            </div>
          </div>

          <div className="sanctuary-gold-hairline mt-6" />
        </div>

        {/* Gallery Grid or Empty State */}
        {items.length === 0 ? (
          <div className="sanctuary-panel p-12 md:p-16 text-center max-w-xl mx-auto flex flex-col items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-accent/35 flex items-center justify-center text-primary">
              <Video className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-black text-foreground">
              لا توجد فيديوهات منشورة حالياً
            </h3>
            <p className="text-sm text-muted-foreground font-bold leading-relaxed max-w-md">
              كن أول من يشارك إبداعاته وتصميماته القرآنية في معرض يقين ليراها الجميع ويستلهم منها.
            </p>
            <button
              onClick={triggerAddClick}
              className="sanctuary-btn-primary mt-2 px-6 py-3 rounded-xl font-black text-xs flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>مشاركة فيديو الآن</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
            {items.map((item, i) => (
              <article
                key={item.id}
                className="group sanctuary-panel p-3 flex flex-col gap-3 hover:border-accent/45 transition-all duration-300 hover:-translate-y-1 animate-in fade-in"
                style={{ animationDelay: `${i * 80}ms` }}
              >
                {/* Curated Media Viewport */}
                <a
                  href={item.videoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="force-dark relative aspect-[9/14] rounded-[1.2rem] overflow-hidden border border-accent/25 bg-gradient-to-b from-[#131c18] via-[#0d1411] to-[#080c0a] block"
                >
                  <div className="absolute inset-0 islamic-pattern opacity-15 pointer-events-none" />
                  <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#d4a253]/15 to-transparent pointer-events-none" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#080c0a]/95 via-[#080c0a]/25 to-transparent z-10" />

                  {/* Top Badge */}
                  <div className="absolute top-4 right-4 z-20 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111613]/80 backdrop-blur-md border border-[#d4a253]/35 text-[#f2ede2] text-[10px] font-black">
                    <Video className="w-3 h-3 text-[#d4a253]" />
                    <span>تلاوة مرئية</span>
                  </div>

                  {/* Center Play Medallion */}
                  <div className="absolute inset-0 z-10 flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full bg-primary/90 text-primary-foreground border-2 border-[#d4a253]/50 shadow-2xl flex items-center justify-center group-hover:scale-110 transition-transform duration-500">
                      <Play className="w-6 h-6 fill-current translate-x-[1px]" />
                    </div>
                  </div>

                  {/* Overlay Title */}
                  <div className="absolute bottom-0 inset-x-0 p-5 z-20 text-right">
                    <p className="text-[10px] font-black text-[#d4a253] tracking-wider mb-1">
                      مشاركة قرآنية
                    </p>
                    <h3 className="text-xl font-black text-[#f2ede2] line-clamp-1">
                      {item.surahName}
                    </h3>
                  </div>
                </a>

                {/* Sanctuary Card Footer */}
                <div className="px-2 pb-1 flex items-center justify-between gap-3">
                  <div className="min-w-0 text-right">
                    <p className="text-xs font-black text-foreground truncate">
                      {item.userName}
                    </p>
                    <p className="text-[10px] font-bold text-muted-foreground truncate">
                      بواسطة أحد أعضاء يقين
                    </p>
                  </div>

                  <a
                    href={item.videoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="sanctuary-btn-primary px-4 py-2 rounded-xl text-[11px] font-black flex items-center gap-1.5 shrink-0 transition-all"
                  >
                    <span>مشاهدة</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Adaptive Sanctuary Submission Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[10010] bg-foreground/35 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="sanctuary-modal p-6 md:p-8 w-full max-w-md relative animate-in zoom-in-95 duration-200">
            <button
              onClick={() => setShowModal(false)}
              aria-label="إغلاق"
              className="absolute top-5 left-5 p-2 bg-secondary border border-border rounded-xl text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-accent/35 flex items-center justify-center text-primary shrink-0">
                <Video className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-black text-foreground">
                  مشاركة فيديو في المعرض
                </h3>
                <p className="text-xs text-muted-foreground font-bold">
                  انشر روابط فيديوهاتك القرآنية لنشر الخير وتزيين المعرض.
                </p>
              </div>
            </div>

            <div className="sanctuary-gold-hairline my-5" />

            <form onSubmit={handleAddVideo} className="space-y-4 text-right">
              <div className="space-y-1.5">
                <label className="text-[11px] font-black text-muted-foreground block">
                  رابط الفيديو (رابط تحميل، تيك توك، يوتيوب، أو Vercel):
                </label>
                <input
                  type="url"
                  required
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://..."
                  dir="ltr"
                  className="sanctuary-input w-full px-4 py-2.5 text-xs font-mono placeholder:text-muted-foreground/60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-black text-muted-foreground block">
                  اسم السورة أو عنوان المنشور:
                </label>
                <input
                  type="text"
                  required
                  value={surahName}
                  onChange={(e) => setSurahName(e.target.value)}
                  placeholder="مثال: سورة البقرة"
                  className="sanctuary-input w-full px-4 py-2.5 text-xs font-bold placeholder:text-muted-foreground/60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-black text-muted-foreground block">
                  اسمك للظهور كناشر:
                </label>
                <input
                  type="text"
                  required
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="اسمك الكريم"
                  className="sanctuary-input w-full px-4 py-2.5 text-xs font-bold placeholder:text-muted-foreground/60"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="sanctuary-btn-primary w-full py-3 rounded-xl font-black text-xs transition-all active:scale-[0.98] disabled:opacity-55 disabled:pointer-events-none flex items-center justify-center gap-2 mt-2"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>نشر الفيديو الآن</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
