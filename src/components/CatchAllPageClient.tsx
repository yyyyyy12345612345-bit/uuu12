"use client";

import React, { useState, useMemo, useEffect } from "react";
import { motion } from "framer-motion";
import nextDynamic from "next/dynamic";
import { useEditor } from "@/store/useEditor";
import { useRouter } from "next/navigation";
import { useInstantPathname, getViewFromPathname, navigateInstantly } from "@/lib/navigation";
import { Settings, X, Download, Menu, User, Sun, Moon } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { YaqeenLogo } from "@/components/YaqeenLogo";
import { BakhoorAtmosphere } from "@/components/BakhoorAtmosphere";
import { db, auth } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";

const ComponentLoader = () => (
  <div className="flex h-full w-full items-center justify-center p-8">
    <div className="w-8 h-8 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
  </div>
);

// Lazy-loaded components
const SurahSelector = nextDynamic(() => import("@/components/SurahSelector").then(mod => mod.SurahSelector), { loading: () => <ComponentLoader />, ssr: false });
const VideoPreview = nextDynamic(() => import("@/components/VideoPreview").then(mod => mod.VideoPreview), { loading: () => <ComponentLoader />, ssr: false });
const Controls = nextDynamic(() => import("@/components/Controls").then(mod => mod.Controls), { loading: () => <ComponentLoader />, ssr: false });
const RenderModal = nextDynamic(() => import("@/components/RenderModal").then(mod => mod.RenderModal), { ssr: false });
const Mushaf = nextDynamic(() => import("@/components/Mushaf").then(mod => mod.Mushaf), { ssr: false });
const PrayerTimes = nextDynamic(() => import("@/components/PrayerTimes").then(mod => mod.PrayerTimes), { ssr: false });
const AudioLibrary = nextDynamic(() => import("@/components/AudioLibrary").then(mod => mod.AudioLibrary), { ssr: false });
const DailyHub = nextDynamic(() => import("@/components/DailyHub").then(mod => mod.DailyHub), { ssr: false });
const Navigation = nextDynamic(() => import("@/components/Navigation").then(mod => mod.Navigation), { ssr: false });
const DigitalMushaf = nextDynamic(() => import("@/components/DigitalMushaf").then(mod => mod.DigitalMushaf), { ssr: false });
const FeedbackModal = nextDynamic(() => import("@/components/FeedbackModal").then(mod => mod.FeedbackModal), { ssr: false });
const PWAInstallButton = nextDynamic(() => import("@/components/PWAInstallButton").then(mod => mod.PWAInstallButton), { ssr: false });
const GlobalMenu = nextDynamic(() => import("@/components/GlobalMenu").then(mod => mod.GlobalMenu), { ssr: false });
const Leaderboard = nextDynamic(() => import("@/components/Leaderboard").then(mod => mod.Leaderboard), { ssr: false });
const ProfileModal = nextDynamic(() => import("@/components/ProfileModal").then(mod => mod.ProfileModal), { ssr: false });
const AuthGate = nextDynamic(() => import("@/components/AuthGate").then(mod => mod.AuthGate), { ssr: false });
const MushafChoice = nextDynamic(() => import("@/components/MushafChoice").then(mod => mod.MushafChoice), { ssr: false });
const SubscriptionModal = nextDynamic(() => import("@/components/SubscriptionModal").then(mod => mod.SubscriptionModal), { ssr: false });
const SocialFeed = nextDynamic(() => import("@/components/SocialFeed").then(mod => mod.SocialFeed), { ssr: false });
const PointsGuideModal = nextDynamic(() => import("@/components/PointsGuideModal").then(mod => mod.PointsGuideModal), { ssr: false });
const AppInstallModal = nextDynamic(() => import("@/components/AppInstallModal").then(mod => mod.AppInstallModal), { ssr: false });
const ChatBot = nextDynamic(() => import("@/components/ChatBot").then(mod => mod.ChatBot), { ssr: false });
const FeedbackButton = nextDynamic(() => import("@/components/FeedbackButton").then(mod => mod.FeedbackButton), { ssr: false });
const SettingsModal = nextDynamic(() => import("@/components/SettingsModal").then(mod => mod.SettingsModal), { ssr: false });
const AppSettingsModal = nextDynamic(() => import("@/components/AppSettingsModal").then(mod => mod.AppSettingsModal), { ssr: false });
const UserProfileModal = nextDynamic(() => import("@/components/UserProfileModal").then(mod => mod.UserProfileModal), { ssr: false });
const DirectChatModal = nextDynamic(() => import("@/components/DirectChatModal").then(mod => mod.DirectChatModal), { ssr: false });
const TimelineVideoEditor = nextDynamic(() => import("@/components/TimelineVideoEditor").then(mod => mod.TimelineVideoEditor), { loading: () => <ComponentLoader />, ssr: false });

// Error Boundary for CatchAll
class CatchAllErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error?: Error }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error) {
    console.error("[CatchAllErrorBoundary] Error caught:", error);
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("[CatchAllErrorBoundary] Component stack:", errorInfo.componentStack);
    console.error("[CatchAllErrorBoundary] Full error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-background flex items-center justify-center z-[9999] p-4">
          <div className="max-w-md w-full text-center">
            <div className="w-16 h-16 mx-auto bg-red-500/10 rounded-full flex items-center justify-center border border-red-500/20 mb-6">
              <span className="text-3xl">⚠️</span>
            </div>
            <h1 className="text-2xl font-black text-foreground mb-3">خطأ في التحميل</h1>
            <p className="text-muted-foreground font-bold text-sm mb-6">
              {this.state.error?.message || "حدث خطأ أثناء تحميل الصفحة"}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-3 bg-primary text-primary-foreground rounded-xl font-black text-sm hover:brightness-110 transition shadow-md"
            >
              إعادة التحميل
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export function CatchAllPageClient() {
  return (
    <React.Suspense fallback={<LoadingShell />}>
      <CatchAllErrorBoundary>
        <AuthGate>
          <CatchAllContent />
        </AuthGate>
      </CatchAllErrorBoundary>
    </React.Suspense>
  );
}

function CatchAllContent() {
  const { state } = useEditor();
  const { theme, toggleTheme } = useTheme();
  const pathname = useInstantPathname();
  const router = useRouter();
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isRenderOpen, setIsRenderOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isMobileControlsOpen, setIsMobileControlsOpen] = useState(false);
  const [isSubscriptionOpen, setIsSubscriptionOpen] = useState(false);
  const [isPointsGuideOpen, setIsPointsGuideOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAppSettingsOpen, setIsAppSettingsOpen] = useState(false);
  const [isAppInstallOpen, setIsAppInstallOpen] = useState(false);
  const [selectedProfileUserId, setSelectedProfileUserId] = useState<string | null>(null);
  const [chatPartnerId, setChatPartnerId] = useState<string | null>(null);

  // Listen for custom events to open user profile and direct chat modals
  useEffect(() => {
    const handleShowProfile = (e: any) => {
      const userId = e.detail?.userId;
      const myUid = auth?.currentUser?.uid;
      if (userId) {
        if (myUid && userId === myUid) {
          setIsProfileOpen(true);
        } else {
          setSelectedProfileUserId(userId);
        }
      }
    };
    const handleOpenChat = (e: any) => {
      const userId = e.detail?.userId;
      if (userId) setChatPartnerId(userId);
    };
    const handleOpenSubscription = () => {
      setIsSubscriptionOpen(true);
    };
    const handleOpenProfileSettings = () => {
      setIsProfileOpen(true);
    };
    const handleOpenInstallModal = () => {
      window.open('/download/', '_blank');
    };
    window.addEventListener('show_user_profile', handleShowProfile);
    window.addEventListener('open_direct_chat', handleOpenChat);
    window.addEventListener('open_subscription_modal', handleOpenSubscription);
    window.addEventListener('open_profile_settings', handleOpenProfileSettings);
    window.addEventListener('open-app-install', handleOpenInstallModal);
    return () => {
      window.removeEventListener('show_user_profile', handleShowProfile);
      window.removeEventListener('open_direct_chat', handleOpenChat);
      window.removeEventListener('open_subscription_modal', handleOpenSubscription);
      window.removeEventListener('open_profile_settings', handleOpenProfileSettings);
      window.removeEventListener('open-app-install', handleOpenInstallModal);
    };
  }, []);

  // Derived active view from pathname - the safest way in Next.js 15/16 Client Components
  const activeView = useMemo(() => {
    return getViewFromPathname(pathname);
  }, [pathname]);

  useEffect(() => {
    const segment = pathname?.split('/').filter(Boolean)[0];
    if (segment === "profile") {
      setIsProfileOpen(true);
    }
  }, [pathname]);

  const [visited, setVisited] = useState<Record<string, boolean>>({ 'mushaf-choice': true });

  useEffect(() => {
    if (activeView && !visited[activeView]) {
      setVisited(prev => ({ ...prev, [activeView]: true }));
    }
  }, [activeView, visited]);

  // Handle URL Hash for Menu State
  useEffect(() => {
    const handleHash = () => {
      if (window.location.hash === '#menu') {
        setIsMenuOpen(true);
      } else {
        setIsMenuOpen(false);
      }
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  // Prevent any rendering until hydration is complete to stop Next.js 16 mismatch
  const [isClient, setIsClient] = useState(false);
  const [videoError, setVideoError] = useState(false);
  useEffect(() => {
    setIsClient(true);
  }, []);

  if (!isClient || !state.isHydrated) return <LoadingShell />;

  return (
    <div className="fixed inset-0 text-foreground flex flex-col w-full h-[100dvh] font-arabic overflow-hidden bg-background transition-colors duration-300">
      {/* 🕊️ Spiritual Bakhoor & Oud Sanctuary Atmosphere */}
      <BakhoorAtmosphere subtle={activeView === "video" || activeView === "mushaf-full" || activeView === "mushaf-tafseer"} />

      {/* ── Global Theme Background Images for specific views ── */}
      {(activeView === 'daily' || activeView === 'feed' || activeView === 'rank') && (
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden opacity-25 dark:opacity-35">
          {/* Light Mode Background Image */}
          <div 
            className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-opacity duration-500 opacity-100 dark:opacity-0"
            style={{ backgroundImage: "url('https://res.cloudinary.com/dwxrjggkj/image/upload/v1782144601/light.jpg_x6zmwk.png')" }}
          />
          {/* Dark Mode Background Image */}
          <div 
            className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-opacity duration-500 opacity-0 dark:opacity-100"
            style={{ backgroundImage: "url('https://res.cloudinary.com/dwxrjggkj/image/upload/v1782144599/dark.jpg_jeabil.png')" }}
          />
          <div className="absolute inset-0 bg-background/60 dark:bg-background/65 transition-colors duration-300" />
        </div>
      )}

      {activeView === 'library' && (
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden opacity-25 dark:opacity-35">
          {/* Light Mode Background Image */}
          <div 
            className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-opacity duration-500 opacity-100 dark:opacity-0"
            style={{ backgroundImage: "url('https://res.cloudinary.com/dwxrjggkj/image/upload/v1782144747/3_b46mzp.png')" }}
          />
          {/* Dark Mode Background Image */}
          <div 
            className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-opacity duration-500 opacity-0 dark:opacity-100"
            style={{ backgroundImage: "url('https://res.cloudinary.com/dwxrjggkj/image/upload/v1782144746/4_usgepb.png')" }}
          />
          <div className="absolute inset-0 bg-background/60 dark:bg-background/65 transition-colors duration-300" />
        </div>
      )}

      {/* Mobile Top Bar (Only on smartphones, since desktop has top Navigation) */}
      {activeView !== 'mushaf' && activeView !== 'mushaf-full' && activeView !== 'mushaf-tafseer' && activeView !== 'feed' && (
        <header className={`md:hidden h-14 shrink-0 bg-card/80 dark:bg-background/80 backdrop-blur-md border-b border-border/60 px-3 flex items-center justify-between z-[200] ${activeView === 'video' ? 'hidden' : ''}`}>
          <button 
            onClick={() => navigateInstantly('/')} 
            className="flex items-center hover:opacity-85 active:scale-95 transition-all text-right"
            title="يقين القرآن - الرئيسية"
          >
            <YaqeenLogo size="sm" variant="compact" />
          </button>
          
          <div className="flex items-center gap-1.5">
            {/* White Mode / Dark Mode Toggle Button */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-foreground/5 hover:bg-foreground/10 border border-border text-foreground transition-all active:scale-95"
              title={theme === "dark" ? "تفعيل الوضع النهاري (الوايت مود)" : "تفعيل الوضع الليلي (الدارك مود)"}
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-foreground" />
              )}
            </button>

            <PWAInstallButton />
            
            {/* User Profile Button */}
            <button
              onClick={() => setIsProfileOpen(true)}
              className="flex items-center gap-1 bg-foreground/5 hover:bg-foreground/10 border border-border p-1.5 px-2 rounded-xl transition-all text-foreground/70 hover:text-foreground active:scale-95"
              title="الملف الشخصي"
            >
              <User className="w-4 h-4 text-foreground" />
              <span className="font-bold text-[11px] font-arabic">حسابي</span>
            </button>
            <button 
              onClick={() => {
                window.location.hash = 'menu';
                setIsMenuOpen(true);
              }}
              className="flex items-center gap-1.5 bg-foreground/5 hover:bg-foreground/10 border border-border px-2.5 py-1.5 rounded-xl transition-all text-foreground/70 hover:text-foreground active:scale-95"
            >
              <Menu className="w-4 h-4 text-foreground" />
              <span className="font-bold text-[11px] font-arabic">القائمة</span>
            </button>
          </div>
        </header>
      )}

      {/* Main Content Area: Adjusted for Desktop Top Nav & Mobile Bottom Dock */}
      <main className="flex-1 relative overflow-hidden bg-transparent md:pt-16 pb-20 md:pb-4">

        {activeView === 'mushaf' && (
          <div key="mushaf" className="h-full w-full overflow-y-auto no-scrollbar bg-transparent view-transition gpu-layer">
            <Mushaf />
          </div>
        )}
        {activeView === 'mushaf-full' && (
          <div key="mushaf-full" className="h-full w-full bg-transparent view-transition gpu-layer">
            <DigitalMushaf />
          </div>
        )}
        {activeView === 'mushaf-tafseer' && (
          <div key="mushaf-tafseer" className="h-full w-full bg-transparent view-transition gpu-layer">
            <DigitalMushaf isTafseerMode={true} />
          </div>
        )}
        {(activeView === 'mushaf-choice' || activeView === '') && (
          <div key="mushaf-choice" className="h-full w-full relative overflow-y-auto no-scrollbar bg-transparent view-transition gpu-layer">
            <MushafChoice />
          </div>
        )}
        {activeView === 'daily' && (
          <div key="daily" className="h-full w-full overflow-y-auto no-scrollbar bg-transparent view-transition gpu-layer">
            <DailyHub />
          </div>
        )}
        {activeView === 'library' && (
          <div key="library" className="h-full w-full bg-transparent view-transition gpu-layer">
            <AudioLibrary />
          </div>
        )}
        {activeView === 'prayers' && (
          <div key="prayers" className="h-full w-full bg-transparent view-transition gpu-layer">
            <PrayerTimes />
          </div>
        )}
        {activeView === 'rank' && (
          <div key="rank" className="h-full w-full bg-transparent view-transition gpu-layer">
            <Leaderboard onEditProfile={() => setIsProfileOpen(true)} />
          </div>
        )}
        {activeView === 'feed' && (
          <div key="feed" className="h-full w-full bg-transparent view-transition gpu-layer">
            <SocialFeed />
          </div>
        )}
        {activeView === 'chat' && (
          <div key="chat" className="h-full w-full bg-transparent view-transition gpu-layer">
            <ChatBot />
          </div>
        )}
        {activeView === 'video' && (
          <div key="video" className="h-full w-full block view-transition gpu-layer">
             {/* Desktop View: Full Featured Timeline Editor */}
             <div className="hidden lg:block w-full h-full">
                <TimelineVideoEditor 
                  onOpenSubscription={() => setIsSubscriptionOpen(true)}
                  onOpenRender={() => setIsRenderOpen(true)}
                />
             </div>

             {/* Mobile View: Spiritual Sanctuary Layout (Supports BOTH Light & Dark Modes) */}
             <div className="lg:hidden flex flex-col h-full w-full bg-background overflow-hidden">
                {/* Mobile Studio Toolbar */}
                <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2.5 shrink-0 border-b border-border/70 bg-card/85 backdrop-blur-md relative z-50">
                   <button 
                      onClick={() => setIsMobileControlsOpen(true)}
                      className="flex items-center gap-2 px-4 py-2.5 bg-secondary hover:bg-secondary/80 border border-border rounded-xl active:scale-95 transition-all group"
                   >
                      <Settings className="w-4 h-4 text-primary group-hover:rotate-90 transition-transform duration-500" />
                      <span className="text-xs font-black font-arabic text-foreground">إعدادات التصميم</span>
                   </button>
                   
                   <div className="flex items-center gap-2">
                     <button
                       onClick={toggleTheme}
                       className="p-2.5 rounded-xl bg-secondary border border-border text-foreground active:scale-95 transition-all"
                       title={theme === "dark" ? "الوضع النهاري" : "الوضع الليلي"}
                     >
                       {theme === "dark" ? <Sun className="w-4 h-4 text-accent" /> : <Moon className="w-4 h-4 text-primary" />}
                     </button>
                     <button 
                        onClick={() => setIsRenderOpen(true)}
                        className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground rounded-xl font-black text-xs active:scale-95 transition-all shadow-sm"
                     >
                        <Download className="w-4 h-4" />
                        <span className="font-arabic">تصدير الفيديو</span>
                     </button>
                   </div>
                </div>
                
                {/* Main Preview Area — Clean Responsive Fit */}
                <div className="flex-1 flex items-center justify-center p-3 relative z-10 min-h-0 overflow-hidden">
                   <div className="w-full h-full flex items-center justify-center gpu-layer">
                     <VideoPreview />
                   </div>
                </div>
             </div>
          </div>
        )}
      </main>

      <Navigation />

      {isMobileControlsOpen && (
        <div className="fixed inset-0 z-[1100] lg:hidden">
            <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setIsMobileControlsOpen(false)} />
            <div className="absolute inset-0 bg-background flex flex-col overflow-hidden">
                {/* Full-page header */}
                <div className="flex items-center justify-between px-4 py-3.5 border-b border-border bg-card shrink-0">
                    <button onClick={() => setIsMobileControlsOpen(false)} className="p-2 bg-secondary hover:bg-secondary/80 rounded-xl text-foreground"><X className="w-5 h-5" /></button>
                    <h2 className="text-base font-black font-arabic text-foreground">إعدادات الفيديو</h2>
                    <button
                      onClick={() => { setIsMobileControlsOpen(false); setIsRenderOpen(true); }}
                      className="px-3 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-black font-arabic"
                    >
                      تصدير
                    </button>
                </div>
                {/* Scrollable content — full height */}
                <div className="flex-1 overflow-y-auto no-scrollbar px-3.5 pb-8 pt-3">
                    <SurahSelector />
                    <div className="h-4" />
                    <Controls onOpenSubscription={() => setIsSubscriptionOpen(true)} />
                </div>
            </div>
        </div>
      )}

      <FeedbackModal isOpen={isFeedbackOpen} onClose={() => setIsFeedbackOpen(false)} />
      <RenderModal 
        isOpen={isRenderOpen} 
        onClose={() => setIsRenderOpen(false)} 
        onOpenSubscription={() => setIsSubscriptionOpen(true)}
      />
      <SubscriptionModal isOpen={isSubscriptionOpen} onClose={() => setIsSubscriptionOpen(false)} />
      <GlobalMenu 
        isOpen={isMenuOpen} 
        onClose={() => {
          window.history.pushState(null, '', window.location.pathname + window.location.search);
          setIsMenuOpen(false);
        }} 
        onOpenFeedback={() => {
          setIsMenuOpen(false);
          setIsFeedbackOpen(true);
        }}
        onOpenProfile={() => {
          setIsMenuOpen(false);
          setIsProfileOpen(true);
        }}
        onOpenPointsGuide={() => {
          setIsMenuOpen(false);
          setIsPointsGuideOpen(true);
        }}
        onOpenSettings={() => {
          setIsMenuOpen(false);
          setIsSettingsOpen(true);
        }}
        onOpenAppSettings={() => {
          setIsMenuOpen(false);
          setIsSettingsOpen(true);
        }}
        onOpenAppInstall={() => {
          setIsMenuOpen(false);
          window.open('/download/', '_blank');
        }}
      />
      <ProfileModal 
        isOpen={isProfileOpen} 
        onClose={() => {
          setIsProfileOpen(false);
          const segment = pathname?.split('/').filter(Boolean)[0];
          if (segment === "profile") {
            navigateInstantly("/");
          }
        }} 
      />
      <PointsGuideModal isOpen={isPointsGuideOpen} onClose={() => setIsPointsGuideOpen(false)} />
      <AppInstallModal isOpen={isAppInstallOpen} onClose={() => setIsAppInstallOpen(false)} />
      <SettingsModal 
        isOpen={isSettingsOpen} 
        onClose={() => setIsSettingsOpen(false)} 
        onOpenProfile={() => {
          setIsSettingsOpen(false);
          setIsProfileOpen(true);
        }}
        onOpenFeedback={() => {
          setIsSettingsOpen(false);
          setIsFeedbackOpen(true);
        }}
      />
      
      {/* User Profile Modal (triggered from Leaderboard / SocialFeed clicks) */}
      {selectedProfileUserId && (
        <UserProfileModal userId={selectedProfileUserId} onClose={() => setSelectedProfileUserId(null)} />
      )}

      {/* Direct Chat Modal (triggered from UserProfileModal "Chat" button) */}
      {chatPartnerId && (
        <DirectChatModal partnerId={chatPartnerId} onClose={() => setChatPartnerId(null)} />
      )}
      
      {/* Global AI ChatBot & Feedback (Hidden on Video Studio to prevent overlapping studio panels) */}
      {activeView !== 'chat' && activeView !== 'video' && <ChatBot />}
      {activeView !== 'video' && <FeedbackButton />}
    </div>
  );
}

function LoadingShell() {
    return (
        <div className="fixed inset-0 bg-background flex items-center justify-center">
            <div className="flex flex-col items-center gap-4">
                <div className="w-12 h-12 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
                <span className="text-[10px] text-foreground/20 font-bold uppercase tracking-[0.4em]">جارٍ التهيئة...</span>
            </div>
        </div>
    );
}
