"use client";

import React from "react";
import {
  X,
  MessageCircle,
  Moon,
  Sun,
  BookOpen,
  Calendar,
  Headphones,
  Timer,
  Video,
  Heart,
  Trophy,
  ShieldCheck,
  ChevronLeft,
  Settings,
  Map as MapIcon,
  Download,
  Flame,
  User,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import { useInstantPathname, navigateInstantly } from "@/lib/navigation";
import { YaqeenLogo } from "@/components/YaqeenLogo";

interface GlobalMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFeedback: () => void;
  onOpenProfile: () => void;
  onOpenPointsGuide: () => void;
  onOpenSettings?: () => void;
  onOpenAppSettings?: () => void;
  onOpenAppInstall?: () => void;
}

const VERIFIED_ADMIN_EMAILS = new Set([
  "youssefosama@gmail.com",
  "youssef@yaqeen.app",
]);

export function GlobalMenu({
  isOpen,
  onClose,
  onOpenFeedback,
  onOpenProfile,
  onOpenPointsGuide,
  onOpenSettings,
  onOpenAppSettings,
  onOpenAppInstall,
}: GlobalMenuProps) {
  const pathname = useInstantPathname();
  const { theme, setTheme, bakhoorEnabled, toggleBakhoor } = useTheme();
  const [userData, setUserData] = React.useState<any>(null);

  React.useEffect(() => {
    if (isOpen && auth?.currentUser && db) {
      getDoc(doc(db, "users", auth.currentUser.uid))
        .then((s) => {
          if (s.exists()) setUserData(s.data());
        })
        .catch(() => {});
    }
  }, [isOpen]);

  const currentEmail = auth?.currentUser?.email?.toLowerCase() || "";
  const isAdmin = React.useMemo(() => {
    return VERIFIED_ADMIN_EMAILS.has(currentEmail);
  }, [currentEmail]);

  if (!isOpen) return null;

  const navigate = (path: string) => {
    navigateInstantly(path);
    onClose();
  };

  const menuGroups = [
    {
      title: "الأقسام الرئيسية",
      items: [
        { id: "mushaf", label: "المصحف الشريف", icon: BookOpen, path: "/" },
        { id: "daily", label: "يومياتي (الأذكار والورد)", icon: Calendar, path: "/daily" },
        { id: "library", label: "المكتبة الصوتية الشاملة", icon: Headphones, path: "/library" },
        { id: "prayers", label: "مواقيت الصلاة والأذان", icon: Timer, path: "/prayers" },
      ],
    },
    {
      title: "الإبداع والمجتمع",
      items: [
        { id: "rank", label: "لوحة المتصدرين والأبطال", icon: Trophy, path: "/rank" },
        { id: "video", label: "استوديو الفيديو القرآني", icon: Video, path: "/video" },
        {
          id: "points-guide",
          label: "دليل النقاط والأوسمة",
          icon: MapIcon,
          onClick: () => {
            onClose();
            onOpenPointsGuide();
          },
        },
      ],
    },
    {
      title: "الإعدادات والتطبيق",
      items: [
        {
          id: "settings",
          label: "الإعدادات العامة والمظهر",
          icon: Settings,
          onClick: () => {
            onClose();
            if (onOpenSettings) onOpenSettings();
            else if (onOpenAppSettings) onOpenAppSettings();
          },
        },
        ...(onOpenAppInstall
          ? [
              {
                id: "install-app",
                label: "تثبيت التطبيق على جهازك",
                icon: Download,
                onClick: () => {
                  onClose();
                  onOpenAppInstall();
                },
              },
            ]
          : []),
        {
          id: "feedback",
          label: "تواصل معنا ومقترحاتك",
          icon: MessageCircle,
          onClick: () => {
            onClose();
            onOpenFeedback();
          },
        },
      ],
    },
  ];

  return (
    <div dir="rtl" className="fixed inset-0 z-[2000] flex justify-end font-arabic">
      {/* Serene Architectural Backdrop */}
      <div
        className="absolute inset-0 bg-black/55 backdrop-blur-sm animate-in fade-in duration-300"
        onClick={onClose}
      />

      {/* Sanctuary Drawer Shell */}
      <aside className="relative w-full max-w-[400px] h-full bg-background text-foreground shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-300 ease-out border-l border-border rounded-l-[2rem]">
        {/* Subtle Sanctuary Atmospheric Glow */}
        <div className="absolute inset-0 islamic-pattern opacity-[0.03] pointer-events-none" />
        <div className="absolute top-0 inset-x-0 h-56 sanctuary-canopy-glow pointer-events-none" />

        {/* Mihrab-Inspired Architectural Header */}
        <div className="relative z-10 px-6 pt-5 pb-4 shrink-0">
          {/* Mihrab Arch Hairline Accent */}
          <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-48 h-12 opacity-40">
            <svg viewBox="0 0 200 48" fill="none" className="w-full h-full text-accent">
              <path
                d="M12 46 C 36 16, 74 4, 100 2 C 126 4, 164 16, 188 46"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-card border border-accent/35 flex items-center justify-center p-1.5 shadow-sm shrink-0">
                <YaqeenLogo className="w-full h-full object-contain" />
              </div>
              <div className="text-right min-w-0">
                <h2 className="text-base font-black text-foreground leading-tight truncate">
                  يقين القرآن
                </h2>
                <p className="text-[10px] font-bold text-accent tracking-[0.14em] uppercase mt-0.5">
                  واحة السكينة والتدبر
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق القائمة"
              className="w-10 h-10 rounded-xl bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-accent/45 transition-all active:scale-95 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Segmented Theme Switch & Bakhoor Ambient Toggle */}
          <div className="grid grid-cols-12 gap-2.5 mb-5">
            <div
              role="group"
              aria-label="تبديل المظهر"
              className="col-span-7 grid grid-cols-2 p-1 rounded-2xl bg-secondary border border-border"
            >
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-black transition-all ${
                  theme === "light"
                    ? "bg-card text-primary shadow-sm border border-accent/35"
                    : "text-muted-foreground hover:text-foreground border border-transparent"
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>نهاري</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-black transition-all ${
                  theme === "dark"
                    ? "bg-card text-accent shadow-sm border border-accent/35"
                    : "text-muted-foreground hover:text-foreground border border-transparent"
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>ليلي</span>
              </button>
            </div>

            <button
              type="button"
              onClick={toggleBakhoor}
              aria-pressed={bakhoorEnabled}
              title="تفعيل أو إيقاف أجواء البخور والعود الهادئة"
              className={`col-span-5 flex items-center justify-center gap-1.5 py-2 px-3 rounded-2xl border text-xs font-black transition-all active:scale-95 ${
                bakhoorEnabled
                  ? "bg-accent/15 border-accent/45 text-accent shadow-sm"
                  : "bg-secondary border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <Flame className={`w-3.5 h-3.5 ${bakhoorEnabled ? "text-accent" : "opacity-60"}`} />
              <span className="truncate">أجواء العود</span>
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  bakhoorEnabled ? "bg-accent" : "bg-muted-foreground/40"
                }`}
              />
            </button>
          </div>

          {/* Profile & Points Summary */}
          {auth?.currentUser && userData ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProfile();
                }}
                className="sanctuary-card w-full flex items-center justify-between p-3.5 rounded-2xl group text-right cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl border border-accent/35 bg-secondary overflow-hidden shrink-0 group-hover:scale-105 transition-transform">
                    <img
                      src={userData.photoURL || "/logo/logo.png"}
                      alt="Profile"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-foreground group-hover:text-primary transition-colors truncate">
                      {userData.displayName || userData.username || "قارئ يقين"}
                    </h3>
                    <p className="text-[11px] text-muted-foreground font-bold">
                      عرض الملف الشخصي والإنجازات
                    </p>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:-translate-x-1 transition-all shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPointsGuide();
                }}
                className="w-full px-4 py-3 rounded-2xl bg-secondary/75 border border-border hover:border-accent/45 flex items-center justify-between group transition-all text-right cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent shrink-0">
                    <Trophy className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground">رصيد الحسنات والنقاط</p>
                    <p className="text-sm font-black text-foreground">
                      {Number((userData.totalPoints || 0).toFixed(1)).toLocaleString()} نقطة
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-black text-primary group-hover:text-accent transition-colors">
                  <span>الدليل</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile();
              }}
              className="sanctuary-panel w-full flex items-center justify-between p-3.5 rounded-2xl hover:border-accent/45 transition-all text-right group"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center text-primary">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-foreground">تسجيل الدخول أو إنشاء حساب</h3>
                  <p className="text-[11px] text-muted-foreground font-bold">
                    احفظ وردك ونقاطك وتدبراتك بأمان
                  </p>
                </div>
              </div>
              <ChevronLeft className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
            </button>
          )}
        </div>

        <div className="sanctuary-gold-hairline mx-6 shrink-0" />

        {/* Grouped Sanctuary Navigation */}
        <nav className="flex-1 overflow-y-auto no-scrollbar px-6 py-5 space-y-6 relative z-10">
          {menuGroups.map((group, idx) => (
            <div key={group.title} className="space-y-2.5">
              <div className="flex items-center gap-3">
                <h4 className="text-[11px] font-black text-accent tracking-wider shrink-0">
                  {group.title}
                </h4>
                <div className="sanctuary-gold-hairline flex-1" />
              </div>

              <div className="space-y-1.5">
                {group.items.map((item: any) => {
                  const isActive = item.path ? pathname === item.path : false;
                  const Icon = item.icon;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => {
                        if (item.onClick) item.onClick();
                        else if (item.path) navigate(item.path);
                      }}
                      className={`relative w-full group flex items-center justify-between px-3.5 py-3 rounded-2xl transition-all duration-200 border ${
                        isActive
                          ? "bg-primary text-primary-foreground border-primary shadow-md"
                          : "bg-card/70 border-border hover:bg-secondary hover:border-accent/40 text-foreground"
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                            isActive
                              ? "bg-primary-foreground/15 text-primary-foreground"
                              : "bg-secondary text-primary group-hover:bg-primary/10"
                          }`}
                        >
                          <Icon className="w-[18px] h-[18px]" />
                        </div>
                        <span
                          className={`text-sm font-black truncate text-right ${
                            isActive ? "text-primary-foreground" : "text-foreground"
                          }`}
                        >
                          {item.label}
                        </span>
                      </div>
                      <ChevronLeft
                        className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                          isActive
                            ? "text-primary-foreground -translate-x-0.5"
                            : "text-muted-foreground/50 group-hover:text-accent group-hover:-translate-x-0.5"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {idx < menuGroups.length - 1 && <div className="pt-1" />}
            </div>
          ))}

          {/* Strict Verified Admin Section */}
          {isAdmin && (
            <div className="pt-2 space-y-2.5">
              <div className="sanctuary-gold-hairline" />
              <button
                type="button"
                onClick={() => {
                  onClose();
                  window.location.assign("/admin/");
                }}
                className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl bg-destructive/10 border border-destructive/25 text-destructive hover:bg-destructive/15 transition-all group text-right"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-destructive/15 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-black">لوحة الإدارة الحصرية</span>
                </div>
                <ChevronLeft className="w-4 h-4 opacity-60 group-hover:-translate-x-1 group-hover:opacity-100 transition-all" />
              </button>
            </div>
          )}
        </nav>

        {/* Quiet Sanctuary Footer */}
        <div className="px-6 py-4 border-t border-border bg-card/85 relative z-10 text-center shrink-0">
          <div className="flex items-center justify-center gap-2 text-muted-foreground">
            <Heart className="w-3.5 h-3.5 text-primary fill-primary" />
            <span className="text-xs font-bold font-arabic">صُنع بسكينة وإتقان لكل مسلم</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
