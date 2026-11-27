"use client";

import React, { useState, useEffect } from "react";
import {
  X, Monitor, Smartphone, Download, Check, Info,
  CheckCircle2, Share2, ExternalLink, Laptop,
  ShieldCheck, Globe
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  isDesktop, isIOS, isPWA, isWindows, isMac,
  getMobileBrowserType
} from "@/lib/device";

interface AppInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type MobileBrowserTab = "chrome" | "safari" | "samsung" | "firefox";

export function AppInstallModal({ isOpen, onClose }: AppInstallModalProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [activeTab, setActiveTab] = useState<"desktop" | "mobile">("desktop");
  const [mobileSubTab, setMobileSubTab] = useState<MobileBrowserTab>("chrome");
  const [installedSuccess, setInstalledSuccess] = useState(false);
  const [showHelperGuide, setShowHelperGuide] = useState(false);
  const [userIsDesktop, setUserIsDesktop] = useState(true);
  const [userIsIOS, setUserIsIOS] = useState(false);
  const [userIsWindows, setUserIsWindows] = useState(false);
  const [userIsMac, setUserIsMac] = useState(false);
  const [detectedBrowserName, setDetectedBrowserName] = useState<string>("متصفحك الحالي");

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Detect device characteristics
    const desktop = isDesktop();
    const ios = isIOS();
    const standalone = isPWA();
    const win = isWindows();
    const mac = isMac();
    const mobileBrowser = getMobileBrowserType();

    setUserIsDesktop(desktop);
    setUserIsIOS(ios);
    setIsStandalone(standalone);
    setUserIsWindows(win);
    setUserIsMac(mac);

    // Auto-select main tab
    setActiveTab(desktop ? "desktop" : "mobile");

    // Auto-select mobile browser tab
    if (mobileBrowser === "safari" || ios) {
      setMobileSubTab("safari");
      setDetectedBrowserName("Safari على iPhone/iPad");
    } else if (mobileBrowser === "samsung") {
      setMobileSubTab("samsung");
      setDetectedBrowserName("متصفح Samsung Internet");
    } else if (mobileBrowser === "firefox") {
      setMobileSubTab("firefox");
      setDetectedBrowserName("متصفح Firefox");
    } else {
      setMobileSubTab("chrome");
      setDetectedBrowserName("Google Chrome / أندرويد");
    }

    // Check if deferredPrompt was already captured globally
    if ((window as any).__deferredPWAInstallPrompt) {
      setDeferredPrompt((window as any).__deferredPWAInstallPrompt);
    }

    // Listen for prompt availability
    const handlePromptReady = (e: any) => {
      const prompt = (window as any).__deferredPWAInstallPrompt || e;
      if (prompt) {
        setDeferredPrompt(prompt);
      }
    };

    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      (window as any).__deferredPWAInstallPrompt = e;
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setInstalledSuccess(true);
      setIsStandalone(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("pwa-prompt-available", handlePromptReady);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("pwa-prompt-available", handlePromptReady);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleTriggerInstall = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === "accepted") {
          setInstalledSuccess(true);
          setDeferredPrompt(null);
          (window as any).__deferredPWAInstallPrompt = null;
          setTimeout(() => {
            onClose();
          }, 2500);
          return;
        }
      } catch (err) {
        console.error("PWA Prompt error:", err);
      }
    }
    // If prompt wasn't natively available, show visual guide
    setShowHelperGuide(true);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center p-3 sm:p-5 md:p-8 font-arabic">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 dark:bg-black/75 backdrop-blur-md"
          />

          {/* Modal Content */}
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 20 }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            className="sanctuary-modal relative w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            {/* Header */}
            <div className="relative z-10 px-6 pt-6 pb-4 md:px-8 md:pt-7 border-b border-border bg-card/90 flex items-center justify-between">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-accent/35 flex items-center justify-center text-primary shrink-0">
                  {activeTab === "desktop" ? <Laptop className="w-6 h-6" /> : <Smartphone className="w-6 h-6" />}
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg md:text-2xl font-black text-foreground">تثبيت يقين القرآن</h2>
                    <span className="text-[10px] font-black uppercase tracking-wider bg-accent/15 text-accent border border-accent/35 px-2.5 py-0.5 rounded-full">
                      PWA الذكي
                    </span>
                  </div>
                  <p className="text-[11px] md:text-xs text-muted-foreground font-medium mt-0.5">
                    {userIsDesktop
                      ? "تثبيت مباشر على سطح المكتب وشريط المهام"
                      : `تثبيت ذكي لجميع هواتف الموبايل (${detectedBrowserName})`}
                  </p>
                </div>
              </div>

              <button
                onClick={onClose}
                className="w-10 h-10 rounded-xl bg-secondary hover:border-accent/50 border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-all shrink-0"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Main Tabs (Desktop vs Mobile) */}
            <div className="relative z-10 px-6 pt-4 md:px-8 flex gap-2">
              <button
                onClick={() => {
                  setActiveTab("desktop");
                  setShowHelperGuide(false);
                }}
                className={`flex-1 py-3 px-4 rounded-2xl font-black text-xs md:text-sm flex items-center justify-center gap-2 border transition-all duration-300 ${
                  activeTab === "desktop"
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-secondary/60 border-border text-muted-foreground hover:text-foreground hover:bg-secondary"
                }`}
              >
                <Monitor className="w-4 h-4 shrink-0" />
                <span>أجهزة الكمبيوتر وسطح المكتب</span>
                {userIsDesktop && (
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${
                      activeTab === "desktop"
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-accent/15 text-accent"
                    }`}
                  >
                    جهازك
                  </span>
                )}
              </button>

              <button
                onClick={() => {
                  setActiveTab("mobile");
                  setShowHelperGuide(false);
                }}
                className={`flex-1 py-3 px-4 rounded-2xl font-black text-xs md:text-sm flex items-center justify-center gap-2 border transition-all duration-300 ${
                  activeTab === "mobile"
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-secondary/60 border-border text-muted-foreground hover:text-foreground hover:bg-secondary"
                }`}
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>الهواتف الذكية (موبايل)</span>
                {!userIsDesktop && (
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold ${
                      activeTab === "mobile"
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-accent/15 text-accent"
                    }`}
                  >
                    جهازك
                  </span>
                )}
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="relative z-10 p-6 md:p-8 overflow-y-auto no-scrollbar flex-1 space-y-6">
              {/* Success Notification if already installed */}
              {isStandalone || installedSuccess ? (
                <div className="p-5 rounded-2xl bg-primary/10 border border-primary/25 text-right flex items-start gap-3.5 animate-in fade-in duration-300">
                  <CheckCircle2 className="w-6 h-6 text-primary shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm md:text-base font-black text-primary">
                      التطبيق مثبت بالفعل ويعمل على جهازك!
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed mt-1">
                      يقين القرآن يعمل الآن كنافذة تطبيق أصلية مستقلة. يمكنك دائماً فتحه مباشرة من سطح المكتب، شريط المهام، أو شاشة هاتفك الرئيسية.
                    </p>
                  </div>
                </div>
              ) : null}

              {/* ============================================================ */}
              {/* TAB 1: DESKTOP PWA                                           */}
              {/* ============================================================ */}
              {activeTab === "desktop" && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  <div className="sanctuary-panel p-6 md:p-7 rounded-3xl bg-secondary/35 relative overflow-hidden text-right">
                    <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                      <div className="text-right">
                        <h3 className="text-xl md:text-2xl font-black text-foreground">
                          تطبيق سطح المكتب الفوري
                        </h3>
                        <p className="text-xs text-accent font-bold mt-0.5">
                          {userIsWindows
                            ? "يدعم Windows 10 & 11"
                            : userIsMac
                            ? "يدعم أجهزة Apple Mac (macOS)"
                            : "يدعم جميع أنظمة الكمبيوتر"}
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-primary/12 border border-primary/25 text-primary text-[11px] font-black flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        نسخة سطح المكتب الرسمية
                      </span>
                    </div>

                    <p className="text-xs md:text-sm text-muted-foreground leading-relaxed mb-6 font-medium">
                      يتم تثبيت التطبيق بنقرة واحدة ليظهر مباشرة كأيقونة على{" "}
                      <strong className="text-foreground">سطح المكتب (Desktop)</strong> وفي{" "}
                      <strong className="text-foreground">شريط المهام (Taskbar)</strong>، ويعمل في نافذة مستقلة كاملة وسريعة خالية من تشتيت أشرطة المتصفح.
                    </p>

                    {/* Features Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
                      {[
                        { title: "أيقونة على سطح المكتب وشريط المهام", desc: "فتح فوري بضغطة زر واحدة" },
                        { title: "نافذة مستقلة فائقة السرعة", desc: "بدون علامات تبويب أو أشرطة مشتتة" },
                        { title: "تشغيل مستقر للصوتيات والأذكار", desc: "أداء نقي ومستمر في الخلفية" },
                        { title: "تحديثات سحابية تلقائية", desc: "تطبيق خفيف لا يستهلك سعة التخزين" },
                      ].map((item, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-2xl bg-card border border-border flex items-center gap-3 text-right"
                        >
                          <div className="w-7 h-7 rounded-xl bg-accent/15 border border-accent/35 flex items-center justify-center text-accent shrink-0">
                            <Check className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="text-xs font-black text-foreground block">{item.title}</span>
                            <span className="text-[10px] text-muted-foreground font-medium">{item.desc}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Install Action Button */}
                    <button
                      onClick={handleTriggerInstall}
                      className="sanctuary-btn-primary w-full py-4 px-6 rounded-2xl font-black text-sm md:text-base transition-all duration-300 flex items-center justify-center gap-2.5"
                    >
                      <Download className="w-5 h-5" />
                      <span>تثبيت التطبيق على سطح المكتب الآن</span>
                    </button>

                    {/* Step-by-step Helper for Desktop Browsers */}
                    {showHelperGuide && (
                      <div className="mt-5 p-4 md:p-5 rounded-2xl bg-accent/10 border border-accent/35 text-right space-y-3 animate-in fade-in duration-300">
                        <div className="flex items-center gap-2 text-xs font-black text-accent">
                          <Info className="w-4 h-4 shrink-0" />
                          <span>خطوات التثبيت المباشرة من متصفحك:</span>
                        </div>
                        <ol className="space-y-2 text-xs text-muted-foreground font-medium leading-relaxed list-decimal list-inside pr-1">
                          <li>
                            انظر إلى <strong className="text-foreground">أقصى شريط عنوان الرابط بالأعلى (Address Bar)</strong>: ستجد أيقونة تثبيت صغيرة{" "}
                            <span className="inline-block px-1.5 py-0.5 rounded bg-secondary border border-border font-bold text-foreground">
                              ⊕
                            </span>{" "}
                            بجانب شريط العنوان.
                          </li>
                          <li>
                            اضغط عليها ثم اختر <strong className="text-foreground">«تثبيت» (Install)</strong> وسيتم وضع الأيقونة فوراً على سطح المكتب وشريط المهام.
                          </li>
                          <li>
                            أو اضغط على زر القائمة{" "}
                            <span className="inline-block px-1.5 py-0.5 rounded bg-secondary border border-border font-bold text-foreground">
                              ⋮
                            </span>{" "}
                            أعلى المتصفح ← ثم اختر <strong className="text-foreground">«تثبيت يقين القرآن»</strong> أو{" "}
                            <strong className="text-foreground">«حفظ ومشاركة ← إنشاء اختصار»</strong>.
                          </li>
                        </ol>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ============================================================ */}
              {/* TAB 2: MOBILE PWA (ALL TYPES & BROWSERS)                     */}
              {/* ============================================================ */}
              {activeTab === "mobile" && (
                <div className="space-y-5 animate-in fade-in duration-300">
                  {/* Sub-tabs for Mobile Browsers */}
                  <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-secondary/70 border border-border">
                    {[
                      { id: "chrome", label: "أندرويد وكروم", icon: Smartphone },
                      { id: "safari", label: "آيفون وآيباد (Safari)", icon: Share2 },
                      { id: "samsung", label: "سامسونج إنترنت", icon: Globe },
                      { id: "firefox", label: "فايرفوكس وغيرها", icon: Globe },
                    ].map((tab) => {
                      const TabIcon = tab.icon;
                      return (
                        <button
                          key={tab.id}
                          onClick={() => {
                            setMobileSubTab(tab.id as MobileBrowserTab);
                            setShowHelperGuide(false);
                          }}
                          className={`flex-1 min-w-[130px] py-2 px-3 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-1.5 ${
                            mobileSubTab === tab.id
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground hover:bg-card/60"
                          }`}
                        >
                          <TabIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Main Mobile Card */}
                  <div className="sanctuary-panel p-6 md:p-7 rounded-3xl bg-secondary/35 relative overflow-hidden text-right">
                    {/* Header Info */}
                    <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                      <div className="text-right">
                        <h3 className="text-xl md:text-2xl font-black text-foreground">
                          {mobileSubTab === "safari"
                            ? "تثبيت يقين على iPhone و iPad"
                            : mobileSubTab === "samsung"
                            ? "تثبيت يقين على هواتف سامسونج"
                            : mobileSubTab === "firefox"
                            ? "تثبيت يقين عبر متصفح فايرفوكس"
                            : "تثبيت يقين على أجهزة أندرويد وكروم"}
                        </h3>
                        <p className="text-xs text-accent font-bold mt-0.5">
                          تطبيق متكامل بدون الحاجة لمتجر التطبيقات · مساحة أقل من 3MB
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-primary/12 border border-primary/25 text-primary text-[11px] font-black flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        تطبيق الموبايل فائق السرعة
                      </span>
                    </div>

                    <p className="text-xs md:text-sm text-muted-foreground leading-relaxed mb-6 font-medium">
                      يعمل تطبيق يقين بتقنية PWA الحديثة ليمنحك تجربة التطبيق الأصلي كاملة: يضاف مباشرة إلى{" "}
                      <strong className="text-foreground">شاشتك الرئيسية</strong>، ويعمل في{" "}
                      <strong className="text-foreground">شاشة كاملة</strong>، مع دعم تشغيل الأذكار والصوتيات في الخلفية ومواقيت الصلاة.
                    </p>

                    {/* Mobile Features List */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
                      {[
                        { title: "أيقونة حقيقية على الشاشة الرئيسية", desc: "فتح بضغطة زر واحدة بدون المتصفح" },
                        { title: "شاشة كاملة بدون أشرطة", desc: "تصميم أنيق ونقي مثل التطبيقات الأصلية" },
                        { title: "استماع في الخلفية وعلى شاشة القفل", desc: "تشغيل مستقر للأذكار والمصحف المرتل" },
                        { title: "إشعارات مواقيت الصلاة والأذان", desc: "تنبيهات دقيقة لصلواتك الخمس" },
                      ].map((feat, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-2xl bg-card border border-border flex items-center gap-3 text-right"
                        >
                          <div className="w-7 h-7 rounded-xl bg-accent/15 border border-accent/35 flex items-center justify-center text-accent shrink-0">
                            <Check className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="text-xs font-black text-foreground block">{feat.title}</span>
                            <span className="text-[10px] text-muted-foreground font-medium">{feat.desc}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* 1. ANDROID & CHROME */}
                    {mobileSubTab === "chrome" && (
                      <div className="space-y-3.5">
                        <button
                          onClick={handleTriggerInstall}
                          className="sanctuary-btn-primary w-full py-4 px-6 rounded-2xl font-black text-sm md:text-base transition-all duration-300 flex items-center justify-center gap-2.5"
                        >
                          <Download className="w-5 h-5" />
                          <span>تثبيت التطبيق على الشاشة الرئيسية (PWA)</span>
                        </button>

                        <a
                          href="/apk/yaqeen.apk"
                          download="yaqeen.apk"
                          className="w-full py-3.5 px-6 rounded-2xl bg-card hover:bg-secondary border border-accent/35 text-foreground font-bold text-xs md:text-sm transition-all duration-300 flex items-center justify-center gap-2.5 no-underline"
                        >
                          <Download className="w-4 h-4 text-accent" />
                          <span>تحميل ملف APK المباشر للأندرويد (9.2 MB)</span>
                        </a>

                        <a
                          href="/download/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-accent hover:underline flex items-center justify-center gap-1.5 transition-colors py-1 font-bold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>مركز التحميل: تعرف على الفرق بين النسخ ومعمارية الهواتف</span>
                        </a>

                        <div className="p-4 rounded-2xl bg-card border border-border text-right space-y-2">
                          <div className="flex items-center gap-2 text-xs font-black text-accent">
                            <Info className="w-4 h-4 shrink-0" />
                            <span>طريقة التثبيت اليدوية السريعة (كروم وأندرويد):</span>
                          </div>
                          <ol className="space-y-2 text-xs text-muted-foreground font-medium leading-relaxed list-decimal list-inside pr-1">
                            <li>
                              اضغط على زر الخيارات <strong className="text-foreground">(3 نقاط ⋮)</strong> في أعلى المتصفح.
                            </li>
                            <li>
                              اختر <strong className="text-foreground">«تثبيت التطبيق» (Install app)</strong> أو{" "}
                              <strong className="text-foreground">«إضافة إلى الشاشة الرئيسية»</strong>.
                            </li>
                            <li>
                              اضغط على <strong className="text-foreground">«تثبيت»</strong> وسيضاف التطبيق فوراً لشاشة هاتفك.
                            </li>
                          </ol>
                        </div>
                      </div>
                    )}

                    {/* 2. IPHONE & IPAD (SAFARI) */}
                    {mobileSubTab === "safari" && (
                      <div className="p-5 rounded-2xl bg-accent/10 border border-accent/35 space-y-3.5">
                        <div className="flex items-center gap-2 text-xs md:text-sm font-black text-accent">
                          <Share2 className="w-4 h-4 shrink-0" />
                          <span>خطوات التثبيت المباشرة على أجهزة Apple (Safari):</span>
                        </div>
                        <ol className="space-y-3 text-xs text-muted-foreground font-medium leading-relaxed">
                          <li className="flex items-start gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-xs font-black shrink-0">
                              ١
                            </span>
                            <span>
                              اضغط على زر <strong className="text-foreground">المشاركة (Share ⎋)</strong> في الشريط السفلي لمتصفح Safari.
                            </span>
                          </li>
                          <li className="flex items-start gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-xs font-black shrink-0">
                              ٢
                            </span>
                            <span>
                              مرر القائمة لأسفل ثم اضغط على{" "}
                              <strong className="text-foreground">«إضافة إلى الشاشة الرئيسية» (Add to Home Screen)</strong>.
                            </span>
                          </li>
                          <li className="flex items-start gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-xs font-black shrink-0">
                              ٣
                            </span>
                            <span>
                              اضغط على كلمة <strong className="text-foreground">«إضافة» (Add)</strong> في الزاوية العلوية.
                            </span>
                          </li>
                        </ol>
                        <p className="text-[11px] text-foreground/80 pt-3 border-t border-accent/25 text-center font-bold">
                          نصيحة: بعد إضافته، افتح التطبيق من أيقونته على الشاشة الرئيسية لتتمتع بتجربة شاشة كاملة وسرعة فائقة.
                        </p>
                      </div>
                    )}

                    {/* 3. SAMSUNG INTERNET */}
                    {mobileSubTab === "samsung" && (
                      <div className="p-5 rounded-2xl bg-accent/10 border border-accent/35 space-y-3.5">
                        <div className="flex items-center gap-2 text-xs md:text-sm font-black text-accent">
                          <Info className="w-4 h-4 shrink-0" />
                          <span>خطوات التثبيت على متصفح سامسونج إنترنت (Galaxy):</span>
                        </div>
                        <ol className="space-y-3 text-xs text-muted-foreground font-medium leading-relaxed">
                          <li className="flex items-start gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-xs font-black shrink-0">
                              ١
                            </span>
                            <span>
                              ابحث عن أيقونة التثبيت <strong className="text-foreground">(السهم لأسفل ↓ أو ⊕)</strong> بجانب شريط العنوان أو أسفل الشاشة واضغط عليها.
                            </span>
                          </li>
                          <li className="flex items-start gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-xs font-black shrink-0">
                              ٢
                            </span>
                            <span>
                              أو اضغط على زر القائمة <strong className="text-foreground">(≡ الثلاث خطوط)</strong> أسفل يمين الشاشة.
                            </span>
                          </li>
                          <li className="flex items-start gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-xs font-black shrink-0">
                              ٣
                            </span>
                            <span>
                              اختر <strong className="text-foreground">«إضافة الصفحة إلى» (Add page to)</strong> ثم اضغط{" "}
                              <strong className="text-foreground">«الشاشة الرئيسية» (Home screen)</strong>.
                            </span>
                          </li>
                        </ol>
                      </div>
                    )}

                    {/* 4. FIREFOX MOBILE & OTHER */}
                    {mobileSubTab === "firefox" && (
                      <div className="p-5 rounded-2xl bg-accent/10 border border-accent/35 space-y-3.5">
                        <div className="flex items-center gap-2 text-xs md:text-sm font-black text-accent">
                          <Info className="w-4 h-4 shrink-0" />
                          <span>خطوات التثبيت على فايرفوكس والمتصفحات الأخرى:</span>
                        </div>
                        <ol className="space-y-3 text-xs text-muted-foreground font-medium leading-relaxed">
                          <li className="flex items-start gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-xs font-black shrink-0">
                              ١
                            </span>
                            <span>
                              اضغط على زر القائمة <strong className="text-foreground">(الثلاث نقاط ⋮)</strong> بجانب شريط العنوان.
                            </span>
                          </li>
                          <li className="flex items-start gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-xs font-black shrink-0">
                              ٢
                            </span>
                            <span>
                              اضغط على خيار <strong className="text-foreground">«تثبيت» (Install)</strong> أو{" "}
                              <strong className="text-foreground">«إضافة إلى الشاشة الرئيسية»</strong>.
                            </span>
                          </li>
                          <li className="flex items-start gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-accent/15 border border-accent/35 text-accent flex items-center justify-center text-xs font-black shrink-0">
                              ٣
                            </span>
                            <span>أكّد التثبيت ليظهر التطبيق فوراً على شاشة هاتفك مع باقي تطبيقاتك.</span>
                          </li>
                        </ol>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Bottom Assurance Note */}
              <div className="p-4 rounded-2xl bg-secondary/50 border border-border text-right flex items-center justify-center gap-2.5 text-xs text-muted-foreground font-medium">
                <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
                <span>تطبيق إسلامي نقي وآمن 100%، خالي من أي إعلانات، ويعمل بسلاسة على كافة الأجهزة</span>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
