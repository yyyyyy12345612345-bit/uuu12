"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  BookOpen,
  Calendar,
  Trophy,
  Headphones,
  Timer,
  Video,
  Sun,
  Moon,
  User,
  Menu,
  Wind,
} from "lucide-react";
import { useInstantPathname, navigateInstantly } from "@/lib/navigation";
import { useTheme } from "@/components/ThemeProvider";
import { auth, db } from "@/lib/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import { YaqeenLogo } from "@/components/YaqeenLogo";

export function Navigation() {
  const pathname = useInstantPathname();
  const { theme, setTheme, bakhoorEnabled, toggleBakhoor } = useTheme();
  const currentPath = pathname === "/" ? "/" : `/${pathname.split("/").filter(Boolean)[0]}`;

  const [points, setPoints] = useState<number>(0);
  const [userName, setUserName] = useState<string>("");
  const [userPhoto, setUserPhoto] = useState<string>("");

  useEffect(() => {
    try {
      const cached = localStorage.getItem("cached_total_points");
      if (cached) setPoints(parseInt(cached, 10));
    } catch {}

    let unsubDoc: (() => void) | null = null;
    const unsubAuth = auth?.onAuthStateChanged((user: any) => {
      if (unsubDoc) {
        unsubDoc();
        unsubDoc = null;
      }
      if (user && db) {
        setUserName(user.displayName || "المستخدم");
        setUserPhoto(user.photoURL || "");
        const userRef = doc(db, "users", user.uid);
        unsubDoc = onSnapshot(
          userRef,
          (snap) => {
            if (snap.exists()) {
              const data = snap.data();
              const total = data.totalPoints || 0;
              setPoints(total);
              if (data.name) setUserName(data.name);
              if (data.photoURL) setUserPhoto(data.photoURL);
            }
          },
          (err) => console.error("Nav user snapshot error:", err)
        );
      }
    });

    const handlePointsUpdate = (e: any) => {
      const added = e.detail?.amount || 0;
      setPoints((prev) => prev + added);
    };
    window.addEventListener("pointsUpdated", handlePointsUpdate);

    return () => {
      if (unsubDoc) unsubDoc();
      if (unsubAuth) unsubAuth();
      window.removeEventListener("pointsUpdated", handlePointsUpdate);
    };
  }, []);

  const tabs = [
    { id: "mushaf", label: "المصحف", icon: BookOpen, path: "/mushaf-choice" },
    { id: "daily", label: "الأذكار والورد", icon: Calendar, path: "/daily" },
    { id: "rank", label: "المتصدرين", icon: Trophy, path: "/rank" },
    { id: "library", label: "المكتبة الصوتية", icon: Headphones, path: "/library" },
    { id: "prayers", label: "مواقيت الصلاة", icon: Timer, path: "/prayers" },
    { id: "video", label: "استوديو الفيديو", icon: Video, path: "/video" },
  ];

  const isMushafActive =
    currentPath === "/" ||
    currentPath === "/mushaf-full" ||
    currentPath === "/mushaf-choice" ||
    currentPath === "/mushaf" ||
    currentPath === "/mushaf-tafseer";

  return (
    <>
      {/* ══════════════════════════════════════════════════════════════════════
          🖥️ DESKTOP SANCTUARY TOP HEADER (64px Single-Line Spiritual Bar)
          ══════════════════════════════════════════════════════════════════════ */}
      <header className="hidden md:flex fixed top-0 left-0 right-0 z-[300] h-16 bg-card/90 dark:bg-background/90 backdrop-blur-xl border-b border-border/80 px-5 lg:px-8 items-center justify-between transition-colors duration-300">
        {/* Right: Brand Identity */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => navigateInstantly("/")}
            className="hover:opacity-90 active:scale-95 transition-all text-right group flex items-center"
            title="يقين القرآن - الصفحة الرئيسية"
          >
            <YaqeenLogo size="md" variant="full" />
          </button>
        </div>

        {/* Center: Clean Spiritual Navigation Pill */}
        <nav className="flex items-center bg-secondary/75 dark:bg-card/85 p-1 rounded-2xl border border-border/80 shadow-2xs">
          {tabs.map((tab) => {
            const isTabActive = (tab.id === "mushaf" && isMushafActive) || currentPath === tab.path;
            const Icon = tab.icon;

            return (
              <Link
                key={tab.id}
                href={tab.path}
                onClick={(e) => {
                  e.preventDefault();
                  navigateInstantly(tab.path);
                }}
                className={`relative px-3 lg:px-3.5 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-bold transition-all duration-200 select-none ${
                  isTabActive
                    ? "text-primary-foreground font-black"
                    : "text-foreground/75 hover:text-foreground hover:bg-foreground/[0.04]"
                }`}
              >
                {isTabActive && (
                  <motion.div
                    layoutId="desktop-active-nav-indicator"
                    className="absolute inset-0 bg-primary rounded-xl -z-10 shadow-sm"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
                <Icon className={`w-3.5 h-3.5 transition-transform duration-200 ${isTabActive ? "scale-110" : ""}`} />
                <span className="font-arabic tracking-tight whitespace-nowrap">{tab.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Left: Segmented Light/Dark Pill + Bakhoor Toggle + Profile + Menu */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Segmented Light / Dark Mode Switch (Matches Sanctuary Concept) */}
          <div
            className="flex items-center p-0.5 rounded-full bg-secondary/90 dark:bg-card border border-border/90 shadow-2xs"
            role="group"
            aria-label="تبديل المظهر"
          >
            <button
              type="button"
              onClick={() => setTheme("light")}
              className={`p-1.5 rounded-full transition-all duration-200 ${
                theme === "light"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="الوضع النهاري (صباح السكينة)"
              aria-label="الوضع النهاري"
            >
              <Sun className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTheme("dark")}
              className={`p-1.5 rounded-full transition-all duration-200 ${
                theme === "dark"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="الوضع الليلي (ليل الخشوع)"
              aria-label="الوضع الليلي"
            >
              <Moon className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Ambient Bakhoor Wisps Toggle */}
          <button
            type="button"
            onClick={toggleBakhoor}
            className={`p-2 rounded-xl border transition-all active:scale-95 ${
              bakhoorEnabled
                ? "bg-accent/12 border-accent/35 text-accent"
                : "bg-secondary/60 border-border text-muted-foreground hover:text-foreground"
            }`}
            title={bakhoorEnabled ? "إيقاف أجواء البخور الهادئة" : "تفعيل أجواء البخور الهادئة"}
            aria-label="أجواء البخور"
          >
            <Wind className="w-4 h-4" />
          </button>

          {/* User Profile Trigger */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("open_profile_settings"))}
            className="flex items-center gap-2 p-1.5 pr-2.5 rounded-xl bg-secondary/70 hover:bg-secondary border border-border/80 text-foreground transition-all active:scale-95 group"
            title={points > 0 ? `الملف الشخصي (${points} نقطة)` : "الملف الشخصي"}
          >
            <div className="w-6 h-6 rounded-lg bg-primary/15 flex items-center justify-center overflow-hidden border border-primary/30">
              {userPhoto ? (
                <img src={userPhoto} alt={userName} className="w-full h-full object-cover" />
              ) : (
                <User className="w-3.5 h-3.5 text-primary" />
              )}
            </div>
            <span className="text-xs font-bold font-arabic max-w-[84px] truncate hidden xl:inline-block">
              {userName || "حسابي"}
            </span>
          </button>

          {/* Global Menu Trigger */}
          <button
            type="button"
            onClick={() => {
              window.location.hash = "menu";
            }}
            className="p-2 rounded-xl bg-secondary/70 hover:bg-secondary border border-border/80 text-foreground transition-all active:scale-95"
            title="القائمة الشاملة"
            aria-label="القائمة الشاملة"
          >
            <Menu className="w-4 h-4 text-primary" />
          </button>
        </div>
      </header>

      {/* ══════════════════════════════════════════════════════════════════════
          📱 MOBILE SANCTUARY BOTTOM DOCK (z-450 so drawers/modals stay above!)
          ══════════════════════════════════════════════════════════════════════ */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-[450] w-full px-2.5 pb-2 pt-1 pointer-events-none font-arabic">
        <div className="max-w-md mx-auto w-full h-[64px] bg-card/95 dark:bg-card/95 backdrop-blur-xl border border-border/90 rounded-2xl flex items-center justify-around px-1 shadow-lg pointer-events-auto relative overflow-hidden gpu-layer">
          <div className="absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-r from-transparent via-accent/45 to-transparent pointer-events-none" />

          {tabs.map((tab) => {
            const isTabActive = (tab.id === "mushaf" && isMushafActive) || currentPath === tab.path;
            const Icon = tab.icon;

            return (
              <Link
                key={tab.id}
                href={tab.path}
                onClick={(e) => {
                  e.preventDefault();
                  navigateInstantly(tab.path);
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 transition-all duration-200 flex-1 py-1 group/nav min-w-0 ${
                  isTabActive ? "scale-105" : "opacity-70 hover:opacity-100"
                }`}
              >
                <div
                  className={`relative w-8 h-8 rounded-xl flex items-center justify-center transition-all duration-200 ${
                    isTabActive
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-foreground/80"
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 stroke-[2.2px] transition-transform duration-200 ${
                      isTabActive ? "scale-110" : "group-hover/nav:scale-110"
                    }`}
                  />
                </div>

                <span
                  className={`text-[8.5px] font-bold tracking-tight transition-all duration-200 leading-none whitespace-nowrap ${
                    isTabActive ? "text-primary font-black" : "text-muted-foreground"
                  }`}
                >
                  {tab.label}
                </span>

                {isTabActive && (
                  <div className="absolute -bottom-0.5 w-3 h-0.5 bg-accent rounded-full" />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
