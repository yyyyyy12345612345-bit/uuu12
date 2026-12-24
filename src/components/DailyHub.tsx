"use client";

import { ATHKAR } from "@/data/athkar";
import { AthkarLibrary } from "./AthkarLibrary";
import { QiblaCompass } from "./QiblaCompass";
import { DailyQuiz } from "./DailyQuiz";
import {
  addPoints,
  addSebhaPoints,
  startThikrTimer,
  endThikrTimer,
  claimQuestPoints,
  addIstighfarPoints,
  addSalawatPoints,
} from "@/lib/points";
import { collection, query, where, getDocs, limit, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { useRef, useState, useEffect, useCallback, useMemo } from "react";
import {
  CheckCircle2,
  RotateCcw,
  Target,
  Fingerprint,
  ChevronRight,
  ChevronLeft,
  Sun,
  Moon,
  Bed,
  BookOpen,
  Compass,
  MapPin,
  Clock,
  Award,
  Video,
  Crown,
  Heart,
  HandHeart,
  Brain,
} from "lucide-react";
import { db, auth, initFirebase } from "@/lib/firebase";
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";

export function DailyHub() {
  const [athkarProgress, setAthkarProgress] = useState<Record<string, number>>({});
  const athkarProgressRef = useRef<Record<string, number>>({});
  athkarProgressRef.current = athkarProgress;
  const [globalQuests, setGlobalQuests] = useState<any[]>([]);
  const [completedQuestIds, setCompletedQuestIds] = useState<Set<string>>(new Set());
  const [userData, setUserData] = useState<any>(null);

  // Daily Goal state
  const [dailyGoal] = useState<number>(10);
  const [pagesRead, setPagesRead] = useState<number>(0);

  // Sibha state
  const [sibhaCount, setSibhaCount] = useState<number>(0);

  // Istighfar state
  const [istighfarCount, setIstighfarCount] = useState<number>(0);
  const ISTIGHFAR_DAILY_LIMIT = 1000;

  // Salawat state
  const [salawatCount, setSalawatCount] = useState<number>(0);
  const SALAWAT_DAILY_LIMIT = 1000;

  // Floating text states
  const [sibhaFloatingTexts, setSibhaFloatingTexts] = useState<{ id: number; text: string; x: number; y: number }[]>([]);
  const [istighfarFloatingTexts, setIstighfarFloatingTexts] = useState<{ id: number; text: string; x: number; y: number }[]>([]);
  const [salawatFloatingTexts, setSalawatFloatingTexts] = useState<{ id: number; text: string; x: number; y: number }[]>([]);

  // Qibla state
  const [qibla, setQibla] = useState<{
    heading: number | null;
    angle: number | null;
    distance: number | null;
    error: string | null;
    loading: boolean;
  }>({ heading: null, angle: null, distance: null, error: null, loading: false });
  const [scrollState, setScrollState] = useState({ left: true, right: false });
  const [activeTab, setActiveTab] = useState<
    "dashboard" | "tasbeeh" | "istighfar" | "salawat" | "morning" | "evening" | "sleep" | "library" | "qibla" | "quiz"
  >("dashboard");
  const scrollRef = useRef<HTMLDivElement>(null);

  const checkScroll = useCallback(() => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      const absLeft = Math.abs(scrollLeft);
      const maxScroll = scrollWidth - clientWidth;
      setScrollState({
        left: absLeft < maxScroll - 15,
        right: absLeft > 15,
      });
    }
  }, []);

  useEffect(() => {
    checkScroll();
    const t = setTimeout(checkScroll, 400);
    window.addEventListener("resize", checkScroll);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", checkScroll);
    };
  }, [checkScroll]);

  const scrollByAmount = (direction: "left" | "right") => {
    if (scrollRef.current) {
      const amount = direction === "left" ? -260 : 260;
      scrollRef.current.scrollBy({ left: amount, behavior: "smooth" });
      setTimeout(checkScroll, 300);
    }
  };

  useEffect(() => {
    const savedProgress = localStorage.getItem("athkar_progress");
    const savedGoalDate = localStorage.getItem("daily_goal_date");
    const today = new Date().toDateString();

    if (savedProgress) {
      try {
        setAthkarProgress(JSON.parse(savedProgress));
      } catch {}
    }

    if (savedGoalDate === today) {
      const savedPages = localStorage.getItem("pages_read");
      if (savedPages) setPagesRead(parseInt(savedPages, 10) || 0);

      const savedSibha = localStorage.getItem("sibha_count");
      if (savedSibha) setSibhaCount(parseInt(savedSibha, 10) || 0);

      const savedIstighfar = localStorage.getItem("istighfar_count");
      if (savedIstighfar) setIstighfarCount(parseInt(savedIstighfar, 10) || 0);

      const savedSalawat = localStorage.getItem("salawat_count");
      if (savedSalawat) setSalawatCount(parseInt(savedSalawat, 10) || 0);
    } else {
      localStorage.setItem("daily_goal_date", today);
      localStorage.setItem("pages_read", "0");
      localStorage.setItem("sibha_count", "0");
      localStorage.setItem("istighfar_count", "0");
      localStorage.setItem("salawat_count", "0");

      setPagesRead(0);
      setSibhaCount(0);
      setIstighfarCount(0);
      setSalawatCount(0);
      setAthkarProgress({});
    }

    let cancelled = false;
    let unsubscribeAuth: (() => void) | undefined;
    let unsubscribeUser: (() => void) | undefined;

    (async () => {
      await initFirebase();
      if (cancelled) return;

      fetchGlobalQuests();

      if (auth) {
        unsubscribeAuth = onAuthStateChanged(auth, (user) => {
          if (cancelled) return;
          if (unsubscribeUser) {
            unsubscribeUser();
            unsubscribeUser = undefined;
          }

          if (user && db) {
            fetchCompletedQuests(user.uid);
            unsubscribeUser = onSnapshot(
              doc(db, "users", user.uid),
              (snap) => {
                if (!cancelled && snap.exists()) {
                  setUserData(snap.data());
                }
              },
              (err) => {
                console.warn("[DailyHub] user snapshot error:", err.message);
              }
            );
          } else {
            setUserData(null);
            setCompletedQuestIds(new Set());
          }
        });
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribeAuth) unsubscribeAuth();
      if (unsubscribeUser) unsubscribeUser();
    };
  }, []);

  useEffect(() => {
    if (activeTab === "morning" || activeTab === "evening" || activeTab === "sleep") {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const thikrId = entry.target.getAttribute("data-thikr-id");
              if (thikrId && athkarProgressRef.current) {
                endThikrTimer(1).then((res) => {
                  if (res?.success) console.log("Earned point for Daily Thikr");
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
    }
  }, [activeTab]);

  const handleClaimQuest = async (e: React.MouseEvent, quest: any) => {
    e.stopPropagation();
    const res = await claimQuestPoints(quest.id, quest.points);
    if (res.success) {
      alert(res.message);
      fetchCompletedQuests();
    }
  };

  const fetchCompletedQuests = async (uidOverride?: string) => {
    const uid = uidOverride || auth?.currentUser?.uid;
    if (!uid || !db) return;
    try {
      const q = query(collection(db, "users", uid, "completed_quests"));
      const snap = await getDocs(q);
      setCompletedQuestIds(new Set(snap.docs.map((d) => d.id)));
    } catch (e) {
      console.error(e);
    }
  };

  const fetchGlobalQuests = async () => {
    if (!db) return;
    try {
      const q = query(collection(db, "global_quests"), where("active", "==", true), limit(5));
      const snapshot = await getDocs(q);
      setGlobalQuests(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.error(e);
    }
  };

  const handleQuestClick = (quest: any) => {
    console.log("Quest clicked:", quest);
    if (!quest.target) {
      console.warn("Quest has no target:", quest);
      return;
    }

    const target = quest.target.toLowerCase();
    let url = "";

    switch (target) {
      case "mushaf":
        url = "/mushaf";
        break;
      case "mushaf-full":
      case "digital":
        url = "/mushaf-full";
        break;
      case "daily":
        setActiveTab("dashboard");
        return;
      case "video":
        url = "/video";
        break;
      case "surah":
        url = quest.surahId ? `/audio?surahId=${quest.surahId}` : "/audio";
        break;
      case "rank":
      case "leaderboard":
        url = "/rank";
        break;
      default:
        console.warn("Unknown target:", target);
        return;
    }

    if (url) {
      console.log("Navigating to URL:", url);
      window.location.href = url;
    }
  };

  const lastClickTime = useRef<number>(0);

  const handleThikrClick = (thikrId: number, maxCount: number, type: any) => {
    const now = Date.now();
    if (now - lastClickTime.current < 250) return;
    lastClickTime.current = now;
    const key = `${type}_${thikrId}`;
    const current = athkarProgress[key] || 0;
    if (current < maxCount) {
      const newProgress = { ...athkarProgress, [key]: current + 1 };
      setAthkarProgress(newProgress);
      localStorage.setItem("athkar_progress", JSON.stringify(newProgress));
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        try {
          navigator.vibrate(25);
        } catch {}
      }
    }
  };

  const spawnFloatingText = (
    text: string,
    setter: React.Dispatch<React.SetStateAction<{ id: number; text: string; x: number; y: number }[]>>,
    e?: React.MouseEvent
  ) => {
    let x = 50;
    let y = 50;
    if (e && e.currentTarget) {
      const rect = e.currentTarget.getBoundingClientRect();
      x = ((e.clientX - rect.left) / rect.width) * 100;
      y = ((e.clientY - rect.top) / rect.height) * 100;
    } else {
      x = 40 + Math.random() * 20;
      y = 40 + Math.random() * 20;
    }

    const id = Date.now() + Math.random();
    setter((prev) => {
      const next = [...prev, { id, text, x, y }];
      return next.length > 5 ? next.slice(next.length - 5) : next;
    });

    setTimeout(() => {
      setter((prev) => prev.filter((t) => t.id !== id));
    }, 800);
  };

  const handleSibhaClick = (e?: React.MouseEvent) => {
    const now = Date.now();
    if (now - lastClickTime.current < 200) return;
    lastClickTime.current = now;
    const newCount = sibhaCount + 1;
    setSibhaCount(newCount);
    localStorage.setItem("sibha_count", newCount.toString());

    const phase = sibhaCount % 99;
    const text =
      phase < 33 ? "سُبْحَانَ اللَّهِ" : phase < 66 ? "الْحَمْدُ لِلَّهِ" : "اللَّهُ أَكْبَرُ";
    spawnFloatingText(text, setSibhaFloatingTexts, e);

    if (newCount % 99 === 0 && newCount > 0) {
      addSebhaPoints(3);
    }
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(50);
    }
  };

  const handleIstighfarClick = (e?: React.MouseEvent) => {
    const now = Date.now();
    if (now - lastClickTime.current < 150) return;
    if (istighfarCount >= ISTIGHFAR_DAILY_LIMIT) {
      alert("لقد وصلت للحد اليومي (1000 استغفار)");
      return;
    }
    lastClickTime.current = now;
    const newCount = istighfarCount + 1;
    setIstighfarCount(newCount);
    localStorage.setItem("istighfar_count", newCount.toString());
    addIstighfarPoints(1);

    spawnFloatingText("أَسْتَغْفِرُ اللَّهَ", setIstighfarFloatingTexts, e);

    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(30);
    }
  };

  const handleSalawatClick = (e?: React.MouseEvent) => {
    const now = Date.now();
    if (now - lastClickTime.current < 150) return;
    if (salawatCount >= SALAWAT_DAILY_LIMIT) {
      alert("لقد وصلت للحد اليومي (1000 صلاة على النبي)");
      return;
    }
    lastClickTime.current = now;
    const newCount = salawatCount + 1;
    setSalawatCount(newCount);
    localStorage.setItem("salawat_count", newCount.toString());
    addSalawatPoints(1);

    spawnFloatingText("عَلَيْهِ أَفْضَلُ الصَّلَاةِ وَالسَّلَامِ", setSalawatFloatingTexts, e);

    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(30);
    }
  };

  const MAX_DAILY_PAGE_REWARDS = 20;

  const handlePageRead = async () => {
    const today = new Date().toDateString();
    const rewardDateKey = "pages_reward_date";
    const rewardCountKey = "pages_reward_count";

    if (localStorage.getItem(rewardDateKey) !== today) {
      localStorage.setItem(rewardDateKey, today);
      localStorage.setItem(rewardCountKey, "0");
    }

    const rewardedToday = parseInt(localStorage.getItem(rewardCountKey) || "0", 10);
    if (rewardedToday >= MAX_DAILY_PAGE_REWARDS) {
      const newCount = pagesRead + 1;
      setPagesRead(newCount);
      localStorage.setItem("pages_read", newCount.toString());
      alert(`تم تسجيل الصفحة في وردك اليومي! لقد وصلت للحد الأقصى لمكافآت الصفحات اليوم (${MAX_DAILY_PAGE_REWARDS} صفحة).`);
      return;
    }

    const res = await addPoints("quran", 2);
    if (res.success) {
      localStorage.setItem(rewardCountKey, (rewardedToday + 1).toString());
      const newCount = pagesRead + 1;
      setPagesRead(newCount);
      localStorage.setItem("pages_read", newCount.toString());
    } else if (res.message) {
      alert(res.message);
    }
  };

  const handleCompletePlanDay = async (plan: any) => {
    const user = auth?.currentUser;
    if (!user || !db || !plan) return;

    const dayToComplete = plan.currentDay;
    const isLastDay = dayToComplete >= plan.durationDays;

    const pointsRes = await addPoints("quran", 15);
    if (!pointsRes.success) {
      alert("عذراً، حدث خطأ أثناء إضافة النقاط.");
      return;
    }

    const updatedCompletedDays = [...(plan.completedDays || []), dayToComplete];
    let nextDay = dayToComplete;
    let showCongrats = false;

    if (isLastDay) {
      showCongrats = true;
    } else {
      nextDay = dayToComplete + 1;
    }

    const updatedPlan = {
      ...plan,
      completedDays: updatedCompletedDays,
      currentDay: nextDay,
      isFinished: isLastDay,
    };

    try {
      await updateDoc(doc(db, "users", user.uid), {
        activeQuranPlan: updatedPlan,
      });

      if (showCongrats) {
        alert(
          `مبارك! لقد أتممت خطتك القرآنية المخصصة كاملاً بنجاح!\nحصدت مكافآت التزامك الإيماني ونقاطاً إضافية في لوحة الشرف!`
        );
      } else {
        alert(`تم إنجاز ورد اليوم ${dayToComplete} بنجاح!\nربحت +15 نقطة جديدة في رصيدك.`);
      }
    } catch (err) {
      console.error("Error updating plan day completion:", err);
    }
  };

  const handleDeleteCustomPlan = async () => {
    const user = auth?.currentUser;
    if (!user || !db) return;
    if (!(await window.confirm("هل أنت متأكد من حذف هذه الخطة القرآنية والبدء من جديد مع الذكاء الاصطناعي؟"))) return;

    try {
      const { deleteField } = await import("firebase/firestore");
      await updateDoc(doc(db, "users", user.uid), {
        activeQuranPlan: deleteField(),
      });
      alert("تم حذف الخطة بنجاح. يمكنك الآن التحدث مع المساعد الذكي لبرمجة خطة جديدة.");
    } catch (err) {
      console.error("Error deleting custom plan:", err);
    }
  };

  const requestQibla = useCallback(async () => {
    setQibla((prev) => ({ ...prev, loading: true, error: null }));
    try {
      let lat = 0;
      let lng = 0;
      if (Capacitor.isNativePlatform()) {
        const perm = await Geolocation.checkPermissions();
        if (perm.location !== "granted") {
          const req = await Geolocation.requestPermissions();
          if (req.location !== "granted") {
            throw new Error("صلاحية الموقع غير مفعّلة");
          }
        }
        const position = await Geolocation.getCurrentPosition();
        lat = position.coords.latitude;
        lng = position.coords.longitude;
      } else {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject);
        });
        lat = position.coords.latitude;
        lng = position.coords.longitude;
      }

      const meccaLat = 21.422487;
      const meccaLng = 39.826206;
      const phi1 = (lat * Math.PI) / 180;
      const phi2 = (meccaLat * Math.PI) / 180;
      const dlng = ((meccaLng - lng) * Math.PI) / 180;
      const y = Math.sin(dlng) * Math.cos(phi2);
      const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dlng);
      let bearing = (Math.atan2(y, x) * 180) / Math.PI;
      bearing = (bearing + 360) % 360;

      const R = 6371;
      const dLat = ((meccaLat - lat) * Math.PI) / 180;
      const dLon = ((meccaLng - lng) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const distanceKm = Math.round(R * c);

      setQibla((prev) => ({ ...prev, angle: bearing, distance: distanceKm, loading: false }));
    } catch (err: any) {
      setQibla((prev) => ({ ...prev, loading: false, error: err.message || "فشل تحديد الموقع" }));
    }
  }, []);

  // Aggregate daily worship progress for serene hero progress ring & bar
  const dailySummary = useMemo(() => {
    const wirdPct = Math.min(100, Math.round((pagesRead / dailyGoal) * 100));
    const dhikrPct = Math.min(100, Math.round(((sibhaCount + istighfarCount + salawatCount) / 100) * 100));
    const overallPct = Math.round((wirdPct + dhikrPct) / 2);
    return { wirdPct, dhikrPct, overallPct };
  }, [pagesRead, dailyGoal, sibhaCount, istighfarCount, salawatCount]);

  const renderAthkarList = (type: "morning" | "evening" | "sleep") => {
    const list = ATHKAR[type] || [];
    const completedCount = list.filter((t) => (athkarProgress[`${type}_${t.id}`] || 0) >= t.count).length;
    const sectionPct = list.length > 0 ? Math.round((completedCount / list.length) * 100) : 0;
    const sectionLabel =
      type === "morning" ? "أذكار الصباح" : type === "evening" ? "أذكار المساء" : "أذكار النوم";

    return (
      <div className="space-y-5">
        {/* Section Progress Bar */}
        <div className="sanctuary-panel p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <div className="text-right">
              <p className="text-[11px] font-black text-accent tracking-widest">ورد الأذكار</p>
              <h3 className="text-xl font-black text-foreground">{sectionLabel}</h3>
            </div>
            <div className="flex items-center gap-2 bg-secondary/75 border border-border rounded-2xl px-3.5 py-2">
              <span className="text-sm font-black text-primary tabular-nums" dir="ltr">
                {completedCount} / {list.length}
              </span>
              <span className="text-[11px] font-bold text-muted-foreground">مكتمل</span>
            </div>
          </div>
          <div className="relative w-full h-2.5 bg-secondary rounded-full overflow-hidden">
            <div
              className="absolute inset-y-0 right-0 bg-gradient-to-l from-primary to-accent rounded-full transition-all duration-500"
              style={{ width: `${sectionPct}%` }}
            />
          </div>
        </div>

        {/* Dhikr Cards */}
        {list.map((thikr) => {
          const key = `${type}_${thikr.id}`;
          const current = athkarProgress[key] || 0;
          const isComplete = current >= thikr.count;
          const fillPct = Math.min(100, Math.round((current / thikr.count) * 100));

          return (
            <div
              key={thikr.id}
              data-thikr-id={`${type}_${thikr.id}`}
              onClick={() => handleThikrClick(thikr.id, thikr.count, type)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleThikrClick(thikr.id, thikr.count, type);
                }
              }}
              className={`sanctuary-card p-6 sm:p-7 rounded-3xl cursor-pointer relative overflow-hidden active:scale-[0.985] select-none ${
                isComplete ? "opacity-75 !border-primary/40 bg-primary/[0.04]" : ""
              }`}
            >
              {/* Soft golden/emerald progress wash at bottom */}
              <div
                className="absolute bottom-0 right-0 h-1.5 bg-gradient-to-l from-primary via-accent to-primary/80 transition-all duration-300"
                style={{ width: `${fillPct}%` }}
              />

              <p className="text-xl md:text-2xl font-arabic leading-[2] text-foreground text-center mb-6">
                {thikr.text}
              </p>

              <div className="sanctuary-gold-hairline mb-4" />

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-muted-foreground">
                  {isComplete ? "تم إتمام الذكر بحمد الله" : "اضغط على البطاقة للعدّ"}
                </span>
                <div
                  className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border font-black transition-all ${
                    isComplete
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-secondary/80 border-accent/35 text-foreground"
                  }`}
                  style={{ direction: "ltr" }}
                >
                  {isComplete && <CheckCircle2 className="w-4 h-4" />}
                  <span className="text-lg tabular-nums">{current}</span>
                  <span className={isComplete ? "opacity-70" : "text-muted-foreground"}>/</span>
                  <span className={`text-base tabular-nums ${isComplete ? "text-primary-foreground" : "text-primary"}`}>
                    {thikr.count}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // Medallion Ring Helper
  const renderCounterMedallion = ({
    title,
    subtitle,
    count,
    maxForRing,
    limitLabel,
    onTap,
    onReset,
    floatingTexts,
    icon: Icon,
    phasePills,
  }: {
    title: string;
    subtitle: string;
    count: number;
    maxForRing: number;
    limitLabel?: string;
    onTap: (e?: React.MouseEvent) => void;
    onReset: () => void;
    floatingTexts: { id: number; text: string; x: number; y: number }[];
    icon: React.ComponentType<{ className?: string }>;
    phasePills?: { label: string; active: boolean }[];
  }) => {
    const progress = Math.min(1, maxForRing > 0 ? (count % maxForRing === 0 && count > 0 ? 1 : (count % maxForRing) / maxForRing) : 0);
    const fullRatio = limitLabel ? Math.min(1, count / maxForRing) : progress;
    const radius = 124;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - fullRatio);

    return (
      <div className="sanctuary-panel p-6 sm:p-10 md:p-12 animate-in fade-in slide-in-from-bottom-4 duration-500 flex flex-col items-center text-center relative overflow-hidden select-none">
        <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />
        <div className="sanctuary-canopy-glow absolute -top-16 left-1/2 -translate-x-1/2 w-96 h-60 rounded-full pointer-events-none" />

        {/* Reset Button */}
        <button
          type="button"
          onClick={onReset}
          className="absolute top-6 left-6 w-11 h-11 rounded-full bg-secondary/80 hover:bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-primary transition-all z-20"
          title="تصفير العداد"
          aria-label="تصفير العداد"
        >
          <RotateCcw className="w-5 h-5" />
        </button>

        {/* Optional Tasbih Phase Pills */}
        {phasePills && (
          <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 mb-5">
            {phasePills.map((p) => (
              <span
                key={p.label}
                className={`px-3.5 py-1 rounded-full text-xs font-black border transition-all ${
                  p.active
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "sanctuary-pill text-muted-foreground"
                }`}
              >
                {p.label}
              </span>
            ))}
          </div>
        )}

        {/* Current Dhikr Phrase */}
        <div className="relative z-10 min-h-[4.5rem] mb-8 flex items-center justify-center px-4">
          <p className="text-3xl md:text-4xl font-black text-foreground leading-relaxed">{title}</p>
        </div>

        {/* Tactile Medallion Tap Button with SVG Progress Ring */}
        <button
          type="button"
          className="relative group cursor-pointer active:scale-95 transition-transform duration-200 select-none outline-none focus:outline-none z-10"
          onClick={(e) => onTap(e)}
        >
          <div className="relative w-68 h-68 sm:w-76 sm:h-76 flex items-center justify-center">
            {/* Outer Architectural Progress Ring */}
            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 280 280">
              <circle
                cx="140"
                cy="140"
                r={radius}
                fill="none"
                stroke="hsl(var(--border))"
                strokeWidth="5"
              />
              <circle
                cx="140"
                cy="140"
                r={radius}
                fill="none"
                stroke="hsl(var(--primary))"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-300"
              />
              <circle
                cx="140"
                cy="140"
                r={radius - 12}
                fill="none"
                stroke="hsl(var(--oud-gold) / 0.35)"
                strokeWidth="1.5"
                strokeDasharray="4 6"
              />
            </svg>

            {/* Inner Tactile Medallion */}
            <div className="w-52 h-52 sm:w-60 sm:h-60 rounded-full bg-card border-2 border-accent/40 group-hover:border-primary/60 shadow-xl flex flex-col items-center justify-center relative z-10 transition-colors">
              <span
                className="text-6xl sm:text-7xl font-black text-foreground tabular-nums leading-none"
                style={{ direction: "ltr" }}
              >
                {count}
              </span>
              {limitLabel && (
                <span className="text-xs font-black text-accent mt-2 tabular-nums" dir="ltr">
                  {limitLabel}
                </span>
              )}
              <Icon className="w-8 h-8 text-primary/65 mt-3 pointer-events-none" />
            </div>
          </div>

          {/* Floating Arabic Dhikr Texts */}
          <div className="absolute inset-0 pointer-events-none overflow-visible z-30">
            {floatingTexts.map((item) => (
              <span
                key={item.id}
                className="absolute text-xl md:text-2xl font-black font-arabic text-primary select-none animate-float-up-fade whitespace-nowrap"
                style={{
                  left: `${item.x}%`,
                  top: `${item.y}%`,
                }}
              >
                {item.text}
              </span>
            ))}
          </div>
        </button>

        <p className="relative z-10 mt-8 text-xs font-bold text-muted-foreground">{subtitle}</p>
      </div>
    );
  };

  const heroRingRadius = 26;
  const heroRingCirc = 2 * Math.PI * heroRingRadius;
  const heroRingOffset = heroRingCirc * (1 - dailySummary.overallPct / 100);

  return (
    <div className="w-full h-full flex flex-col p-4 md:p-8 pb-28 overflow-y-auto font-arabic no-scrollbar relative daily-hub-container bg-background text-foreground">
      {/* Subtle Sanctuary Backdrop */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="sanctuary-canopy-glow absolute -top-20 left-1/2 -translate-x-1/2 w-[560px] h-[340px] rounded-full opacity-85" />
        <div className="sanctuary-emerald-breath absolute bottom-0 left-0 w-[340px] h-[300px] rounded-full opacity-60" />
        <div className="absolute inset-0 mushaf-pattern opacity-[0.04]" />
      </div>

      {/* Serene Sanctuary Hero Header */}
      <div className="relative z-10 w-full max-w-4xl mx-auto mb-7 animate-in fade-in duration-500">
        <div className="sanctuary-panel p-5 sm:p-7 relative overflow-hidden">
          <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            {/* Greeting */}
            <div className="text-center md:text-right flex-1">
              <p className="text-xs font-black text-accent tracking-wider mb-1">
                السلام عليكم ورحمة الله وبركاته
              </p>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground">
                مرحباً، {userData?.displayName || "زائرنا الكريم"}
              </h2>
              <p className="text-xs sm:text-sm font-bold text-muted-foreground mt-1.5">
                رِحاب ذكرك اليومي، ورد القرآن، وتحديات الخير في مكان واحد
              </p>
            </div>

            {/* Daily Progress Ring + Points Medallion */}
            <div className="flex items-center gap-3 sm:gap-4 shrink-0">
              {/* Daily Progress Ring Card */}
              <div className="flex items-center gap-3 bg-secondary/70 border border-border px-4 py-3 rounded-2xl">
                <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 64 64">
                    <circle
                      cx="32"
                      cy="32"
                      r={heroRingRadius}
                      fill="none"
                      stroke="hsl(var(--border))"
                      strokeWidth="4.5"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r={heroRingRadius}
                      fill="none"
                      stroke="hsl(var(--primary))"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray={heroRingCirc}
                      strokeDashoffset={heroRingOffset}
                      className="transition-all duration-700"
                    />
                  </svg>
                  <span className="absolute text-xs font-black text-primary tabular-nums" dir="ltr">
                    {dailySummary.overallPct}%
                  </span>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-black text-muted-foreground">إنجاز اليوم</p>
                  <p className="text-xs font-black text-foreground mt-0.5">
                    {pagesRead} / {dailyGoal} صفحات
                  </p>
                </div>
              </div>

              {/* Points Medallion */}
              <div className="flex items-center gap-2.5 bg-accent/10 border border-accent/35 px-4 py-3.5 rounded-2xl">
                <div className="w-10 h-10 rounded-xl bg-accent/15 flex items-center justify-center text-accent shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div className="flex flex-col text-right">
                  <span className="text-xl font-black text-foreground leading-none tabular-nums">
                    {Number((userData?.totalPoints || 0).toFixed(1))}
                  </span>
                  <span className="text-[10px] font-black text-accent mt-1">نقطة</span>
                </div>
              </div>
            </div>
          </div>

          {/* Slim Daily Progress Bar */}
          <div className="mt-5 pt-4 border-t border-border/70">
            <div className="flex items-center justify-between text-[11px] font-bold text-muted-foreground mb-2">
              <span>مؤشر النشاط التعبدي اليومي</span>
              <span className="text-primary font-black tabular-nums" dir="ltr">
                {dailySummary.overallPct}%
              </span>
            </div>
            <div className="relative w-full h-2 bg-secondary rounded-full overflow-hidden">
              <div
                className="absolute inset-y-0 right-0 bg-gradient-to-l from-primary to-accent rounded-full transition-all duration-700"
                style={{ width: `${dailySummary.overallPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Category Tabs Navigation */}
      <div className="relative w-full max-w-4xl mx-auto mb-8 z-10 group">
        {scrollState.left && (
          <div className="absolute left-1.5 top-1/2 -translate-y-1/2 z-20 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollByAmount("left")}
              className="w-9 h-9 rounded-full bg-card/95 border border-border shadow-md backdrop-blur-md flex items-center justify-center text-foreground hover:border-primary/45 transition-all"
              title="اسحب أو اضغط لرؤية باقي الأقسام"
            >
              <ChevronLeft className="w-4 h-4 text-primary" />
            </button>
            <span className="inline-flex md:hidden items-center gap-1 text-[9px] font-black text-primary bg-card/95 px-2 py-0.5 rounded-full border border-primary/25 pointer-events-none whitespace-nowrap shadow-sm">
              اسحب ‹‹
            </span>
          </div>
        )}

        {scrollState.right && (
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 z-20">
            <button
              type="button"
              onClick={() => scrollByAmount("right")}
              className="w-9 h-9 rounded-full bg-card/95 border border-border shadow-md backdrop-blur-md flex items-center justify-center text-foreground hover:border-primary/45 transition-all"
              title="الرجوع للبداية"
            >
              <ChevronRight className="w-4 h-4 text-primary" />
            </button>
          </div>
        )}

        {scrollState.left && (
          <div className="absolute left-0 top-0 bottom-0 w-14 bg-gradient-to-r from-background via-background/70 to-transparent pointer-events-none z-10 rounded-l-3xl" />
        )}
        {scrollState.right && (
          <div className="absolute right-0 top-0 bottom-0 w-14 bg-gradient-to-l from-background via-background/70 to-transparent pointer-events-none z-10 rounded-r-3xl" />
        )}

        <div
          ref={scrollRef}
          onScroll={checkScroll}
          className="sanctuary-surface flex w-full rounded-3xl p-2 gap-1.5 overflow-x-auto horizontal-scroll no-scrollbar snap-x scroll-smooth"
        >
          {[
            { id: "dashboard", icon: Target, label: "الرئيسية" },
            { id: "quiz", icon: Brain, label: "التحدي اليومي" },
            { id: "tasbeeh", icon: Fingerprint, label: "التسبيح" },
            { id: "istighfar", icon: Heart, label: "الاستغفار" },
            { id: "salawat", icon: HandHeart, label: "الصلاة على النبي" },
            { id: "morning", icon: Sun, label: "الصباح" },
            { id: "evening", icon: Moon, label: "المساء" },
            { id: "sleep", icon: Bed, label: "النوم" },
            { id: "library", icon: BookOpen, label: "المكتبة" },
            { id: "qibla", icon: Compass, label: "القبلة" },
          ].map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={(e) => {
                  setActiveTab(t.id as any);
                  e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
                }}
                className={`flex-1 flex items-center justify-center gap-2.5 py-3 px-5 rounded-2xl transition-all whitespace-nowrap snap-center min-w-[118px] text-sm font-black ${
                  active
                    ? "bg-primary text-primary-foreground shadow-md"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary/75"
                }`}
              >
                <t.icon className="w-4 h-4 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="w-full max-w-4xl mx-auto z-10 space-y-6 flex-1">
        {activeTab === "dashboard" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* AI Custom Quran Plan Widget */}
            {userData?.activeQuranPlan && (
              <div className="md:col-span-2 sanctuary-card rounded-3xl p-6 sm:p-8 relative overflow-hidden group">
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6">
                  <div>
                    <span className="inline-flex items-center gap-2 px-3 py-1 bg-accent/12 text-accent border border-accent/30 rounded-full text-[11px] font-black mb-2">
                      <Crown className="w-3.5 h-3.5" /> خطة الورد المخصصة بالذكاء الاصطناعي
                    </span>
                    <h3 className="text-2xl font-black text-foreground">{userData.activeQuranPlan.planName}</h3>
                    <p className="text-muted-foreground text-sm mt-1 font-bold">
                      الهدف اليومي:{" "}
                      <span className="text-primary font-black">{userData.activeQuranPlan.dailyTarget}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDeleteCustomPlan}
                    className="px-4 py-2 bg-destructive/10 hover:bg-destructive/15 text-destructive font-black rounded-xl text-xs transition-all border border-destructive/25"
                  >
                    إلغاء الخطة
                  </button>
                </div>

                {/* Overall Progress */}
                <div className="bg-secondary/55 rounded-2xl p-5 border border-border mb-6">
                  <div className="flex justify-between items-center mb-2.5">
                    <span className="text-xs font-bold text-muted-foreground">تقدم الخطة الكلي</span>
                    <span className="text-xs font-black text-primary tabular-nums" style={{ direction: "ltr" }}>
                      {userData.activeQuranPlan.completedDays?.length || 0} / {userData.activeQuranPlan.durationDays} يوم
                    </span>
                  </div>
                  <div className="relative w-full h-2.5 bg-background rounded-full overflow-hidden border border-border/60">
                    <div
                      className="absolute inset-y-0 right-0 bg-gradient-to-l from-primary to-accent transition-all duration-700"
                      style={{
                        width: `${Math.round(
                          ((userData.activeQuranPlan.completedDays?.length || 0) /
                            userData.activeQuranPlan.durationDays) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Day-by-Day Checklist */}
                <div className="space-y-3">
                  <h4 className="text-xs font-black text-muted-foreground tracking-wider px-1">
                    جدول الأيام والمهام
                  </h4>
                  <div className="grid grid-cols-1 gap-2.5 max-h-[260px] overflow-y-auto pr-0.5 no-scrollbar">
                    {userData.activeQuranPlan.dayByDayBreakdown?.map((task: string, index: number) => {
                      const dayNum = index + 1;
                      const isDayCompleted = userData.activeQuranPlan.completedDays?.includes(dayNum);
                      const isCurrentActiveDay = userData.activeQuranPlan.currentDay === dayNum;

                      return (
                        <div
                          key={index}
                          className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-4 ${
                            isDayCompleted
                              ? "bg-primary/[0.06] border-primary/25 opacity-75"
                              : isCurrentActiveDay
                                ? "bg-secondary/80 border-primary shadow-sm"
                                : "bg-secondary/35 border-border/60 opacity-60"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`text-[11px] font-black px-2.5 py-1 rounded-xl shrink-0 ${
                                isDayCompleted
                                  ? "bg-primary/15 text-primary"
                                  : isCurrentActiveDay
                                    ? "bg-primary text-primary-foreground"
                                    : "bg-secondary text-muted-foreground"
                              }`}
                            >
                              يوم {dayNum}
                            </span>
                            <span
                              className={`text-xs md:text-sm font-bold truncate ${
                                isDayCompleted ? "text-muted-foreground line-through" : "text-foreground"
                              }`}
                            >
                              {task}
                            </span>
                          </div>

                          {isCurrentActiveDay && !isDayCompleted ? (
                            <button
                              type="button"
                              onClick={() => handleCompletePlanDay(userData.activeQuranPlan)}
                              className="sanctuary-btn-primary flex items-center gap-1.5 px-4 py-1.5 font-black rounded-xl text-xs shrink-0"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> إنجاز
                            </button>
                          ) : isDayCompleted ? (
                            <span className="text-primary font-black text-xs flex items-center gap-1 shrink-0">
                              <CheckCircle2 className="w-4 h-4" /> تم بنجاح
                            </span>
                          ) : (
                            <span className="text-muted-foreground/60 font-bold text-xs shrink-0">مغلق</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Quick Dhikr Counters Strip */}
            <div className="md:col-span-2 grid grid-cols-3 gap-3">
              {[
                { id: "tasbeeh" as const, label: "التسبيح", count: sibhaCount, icon: Fingerprint },
                { id: "istighfar" as const, label: "الاستغفار", count: istighfarCount, icon: Heart },
                { id: "salawat" as const, label: "الصلاة على النبي", count: salawatCount, icon: HandHeart },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className="sanctuary-panel p-4 flex flex-col sm:flex-row items-center justify-between gap-2 hover:border-accent/55 transition-all text-center sm:text-right"
                  >
                    <div className="flex flex-col sm:flex-row items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-black text-foreground">{item.label}</span>
                    </div>
                    <span className="text-lg font-black text-accent tabular-nums" dir="ltr">
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Quran Wird Card */}
            <div className="sanctuary-card rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-11 h-11 rounded-2xl bg-primary/12 border border-primary/25 flex items-center justify-center text-primary">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <span className="sanctuary-pill px-3 py-1 text-[11px] font-black text-accent">
                    الورد اليومي
                  </span>
                </div>
                <h3 className="text-xl font-black text-foreground mb-1">ورد القرآن اليومي</h3>
                <p className="text-muted-foreground text-xs font-bold mb-5">
                  أتممت <span className="text-foreground font-black">{pagesRead}</span> صفحات من أصل{" "}
                  <span className="text-primary font-black">{dailyGoal}</span>
                </p>
                <div className="relative w-full h-2.5 bg-secondary rounded-full overflow-hidden mb-4">
                  <div
                    className="absolute inset-y-0 right-0 bg-gradient-to-l from-primary to-accent rounded-full transition-all duration-700"
                    style={{ width: `${Math.min(100, (pagesRead / dailyGoal) * 100)}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-primary font-black text-xs tabular-nums">
                  {Math.min(100, Math.round((pagesRead / dailyGoal) * 100))}% من الهدف
                </span>
                <button
                  type="button"
                  onClick={handlePageRead}
                  className="sanctuary-btn-primary px-5 py-2.5 font-black rounded-xl text-xs transition-all"
                >
                  سجل صفحة +
                </button>
              </div>
            </div>

            {/* Daily Quiz Teaser Card */}
            <div
              onClick={() => setActiveTab("quiz")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setActiveTab("quiz");
              }}
              className="sanctuary-card rounded-3xl p-6 relative overflow-hidden cursor-pointer flex flex-col justify-between group"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-11 h-11 rounded-2xl bg-accent/12 border border-accent/30 flex items-center justify-center text-accent">
                    <Brain className="w-5 h-5" />
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-primary/10 text-primary border border-primary/25 rounded-full text-[11px] font-black">
                    سؤال اليوم
                  </span>
                </div>
                <h3 className="text-xl font-black text-foreground mb-1.5 group-hover:text-primary transition-colors">
                  تحدي معلومات اليوم
                </h3>
                <p className="text-muted-foreground text-xs font-bold mb-5 leading-relaxed">
                  اختبر معلوماتك الدينية بـ 20 سؤالاً متدرجاً واكسب حتى 100 نقطة إضافية يومياً.
                </p>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-accent font-black text-xs">تحدي معرفي متجدد</span>
                <span className="px-4 py-2 bg-primary/10 group-hover:bg-primary group-hover:text-primary-foreground text-primary font-black rounded-xl text-xs transition-all">
                  ابدأ الآن ←
                </span>
              </div>
            </div>

            {/* Qibla Quick Access Card */}
            <div
              onClick={() => setActiveTab("qibla")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setActiveTab("qibla");
              }}
              className="md:col-span-2 sanctuary-panel p-5 flex items-center justify-between gap-4 cursor-pointer hover:border-accent/55 transition-all group"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-accent/12 border border-accent/30 flex items-center justify-center text-accent shrink-0 group-hover:scale-105 transition-transform">
                  <Compass className="w-6 h-6" />
                </div>
                <div className="text-right">
                  <h3 className="text-lg font-black text-foreground group-hover:text-primary transition-colors">
                    اتجاه القبلة الشريفة
                  </h3>
                  <p className="text-muted-foreground text-xs font-bold mt-0.5 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-primary" />
                    <span>
                      مكة المكرمة {qibla.angle !== null ? `• ${Math.round(qibla.angle)}°` : "• افتح البوصلة الحية"}
                    </span>
                  </p>
                </div>
              </div>
              <span className="sanctuary-pill px-4 py-2 text-xs font-black text-primary group-hover:border-primary/40 transition-colors shrink-0">
                فتح البوصلة
              </span>
            </div>

            {/* Quests Section */}
            <div className="md:col-span-2 space-y-4 pt-2">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-primary/12 border border-primary/25 flex items-center justify-center text-primary">
                    <Target className="w-5 h-5" />
                  </div>
                  <h3 className="text-xl font-black text-foreground">تحديات اليوم</h3>
                </div>
                <span className="text-xs font-bold text-muted-foreground">أنجز المهام واجمع النقاط</span>
              </div>

              <div className="space-y-3.5">
                {globalQuests.length > 0 ? (
                  globalQuests.map((q) => {
                    const isCompleted = completedQuestIds.has(q.id);

                    const questConfig: any = {
                      mushaf: { icon: BookOpen, label: "قراءة" },
                      "mushaf-full": { icon: BookOpen, label: "المصحف" },
                      daily: { icon: Sun, label: "أذكار" },
                      video: { icon: Video, label: "فيديو" },
                      surah: { icon: Clock, label: "استماع" },
                      rank: { icon: Target, label: "ترتيب" },
                    };

                    const config = questConfig[q.target?.toLowerCase()] || questConfig["mushaf"];
                    const Icon = config.icon;

                    return (
                      <div
                        key={q.id}
                        onClick={() => handleQuestClick(q)}
                        className={`sanctuary-card flex items-center justify-between gap-4 p-5 rounded-3xl cursor-pointer group active:scale-[0.985] ${
                          isCompleted ? "opacity-65 !border-primary/25" : ""
                        }`}
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <div
                            className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border transition-transform group-hover:scale-105 ${
                              isCompleted
                                ? "bg-primary/10 border-primary/25 text-primary"
                                : "bg-secondary/80 border-border text-primary"
                            }`}
                          >
                            <Icon className="w-6 h-6" />
                          </div>
                          <div className="text-right min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-accent/12 text-accent border border-accent/25">
                                {config.label}
                              </span>
                              {isCompleted && (
                                <span className="text-[10px] font-black text-primary">تم الإنجاز</span>
                              )}
                            </div>
                            <h4 className="text-base sm:text-lg font-black text-foreground group-hover:text-primary transition-colors truncate">
                              {q.title}
                            </h4>
                            <p className="text-xs text-muted-foreground font-bold mt-0.5">
                              المكافأة: <span className="text-primary font-black">{q.points} نقطة</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {isCompleted ? (
                            <div className="w-11 h-11 bg-primary/12 border border-primary/25 rounded-full flex items-center justify-center">
                              <CheckCircle2 className="w-5 h-5 text-primary" />
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={(e) => handleClaimQuest(e, q)}
                                className="sanctuary-btn-primary px-4 sm:px-5 py-2.5 rounded-2xl text-xs font-black transition-all"
                              >
                                استلام الجائزة
                              </button>
                              <div className="hidden sm:flex w-9 h-9 rounded-full bg-secondary border border-border items-center justify-center text-muted-foreground group-hover:text-primary group-hover:border-primary/35 transition-all">
                                <ChevronRight className="w-4 h-4 rotate-180" />
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="sanctuary-panel p-12 border-dashed flex flex-col items-center justify-center gap-3 text-center">
                    <Clock className="w-10 h-10 text-muted-foreground/40" />
                    <p className="text-muted-foreground font-black text-sm">
                      جميع المهام مكتملة أو غير متوفرة حالياً
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "tasbeeh" &&
          renderCounterMedallion({
            title:
              sibhaCount % 99 < 33
                ? "سُبْحَانَ اللَّهِ"
                : sibhaCount % 99 < 66
                  ? "الْحَمْدُ لِلَّهِ"
                  : "اللَّهُ أَكْبَرُ",
            subtitle: "اضغط على المسبحة للتسبيح • الاهتزاز اللطيف مفعّل (+3 نقاط كل 99 تسبيحة)",
            count: sibhaCount,
            maxForRing: 33,
            onTap: handleSibhaClick,
            onReset: () => {
              setSibhaCount(0);
              localStorage.setItem("sibha_count", "0");
            },
            floatingTexts: sibhaFloatingTexts,
            icon: Fingerprint,
            phasePills: [
              { label: "سُبْحَانَ اللَّهِ", active: sibhaCount % 99 < 33 },
              { label: "الْحَمْدُ لِلَّهِ", active: sibhaCount % 99 >= 33 && sibhaCount % 99 < 66 },
              { label: "اللَّهُ أَكْبَرُ", active: sibhaCount % 99 >= 66 },
            ],
          })}

        {activeTab === "istighfar" &&
          renderCounterMedallion({
            title: "أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ",
            subtitle: "اضغط للاستغفار • الحد اليومي للمكافأة: 1000 استغفار",
            count: istighfarCount,
            maxForRing: ISTIGHFAR_DAILY_LIMIT,
            limitLabel: `/ ${ISTIGHFAR_DAILY_LIMIT}`,
            onTap: handleIstighfarClick,
            onReset: () => setIstighfarCount(0),
            floatingTexts: istighfarFloatingTexts,
            icon: Heart,
          })}

        {activeTab === "salawat" &&
          renderCounterMedallion({
            title: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ",
            subtitle: "اضغط للصلاة على النبي ﷺ • الحد اليومي للمكافأة: 1000",
            count: salawatCount,
            maxForRing: SALAWAT_DAILY_LIMIT,
            limitLabel: `/ ${SALAWAT_DAILY_LIMIT}`,
            onTap: handleSalawatClick,
            onReset: () => setSalawatCount(0),
            floatingTexts: salawatFloatingTexts,
            icon: HandHeart,
          })}

        {(activeTab === "morning" || activeTab === "evening" || activeTab === "sleep") && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            {renderAthkarList(activeTab)}
          </div>
        )}

        {activeTab === "quiz" && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <DailyQuiz />
          </div>
        )}

        {activeTab === "library" && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <AthkarLibrary />
          </div>
        )}

        {activeTab === "qibla" && (
          <div className="sanctuary-panel p-6 sm:p-10 animate-in fade-in slide-in-from-bottom-4 duration-500 flex flex-col items-center relative overflow-hidden">
            <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />
            <div className="relative z-10 w-full flex flex-col items-center">
              <div className="text-center mb-8">
                <p className="text-[11px] font-black text-accent tracking-[0.2em] mb-1">بوصلة القبلة</p>
                <h3 className="text-3xl md:text-4xl font-black text-foreground mb-2">اتجاه القبلة</h3>
                <p className="text-muted-foreground text-xs sm:text-sm font-bold max-w-sm mx-auto">
                  بوصلة ذكية دقيقة لتحديد اتجاه مكة المكرمة من موقعك الحالي
                </p>
              </div>

              <QiblaCompass
                qiblaAngle={qibla.angle}
                distance={qibla.distance}
                onRequestLocation={requestQibla}
                isLoading={qibla.loading}
                error={qibla.error}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
