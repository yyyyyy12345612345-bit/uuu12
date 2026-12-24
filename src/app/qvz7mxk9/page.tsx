"use client";

import React, { useState, useEffect } from "react";
import nextDynamic from "next/dynamic";
import Link from "next/link";
import { useEditor } from "@/store/useEditor";
import { Settings, Download, X, Sun, Moon, Monitor, Smartphone, Lock, ArrowLeft, Loader2 } from "lucide-react";
import { YaqeenLogo } from "@/components/YaqeenLogo";
import { useTheme } from "@/components/ThemeProvider";
import { BakhoorAtmosphere } from "@/components/BakhoorAtmosphere";
import { auth, initFirebase } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";

const VERIFIED_ADMIN_EMAILS = new Set([
  "youssefosama@gmail.com",
  "youssef@yaqeen.app",
]);

const ComponentLoader = () => (
  <div className="flex h-full w-full items-center justify-center p-8">
    <div className="w-8 h-8 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
  </div>
);

const SurahSelector = nextDynamic(
  () => import("@/components/SurahSelector").then((mod) => mod.SurahSelector),
  { loading: () => <ComponentLoader />, ssr: false }
);
const VideoPreview = nextDynamic(
  () => import("@/components/VideoPreview").then((mod) => mod.VideoPreview),
  { loading: () => <ComponentLoader />, ssr: false }
);
const Controls = nextDynamic(
  () => import("@/components/Controls").then((mod) => mod.Controls),
  { loading: () => <ComponentLoader />, ssr: false }
);
const RenderModal = nextDynamic(
  () => import("@/components/RenderModal").then((mod) => mod.RenderModal),
  { ssr: false }
);
const SubscriptionModal = nextDynamic(
  () => import("@/components/SubscriptionModal").then((mod) => mod.SubscriptionModal),
  { ssr: false }
);

export default function WideStudioFullPage() {
  const { state, updateState } = useEditor();
  const { theme, toggleTheme } = useTheme();
  const [isRenderOpen, setIsRenderOpen] = useState(false);
  const [isSubscriptionOpen, setIsSubscriptionOpen] = useState(false);
  const [isMobileControlsOpen, setIsMobileControlsOpen] = useState(false);
  const [isClient, setIsClient] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    setIsClient(true);
    let active = true;
    let unsub: (() => void) | null = null;

    initFirebase().then(() => {
      if (!active || !auth) {
        if (active) setAuthLoading(false);
        return;
      }
      unsub = onAuthStateChanged(auth, async (user) => {
        if (!active) return;
        if (!user) {
          setIsAdmin(false);
          setAuthLoading(false);
          return;
        }
        try {
          const emailLower = user.email?.toLowerCase() || "";
          const tokenResult = await user.getIdTokenResult();
          const hasAdminClaim = tokenResult?.claims?.admin === true;
          const isVerifiedAdminEmail =
            VERIFIED_ADMIN_EMAILS.has(emailLower) && user.emailVerified === true;

          if (!active) return;
          setIsAdmin(hasAdminClaim || isVerifiedAdminEmail);
        } catch {
          if (active) setIsAdmin(false);
        } finally {
          if (active) setAuthLoading(false);
        }
      });
    });

    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, []);

  useEffect(() => {
    if (isAdmin) {
      updateState({ aspectRatio: "16:9" });
    }
  }, [isAdmin]);

  if (!isClient || authLoading) {
    return (
      <div className="fixed inset-0 bg-background text-foreground flex flex-col items-center justify-center gap-3 font-arabic">
        <Loader2 className="w-9 h-9 text-primary animate-spin" />
        <p className="text-xs font-bold text-muted-foreground">جاري التحقق من الصلاحيات...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="fixed inset-0 bg-background text-foreground flex flex-col items-center justify-center p-6 text-center font-arabic" dir="rtl">
        <div className="w-16 h-16 rounded-2xl bg-destructive/10 border border-destructive/25 flex items-center justify-center mb-5">
          <Lock className="w-8 h-8 text-destructive" />
        </div>
        <h1 className="text-2xl font-black mb-2">غير مصرح بالدخول</h1>
        <p className="text-muted-foreground text-sm max-w-sm mb-6 leading-relaxed">
          هذه الصفحة مخصصة للإدارة فقط. يرجى تسجيل الدخول بحساب مسؤول موثّق للوصول.
        </p>
        <Link
          href="/"
          className="px-6 py-3 bg-secondary hover:bg-secondary/80 border border-border rounded-xl text-xs font-black text-foreground transition flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>العودة للرئيسية</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 text-foreground flex flex-col w-full h-[100dvh] font-arabic overflow-hidden bg-background transition-colors duration-300" dir="rtl">
      <BakhoorAtmosphere subtle />

      {/* ── Studio Header Bar ── */}
      <header className="h-16 shrink-0 bg-card/90 dark:bg-card/85 backdrop-blur-xl border-b border-border/80 px-4 md:px-8 flex items-center justify-between z-[100]">
        <div className="flex items-center gap-3">
          <YaqeenLogo size="md" variant="full" />
          <div className="hidden sm:flex items-center gap-2 mr-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/25 text-primary text-xs font-black">
            <span>استوديو يوتيوب وتيك توك</span>
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
          </div>
        </div>

        {/* Aspect Ratio Switcher (طولي / عرضي) */}
        <div className="flex items-center gap-1 bg-secondary p-1 rounded-2xl border border-border">
          <button
            onClick={() => updateState({ aspectRatio: "9:16" })}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              state.aspectRatio !== "16:9"
                ? "bg-accent text-accent-foreground font-black shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">طولي (9:16)</span>
            <span className="sm:hidden">9:16</span>
          </button>
          <button
            onClick={() => updateState({ aspectRatio: "16:9" })}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              state.aspectRatio === "16:9"
                ? "bg-primary text-primary-foreground font-black shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">عرضي (16:9)</span>
            <span className="sm:hidden">16:9</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={toggleTheme}
            className="p-2.5 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-foreground transition-all active:scale-95"
            title={theme === "dark" ? "الوضع النهاري" : "الوضع الليلي"}
          >
            {theme === "dark" ? <Sun className="w-4 h-4 text-accent" /> : <Moon className="w-4 h-4 text-primary" />}
          </button>
          <button
            onClick={() => setIsRenderOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary hover:brightness-110 text-primary-foreground rounded-xl font-black text-xs active:scale-95 transition-all shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span>رندرة وتصدير الفيديو</span>
          </button>
        </div>
      </header>

      {/* ── Main Studio Work Area ── */}
      <main className="flex-1 flex flex-col overflow-hidden relative z-10">
        {/* Desktop View: 3-column Studio (Surah Selector + Preview + Controls) */}
        <div className="hidden lg:grid grid-cols-[310px_1fr_340px] xl:grid-cols-[340px_1fr_380px] h-full w-full overflow-hidden">
          {/* Right Column: Surahs & Verses */}
          <div className="border-l border-border bg-card/75 backdrop-blur-md overflow-y-auto no-scrollbar p-4">
            <SurahSelector />
          </div>

          {/* Middle Column: Interactive Video Preview (Spacious & Big) */}
          <div className="flex flex-col items-center justify-center p-4 bg-background/70 relative overflow-hidden h-full w-full">
            <div className="w-full h-full flex flex-col items-center justify-center transition-all duration-300 gpu-layer">
              <VideoPreview hideAspectToggle />
            </div>
          </div>

          {/* Left Column: Backgrounds, Reciters & Styling */}
          <div className="border-r border-border bg-card/75 backdrop-blur-md overflow-y-auto no-scrollbar p-4">
            <Controls onOpenSubscription={() => setIsSubscriptionOpen(true)} />
          </div>
        </div>

        {/* Mobile / Tablet View */}
        <div className="lg:hidden flex flex-col h-full w-full bg-background overflow-hidden">
          {/* Mobile Header Controls */}
          <div className="flex items-center justify-between px-4 py-3 shrink-0 border-b border-border bg-card/80 relative z-50">
            <button
              onClick={() => setIsMobileControlsOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-secondary border border-border rounded-xl active:scale-95 transition-all text-xs font-black text-foreground"
            >
              <Settings className="w-4 h-4 text-primary" />
              <span>إعدادات التصميم والقارئ</span>
            </button>

            <button
              onClick={() => setIsRenderOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl font-black text-xs active:scale-95 transition-all shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>تصدير ونشر</span>
            </button>
          </div>

          {/* Mobile Preview Area */}
          <div className="flex-1 flex items-center justify-center p-3 relative z-10 min-h-0 overflow-hidden">
            <div className="w-full h-full flex items-center justify-center gpu-layer">
              <VideoPreview hideAspectToggle />
            </div>
          </div>
        </div>
      </main>

      {/* Mobile Controls Drawer */}
      {isMobileControlsOpen && (
        <div className="fixed inset-0 z-[1100] lg:hidden">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setIsMobileControlsOpen(false)}
          />
          <div className="absolute inset-0 bg-background flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-border bg-card shrink-0">
              <button
                onClick={() => setIsMobileControlsOpen(false)}
                className="p-2 bg-secondary rounded-xl text-foreground"
              >
                <X className="w-5 h-5" />
              </button>
              <h2 className="text-base font-black font-arabic text-foreground">إعدادات الفيديو</h2>
              <div className="w-9" />
            </div>
            <div className="flex-1 overflow-y-auto no-scrollbar px-3.5 pb-6 pt-3">
              <SurahSelector />
              <div className="h-4" />
              <Controls onOpenSubscription={() => setIsSubscriptionOpen(true)} />
            </div>
          </div>
        </div>
      )}

      {/* ── Render & Publishing Modal (TikTok + YouTube Full Tabs) ── */}
      <RenderModal
        isOpen={isRenderOpen}
        onClose={() => setIsRenderOpen(false)}
        onOpenSubscription={() => setIsSubscriptionOpen(true)}
      />

      {/* Subscription Modal */}
      <SubscriptionModal
        isOpen={isSubscriptionOpen}
        onClose={() => setIsSubscriptionOpen(false)}
      />
    </div>
  );
}
