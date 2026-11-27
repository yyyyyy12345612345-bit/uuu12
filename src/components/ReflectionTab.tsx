"use client";

import React, { useState, useEffect } from "react";
import { db, auth } from "@/lib/firebase";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { BookOpen, Save, Loader2, PenTool, CheckCircle } from "lucide-react";
import { ReflectionCardGenerator } from "./ReflectionCardGenerator";

interface ReflectionTabProps {
  verseText: string;
  verseKey: string;
  surahName: string;
}

export function ReflectionTab({ verseText, verseKey, surahName }: ReflectionTabProps) {
  const [reflectionText, setReflectionText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const user = auth?.currentUser;

  // Load existing reflection for this verse if any
  useEffect(() => {
    async function loadReflection() {
      if (!user || !db) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const docId = verseKey.replace(":", "_");
        const docSnap = await getDoc(doc(db, "users", user.uid, "reflections", docId));
        if (docSnap.exists()) {
          setReflectionText(docSnap.data().text || "");
        }
      } catch (e) {
        console.error("Failed to load reflection:", e);
      } finally {
        setLoading(false);
      }
    }
    loadReflection();
  }, [verseKey, user]);

  // Save reflection
  const handleSaveReflection = async () => {
    if (!user || !db) {
      alert("يجب تسجيل الدخول لحفظ خواطرك");
      return;
    }
    if (!reflectionText.trim()) {
      alert("يرجى كتابة نص الخاطرة أولاً");
      return;
    }

    setSaving(true);
    try {
      const docId = verseKey.replace(":", "_");
      await setDoc(doc(db, "users", user.uid, "reflections", docId), {
        verseKey,
        surahName,
        text: reflectionText.trim(),
        updatedAt: serverTimestamp()
      });
      
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2000);
    } catch (e) {
      console.error("Failed to save reflection:", e);
      alert("حدث خطأ أثناء الحفظ، يرجى المحاولة لاحقاً");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
        <span className="text-xs text-foreground/20 font-bold tracking-widest uppercase">جاري تحميل مذكرتك...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center gap-6 max-w-md mx-auto">
        <div className="w-16 h-16 rounded-full bg-foreground/5 flex items-center justify-center border border-border">
          <BookOpen className="w-6 h-6 text-foreground/20" />
        </div>
        <div>
          <h4 className="text-lg font-black text-foreground">تحتاج لتسجيل الدخول</h4>
          <p className="text-xs text-foreground/45 font-bold mt-2 leading-relaxed">
            مذكرات التدبر والخواطر تُحفظ سحابياً في حسابك. يرجى تسجيل الدخول لتتمكن من تدوين أورادك وصناعة بطاقاتك الخاصة.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500 text-right font-arabic" dir="rtl">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
          <PenTool className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-xl font-black text-foreground">تدبر ومشاركة</h3>
          <p className="text-xs font-bold text-accent">مذكرتك الشخصية في آيات القرآن الكريم</p>
        </div>
      </div>

      <div className="sanctuary-surface p-6 rounded-3xl space-y-5">
        <div>
          <label className="text-xs font-black text-muted-foreground block mb-2.5">ماذا فهمت أو تدبرت من هذه الآية؟</label>
          <textarea
            value={reflectionText}
            onChange={(e) => setReflectionText(e.target.value.slice(0, 350))}
            placeholder="اكتب خاطرتك، تدبرك، أو الأثر الذي تركته هذه الآية في قلبك هنا..."
            className="sanctuary-input w-full min-h-[140px] rounded-2xl p-4 text-base font-bold resize-none leading-relaxed"
          />
          <div className="flex justify-between items-center mt-2 text-[11px] text-muted-foreground font-bold px-1">
            <span>الحد الأقصى الموصى به: 350 حرفاً (للبطاقة الدعوية)</span>
            <span className={reflectionText.length >= 350 ? "text-primary font-mono" : "font-mono"}>
              {reflectionText.length} / 350 حرف
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          {/* Save Reflection Button */}
          <button
            onClick={handleSaveReflection}
            disabled={saving || !reflectionText.trim()}
            className={`flex-1 py-3.5 rounded-xl font-black text-sm flex items-center justify-center gap-2.5 transition-all border ${
              savedSuccess
                ? "bg-primary/15 border-primary/35 text-primary"
                : "bg-secondary border-border text-foreground hover:border-primary/40 disabled:opacity-40"
            }`}
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : savedSuccess ? (
              <CheckCircle className="w-4 h-4" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{savedSuccess ? "تم الحفظ بنجاح!" : "حفظ في مذكرتي"}</span>
          </button>

          {/* Design Card Button */}
          <button
            onClick={() => setShowGenerator(true)}
            disabled={!reflectionText.trim()}
            className="sanctuary-btn-primary flex-1 py-3.5 rounded-xl font-black text-sm flex items-center justify-center gap-2.5 disabled:opacity-40"
          >
            <PenTool className="w-4 h-4" />
            <span>صناعة بطاقة دعوية</span>
          </button>
        </div>
      </div>

      {/* Card Generator Overlay */}
      {showGenerator && (
        <ReflectionCardGenerator
          verseText={verseText}
          verseKey={verseKey}
          surahName={surahName}
          reflectionText={reflectionText}
          onClose={() => setShowGenerator(false)}
          onShareSuccess={() => {
            setShowGenerator(false);
          }}
        />
      )}
    </div>
  );
}
