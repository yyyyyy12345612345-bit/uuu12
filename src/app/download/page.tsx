"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Download, Smartphone, Laptop, ShieldCheck,
  ArrowRight, BookOpen, Volume2, Compass, Bell,
  Sun, Moon, Share2, Monitor, CheckCircle2, ExternalLink
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { BakhoorAtmosphere } from "@/components/BakhoorAtmosphere";

export default function DownloadPage() {
  const [activeTab, setActiveTab] = useState<"android" | "ios" | "pc">("android");
  const { theme, toggleTheme } = useTheme();
  const isDarkMode = theme === "dark";
  const [detectedOS, setDetectedOS] = useState<string>("جاري الفحص...");

  useEffect(() => {
    if (typeof window === "undefined") return;

    const ua = navigator.userAgent || "";
    const isAndroid = /android/i.test(ua);
    const isIOS = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;

    if (isAndroid) {
      setDetectedOS("هاتف أندرويد");
      setActiveTab("android");
    } else if (isIOS) {
      setDetectedOS("آيفون / آيباد (Apple)");
      setActiveTab("ios");
    } else {
      setDetectedOS("كمبيوتر / سطح المكتب");
      setActiveTab("pc");
    }
  }, []);

  const features = [
    {
      icon: Volume2,
      title: "استقرار كامل للصوت في الخلفية",
      desc: "تلاوات متواصلة بدون انقطاع حتى مع إغلاق شاشة الهاتف",
    },
    {
      icon: Bell,
      title: "إشعارات الأذان والصلوات بدقة 100%",
      desc: "تنبيهات في موعدها الدقيق تتجاوز قيود توفير الطاقة",
    },
    {
      icon: BookOpen,
      title: "المصحف العثماني كاملاً بدون إنترنت",
      desc: "قراءة مريحة مع تفاسير الآيات، علامات الحفظ، والبحث السريع",
    },
    {
      icon: Compass,
      title: "القبلة التفاعلية والسبحة الإلكترونية",
      desc: "حساب دقيق لاتجاه الكعبة أينما كنت مع عداد التسبيح الذكي",
    },
  ];

  return (
    <div className="relative h-[100dvh] overflow-y-auto no-scrollbar font-arabic transition-colors duration-300 bg-background text-foreground">
      <BakhoorAtmosphere subtle />

      {/* Top Header */}
      <header className="sanctuary-header-bar sticky top-0 z-40">
        <div className="max-w-xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 text-right no-underline">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-accent/35 flex items-center justify-center text-primary shadow-sm">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-black leading-none text-foreground">
                يَقِين القُرْآن
              </h1>
              <span className="text-[11px] font-bold text-accent">
                تطبيق الموبايل الرسمي
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="w-9 h-9 rounded-xl bg-secondary border border-border flex items-center justify-center text-foreground hover:border-accent/50 transition-all"
              title="تبديل المظهر"
              aria-label="تبديل المظهر"
            >
              {isDarkMode ? (
                <Sun className="w-4 h-4 text-accent" />
              ) : (
                <Moon className="w-4 h-4 text-primary" />
              )}
            </button>

            <Link
              href="/"
              className="sanctuary-pill px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 hover:border-accent/50 transition-all no-underline"
            >
              <span>الرئيسية</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 max-w-xl mx-auto px-4 py-6 pb-20 space-y-5">
        {/* Hero Card */}
        <div className="sanctuary-card rounded-3xl p-5 md:p-6 relative overflow-hidden">
          {/* App Info Header */}
          <div className="flex items-center gap-4 mb-5">
            <div className="w-20 h-20 rounded-2xl bg-primary/10 border border-accent/35 flex items-center justify-center text-primary shadow-sm shrink-0">
              <BookOpen className="w-9 h-9" />
            </div>
            <div className="text-right flex-1 min-w-0">
              <h2 className="text-xl font-black text-foreground">
                يقين القرآن الكريم
              </h2>
              <div className="text-xs font-bold text-accent mt-0.5">
                النسخة الرسمية V 22 · استقرار تام في الخلفية
              </div>
              <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-accent/15 border border-accent/35 text-accent">
                  4.9 تقييم ممتاز
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-primary/12 border border-primary/25 text-primary inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  خالٍ من الإعلانات 100%
                </span>
              </div>
            </div>
          </div>

          <div className="sanctuary-gold-hairline mb-5" />

          {/* Quick Stats Strip */}
          <div className="grid grid-cols-3 gap-2 p-3.5 rounded-2xl bg-secondary/70 border border-border text-center mb-5">
            <div>
              <strong className="block text-sm font-black text-foreground">
                9.2 MB
              </strong>
              <span className="text-[10px] text-muted-foreground font-semibold">
                حجم خفيف جداً
              </span>
            </div>
            <div className="border-x border-border">
              <strong className="block text-sm font-black text-foreground">
                114 سورة
              </strong>
              <span className="text-[10px] text-muted-foreground font-semibold">
                المصحف كاملاً
              </span>
            </div>
            <div>
              <strong className="block text-sm font-black text-foreground">
                بدون إنترنت
              </strong>
              <span className="text-[10px] text-muted-foreground font-semibold">
                يعمل أوفلاين
              </span>
            </div>
          </div>

          {/* Auto-detected OS Banner */}
          <div className="p-3 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-between text-xs mb-5">
            <div className="flex items-center gap-2 font-bold text-primary">
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>جهازك: {detectedOS}</span>
            </div>
            <span className="bg-primary text-primary-foreground font-black px-2.5 py-0.5 rounded-full text-[10px]">
              موصى به
            </span>
          </div>

          {/* Segmented OS Switcher */}
          <div className="flex p-1.5 rounded-2xl bg-secondary/80 border border-border gap-1.5 mb-5">
            <button
              onClick={() => setActiveTab("android")}
              className={`flex-1 py-2.5 px-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                activeTab === "android"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>أندرويد (APK)</span>
            </button>

            <button
              onClick={() => setActiveTab("ios")}
              className={`flex-1 py-2.5 px-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                activeTab === "ios"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>آيفون (Apple)</span>
            </button>

            <button
              onClick={() => setActiveTab("pc")}
              className={`flex-1 py-2.5 px-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                activeTab === "pc"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>الكمبيوتر</span>
            </button>
          </div>

          {/* TAB 1: ANDROID */}
          {activeTab === "android" && (
            <div className="space-y-4 animate-in fade-in duration-200">
              {/* Primary Action Button */}
              <a
                href="/apk/yaqeen.apk"
                download="yaqeen.apk"
                className="sanctuary-btn-primary w-full py-4 px-6 rounded-2xl font-black text-sm md:text-base transition-all flex items-center justify-center gap-3 no-underline"
              >
                <Download className="w-5 h-5 shrink-0" />
                <div className="text-center">
                  <div>تحميل تطبيق أندرويد (APK)</div>
                  <div className="text-[11px] font-bold opacity-85">
                    نسخة 64-bit السريعة (9.2 MB) · موصى بها
                  </div>
                </div>
              </a>

              {/* 32-bit Legacy Phone Alternative */}
              <div className="sanctuary-panel rounded-2xl p-3.5 text-center bg-secondary/40">
                <a
                  href="/apk/yaqeen-v7a.apk"
                  download="yaqeen-v7a.apk"
                  className="text-xs font-black text-accent underline inline-flex items-center gap-1.5"
                >
                  <span>نسخة الهواتف الاقتصادية / الأقدم (8.8 MB)</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <p className="text-[11px] text-muted-foreground mt-1">
                  مخصصة للهواتف المصنوعة قبل 2018 أو الأجهزة ذات الرامات المحدودة
                </p>
              </div>

              {/* 3-Step Mini Guide */}
              <div className="sanctuary-panel rounded-2xl p-4 text-right space-y-3 border-accent/35">
                <div className="text-xs font-black text-accent flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>طريقة التثبيت السريعة:</span>
                </div>
                <div className="space-y-2.5 text-xs text-muted-foreground font-medium">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5">
                      1
                    </span>
                    <span>اضغط على زر التحميل الرئيسي بالأعلى.</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      إذا ظهر تنبيه التحميل، اضغط{" "}
                      <strong className="text-foreground">«تنزيل على أي حال»</strong>{" "}
                      فالملف آمن 100%.
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      افتح الملف واضغط{" "}
                      <strong className="text-foreground">«تثبيت» (Install)</strong>{" "}
                      وسيعمل فوراً.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: iOS / APPLE */}
          {activeTab === "ios" && (
            <div className="sanctuary-panel rounded-2xl p-5 text-right space-y-3.5 border-accent/35 animate-in fade-in duration-200">
              <h3 className="text-sm font-black text-foreground">
                تثبيت فوري على iPhone و iPad (تطبيق ويب PWA):
              </h3>
              <ol className="space-y-2.5 text-xs text-muted-foreground font-medium">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    افتح الموقع من متصفح{" "}
                    <strong className="text-foreground">Safari</strong> الأصلي.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    اضغط على زر{" "}
                    <strong className="text-foreground">المشاركة (Share ⎋)</strong>{" "}
                    في أسفل الشاشة.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    اختر{" "}
                    <strong className="text-foreground">«إضافة إلى الشاشة الرئيسية»</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5">
                    4
                  </span>
                  <span>
                    اضغط <strong className="text-foreground">«إضافة»</strong>{" "}
                    وسيظهر التطبيق كأيقونة أصلية دون تحميل ملفات.
                  </span>
                </li>
              </ol>

              <Link
                href="/"
                className="sanctuary-btn-primary w-full py-3.5 px-4 rounded-xl font-black text-xs md:text-sm flex items-center justify-center gap-2 no-underline mt-3"
              >
                <Share2 className="w-4 h-4" />
                <span>فتح الموقع في Safari لتثبيته</span>
              </Link>
            </div>
          )}

          {/* TAB 3: PC / DESKTOP */}
          {activeTab === "pc" && (
            <div className="sanctuary-panel rounded-2xl p-5 text-right space-y-3.5 border-accent/35 animate-in fade-in duration-200">
              <h3 className="text-sm font-black text-foreground">
                تثبيت يقين على الكمبيوتر (Windows / Mac):
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                يمكنك تثبيت الموقع كتطبيق مستقل على سطح المكتب وشريط المهام بلمسة زر واحدة عبر متصفح Chrome أو Edge.
              </p>

              <Link
                href="/"
                className="sanctuary-btn-primary w-full py-3.5 px-4 rounded-xl font-black text-xs md:text-sm flex items-center justify-center gap-2 no-underline"
              >
                <Monitor className="w-4 h-4" />
                <span>فتح وتثبيت تطبيق سطح المكتب</span>
              </Link>

              <div className="pt-2 text-center">
                <a
                  href="/apk/yaqeen.apk"
                  download="yaqeen.apk"
                  className="text-xs font-black text-accent underline"
                >
                  أو حمّل ملف APK لنقله إلى هاتفك (9.2 MB)
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Feature Highlights Cards */}
        <div className="space-y-3">
          {features.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <div
                key={idx}
                className="sanctuary-panel rounded-2xl p-4 flex items-center gap-3.5 text-right hover:border-accent/45 transition-all"
              >
                <div className="w-11 h-11 rounded-xl bg-primary/10 border border-accent/35 flex items-center justify-center text-primary shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <strong className="block text-xs md:text-sm font-black text-foreground">
                    {feat.title}
                  </strong>
                  <span className="text-[11px] text-muted-foreground block mt-0.5">
                    {feat.desc}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Page Footer */}
      <footer className="relative z-10 py-6 px-4 text-center border-t border-border bg-card/80 text-xs text-muted-foreground transition-colors">
        <p>جميع الحقوق محفوظة © تطبيق يقين القرآن الكريم 2026</p>
        <p className="mt-1">
          تطبيق إسلامي نقي 100% بدون إعلانات ·{" "}
          <Link href="/" className="text-primary font-bold no-underline hover:underline">
            العودة للرئيسية
          </Link>
        </p>
      </footer>
    </div>
  );
}
