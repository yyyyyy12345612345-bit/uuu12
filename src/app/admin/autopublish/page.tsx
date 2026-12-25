"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import { auth, initFirebase } from "@/lib/firebase";
import { onAuthStateChanged, signInWithEmailAndPassword, type User as FirebaseUser } from "firebase/auth";
import { useTheme } from "@/components/ThemeProvider";
import type {
  AutoPublishConfig,
  AutoPublishJob,
  BestTimeReport,
  TelegramBackgroundEntry,
  TimeSlotExperiment,
  VideoFormat,
} from "@/lib/autopublishEngine";
import type { SafeReciter } from "@/data/safeReciters";
import { buildSafeReciterAudioUrl } from "@/data/safeReciters";
import surahsData from "@/data/surahs.json";
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Copy,
  Download,
  Eye,
  Film,
  FlaskConical,
  Heart,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  Monitor,
  Moon,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Search,
  Send,
  Server,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sun,
  Trash2,
  TrendingUp,
  Trophy,
  Video,
  Volume2,
  AlertTriangle,
  ExternalLink,
  Activity,
  X,
  Zap,
} from "lucide-react";

const VIRAL_THUMB_PRESETS = [
  { id: "living-room", label: "صالة بيت العيلة", img: "/thumbnails/living-room.jpg" },
  { id: "balcony-sunset", label: "شيش البلكونة والغروب", img: "/thumbnails/balcony-sunset.jpg" },
  { id: "cassette-boombox", label: "راديو الكاسيت 3D", img: "/thumbnails/cassette-boombox.jpg" },
  { id: "knight-meadow", label: "مرج الأزهار", img: "/thumbnails/knight-meadow.jpg" },
  { id: "rainy-window", label: "شباك المطر والشاي", img: "/thumbnails/rainy-window.jpg" },
  { id: "mosque-dawn", label: "فناء المسجد فجراً", img: "/thumbnails/mosque-dawn.jpg" },
  { id: "dawn-radio", label: "الراديو والصباح", img: "/thumbnails/dawn-radio.jpg" },
  { id: "twilight-terrace", label: "السطح والهلال ليلاً", img: "/thumbnails/twilight-terrace.jpg" },
  { id: "makkah-golden-dawn", label: "الكعبة والمسجد الحرام", img: "/thumbnails/makkah-golden-dawn.jpg" },
  { id: "medina-green-dome", label: "المسجد النبوي والقبة", img: "/thumbnails/medina-green-dome.jpg" },
  { id: "old-cairo-window", label: "مشربية القاهرة 1970", img: "/thumbnails/old-cairo-window.jpg" },
  { id: "desert-night-stars", label: "ليالي الصحراء والنجوم", img: "/thumbnails/desert-night-stars.jpg" },
];

const VERIFIED_ADMIN_EMAILS = new Set([
  "youssefosama@gmail.com",
  "youssef@yaqeen.app",
]);

interface DashboardPayload {
  success: boolean;
  cairoNow: {
    dateStr: string;
    hour: number;
    minute: number;
    displayCairo: string;
    iso: string;
  };
  config: AutoPublishConfig;
  jobs: AutoPublishJob[];
  experiments: TimeSlotExperiment[];
  workerLogs: Array<{
    id: string;
    source: string;
    cairoDisplay: string;
    triggeredCount: number;
    polled?: { checked: number; published: number; failed: number };
    analyticsRan?: boolean;
    createdAt: string;
  }>;
  report: BestTimeReport;
  safeReciters: SafeReciter[];
  telegramBackgrounds?: {
    totalDocs: number;
    liveCount: number;
    expiredCount: number;
    liveVideos: TelegramBackgroundEntry[];
  };
  renderServerHealth?: {
    ok: boolean;
    queuePending?: number;
    queueSize?: number;
    uptimeSec?: number;
  };
  envStatus: {
    zernioConfigured: boolean;
    cronSecretConfigured: boolean;
    renderApiKeyConfigured: boolean;
  };
}

function formatHourAr(h: number): string {
  const hr = ((h % 24) + 24) % 24;
  if (hr === 0) return "12:00 ص (منتصف الليل)";
  if (hr < 12) return `${String(hr).padStart(2, "0")}:00 ص`;
  if (hr === 12) return "12:00 م (الظهر)";
  return `${String(hr - 12).padStart(2, "0")}:00 م`;
}

function formatHourShort(h: number): string {
  const hr = ((h % 24) + 24) % 24;
  if (hr === 0) return "12ص";
  if (hr < 12) return `${hr}ص`;
  if (hr === 12) return "12م";
  return `${hr - 12}م`;
}

function timeAgoAr(iso: string | null | undefined): string {
  if (!iso) return "لم يعمل بعد";
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return "الآن";
  if (diffMin < 60) return `منذ ${diffMin} دقيقة`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `منذ ${hrs} ساعة`;
  return `منذ ${Math.round(hrs / 24)} يوم`;
}

export default function AutoPublishAdminPage() {
  const { theme, toggleTheme } = useTheme();
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Inline admin login form
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  // Dashboard data
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "studio" | "overview" | "best_time" | "experiments" | "videos" | "reciters"
  >("studio");
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Full Production Studio Composer state (100% manual control + preview before publish)
  const [composerFormat, setComposerFormat] = useState<VideoFormat>("landscape");
  const [composerNoText, setComposerNoText] = useState<boolean>(true);
  const [composerSurahId, setComposerSurahId] = useState<number>(0); // 0 = auto smart pick
  const [composerStartAyah, setComposerStartAyah] = useState<string>("");
  const [composerEndAyah, setComposerEndAyah] = useState<string>("");
  const [composerReciterId, setComposerReciterId] = useState<string>(""); // "" = smart rotation
  const [composerThumbStyle, setComposerThumbStyle] = useState<string>("smart_sheikh");
  const [composerMultiBgCount, setComposerMultiBgCount] = useState<number>(6);
  const [composerSelectedBgs, setComposerSelectedBgs] = useState<string[]>([]);
  const [previewJob, setPreviewJob] = useState<AutoPublishJob | null>(null);

  // Editable config draft
  const [draftConfig, setDraftConfig] = useState<Partial<AutoPublishConfig>>({});
  const [workerPing, setWorkerPing] = useState<{
    ok: boolean;
    latencyMs?: number;
    cairoNow?: string;
    error?: string;
  } | null>(null);

  // Best Time Chart filter
  const [chartFormat, setChartFormat] = useState<"all" | "portrait" | "landscape">("all");

  // New Experiment form
  const [expName, setExpName] = useState("");
  const [expFormat, setExpFormat] = useState<VideoFormat>("portrait");
  const [expHours, setExpHours] = useState<number[]>([12, 16, 20, 22]);
  const [expTrials, setExpTrials] = useState<number>(2);

  // Video ledger filters
  const [videoSearch, setVideoSearch] = useState("");
  const [videoFormatFilter, setVideoFormatFilter] = useState<"all" | VideoFormat>("all");
  const [videoStatusFilter, setVideoStatusFilter] = useState<string>("all");

  // Reciters filter & preview
  const [reciterSearch, setReciterSearch] = useState("");
  const [reciterFilter, setReciterFilter] = useState<"all" | "ayah" | "surah" | "rare">("all");
  const [playingReciterId, setPlayingReciterId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Add custom safe reciter form
  const [newReciterName, setNewReciterName] = useState("");
  const [newReciterServer, setNewReciterServer] = useState("");
  const [newReciterEA, setNewReciterEA] = useState("");
  const [newReciterCountry, setNewReciterCountry] = useState("");

  const [copiedCmd, setCopiedCmd] = useState(false);

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  }, []);

  // Auth listener
  useEffect(() => {
    let active = true;
    let unsub: (() => void) | null = null;
    initFirebase().then(() => {
      if (!active || !auth) {
        if (active) setAuthLoading(false);
        return;
      }
      unsub = onAuthStateChanged(auth, async (u) => {
        if (!active) return;
        setUser(u);
        if (!u) {
          setIsAdmin(false);
          setAuthLoading(false);
          return;
        }
        try {
          const tokenRes = await u.getIdTokenResult();
          const emailLower = (u.email || "").toLowerCase();
          const ok =
            tokenRes?.claims?.admin === true ||
            (u.emailVerified === true && VERIFIED_ADMIN_EMAILS.has(emailLower));
          if (active) setIsAdmin(ok);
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
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const authFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      if (!user) throw new Error("غير مسجل الدخول");
      const token = await user.getIdToken();
      const [basePath, qs] = path.split("?");
      const normalizedPath = `${basePath.endsWith("/") ? basePath : `${basePath}/`}${qs ? `?${qs}` : ""}`;
      const res = await fetch(normalizedPath, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...(init?.headers || {}),
        },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.error || `HTTP ${res.status}`);
      }
      return body;
    },
    [user]
  );

  const loadDashboard = useCallback(async () => {
    if (!isAdmin || !user) return;
    setLoading(true);
    try {
      const res = (await authFetch("/api/autopublish/dashboard")) as DashboardPayload;
      setData(res);
      setDraftConfig({
        enabled: res.config.enabled,
        portraitHourCairo: res.config.portraitHourCairo,
        landscapeHourCairo: res.config.landscapeHourCairo,
        minGapHours: res.config.minGapHours,
        zernioYouTubeAccountId: res.config.zernioYouTubeAccountId,
        youtubeChannelId: res.config.youtubeChannelId,
        renderServerUrl: res.config.renderServerUrl,
        workerUrl: res.config.workerUrl,
        enabledReciterIds: res.config.enabledReciterIds,
        portraitTemplate: res.config.portraitTemplate,
        portraitBackgroundOnly: Boolean(res.config.portraitBackgroundOnly),
        thumbnailStyle: res.config.thumbnailStyle || "smart_sheikh",
        reciterThumbnailMap: res.config.reciterThumbnailMap || {},
        landscapeMultiBgCount: res.config.landscapeMultiBgCount,
        landscapeBackgroundOnly: res.config.landscapeBackgroundOnly !== false,
        selectedLandscapeBgUrls: res.config.selectedLandscapeBgUrls || [],
        selectedPortraitBgUrls: res.config.selectedPortraitBgUrls || [],
      });
    } catch (err: any) {
      showToast("err", err?.message || "فشل تحميل لوحة النشر التلقائي");
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user, authFetch, showToast]);

  useEffect(() => {
    if (isAdmin && user) {
      void loadDashboard();
    }
  }, [isAdmin, user, loadDashboard]);

  // Live auto-polling every 8s while any job is rendering or publishing
  const hasActiveRender = useMemo(
    () => (data?.jobs || []).some((j) => j.status === "rendering" || j.status === "publishing"),
    [data?.jobs]
  );

  useEffect(() => {
    if (!isAdmin || !user || !hasActiveRender) return;
    const timer = setInterval(async () => {
      try {
        await authFetch("/api/autopublish/trigger", {
          method: "POST",
          body: JSON.stringify({ action: "poll_renders" }),
        });
        await loadDashboard();
      } catch {
        // silent poll retry
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [isAdmin, user, hasActiveRender, authFetch, loadDashboard]);

  const handleCustomProduce = async (publishToYouTube: boolean) => {
    const key = publishToYouTube ? "produce_publish" : "produce_draft";
    setBusyAction(key);
    try {
      const startNum = composerStartAyah ? Number(composerStartAyah) : undefined;
      const endNum = composerEndAyah ? Number(composerEndAyah) : undefined;
      const res = await authFetch("/api/autopublish/trigger", {
        method: "POST",
        body: JSON.stringify({
          action: "trigger",
          format: composerFormat,
          surahId: composerSurahId > 0 ? composerSurahId : undefined,
          startAyah: startNum && startNum >= 1 ? startNum : undefined,
          endAyah: endNum && endNum >= 1 ? endNum : undefined,
          reciterId: composerReciterId || undefined,
          backgroundOnly: composerNoText,
          thumbnailStyle: composerThumbStyle,
          multiBgCount: composerMultiBgCount,
          backgroundUrls: composerSelectedBgs.length > 0 ? composerSelectedBgs : undefined,
          publishToYouTube,
        }),
      });
      showToast(
        "ok",
        publishToYouTube
          ? `بدأ إنتاج ونشر ${composerFormat === "landscape" ? "فيديو عرضي 16:9" : "شورتس 9:16"} — ${res.job?.surahName || ""} (${res.job?.reciterName || ""})`
          : `بدأ إنتاج مسودة للمعاينة (${res.job?.surahName || ""} — ${res.job?.reciterName || ""})، هيتحدث لايف كل 8 ثواني`
      );
      await loadDashboard();
    } catch (err: any) {
      showToast("err", err?.message || "فشل بدء الإنتاج");
    } finally {
      setBusyAction(null);
    }
  };

  const handlePublishDraft = async (jobId: string) => {
    setBusyAction(`pub_${jobId}`);
    try {
      const res = await authFetch("/api/autopublish/trigger", {
        method: "POST",
        body: JSON.stringify({ action: "publish_draft", jobId }),
      });
      showToast("ok", `تم نشر الفيديو على يوتيوب بنجاح عبر Zernio${res.youtubeUrl ? "!" : ""}`);
      setPreviewJob(null);
      await loadDashboard();
    } catch (err: any) {
      showToast("err", err?.message || "فشل النشر على يوتيوب");
    } finally {
      setBusyAction(null);
    }
  };

  const handleCleanupExpiredBgs = async () => {
    if (!confirm("حذف جميع فيديوهات تليجرام القديمة التالفة (ما قبل تحديث التوكن) والإبقاء فقط على الـ 45 فيديو العريض الشغال؟")) {
      return;
    }
    setBusyAction("cleanup_bgs");
    try {
      const res = await authFetch("/api/autopublish/trigger", {
        method: "POST",
        body: JSON.stringify({ action: "cleanup_expired_backgrounds" }),
      });
      showToast("ok", `تم تنظيف ${res.deletedCount} رابط تالف — المتبقي ${res.remainingCount} فيديو تليجرام 16:9 شغال 100%`);
      await loadDashboard();
    } catch (err: any) {
      showToast("err", err?.message || "فشل تنظيف الخلفيات التالفة");
    } finally {
      setBusyAction(null);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setLoginSubmitting(true);
    try {
      await initFirebase();
      if (!auth) throw new Error("Firebase غير جاهز");
      await signInWithEmailAndPassword(auth, loginEmail.trim(), loginPass);
    } catch (err: any) {
      setLoginError(err?.message || "بيانات الدخول غير صحيحة");
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleSaveConfig = async (overridePatch?: Partial<AutoPublishConfig>) => {
    setBusyAction("save_config");
    try {
      const payload = overridePatch || draftConfig;
      await authFetch("/api/autopublish/config", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      showToast("ok", "تم حفظ إعدادات النشر التلقائي بنجاح");
      await loadDashboard();
    } catch (err: any) {
      showToast("err", err?.message || "فشل حفظ الإعدادات");
    } finally {
      setBusyAction(null);
    }
  };

  const handleTriggerVideo = async (format: VideoFormat) => {
    setBusyAction(`trigger_${format}`);
    try {
      const res = await authFetch("/api/autopublish/trigger", {
        method: "POST",
        body: JSON.stringify({ action: "trigger", format }),
      });
      showToast(
        "ok",
        `تم بدء إنتاج فيديو ${format === "portrait" ? "طولي 9:16" : "عرضي 16:9"} — الشيخ ${res.job?.reciterName || ""}`
      );
      await loadDashboard();
    } catch (err: any) {
      showToast("err", err?.message || "فشل تشغيل المهمة");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunTick = async () => {
    setBusyAction("tick");
    try {
      const res = await authFetch("/api/autopublish/tick", { method: "POST" });
      showToast(
        "ok",
        `اكتملت النبضة — فحص الرندر: ${res.polled?.checked || 0} · نُشر: ${res.polled?.published || 0} · بدأ جديد: ${res.triggered?.length || 0}`
      );
      await loadDashboard();
    } catch (err: any) {
      showToast("err", err?.message || "فشل تنفيذ النبضة");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncAnalytics = async () => {
    setBusyAction("sync");
    try {
      const res = await authFetch("/api/autopublish/trigger", {
        method: "POST",
        body: JSON.stringify({ action: "sync_analytics" }),
      });
      if (res.warning) {
        showToast("err", res.warning);
      } else {
        showToast(
          "ok",
          `تمت المزامنة: ${res.syncedPosts} فيديو · ${res.bestTimeSlots} خانة وقت من Zernio`
        );
      }
      await loadDashboard();
    } catch (err: any) {
      showToast("err", err?.message || "فشل مزامنة المشاهدات");
    } finally {
      setBusyAction(null);
    }
  };

  const handlePingWorker = async () => {
    setBusyAction("ping");
    setWorkerPing(null);
    try {
      const res = await authFetch("/api/autopublish/trigger", {
        method: "POST",
        body: JSON.stringify({
          action: "ping_worker",
          workerUrl: draftConfig.workerUrl || data?.config.workerUrl,
        }),
      });
      setWorkerPing({
        ok: Boolean(res.success),
        latencyMs: res.latencyMs,
        cairoNow: res.worker?.cairoNow,
      });
      showToast("ok", `Cloudflare Worker متصل (${res.latencyMs}ms)`);
    } catch (err: any) {
      setWorkerPing({ ok: false, error: err?.message });
      showToast("err", err?.message || "تعذر الوصول إلى Cloudflare Worker");
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateExperiment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (expHours.length < 2) {
      showToast("err", "اختر ساعتين على الأقل للمقارنة");
      return;
    }
    setBusyAction("create_exp");
    try {
      await authFetch("/api/autopublish/experiments", {
        method: "POST",
        body: JSON.stringify({
          action: "create",
          name: expName.trim() || `تجربة أوقات ${expFormat === "portrait" ? "الشورتس 9:16" : "اليوتيوب العرضي 16:9"}`,
          format: expFormat,
          candidateHours: expHours,
          trialsPerHour: expTrials,
        }),
      });
      setExpName("");
      showToast("ok", "تم إطلاق تجربة أوقات النشر بنجاح");
      await loadDashboard();
    } catch (err: any) {
      showToast("err", err?.message || "فشل إنشاء التجربة");
    } finally {
      setBusyAction(null);
    }
  };

  const handleExperimentAction = async (
    experimentId: string,
    action: "set_status" | "apply_winner" | "delete",
    extra?: Record<string, unknown>
  ) => {
    setBusyAction(`exp_${experimentId}`);
    try {
      await authFetch("/api/autopublish/experiments", {
        method: "POST",
        body: JSON.stringify({ experimentId, action, ...(extra || {}) }),
      });
      showToast(
        "ok",
        action === "apply_winner"
          ? "تم اعتماد الوقت الفائز كموعد يومي ثابت"
          : action === "delete"
          ? "تم حذف التجربة"
          : "تم تحديث حالة التجربة"
      );
      await loadDashboard();
    } catch (err: any) {
      showToast("err", err?.message || "فشل تحديث التجربة");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    if (!window.confirm("حذف هذا السجل من لوحة النشر؟")) return;
    setBusyAction(`del_${jobId}`);
    try {
      await authFetch("/api/autopublish/trigger", {
        method: "POST",
        body: JSON.stringify({ action: "delete_job", jobId }),
      });
      showToast("ok", "تم حذف السجل");
      await loadDashboard();
    } catch (err: any) {
      showToast("err", err?.message || "فشل الحذف");
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleReciter = async (reciterId: string) => {
    const current = draftConfig.enabledReciterIds || data?.config.enabledReciterIds || [];
    const exists = current.includes(reciterId);
    if (exists && current.length <= 2) {
      showToast("err", "يجب إبقاء قارئين على الأقل لضمان التنوع وعدم التكرار");
      return;
    }
    const nextIds = exists ? current.filter((id) => id !== reciterId) : [...current, reciterId];
    setDraftConfig((prev) => ({ ...prev, enabledReciterIds: nextIds }));
    await handleSaveConfig({ enabledReciterIds: nextIds });
  };

  const handleSetReciterThumbnail = async (reciterId: string, sceneId: string) => {
    const currentMap = { ...(draftConfig.reciterThumbnailMap || data?.config.reciterThumbnailMap || {}) };
    if (!sceneId || sceneId === "smart_sheikh" || sceneId === "auto") {
      delete currentMap[reciterId];
    } else {
      currentMap[reciterId] = sceneId;
    }
    setDraftConfig((prev) => ({ ...prev, reciterThumbnailMap: currentMap }));
    await handleSaveConfig({ reciterThumbnailMap: currentMap });
  };

  const handleAddCustomReciter = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction("add_reciter");
    try {
      await authFetch("/api/autopublish/config", {
        method: "POST",
        body: JSON.stringify({
          action: "add_reciter",
          name: newReciterName,
          mp3quranServer: newReciterServer,
          everyAyahFolder: newReciterEA,
          country: newReciterCountry || "متنوع",
        }),
      });
      setNewReciterName("");
      setNewReciterServer("");
      setNewReciterEA("");
      setNewReciterCountry("");
      showToast("ok", "تمت إضافة القارئ إلى قائمة الدوران التلقائي");
      await loadDashboard();
    } catch (err: any) {
      showToast("err", err?.message || "فشل إضافة القارئ");
    } finally {
      setBusyAction(null);
    }
  };

  const toggleAudioPreview = (r: SafeReciter) => {
    if (playingReciterId === r.id) {
      previewAudioRef.current?.pause();
      setPlayingReciterId(null);
      return;
    }
    if (previewAudioRef.current) previewAudioRef.current.pause();
    const url = buildSafeReciterAudioUrl(r, 1, r.supportsAyahByAyah ? 1 : undefined);
    const audio = new Audio(url);
    previewAudioRef.current = audio;
    setPlayingReciterId(r.id);
    audio.onended = () => setPlayingReciterId(null);
    audio.onerror = () => {
      setPlayingReciterId(null);
      showToast("err", `تعذر تشغيل عينة ${r.name}`);
    };
    audio.play().catch(() => setPlayingReciterId(null));
  };

  const filteredJobs = useMemo(() => {
    const jobs = data?.jobs || [];
    const q = videoSearch.trim().toLowerCase();
    return jobs.filter((j) => {
      if (videoFormatFilter !== "all" && j.format !== videoFormatFilter) return false;
      if (videoStatusFilter !== "all" && j.status !== videoStatusFilter) return false;
      if (!q) return true;
      return (
        (j.title || "").toLowerCase().includes(q) ||
        (j.reciterName || "").toLowerCase().includes(q) ||
        (j.surahName || "").toLowerCase().includes(q)
      );
    });
  }, [data?.jobs, videoSearch, videoFormatFilter, videoStatusFilter]);

  const filteredReciters = useMemo(() => {
    const list = data?.safeReciters || [];
    const q = reciterSearch.trim().toLowerCase();
    return list.filter((r) => {
      if (reciterFilter === "ayah" && !r.supportsAyahByAyah) return false;
      if (reciterFilter === "surah" && !r.supportsFullSurah) return false;
      if (reciterFilter === "rare" && r.tier !== "rare_gem") return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.englishName.toLowerCase().includes(q) ||
        (r.country || "").toLowerCase().includes(q)
      );
    });
  }, [data?.safeReciters, reciterSearch, reciterFilter]);

  const reciterStatsMap = useMemo(() => {
    const m = new Map<string, { count: number; views: number }>();
    for (const s of data?.report.reciterStats || []) {
      m.set(s.reciterId, { count: s.videoCount, views: s.totalViews });
    }
    return m;
  }, [data?.report.reciterStats]);

  // ── AUTH GATES ──
  if (authLoading) {
    return (
      <div className="h-[100dvh] w-full bg-background text-foreground flex flex-col items-center justify-center gap-3 font-arabic">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
        <p className="text-xs font-bold text-muted-foreground">جاري التحقق من صلاحيات الإدارة...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div
        className="h-[100dvh] w-full overflow-y-auto bg-background text-foreground flex items-center justify-center p-5 font-arabic"
        dir="rtl"
      >
        <div className="w-full max-w-md bg-card border border-border rounded-3xl p-6 space-y-5 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-primary/12 border border-primary/25 flex items-center justify-center text-primary">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-black text-foreground">
                لوحة النشر التلقائي (إدارة فقط)
              </h1>
              <p className="text-xs text-muted-foreground">
                سجّل الدخول بحساب المسؤول الموثّق للوصول
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <input
              type="email"
              required
              placeholder="البريد الإلكتروني للأدمن"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary"
              dir="ltr"
            />
            <input
              type="password"
              required
              placeholder="كلمة المرور"
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
              className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary"
              dir="ltr"
            />
            {loginError && (
              <p className="text-xs font-bold text-destructive">{loginError}</p>
            )}
            <button
              type="submit"
              disabled={loginSubmitting}
              className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-black text-xs hover:brightness-110 disabled:opacity-60 transition"
            >
              {loginSubmitting ? "جاري التحقق..." : "دخول الإدارة"}
            </button>
          </form>

          <Link
            href="/admin"
            className="flex items-center justify-center gap-1.5 text-xs font-bold text-muted-foreground hover:text-foreground"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>العودة للوحة الإدارة</span>
          </Link>
        </div>
      </div>
    );
  }

  const report = data?.report;
  const totals = report?.totals;
  const hourly = report?.hourly || [];
  const maxChartMetric = Math.max(
    1,
    ...hourly.map((h) =>
      chartFormat === "portrait"
        ? Math.max(h.avgPortraitViews, h.zernioSignalScore)
        : chartFormat === "landscape"
        ? Math.max(h.avgLandscapeViews, h.zernioSignalScore)
        : Math.max(h.combinedScore, h.avgViews)
    )
  );

  const workerDeployCommands = `cd workers/yaqeen-autopublish\nnpx wrangler login\nnpx wrangler secret put CRON_SECRET\nnpx wrangler deploy`;

  return (
    <div
      className="h-[100dvh] w-full overflow-y-auto bg-background text-foreground font-arabic"
      dir="rtl"
    >
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 left-5 z-[1000] px-4 py-3 rounded-2xl border shadow-xl text-xs font-black flex items-center gap-2 max-w-md ${
            toast.type === "ok"
              ? "bg-card border-primary/40 text-foreground"
              : "bg-card border-destructive/40 text-destructive"
          }`}
        >
          {toast.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-destructive shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* ── STICKY TOP HEADER ── */}
      <header className="sticky top-0 z-50 bg-card/95 backdrop-blur-xl border-b border-border px-4 md:px-6 py-3">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/admin"
              className="p-2 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-foreground transition active:scale-95"
              title="العودة للوحة الإدارة"
            >
              <ArrowRight className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm md:text-base font-black text-foreground truncate">
                  مركز النشر التلقائي — Cloudflare × Zernio
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                    data?.config.enabled
                      ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                      : "bg-secondary text-muted-foreground border-border"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      data?.config.enabled ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground"
                    }`}
                  />
                  {data?.config.enabled ? "النشر اليومي نشط" : "متوقف مؤقتاً"}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-muted-foreground font-bold mt-0.5 flex-wrap">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-primary" />
                  توقيت القاهرة: {data?.cairoNow.displayCairo || "..."}
                </span>
                <span className="flex items-center gap-1">
                  <Radio className="w-3 h-3 text-accent" />
                  آخر نبضة Worker: {timeAgoAr(data?.config.lastWorkerTickAt)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleSyncAnalytics}
              disabled={busyAction !== null}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-xs font-black text-foreground transition active:scale-95 disabled:opacity-50"
            >
              {busyAction === "sync" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
              ) : (
                <BarChart3 className="w-3.5 h-3.5 text-accent" />
              )}
              <span>مزامنة المشاهدات</span>
            </button>

            <button
              type="button"
              onClick={handleRunTick}
              disabled={busyAction !== null}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary hover:brightness-110 text-primary-foreground text-xs font-black transition active:scale-95 disabled:opacity-50 shadow-xs"
            >
              {busyAction === "tick" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Zap className="w-3.5 h-3.5" />
              )}
              <span>تشغيل نبضة الآن</span>
            </button>

            <button
              type="button"
              onClick={() => void loadDashboard()}
              disabled={loading}
              className="p-2 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-foreground transition active:scale-95"
              title="تحديث البيانات"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-primary" : ""}`} />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-foreground transition active:scale-95"
              title="تبديل المظهر"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-accent" />
              ) : (
                <Moon className="w-4 h-4 text-primary" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 md:px-6 py-5 pb-16 space-y-5">
        {/* ── 0. LIVE INFRASTRUCTURE & SITE HEALTH DIAGNOSTIC BAR ── */}
        <section className="bg-card border border-border rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-bold">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                data?.renderServerHealth?.ok
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300"
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              سيرفر الرندر HF: {data?.renderServerHealth?.ok ? `متصل (طابور ${data.renderServerHealth.queueSize ?? 0})` : "جاري الفحص..."}
            </span>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/25 text-primary">
              <Video className="w-3.5 h-3.5" />
              تليجرام 16:9 شغال: {data?.telegramBackgrounds?.liveCount ?? 0} فيديو Full-HD
            </span>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-secondary border border-border text-foreground">
              <Cloud className="w-3.5 h-3.5 text-accent" />
              وضع العرضي 16:9: {data?.config.landscapeBackgroundOnly !== false ? "بدون نص (سينما نقي)" : "مع آيات"}
            </span>

            {hasActiveRender && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-accent/15 border border-accent/35 text-accent font-black">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                رندر شغّال الآن (تحديث لايف كل 8ث)
              </span>
            )}
          </div>

          {(data?.telegramBackgrounds?.expiredCount ?? 0) > 0 && (
            <button
              type="button"
              onClick={handleCleanupExpiredBgs}
              disabled={busyAction !== null}
              className="px-3 py-1.5 rounded-xl bg-destructive/12 hover:bg-destructive/20 border border-destructive/30 text-destructive text-[11px] font-black flex items-center gap-1.5 transition active:scale-95"
            >
              {busyAction === "cleanup_bgs" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>تنظيف {data?.telegramBackgrounds?.expiredCount} خلفية تليجرام قديمة تالفة (400)</span>
            </button>
          )}
        </section>

        {/* ── 1. LIVE KPI STRIP (6 Cards) ── */}
        <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="bg-card border border-border rounded-2xl p-4 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-bold">الفيديوهات المنشورة</span>
              <Film className="w-4 h-4 text-primary" />
            </div>
            <div className="text-2xl font-black font-mono text-foreground">
              {totals?.publishedVideos ?? 0}
            </div>
            <div className="text-[10.5px] font-bold text-muted-foreground flex items-center gap-2">
              <span>9:16: {totals?.portraitVideos ?? 0}</span>
              <span>·</span>
              <span>16:9: {totals?.landscapeVideos ?? 0}</span>
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-4 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-bold">إجمالي المشاهدات</span>
              <Eye className="w-4 h-4 text-accent" />
            </div>
            <div className="text-2xl font-black font-mono text-foreground">
              {(totals?.totalViews ?? 0).toLocaleString("en-US")}
            </div>
            <div className="text-[10.5px] font-bold text-muted-foreground">
              المتوسط: {(totals?.avgViewsPerVideo ?? 0).toLocaleString("en-US")} / فيديو
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-4 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-bold">التفاعل الكلي</span>
              <Heart className="w-4 h-4 text-primary" />
            </div>
            <div className="text-2xl font-black font-mono text-foreground">
              {((totals?.totalLikes ?? 0) + (totals?.totalComments ?? 0)).toLocaleString("en-US")}
            </div>
            <div className="text-[10.5px] font-bold text-muted-foreground">
              إعجاب {totals?.totalLikes ?? 0} · تعليق {totals?.totalComments ?? 0} ({totals?.avgEngagementRate ?? 0}%)
            </div>
          </div>

          <div className="bg-card border border-primary/30 rounded-2xl p-4 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-bold">أفضل وقت للطولي 9:16</span>
              <Smartphone className="w-4 h-4 text-primary" />
            </div>
            <div className="text-xl font-black text-primary">
              {formatHourAr(report?.recommendedPortraitHour ?? 12).split(" ")[0]}{" "}
              <span className="text-xs">{formatHourAr(report?.recommendedPortraitHour ?? 12).split(" ")[1]}</span>
            </div>
            <button
              type="button"
              onClick={() =>
                handleSaveConfig({
                  portraitHourCairo: report?.recommendedPortraitHour ?? 12,
                })
              }
              className="text-[10px] font-black text-primary hover:underline"
            >
              تطبيق كموعد يومي ←
            </button>
          </div>

          <div className="bg-card border border-accent/35 rounded-2xl p-4 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-bold">أفضل وقت للعرضي 16:9</span>
              <Monitor className="w-4 h-4 text-accent" />
            </div>
            <div className="text-xl font-black text-accent">
              {formatHourAr(report?.recommendedLandscapeHour ?? 20).split(" ")[0]}{" "}
              <span className="text-xs">{formatHourAr(report?.recommendedLandscapeHour ?? 20).split(" ")[1]}</span>
            </div>
            <button
              type="button"
              onClick={() =>
                handleSaveConfig({
                  landscapeHourCairo: report?.recommendedLandscapeHour ?? 20,
                })
              }
              className="text-[10px] font-black text-accent hover:underline"
            >
              تطبيق كموعد يومي ←
            </button>
          </div>

          <div className="bg-card border border-border rounded-2xl p-4 space-y-1">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[11px] font-bold">القراء الآمنون / النجاح</span>
              <ShieldCheck className="w-4 h-4 text-primary" />
            </div>
            <div className="text-2xl font-black font-mono text-foreground">
              {data?.config.enabledReciterIds.length ?? 0}
              <span className="text-xs font-bold text-muted-foreground mr-1">
                / {data?.safeReciters.length ?? 46}
              </span>
            </div>
            <div className="text-[10.5px] font-bold text-muted-foreground">
              نجاح الرندر: {totals?.successRate ?? 100}% · نشط: {totals?.renderingVideos ?? 0}
            </div>
          </div>
        </section>

        {/* ── 2. NAVIGATION TABS ── */}
        <nav className="flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-card border border-border p-1.5 rounded-2xl">
          {[
            { id: "studio", label: "غرفة الإنتاج والتحكم الكامل", Icon: Sliders },
            { id: "overview", label: "الجدول اليومي والـ Worker", Icon: Server },
            { id: "best_time", label: "تحليل أفضل وقت نشر (24س)", Icon: TrendingUp },
            { id: "experiments", label: "مختبر تجربة الأوقات (A/B)", Icon: FlaskConical },
            { id: "videos", label: `سجل الفيديوهات (${data?.jobs.length ?? 0})`, Icon: Film },
            {
              id: "reciters",
              label: `قراء بدون حقوق (${data?.safeReciters.length ?? 46})`,
              Icon: Volume2,
            },
          ].map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id as any)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black whitespace-nowrap transition-all ${
                  active
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* ════════════════════════════════════════════════════════════════
            TAB 0: LIVE PRODUCTION STUDIO & FULL CONTROL ROOM
           ════════════════════════════════════════════════════════════════ */}
        {activeTab === "studio" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 7 Cols: Full Custom Production Composer */}
            <div className="lg:col-span-7 bg-card border border-border rounded-2xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="text-sm font-black text-foreground flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-primary" />
                    غرفة الإنتاج المخصص — تحكم كامل 100%
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    اختر المقاس، بدون أي قرآن مكتوب، خلفيات تليجرام العريضة 1920×1080 الحقيقية، مشهد البداية (Thumbnail)، وعاين الفيديو قبل النشر.
                  </p>
                </div>

                {/* Format Switcher */}
                <div className="flex items-center bg-secondary p-1 rounded-xl border border-border gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setComposerFormat("landscape");
                      setComposerNoText(true);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition ${
                      composerFormat === "landscape"
                        ? "bg-card text-accent border border-border shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>عرضي طويل 16:9</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setComposerFormat("portrait");
                      setComposerNoText(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition ${
                      composerFormat === "portrait"
                        ? "bg-card text-primary border border-border shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>طولي Shorts 9:16</span>
                  </button>
                </div>
              </div>

              {/* Zero-Text Cinema Mode Toggle */}
              <div className="rounded-xl bg-secondary/45 border border-border p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-black text-foreground">
                    بدون أي كلام أو قرآن مكتوب على الفيديو (مشاهد سينمائية نقية + مشهد البداية Thumbnail فقط)
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    يظهر غلاف السورة والشيخ في أول ثانية ونص فقط ثم تستمر مشاهد تليجرام العريضة صافية 100% بدون أي نصوص.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerNoText((v) => !v)}
                  className={`w-12 h-6.5 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                    composerNoText
                      ? "bg-primary justify-end"
                      : "bg-card border border-border justify-start"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                </button>
              </div>

              {/* Surah + Ayah Range + Reciter */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground block">
                    السورة
                  </label>
                  <select
                    value={composerSurahId}
                    onChange={(e) => {
                      setComposerSurahId(Number(e.target.value));
                      setComposerStartAyah("");
                      setComposerEndAyah("");
                    }}
                    className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-xs font-bold text-foreground outline-none focus:border-primary"
                  >
                    <option value={0}>اختيار ذكي تلقائي (بدون تكرار)</option>
                    {surahsData.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id}. سورة {s.name} ({s.total_verses} آية)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground block">
                    القارئ (46+ قارئ آمن بدون حقوق)
                  </label>
                  <select
                    value={composerReciterId}
                    onChange={(e) => setComposerReciterId(e.target.value)}
                    className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-xs font-bold text-foreground outline-none focus:border-primary"
                  >
                    <option value="">تدوير ذكي تلقائي (بدون تكرار)</option>
                    {(data?.safeReciters || []).map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} · {r.country} {r.supportsFullSurah ? "(سورة كاملة)" : "(آية بآية)"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-muted-foreground block">
                      من آية (اختياري)
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="1 (تلقائي)"
                      value={composerStartAyah}
                      onChange={(e) => setComposerStartAyah(e.target.value)}
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-mono text-foreground outline-none focus:border-primary"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-muted-foreground block">
                      إلى آية (اختياري)
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="كاملة"
                      value={composerEndAyah}
                      onChange={(e) => setComposerEndAyah(e.target.value)}
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-mono text-foreground outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-muted-foreground block">
                    عدد مشاهد تليجرام المتبدلة في الفيديو ({composerMultiBgCount} مشاهد)
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={composerMultiBgCount}
                    onChange={(e) => setComposerMultiBgCount(Number(e.target.value))}
                    className="w-full accent-primary mt-2"
                  />
                </div>
              </div>

              {/* Viral Nostalgic Thumbnail Scene Picker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-foreground">
                    مشهد البداية والغلاف (12 مشهد فايرال — تلقائي حسب الشيخ)
                  </label>
                  <button
                    type="button"
                    onClick={() => setComposerThumbStyle("smart_sheikh")}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black border transition ${
                      composerThumbStyle === "smart_sheikh" || composerThumbStyle === "auto"
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-secondary text-foreground border-border"
                    }`}
                  >
                    ذكي حسب الشيخ (تلقائي)
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {VIRAL_THUMB_PRESETS.map((preset) => {
                    const active = composerThumbStyle === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setComposerThumbStyle(preset.id)}
                        className={`group rounded-xl overflow-hidden border text-right transition ${
                          active
                            ? "border-primary ring-2 ring-primary/35"
                            : "border-border hover:border-primary/50"
                        }`}
                      >
                        <img
                          src={preset.img}
                          alt={preset.label}
                          className="w-full h-14 object-cover group-hover:scale-105 transition-transform"
                        />
                        <div className="px-2 py-1 bg-card text-[10px] font-black text-foreground truncate">
                          {preset.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Real Live 1920x1080 Telegram Widescreen Backgrounds Selector */}
              <div className="space-y-2 pt-2 border-t border-border">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label className="text-xs font-black text-foreground flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-primary" />
                      مكتبة فيديوهات تليجرام العريضة 16:9 ({data?.telegramBackgrounds?.liveCount ?? 0} فيديو Full-HD شغال)
                    </label>
                    <p className="text-[10.5px] text-muted-foreground">
                      {composerSelectedBgs.length === 0
                        ? "اتركه بدون تحديد للخلط التلقائي العشوائي من الـ 45 فيديو العريض، أو حدد فيديوهات معينة بالضبط:"
                        : `تم تحديد ${composerSelectedBgs.length} فيديو تليجرام عريض لهذا الإنتاج`}
                    </p>
                  </div>
                  {composerSelectedBgs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setComposerSelectedBgs([])}
                      className="text-[10.5px] font-black text-destructive hover:underline"
                    >
                      مسح التحديد (تلقائي)
                    </button>
                  )}
                </div>

                <div className="max-h-44 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 p-2 rounded-xl bg-secondary/35 border border-border">
                  {(data?.telegramBackgrounds?.liveVideos || []).slice(0, 24).map((bg, idx) => {
                    const selected = composerSelectedBgs.includes(bg.fullUrl);
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() =>
                          setComposerSelectedBgs((prev) =>
                            prev.includes(bg.fullUrl)
                              ? prev.filter((u) => u !== bg.fullUrl)
                              : [...prev, bg.fullUrl].slice(0, 10)
                          )
                        }
                        className={`px-2.5 py-2 rounded-lg border text-right transition flex items-center justify-between gap-1.5 ${
                          selected
                            ? "bg-primary/15 border-primary text-primary"
                            : "bg-card border-border text-foreground hover:border-primary/40"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-black truncate">
                            مشهد تليجرام #{idx + 1}
                          </div>
                          <div className="text-[9.5px] text-muted-foreground font-mono truncate">
                            16:9 HD · {bg.category}
                          </div>
                        </div>
                        {selected ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                        ) : (
                          <Video className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dual Production Launch Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleCustomProduce(false)}
                  disabled={busyAction !== null}
                  className="py-3 px-4 rounded-xl bg-primary hover:brightness-110 text-primary-foreground text-xs font-black flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50 shadow-xs"
                >
                  {busyAction === "produce_draft" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                  <span>إنتاج للمعاينة أولاً (قبل النشر)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCustomProduce(true)}
                  disabled={busyAction !== null}
                  className="py-3 px-4 rounded-xl bg-accent/15 hover:bg-accent/25 border border-accent/40 text-accent text-xs font-black flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
                >
                  {busyAction === "produce_publish" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>إنتاج + نشر فوري على يوتيوب</span>
                </button>
              </div>
            </div>

            {/* Right 5 Cols: Live Production Monitor & Ready Drafts */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-foreground flex items-center gap-2">
                    <Activity className="w-4 h-4 text-primary" />
                    مراقبة الإنتاج والمعاينة المباشرة
                  </h3>
                  <button
                    type="button"
                    onClick={async () => {
                      setBusyAction("poll_now");
                      try {
                        await authFetch("/api/autopublish/trigger", {
                          method: "POST",
                          body: JSON.stringify({ action: "poll_renders" }),
                        });
                        await loadDashboard();
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    disabled={busyAction !== null}
                    className="px-2.5 py-1 rounded-lg bg-secondary border border-border text-[10.5px] font-black text-foreground hover:border-primary/50 flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3 h-3 ${busyAction === "poll_now" ? "animate-spin" : ""}`} />
                    <span>تحديث الرندر</span>
                  </button>
                </div>

                {(data?.jobs || []).length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-10">
                    اضغط «إنتاج للمعاينة أولاً» على اليمين لإنتاج أول فيديو عرضي 16:9 بدون كلام ومشاهدته هنا فوراً.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[640px] overflow-y-auto pr-0.5">
                    {(data?.jobs || []).slice(0, 12).map((job) => (
                      <div
                        key={job.id}
                        className={`rounded-xl border p-3 space-y-2.5 transition ${
                          job.status === "draft_ready"
                            ? "bg-primary/6 border-primary/40"
                            : job.status === "rendering" || job.status === "publishing"
                            ? "bg-accent/8 border-accent/35"
                            : "bg-secondary/35 border-border"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          {job.thumbnailUrl ? (
                            <button
                              type="button"
                              onClick={() => setPreviewJob(job)}
                              className="shrink-0 relative group rounded-lg overflow-hidden border border-border bg-black"
                              title="معاينة الفيديو والغلاف"
                            >
                              <img
                                src={job.thumbnailUrl}
                                alt={job.surahName}
                                className={
                                  job.format === "portrait"
                                    ? "w-11 h-16 object-cover"
                                    : "w-20 h-12 object-cover"
                                }
                              />
                              <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                                <Play className="w-4 h-4 text-white fill-white" />
                              </span>
                            </button>
                          ) : (
                            <div className="w-16 h-11 rounded-lg bg-secondary border border-border flex items-center justify-center shrink-0">
                              {job.status === "rendering" ? (
                                <Loader2 className="w-4 h-4 text-accent animate-spin" />
                              ) : (
                                <Film className="w-4 h-4 text-muted-foreground" />
                              )}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-black text-foreground truncate">
                                سورة {job.surahName} · {job.reciterName}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[9.5px] font-black shrink-0 ${
                                  job.status === "published"
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : job.status === "draft_ready"
                                    ? "bg-primary/15 text-primary"
                                    : job.status === "failed"
                                    ? "bg-destructive/15 text-destructive"
                                    : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                }`}
                              >
                                {job.status === "published"
                                  ? "منشور"
                                  : job.status === "draft_ready"
                                  ? "جاهز للمعاينة"
                                  : job.status === "failed"
                                  ? "فشل"
                                  : `${job.renderProgress || 5}%`}
                              </span>
                            </div>

                            <div className="text-[10.5px] text-muted-foreground font-bold mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span>{job.format === "landscape" ? "16:9 عرضي" : "9:16 طولي"}</span>
                              <span>·</span>
                              <span>{job.backgroundOnly ? "بدون نص" : "مع آيات"}</span>
                              <span>·</span>
                              <span>{job.backgroundUrls?.length || 1} خلفية</span>
                              {job.thumbnailStyle && (
                                <>
                                  <span>·</span>
                                  <span>{job.thumbnailStyle}</span>
                                </>
                              )}
                            </div>

                            {(job.status === "rendering" || job.status === "publishing") && (
                              <div className="mt-2 space-y-1">
                                <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-accent transition-all duration-500"
                                    style={{ width: `${Math.max(8, job.renderProgress || 10)}%` }}
                                  />
                                </div>
                                <div className="text-[10px] text-muted-foreground font-bold">
                                  {job.renderPhase || "جاري المعالجة على سيرفر HF..."}
                                </div>
                              </div>
                            )}

                            {job.error && (
                              <div className="text-[10px] text-destructive font-bold mt-1 line-clamp-2">
                                {job.error}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/60">
                          {job.videoUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewJob(job)}
                              className="px-2.5 py-1.5 rounded-lg bg-card hover:bg-secondary border border-border text-[10.5px] font-black text-foreground flex items-center gap-1"
                            >
                              <Play className="w-3 h-3 text-primary" />
                              <span>شاهد الفيديو والغلاف</span>
                            </button>
                          )}
                          {(job.status === "draft_ready" || (job.status === "failed" && job.videoUrl)) && (
                            <button
                              type="button"
                              onClick={() => handlePublishDraft(job.id)}
                              disabled={busyAction !== null}
                              className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-[10.5px] font-black flex items-center gap-1 hover:brightness-110"
                            >
                              {busyAction === `pub_${job.id}` ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Send className="w-3 h-3" />
                              )}
                              <span>اعتماد ونشر على يوتيوب</span>
                            </button>
                          )}
                          {job.youtubeUrl && (
                            <a
                              href={job.youtubeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-secondary border border-border text-[10.5px] font-black text-foreground flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>يوتيوب</span>
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            TAB 1: OVERVIEW — DAILY DUAL SCHEDULE & CLOUDFLARE WORKER
           ════════════════════════════════════════════════════════════════ */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Dual Daily Schedule Control */}
            <div className="lg:col-span-7 space-y-4">
              <div className="bg-card border border-border rounded-2xl p-5 space-y-5">
                <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
                  <div>
                    <h2 className="text-sm font-black text-foreground">
                      الجدول اليومي المزدوج (فيديوهان يومياً في وقتين مختلفين)
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      يمنع النظام نشر الطولي والعرضي في نفس الساعة تلقائياً، ويدور بين كل القراء الآمنين بدون تكرار.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftConfig((p) => ({ ...p, enabled: !p.enabled }))
                    }
                    className={`w-12 h-6.5 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                      draftConfig.enabled
                        ? "bg-primary justify-end"
                        : "bg-secondary border border-border justify-start"
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                  </button>
                </div>

                {/* Slot 1 (Portrait 9:16) & Slot 2 (Landscape 16:9) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Portrait 9:16 Card */}
                  <div className="rounded-2xl bg-secondary/40 border border-primary/25 p-4 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-foreground flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-primary" />
                        الفيديو 1: طولي 9:16 (Shorts)
                      </span>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                          data?.config.lastPortraitDate === data?.cairoNow.dateStr
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-card border border-border text-muted-foreground"
                        }`}
                      >
                        {data?.config.lastPortraitDate === data?.cairoNow.dateStr
                          ? "تم اليوم"
                          : "في الانتظار"}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-muted-foreground block">
                        ساعة النشر اليومي (توقيت القاهرة)
                      </label>
                      <select
                        value={draftConfig.portraitHourCairo ?? 12}
                        onChange={(e) =>
                          setDraftConfig((p) => ({
                            ...p,
                            portraitHourCairo: Number(e.target.value),
                          }))
                        }
                        className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-xs font-black text-foreground outline-none focus:border-primary"
                      >
                        {Array.from({ length: 24 }, (_, h) => (
                          <option key={h} value={h} className="bg-card text-foreground">
                            {formatHourAr(h)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-muted-foreground block">
                        قالب الشورتس
                      </label>
                      <select
                        value={draftConfig.portraitTemplate || "default"}
                        onChange={(e) =>
                          setDraftConfig((p) => ({
                            ...p,
                            portraitTemplate: e.target.value as any,
                          }))
                        }
                        className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground outline-none focus:border-primary"
                      >
                        <option value="default">التصميم الكلاسيكي (آيات وترجمة)</option>
                        <option value="brainrot_detox">علاج التعفن الدماغي (عدّاد تنازلي)</option>
                      </select>
                    </div>

                    <label className="flex items-center justify-between text-[11px] font-bold text-foreground cursor-pointer">
                      <span>بدون كلام أو قرآن مكتوب (صوت + خلفية فقط)</span>
                      <input
                        type="checkbox"
                        checked={Boolean(draftConfig.portraitBackgroundOnly)}
                        onChange={(e) =>
                          setDraftConfig((p) => ({
                            ...p,
                            portraitBackgroundOnly: e.target.checked,
                          }))
                        }
                        className="accent-primary w-4 h-4"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => handleTriggerVideo("portrait")}
                      disabled={busyAction !== null}
                      className="w-full py-2.5 rounded-xl bg-primary/12 hover:bg-primary/20 border border-primary/30 text-primary text-xs font-black flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
                    >
                      {busyAction === "trigger_portrait" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                      <span>إنتاج ونشر فيديو طولي الآن</span>
                    </button>
                  </div>

                  {/* Landscape 16:9 Card */}
                  <div className="rounded-2xl bg-secondary/40 border border-accent/30 p-4 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-foreground flex items-center gap-2">
                        <Monitor className="w-4 h-4 text-accent" />
                        الفيديو 2: عرضي 16:9 (طويل)
                      </span>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                          data?.config.lastLandscapeDate === data?.cairoNow.dateStr
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-card border border-border text-muted-foreground"
                        }`}
                      >
                        {data?.config.lastLandscapeDate === data?.cairoNow.dateStr
                          ? "تم اليوم"
                          : "في الانتظار"}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-muted-foreground block">
                        ساعة النشر اليومي (توقيت القاهرة — وقت مختلف)
                      </label>
                      <select
                        value={draftConfig.landscapeHourCairo ?? 20}
                        onChange={(e) =>
                          setDraftConfig((p) => ({
                            ...p,
                            landscapeHourCairo: Number(e.target.value),
                          }))
                        }
                        className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-xs font-black text-foreground outline-none focus:border-accent"
                      >
                        {Array.from({ length: 24 }, (_, h) => (
                          <option key={h} value={h} className="bg-card text-foreground">
                            {formatHourAr(h)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-muted-foreground">
                        عدد الخلفيات المتتابعة:
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={draftConfig.landscapeMultiBgCount ?? 5}
                        onChange={(e) =>
                          setDraftConfig((p) => ({
                            ...p,
                            landscapeMultiBgCount: Number(e.target.value),
                          }))
                        }
                        className="w-20 bg-background border border-border rounded-lg px-2.5 py-1.5 text-xs font-mono font-black text-center text-foreground"
                      />
                    </div>

                    <label className="flex items-center justify-between text-[11px] font-bold text-foreground cursor-pointer">
                      <span>وضع خلفية فقط السريع (Hyper v24)</span>
                      <input
                        type="checkbox"
                        checked={Boolean(draftConfig.landscapeBackgroundOnly)}
                        onChange={(e) =>
                          setDraftConfig((p) => ({
                            ...p,
                            landscapeBackgroundOnly: e.target.checked,
                          }))
                        }
                        className="accent-accent w-4 h-4"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => handleTriggerVideo("landscape")}
                      disabled={busyAction !== null}
                      className="w-full py-2.5 rounded-xl bg-accent/15 hover:bg-accent/25 border border-accent/35 text-accent text-xs font-black flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
                    >
                      {busyAction === "trigger_landscape" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                      <span>إنتاج ونشر فيديو عرضي الآن</span>
                    </button>
                  </div>
                </div>

                {draftConfig.portraitHourCairo === draftConfig.landscapeHourCairo && (
                  <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/30 text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      ملاحظة: الفيديوهان في نفس الساعة — عند الحفظ سيقوم النظام تلقائياً بإزاحة الفيديو العرضي بفارق {draftConfig.minGapHours || 4} ساعات.
                    </span>
                  </div>
                )}

                {/* Viral Nostalgic Thumbnail Scene Picker */}
                <div className="space-y-2.5 pt-2 border-t border-border">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <label className="text-xs font-black text-foreground block">
                        ستايل مشهد البداية والصورة المصغّرة (Thumbnail)
                      </label>
                      <p className="text-[11px] text-muted-foreground">
                        تايبوجرافي عربي ضخم بدون صناديق فوق 12 مشهد نوستالجيا وحرمين — «ذكي حسب الشيخ» يطابق المشهد تلقائياً مع مدرسة القارئ.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraftConfig((p) => ({ ...p, thumbnailStyle: "smart_sheikh" }))}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-black border transition ${
                        (draftConfig.thumbnailStyle || "smart_sheikh") === "smart_sheikh" ||
                        draftConfig.thumbnailStyle === "auto"
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-secondary text-foreground border-border hover:border-primary/50"
                      }`}
                    >
                      ذكي حسب الشيخ (12 مشهد)
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {VIRAL_THUMB_PRESETS.map((preset) => {
                      const active = (draftConfig.thumbnailStyle || "smart_sheikh") === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setDraftConfig((p) => ({ ...p, thumbnailStyle: preset.id }))}
                          className={`group relative rounded-xl overflow-hidden border text-right transition ${
                            active
                              ? "border-primary ring-2 ring-primary/35"
                              : "border-border hover:border-primary/50"
                          }`}
                        >
                          <img
                            src={preset.img}
                            alt={preset.label}
                            className="w-full h-16 object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="px-2 py-1 bg-card text-[10px] font-black text-foreground truncate">
                            {preset.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Connection IDs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-muted-foreground block">
                      Zernio YouTube Account ID
                    </label>
                    <input
                      type="text"
                      value={draftConfig.zernioYouTubeAccountId || ""}
                      onChange={(e) =>
                        setDraftConfig((p) => ({
                          ...p,
                          zernioYouTubeAccountId: e.target.value,
                        }))
                      }
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-mono text-foreground outline-none focus:border-primary"
                      dir="ltr"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-muted-foreground block">
                      YouTube Channel ID
                    </label>
                    <input
                      type="text"
                      value={draftConfig.youtubeChannelId || ""}
                      onChange={(e) =>
                        setDraftConfig((p) => ({
                          ...p,
                          youtubeChannelId: e.target.value,
                        }))
                      }
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-mono text-foreground outline-none focus:border-primary"
                      dir="ltr"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-muted-foreground block">
                      رابط سيرفر الرندر (HF Space)
                    </label>
                    <input
                      type="text"
                      value={draftConfig.renderServerUrl || ""}
                      onChange={(e) =>
                        setDraftConfig((p) => ({
                          ...p,
                          renderServerUrl: e.target.value,
                        }))
                      }
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-mono text-foreground outline-none focus:border-primary"
                      dir="ltr"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-muted-foreground block">
                      رابط Cloudflare Worker (yaqeen-autopublish)
                    </label>
                    <input
                      type="text"
                      placeholder="https://yaqeen-autopublish.xxx.workers.dev"
                      value={draftConfig.workerUrl || ""}
                      onChange={(e) =>
                        setDraftConfig((p) => ({ ...p, workerUrl: e.target.value }))
                      }
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-mono text-foreground outline-none focus:border-primary"
                      dir="ltr"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSaveConfig()}
                    disabled={busyAction !== null}
                    className="px-5 py-2.5 rounded-xl bg-primary hover:brightness-110 text-primary-foreground text-xs font-black flex items-center gap-2 transition active:scale-95 disabled:opacity-50"
                  >
                    {busyAction === "save_config" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    <span>حفظ جميع الإعدادات</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePingWorker}
                    disabled={busyAction !== null}
                    className="px-4 py-2.5 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-xs font-black text-foreground flex items-center gap-2 transition active:scale-95"
                  >
                    {busyAction === "ping" ? (
                      <Loader2 className="w-4 h-4 animate-spin text-primary" />
                    ) : (
                      <Cloud className="w-4 h-4 text-accent" />
                    )}
                    <span>فحص اتصال Cloudflare Worker</span>
                  </button>

                  {workerPing && (
                    <span
                      className={`text-xs font-bold ${
                        workerPing.ok ? "text-primary" : "text-destructive"
                      }`}
                    >
                      {workerPing.ok
                        ? `متصل (${workerPing.latencyMs}ms · ${workerPing.cairoNow})`
                        : workerPing.error || "غير متصل"}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Cloudflare Worker Setup + Env Status + Heartbeat Logs */}
            <div className="lg:col-span-5 space-y-4">
              {/* Env Health */}
              <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                <h3 className="text-xs font-black text-foreground flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  حالة الربط والمفاتيح السرية
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    {
                      label: "ZERNIO_API_KEY (النشر وجلب المشاهدات)",
                      ok: data?.envStatus.zernioConfigured,
                    },
                    {
                      label: "CRON_SECRET (تأمين Cloudflare Worker)",
                      ok: data?.envStatus.cronSecretConfigured,
                    },
                    {
                      label: "RENDER_API_KEY (سيرفر الرندر — اختياري)",
                      ok: data?.envStatus.renderApiKeyConfigured,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-secondary/50 border border-border text-xs"
                    >
                      <span className="font-bold text-foreground">{item.label}</span>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                          item.ok
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                        }`}
                      >
                        {item.ok ? "جاهز" : "مطلوب ضبطه"}
                      </span>
                    </div>
                  ))}
                </div>

                {/* One-minute Cloudflare Worker Deploy Guide */}
                <div className="rounded-xl bg-secondary/40 border border-border p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-foreground flex items-center gap-1.5">
                      <Cloud className="w-3.5 h-3.5 text-accent" />
                      أوامر نشر Cloudflare Worker (workers/yaqeen-autopublish)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(workerDeployCommands);
                        setCopiedCmd(true);
                        setTimeout(() => setCopiedCmd(false), 2000);
                      }}
                      className="text-[10px] font-black text-primary flex items-center gap-1"
                    >
                      {copiedCmd ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedCmd ? "تم النسخ" : "نسخ"}</span>
                    </button>
                  </div>
                  <pre
                    className="text-[10.5px] font-mono bg-background border border-border rounded-lg p-2.5 overflow-x-auto text-foreground leading-relaxed"
                    dir="ltr"
                  >
                    {workerDeployCommands}
                  </pre>
                </div>
              </div>

              {/* Recent Cloudflare Worker Heartbeat Logs */}
              <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                <h3 className="text-xs font-black text-foreground flex items-center gap-2">
                  <Activity className="w-4 h-4 text-primary" />
                  آخر نبضات Cloudflare Worker (كل 15 دقيقة)
                </h3>
                <div className="space-y-1.5 max-h-[260px] overflow-y-auto no-scrollbar">
                  {(data?.workerLogs || []).length === 0 ? (
                    <p className="text-xs text-muted-foreground py-6 text-center">
                      لا توجد نبضات مسجلة بعد — اضغط «تشغيل نبضة الآن» أو انشر الـ Worker.
                    </p>
                  ) : (
                    (data?.workerLogs || []).slice(0, 12).map((log) => (
                      <div
                        key={log.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-secondary/40 border border-border text-[11px]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                          <span className="font-mono font-bold text-foreground">
                            {log.cairoDisplay}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-card border border-border text-muted-foreground">
                            {log.source === "cloudflare_cron" ? "Cron" : "يدوي"}
                          </span>
                        </div>
                        <span className="text-[10px] font-bold text-muted-foreground shrink-0">
                          بدأ {log.triggeredCount || 0} · نُشر {log.polled?.published || 0}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            TAB 2: BEST PUBLISH TIME INTELLIGENCE (24-HOUR CAIRO HEATMAP)
           ════════════════════════════════════════════════════════════════ */}
        {activeTab === "best_time" && (
          <div className="space-y-5">
            <div className="bg-card border border-border rounded-2xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-foreground">
                    خريطة أداء القناة على مدار 24 ساعة (توقيت القاهرة)
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    تجمع بين الأداء الفعلي لفيديوهاتك المنشورة + إشارات Zernio Best-Time لتحديد أقوى ساعة للشورتس وأقوى ساعة للفيديو العرضي.
                  </p>
                </div>

                <div className="flex items-center bg-secondary p-1 rounded-xl border border-border gap-1">
                  {[
                    { id: "all", label: "الكل" },
                    { id: "portrait", label: "طولي 9:16" },
                    { id: "landscape", label: "عرضي 16:9" },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setChartFormat(f.id as any)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black transition ${
                        chartFormat === f.id
                          ? "bg-card text-primary border border-border shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 24-Hour Vertical Bar Chart */}
              <div className="overflow-x-auto pb-2">
                <div
                  className="min-w-[680px] grid gap-1.5 items-end h-56 pt-6 px-2 bg-secondary/25 rounded-2xl border border-border"
                  style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}
                >
                  {hourly.map((b) => {
                    const metric =
                      chartFormat === "portrait"
                        ? Math.max(b.avgPortraitViews, b.zernioSignalScore)
                        : chartFormat === "landscape"
                        ? Math.max(b.avgLandscapeViews, b.zernioSignalScore)
                        : Math.max(b.combinedScore, b.avgViews);
                    const pct = Math.max(6, Math.round((metric / maxChartMetric) * 100));
                    const isBestPortrait = b.hourCairo === report?.recommendedPortraitHour;
                    const isBestLandscape = b.hourCairo === report?.recommendedLandscapeHour;
                    return (
                      <div
                        key={b.hourCairo}
                        className="flex flex-col items-center justify-end h-full gap-1.5 group"
                        title={`${formatHourAr(b.hourCairo)} | فيديوهات: ${b.videoCount} | متوسط المشاهدات: ${b.avgViews} | Zernio: ${b.zernioSignalScore}%`}
                      >
                        <span className="text-[9px] font-mono font-black text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
                          {b.avgViews > 0 ? b.avgViews : b.zernioSignalScore}
                        </span>
                        <div
                          className={`w-full rounded-t-md transition-all duration-500 ${
                            isBestPortrait
                              ? "bg-primary shadow-sm"
                              : isBestLandscape
                              ? "bg-accent shadow-sm"
                              : b.videoCount > 0 || b.zernioSignalScore > 0
                              ? "bg-primary/45 group-hover:bg-primary/80"
                              : "bg-border/70"
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                        <span className="text-[9px] font-bold text-muted-foreground pb-1">
                          {formatHourShort(b.hourCairo)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Legend + One-Click Apply Recommended */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                <div className="flex items-center gap-4 text-xs font-bold">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-primary inline-block" />
                    أفضل ساعة للطولي 9:16 ({formatHourAr(report?.recommendedPortraitHour ?? 12)})
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded bg-accent inline-block" />
                    أفضل ساعة للعرضي 16:9 ({formatHourAr(report?.recommendedLandscapeHour ?? 20)})
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleSaveConfig({
                      portraitHourCairo: report?.recommendedPortraitHour ?? 12,
                      landscapeHourCairo: report?.recommendedLandscapeHour ?? 7,
                    })
                  }
                  disabled={busyAction !== null}
                  className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-black hover:brightness-110 transition active:scale-95"
                >
                  اعتماد أفضل وقتين تلقائياً للجدول اليومي
                </button>
              </div>
            </div>

            {/* Research-Backed MENA + Channel Data Publish Time Playbook */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-foreground">
                    دليل أفضل أوقات النشر لكل نوع فيديو (دراسة 2026 + بيانات قناتك الفعلية)
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    مبني على تحليل سلوك جمهور القرآن في مصر والسعودية + بيانات الـ 28 فيديو المنشورة على قناتك (@yaqeenalquran1).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleSaveConfig({
                      portraitHourCairo: 12,
                      landscapeHourCairo: 7,
                      minGapHours: 4,
                    })
                  }
                  disabled={busyAction !== null}
                  className="px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-black hover:brightness-110 transition active:scale-95"
                >
                  تطبيق التوقيت المثالي (طولي 12 م + عرضي 7 ص)
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Shorts 9:16 Research Card */}
                <div className="rounded-xl bg-secondary/35 border border-border p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-primary flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4" />
                      فيديو طولي Shorts (9:16 — آيات قصيرة مؤثرة)
                    </span>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-primary/15 text-primary">
                      الذروة #1: 12:00 م
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-[11.5px] text-foreground/90 leading-relaxed">
                    <li>• <strong>12:00 ظهراً القاهرة (1 م السعودية):</strong> أعلى معدل تفاعل على قناتك (تقييم 91، متوسط 674 مشاهدة و115 إعجاب) + يلحق استراحة الظهيرة وفهرسة الشورتس قبل ذروة العصر.</li>
                    <li>• <strong>07:00 مساءً القاهرة (19:00):</strong> ثاني أقوى ساعة للشورتس على قناتك (1,081 مشاهدة و90 إعجاب بنسبة تفاعل 8.4%).</li>
                    <li>• <strong>03:00–04:00 عصراً (15:00–16:00):</strong> مثالي للمواصلات والعودة من العمل/الجامعة.</li>
                    <li className="text-muted-foreground">• تجنّب: 10 صباحاً و 12–2 منتصف الليل (أقل انتشار).</li>
                  </ul>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setExpName("اختبار أفضل ساعة شورتس 9:16");
                        setExpFormat("portrait");
                        setExpHours([12, 15, 16, 19]);
                        setExpTrials(2);
                        setActiveTab("experiments");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-primary/12 text-primary text-[11px] font-black hover:bg-primary/20 transition"
                    >
                      تجهيز تجربة A/B للشورتس [12م، 3ع، 4ع، 7م]
                    </button>
                  </div>
                </div>

                {/* Long 16:9 Research Card */}
                <div className="rounded-xl bg-secondary/35 border border-border p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-accent flex items-center gap-1.5">
                      <Monitor className="w-4 h-4" />
                      فيديو عرضي طويل (16:9 — سور وتلاوات كاملة)
                    </span>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-accent/15 text-accent">
                      الذروة #1: 07:00 ص
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-[11.5px] text-foreground/90 leading-relaxed">
                    <li>• <strong>07:00 صباحاً القاهرة (8 ص السعودية):</strong> قبل ساعة من أقوى ذروة في تاريخ قناتك (5,033 مشاهدة لتلاوة سورة يوسف الساعة 8 ص) + يلتقط مستمعي الصباح وسورة الكهف يوم الجمعة.</li>
                    <li>• <strong>04:00 عصراً (16:00):</strong> فترة سكينة ما قبل المغرب (حققت 533 مشاهدة).</li>
                    <li>• <strong>10:00–11:00 مساءً (22:00–23:00):</strong> ذروة الاستماع للقرآن قبل النوم (حققت تلاوات البقرة والإسراء 486 و423 مشاهدة).</li>
                    <li className="text-muted-foreground">• ملاحظة رمضان: تتحول الذروة إلى 9:00 م – 2:00 ص (السحور).</li>
                  </ul>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setExpName("اختبار أفضل ساعة عرضي 16:9");
                        setExpFormat("landscape");
                        setExpHours([7, 8, 16, 23]);
                        setExpTrials(2);
                        setActiveTab("experiments");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-accent/15 text-accent text-[11px] font-black hover:bg-accent/25 transition"
                    >
                      تجهيز تجربة A/B للعرضي [7ص، 8ص، 4ع، 11م]
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Top Performing Hours Table */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
              <h3 className="text-xs font-black text-foreground">
                أعلى الساعات أداءً للقناة (حسب المشاهدات والتفاعل وإشارة Zernio)
              </h3>
              {(report?.topHoursOverall || []).length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  ستظهر الساعات الأعلى أداءً تلقائياً بمجرد نشر الفيديوهات ومزامنة مشاهداتها من Zernio.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-right">
                    <thead className="text-[11px] text-muted-foreground border-b border-border">
                      <tr>
                        <th className="py-2.5 px-3">الساعة (القاهرة)</th>
                        <th className="py-2.5 px-3">عدد الفيديوهات</th>
                        <th className="py-2.5 px-3">متوسط المشاهدات</th>
                        <th className="py-2.5 px-3">التفاعل</th>
                        <th className="py-2.5 px-3">إشارة Zernio</th>
                        <th className="py-2.5 px-3">النقاط الكلية</th>
                        <th className="py-2.5 px-3">تطبيق سريع</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {report!.topHoursOverall.map((row, idx) => (
                        <tr key={row.hourCairo} className="hover:bg-secondary/30">
                          <td className="py-3 px-3 font-black text-foreground">
                            #{idx + 1} · {formatHourAr(row.hourCairo)}
                          </td>
                          <td className="py-3 px-3 font-mono font-bold">{row.videoCount}</td>
                          <td className="py-3 px-3 font-mono font-black text-primary">
                            {row.avgViews.toLocaleString("en-US")}
                          </td>
                          <td className="py-3 px-3 font-mono">{row.avgEngagementRate}%</td>
                          <td className="py-3 px-3 font-mono">{row.zernioSignalScore}/100</td>
                          <td className="py-3 px-3 font-mono font-black text-accent">
                            {row.combinedScore}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSaveConfig({ portraitHourCairo: row.hourCairo })
                                }
                                className="px-2 py-1 rounded-lg bg-primary/12 text-primary text-[10px] font-black hover:bg-primary/20"
                              >
                                للطولي
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSaveConfig({ landscapeHourCairo: row.hourCairo })
                                }
                                className="px-2 py-1 rounded-lg bg-accent/15 text-accent text-[10px] font-black hover:bg-accent/25"
                              >
                                للعرضي
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            TAB 3: MULTI-TIME A/B EXPERIMENT LAB
           ════════════════════════════════════════════════════════════════ */}
        {activeTab === "experiments" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Create Experiment Card */}
            <form
              onSubmit={handleCreateExperiment}
              className="lg:col-span-5 bg-card border border-border rounded-2xl p-5 space-y-4 h-fit"
            >
              <div>
                <h2 className="text-sm font-black text-foreground flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-primary" />
                  إنشاء تجربة اختبار أوقات النشر
                </h2>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  اختر من 2 إلى 6 ساعات مختلفة بتوقيت القاهرة — سيقوم Cloudflare Worker بتوزيع النشر اليومي بالتناوب بينها ثم يحسب الساعة الفائزة بأعلى مشاهدات وتفاعل.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-muted-foreground block">
                  اسم التجربة
                </label>
                <input
                  type="text"
                  placeholder="مثال: اختبار ذروة الشورتس (الظهر مقابل المساء)"
                  value={expName}
                  onChange={(e) => setExpName(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-muted-foreground block">
                    نوع الفيديو المختبر
                  </label>
                  <select
                    value={expFormat}
                    onChange={(e) => setExpFormat(e.target.value as VideoFormat)}
                    className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-xs font-black text-foreground outline-none focus:border-primary"
                  >
                    <option value="portrait">طولي 9:16 (Shorts)</option>
                    <option value="landscape">عرضي 16:9 (فيديو طويل)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-muted-foreground block">
                    عدد المحاولات لكل ساعة
                  </label>
                  <select
                    value={expTrials}
                    onChange={(e) => setExpTrials(Number(e.target.value))}
                    className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-xs font-black text-foreground outline-none focus:border-primary"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} فيديوهات / ساعة
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Presets */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-muted-foreground block">
                  قوالب أوقات سريعة
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "الظهر / العصر / المساء", hours: [12, 16, 20, 22] },
                    { label: "الفجر / الظهر / المغرب / الليل", hours: [6, 12, 18, 23] },
                    { label: "ذروة المساء فقط", hours: [19, 20, 21, 22, 23] },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setExpHours(p.hours)}
                      className="px-2.5 py-1 rounded-lg bg-secondary hover:bg-secondary/80 border border-border text-[10px] font-bold text-foreground"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 24-Hour Chip Picker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-muted-foreground">
                    اختر الساعات المرشحة (2 إلى 6 ساعات)
                  </span>
                  <span className="font-mono font-black text-primary">
                    {expHours.length} / 6
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {Array.from({ length: 24 }, (_, h) => {
                    const selected = expHours.includes(h);
                    return (
                      <button
                        key={h}
                        type="button"
                        onClick={() => {
                          if (selected) {
                            setExpHours((prev) => prev.filter((x) => x !== h));
                          } else if (expHours.length < 6) {
                            setExpHours((prev) => [...prev, h].sort((a, b) => a - b));
                          }
                        }}
                        className={`py-2 rounded-lg text-[10.5px] font-black border transition ${
                          selected
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-secondary/40 text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        {formatHourShort(h)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={busyAction !== null || expHours.length < 2}
                className="w-full py-3 rounded-xl bg-primary hover:brightness-110 text-primary-foreground font-black text-xs flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
              >
                {busyAction === "create_exp" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FlaskConical className="w-4 h-4" />
                )}
                <span>
                  بدء التجربة ({expHours.length * expTrials} فيديو إجمالي)
                </span>
              </button>
            </form>

            {/* Active & Completed Experiments List */}
            <div className="lg:col-span-7 space-y-4">
              {(data?.experiments || []).length === 0 ? (
                <div className="bg-card border border-border rounded-2xl p-10 text-center space-y-2">
                  <FlaskConical className="w-10 h-10 text-muted-foreground/30 mx-auto" />
                  <h3 className="text-sm font-black text-foreground">
                    لا توجد تجارب أوقات نشر حتى الآن
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    أنشئ تجربتك الأولى من النموذج المجاور لاكتشاف أقوى ساعة تجلب مشاهدات لقناتك.
                  </p>
                </div>
              ) : (
                (data?.experiments || []).map((exp) => {
                  const totalTarget = exp.candidateHours.length * exp.trialsPerHour;
                  const totalDone = Object.values(exp.slotStats || {}).reduce(
                    (s, x) => s + (x.trials || 0),
                    0
                  );
                  const pct = Math.min(100, Math.round((totalDone / Math.max(1, totalTarget)) * 100));

                  return (
                    <div
                      key={exp.id}
                      className="bg-card border border-border rounded-2xl p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-black text-foreground">{exp.name}</h3>
                            <span className="px-2 py-0.5 rounded-md bg-secondary border border-border text-[10px] font-black">
                              {exp.format === "portrait" ? "طولي 9:16" : "عرضي 16:9"}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                                exp.status === "active"
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : exp.status === "completed"
                                  ? "bg-accent/15 text-accent"
                                  : "bg-secondary text-muted-foreground"
                              }`}
                            >
                              {exp.status === "active"
                                ? "تجربة جارية"
                                : exp.status === "completed"
                                ? "مكتملة"
                                : "متوقفة مؤقتاً"}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground font-bold mt-1">
                            التقدم: {totalDone} / {totalTarget} فيديو ({pct}%)
                            {exp.winnerHour !== null && (
                              <span className="text-primary mr-2">
                                · المتصدر حالياً: {formatHourAr(exp.winnerHour)} (ثقة {exp.winnerConfidence}%)
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {exp.status !== "completed" && (
                            <button
                              type="button"
                              onClick={() =>
                                handleExperimentAction(exp.id, "set_status", {
                                  status: exp.status === "active" ? "paused" : "active",
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 border border-border text-[11px] font-black text-foreground"
                            >
                              {exp.status === "active" ? "إيقاف مؤقت" : "استئناف"}
                            </button>
                          )}
                          {exp.winnerHour !== null && (
                            <button
                              type="button"
                              onClick={() =>
                                handleExperimentAction(exp.id, "apply_winner", {
                                  hour: exp.winnerHour,
                                })
                              }
                              className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-[11px] font-black flex items-center gap-1"
                            >
                              <Trophy className="w-3.5 h-3.5" />
                              <span>اعتماد الفائز</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleExperimentAction(exp.id, "delete")}
                            className="p-1.5 rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20"
                            title="حذف التجربة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {/* Per-Hour Comparison Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {exp.candidateHours.map((h) => {
                          const s = exp.slotStats?.[String(h)];
                          const isWinner = exp.winnerHour === h && (s?.trials || 0) > 0;
                          return (
                            <div
                              key={h}
                              className={`p-3 rounded-xl border space-y-1.5 ${
                                isWinner
                                  ? "bg-primary/10 border-primary"
                                  : "bg-secondary/35 border-border"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-black text-foreground">
                                  {formatHourAr(h)}
                                </span>
                                {isWinner && <Trophy className="w-3.5 h-3.5 text-accent" />}
                              </div>
                              <div className="text-[11px] text-muted-foreground font-bold space-y-0.5">
                                <div className="flex justify-between">
                                  <span>المحاولات:</span>
                                  <span className="font-mono text-foreground">
                                    {s?.trials || 0}/{exp.trialsPerHour}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span>متوسط المشاهدات:</span>
                                  <span className="font-mono font-black text-primary">
                                    {(s?.avgViews || 0).toLocaleString("en-US")}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span>إعجاب / تعليق:</span>
                                  <span className="font-mono">
                                    {s?.totalLikes || 0} / {s?.totalComments || 0}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span>النقاط:</span>
                                  <span className="font-mono font-black text-accent">
                                    {s?.score || 0}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            TAB 4: COMPLETE VIDEO LEDGER & PERFORMANCE
           ════════════════════════════════════════════════════════════════ */}
        {activeTab === "videos" && (
          <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="ابحث بالعنوان أو اسم القارئ أو السورة..."
                  value={videoSearch}
                  onChange={(e) => setVideoSearch(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl pr-9 pl-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={videoFormatFilter}
                  onChange={(e) => setVideoFormatFilter(e.target.value as any)}
                  className="bg-secondary border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground outline-none"
                >
                  <option value="all">كل المقاسات</option>
                  <option value="portrait">طولي 9:16 (Shorts)</option>
                  <option value="landscape">عرضي 16:9 (طويل)</option>
                </select>
                <select
                  value={videoStatusFilter}
                  onChange={(e) => setVideoStatusFilter(e.target.value)}
                  className="bg-secondary border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground outline-none"
                >
                  <option value="all">كل الحالات</option>
                  <option value="published">منشور</option>
                  <option value="rendering">جاري الرندر</option>
                  <option value="failed">فشل</option>
                </select>
              </div>
            </div>

            {filteredJobs.length === 0 ? (
              <p className="text-xs text-muted-foreground py-12 text-center">
                لا توجد فيديوهات مطابقة حتى الآن — جرّب النشر التجريبي الفوري من تبويب «الجدول اليومي».
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="text-[11px] text-muted-foreground border-b border-border">
                    <tr>
                      <th className="py-2.5 px-3">الفيديو / السورة</th>
                      <th className="py-2.5 px-3">المقاس</th>
                      <th className="py-2.5 px-3">القارئ</th>
                      <th className="py-2.5 px-3">وقت النشر (القاهرة)</th>
                      <th className="py-2.5 px-3">الحالة</th>
                      <th className="py-2.5 px-3">المشاهدات</th>
                      <th className="py-2.5 px-3">التفاعل</th>
                      <th className="py-2.5 px-3">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredJobs.map((job) => (
                      <tr key={job.id} className="hover:bg-secondary/30 align-top">
                        <td className="py-3 px-3 max-w-[290px]">
                          <div className="flex items-start gap-2.5">
                            {job.thumbnailUrl && (
                              <a
                                href={job.thumbnailUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shrink-0 block rounded-lg overflow-hidden border border-border bg-secondary"
                                title="فتح الصورة المصغّرة"
                              >
                                <img
                                  src={job.thumbnailUrl}
                                  alt={job.surahName}
                                  className={
                                    job.format === "portrait"
                                      ? "w-9 h-14 object-cover"
                                      : "w-16 h-10 object-cover"
                                  }
                                />
                              </a>
                            )}
                            <div className="min-w-0">
                              <div className="font-black text-foreground line-clamp-1">
                                {job.title}
                              </div>
                              <div className="text-[10.5px] text-muted-foreground mt-0.5">
                                {job.surahName} ({job.startAyah}–{job.endAyah}) · {job.dateCairo}
                              </div>
                              {job.error && (
                                <div className="text-[10px] text-destructive font-bold mt-1 line-clamp-2">
                                  {job.error}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black ${
                              job.format === "portrait"
                                ? "bg-primary/12 text-primary"
                                : "bg-accent/15 text-accent"
                            }`}
                          >
                            {job.format === "portrait" ? (
                              <>
                                <Smartphone className="w-3 h-3" /> 9:16
                              </>
                            ) : (
                              <>
                                <Monitor className="w-3 h-3" /> 16:9
                              </>
                            )}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-bold text-foreground whitespace-nowrap">
                          {job.reciterName}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-mono text-[11px]">
                          {formatHourAr(job.actualPublishHourCairo ?? job.scheduledHourCairo)}
                          {job.experimentId && (
                            <span className="block text-[9.5px] text-primary font-sans font-bold">
                              تجربة A/B
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                              job.status === "published"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : job.status === "draft_ready"
                                ? "bg-primary/15 text-primary"
                                : job.status === "failed"
                                ? "bg-destructive/15 text-destructive"
                                : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                            }`}
                          >
                            {job.status === "published"
                              ? "منشور"
                              : job.status === "draft_ready"
                              ? "جاهز للمعاينة"
                              : job.status === "failed"
                              ? "فشل"
                              : `${job.renderProgress || 0}% · رندر`}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono font-black text-foreground whitespace-nowrap">
                          {(job.metrics?.views || 0).toLocaleString("en-US")}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-[11px] font-mono text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <span className="flex items-center gap-0.5">
                              <Heart className="w-3 h-3 text-primary" />
                              {job.metrics?.likes || 0}
                            </span>
                            <span className="flex items-center gap-0.5">
                              <MessageSquare className="w-3 h-3 text-accent" />
                              {job.metrics?.comments || 0}
                            </span>
                          </div>
                          <span className="text-[10px]">
                            {job.metrics?.engagementRate || 0}% · نقاط {job.metrics?.score || 0}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {job.youtubeUrl && (
                              <a
                                href={job.youtubeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-lg bg-secondary hover:bg-secondary/80 border border-border text-foreground"
                                title="فتح على يوتيوب"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {job.videoUrl && (
                              <button
                                type="button"
                                onClick={() => setPreviewJob(job)}
                                className="p-1.5 rounded-lg bg-secondary hover:bg-secondary/80 border border-border text-primary"
                                title="مشاهدة الفيديو والغلاف"
                              >
                                <Play className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {(job.status === "draft_ready" || (job.status === "failed" && job.videoUrl)) && (
                              <button
                                type="button"
                                onClick={() => handlePublishDraft(job.id)}
                                disabled={busyAction !== null}
                                className="px-2 py-1 rounded-lg bg-primary text-primary-foreground text-[10px] font-black flex items-center gap-1"
                                title="اعتماد ونشر على يوتيوب"
                              >
                                <Send className="w-3 h-3" />
                                <span>نشر</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteJob(job.id)}
                              className="p-1.5 rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20"
                              title="حذف السجل"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            TAB 5: COPYRIGHT-FREE LESSER-KNOWN RECITERS POOL (46+)
           ════════════════════════════════════════════════════════════════ */}
        {activeTab === "reciters" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 bg-card border border-border rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-black text-foreground">
                    قائمة الشيوخ غير المشهورين بدون حقوق ملكية ({data?.safeReciters.length ?? 46})
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    كل الروابط مفحوصة وموثّقة — يدور السيرفر بينهم تلقائياً فلا يتكرر شيخ واحد أبداً.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveConfig({
                        enabledReciterIds: (data?.safeReciters || []).map((r) => r.id),
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-primary/12 text-primary text-[11px] font-black border border-primary/25"
                  >
                    تفعيل الكل
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="ابحث باسم الشيخ أو الدولة..."
                    value={reciterSearch}
                    onChange={(e) => setReciterSearch(e.target.value)}
                    className="w-full bg-background border border-border rounded-xl pr-9 pl-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                  />
                </div>
                {[
                  { id: "all", label: "الكل" },
                  { id: "ayah", label: "آية بآية (9:16)" },
                  { id: "surah", label: "سور كاملة (16:9)" },
                  { id: "rare", label: "أصوات نادرة" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReciterFilter(f.id as any)}
                    className={`px-3 py-2 rounded-xl text-[11px] font-black border transition ${
                      reciterFilter === f.id
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-secondary/50 text-muted-foreground border-border hover:text-foreground"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[580px] overflow-y-auto no-scrollbar">
                {filteredReciters.map((r) => {
                  const enabled = (
                    draftConfig.enabledReciterIds ||
                    data?.config.enabledReciterIds ||
                    []
                  ).includes(r.id);
                  const stats = reciterStatsMap.get(r.id);
                  const isPlayingThis = playingReciterId === r.id;
                  const pinnedThumb =
                    (draftConfig.reciterThumbnailMap || data?.config.reciterThumbnailMap || {})[r.id] ||
                    "smart_sheikh";

                  return (
                    <div
                      key={r.id}
                      className={`p-3 rounded-xl border space-y-2 transition ${
                        enabled
                          ? "bg-secondary/45 border-border"
                          : "bg-background border-border/50 opacity-55"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleAudioPreview(r)}
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition ${
                              isPlayingThis
                                ? "bg-primary text-primary-foreground"
                                : "bg-card border border-border text-primary hover:bg-primary/10"
                            }`}
                            title="سماع عينة صوتية"
                          >
                            {isPlayingThis ? (
                              <Pause className="w-4 h-4 fill-current" />
                            ) : (
                              <Play className="w-4 h-4 fill-current mr-0.5" />
                            )}
                          </button>

                          <div className="min-w-0">
                            <div className="text-xs font-black text-foreground truncate">
                              {r.name}
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-bold mt-0.5 flex-wrap">
                              {r.country && <span>{r.country}</span>}
                              {r.supportsAyahByAyah && (
                                <span className="px-1.5 py-0.2 rounded bg-primary/12 text-primary">
                                  9:16
                                </span>
                              )}
                              {r.supportsFullSurah && (
                                <span className="px-1.5 py-0.2 rounded bg-accent/15 text-accent">
                                  16:9
                                </span>
                              )}
                              {stats && (
                                <span className="font-mono text-foreground">
                                  {stats.count} فيديو · {stats.views} مشاهدة
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleReciter(r.id)}
                          className={`w-10 h-5.5 rounded-full p-0.5 flex items-center transition-colors shrink-0 ${
                            enabled
                              ? "bg-primary justify-end"
                              : "bg-secondary border border-border justify-start"
                          }`}
                          title={enabled ? "إيقاف من الدوران" : "تفعيل في الدوران"}
                        >
                          <span className="w-4 h-4 rounded-full bg-white shadow-2xs" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 pt-1.5 border-t border-border/60">
                        <span className="text-[10px] font-bold text-muted-foreground shrink-0">
                          غلاف الشيخ:
                        </span>
                        <select
                          value={pinnedThumb}
                          onChange={(e) => handleSetReciterThumbnail(r.id, e.target.value)}
                          className="flex-1 bg-background border border-border rounded-lg px-2 py-1 text-[10.5px] font-bold text-foreground outline-none focus:border-primary"
                        >
                          <option value="smart_sheikh">ذكي تلقائي (حسب مدرسة الشيخ)</option>
                          {VIRAL_THUMB_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Add Custom Non-Copyright Reciter */}
            <form
              onSubmit={handleAddCustomReciter}
              className="lg:col-span-4 bg-card border border-border rounded-2xl p-5 space-y-3.5 h-fit"
            >
              <h3 className="text-sm font-black text-foreground flex items-center gap-2">
                <Plus className="w-4 h-4 text-primary" />
                إضافة شيخ جديد بدون حقوق
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                أضف أي قارئ إضافي من `mp3quran.net` أو `everyayah.com` ليدخل تلقائياً في دورة النشر اليومي.
              </p>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground block">
                  اسم الشيخ بالعربي *
                </label>
                <input
                  type="text"
                  required
                  placeholder="الشيخ ..."
                  value={newReciterName}
                  onChange={(e) => setNewReciterName(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground block">
                  رابط سيرفر mp3quran (للـ 16:9)
                </label>
                <input
                  type="text"
                  placeholder="cdn.mp3quran.net/audio/..."
                  value={newReciterServer}
                  onChange={(e) => setNewReciterServer(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-mono text-foreground outline-none focus:border-primary"
                  dir="ltr"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground block">
                  مجلد EveryAyah (للـ 9:16 آية بآية)
                </label>
                <input
                  type="text"
                  placeholder="Akram_AlAlaqimy_128kbps"
                  value={newReciterEA}
                  onChange={(e) => setNewReciterEA(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-mono text-foreground outline-none focus:border-primary"
                  dir="ltr"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-muted-foreground block">
                  الدولة (اختياري)
                </label>
                <input
                  type="text"
                  placeholder="مصر / السعودية / اليمن..."
                  value={newReciterCountry}
                  onChange={(e) => setNewReciterCountry(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                />
              </div>

              <button
                type="submit"
                disabled={busyAction !== null}
                className="w-full py-2.5 rounded-xl bg-primary hover:brightness-110 text-primary-foreground text-xs font-black transition active:scale-95 disabled:opacity-50"
              >
                {busyAction === "add_reciter" ? "جاري الإضافة..." : "إضافة للدوران التلقائي"}
              </button>
            </form>
          </div>
        )}
      </main>

      {/* ── INLINE CINEMA VIDEO & VIRAL THUMBNAIL PREVIEW MODAL ── */}
      {previewJob && (
        <div
          className="fixed inset-0 z-[2000] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPreviewJob(null)}
        >
          <div
            className="w-full max-w-4xl bg-card border border-border rounded-3xl overflow-hidden shadow-2xl max-h-[92dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-border bg-secondary/40">
              <div className="min-w-0">
                <h3 className="text-sm font-black text-foreground truncate">
                  {previewJob.title}
                </h3>
                <p className="text-[11px] text-muted-foreground font-bold mt-0.5">
                  سورة {previewJob.surahName} ({previewJob.startAyah}–{previewJob.endAyah}) · {previewJob.reciterName} ·{" "}
                  {previewJob.format === "landscape" ? "عرضي 16:9" : "طولي 9:16"} ·{" "}
                  {previewJob.backgroundOnly ? "بدون كلام (سينما صافي)" : "مع نص الآيات"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewJob(null)}
                className="p-2 rounded-xl bg-secondary hover:bg-secondary/80 border border-border text-foreground"
                aria-label="إغلاق المعاينة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Video Player */}
              <div className="md:col-span-7 space-y-2.5">
                <div className="text-xs font-black text-foreground flex items-center justify-between">
                  <span>الفيديو النهائي (MP4)</span>
                  {previewJob.videoUrl && (
                    <a
                      href={previewJob.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-primary hover:underline flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>فتح / تحميل MP4</span>
                    </a>
                  )}
                </div>
                {previewJob.videoUrl ? (
                  <video
                    key={previewJob.videoUrl}
                    src={previewJob.videoUrl}
                    poster={previewJob.thumbnailUrl || undefined}
                    controls
                    playsInline
                    className={`w-full rounded-2xl bg-black border border-border ${
                      previewJob.format === "portrait" ? "max-h-[58dvh] mx-auto" : "aspect-video"
                    }`}
                  />
                ) : (
                  <div className="aspect-video rounded-2xl bg-secondary border border-border flex items-center justify-center text-xs text-muted-foreground font-bold">
                    الفيديو لا يزال قيد الرندر...
                  </div>
                )}
              </div>

              {/* Thumbnail + Production Details + Actions */}
              <div className="md:col-span-5 space-y-4">
                {previewJob.thumbnailUrl && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-black text-foreground flex items-center justify-between">
                      <span>الصورة المصغّرة (Thumbnail)</span>
                      <a
                        href={previewJob.thumbnailUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-bold text-accent hover:underline"
                      >
                        فتح بالحجم الكامل
                      </a>
                    </div>
                    <img
                      src={previewJob.thumbnailUrl}
                      alt={previewJob.surahName}
                      className="w-full rounded-xl border border-border object-cover max-h-56 bg-black"
                    />
                  </div>
                )}

                <div className="rounded-xl bg-secondary/40 border border-border p-3.5 space-y-1.5 text-[11px] font-bold">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">الحالة:</span>
                    <span className="text-foreground">{previewJob.renderPhase || previewJob.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">عدد مشاهد الخلفية:</span>
                    <span className="font-mono text-foreground">{previewJob.backgroundUrls?.length || 1}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">ستايل الغلاف:</span>
                    <span className="font-mono text-foreground">{previewJob.thumbnailStyle || "auto"}</span>
                  </div>
                  {previewJob.youtubeUrl && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">رابط يوتيوب:</span>
                      <a
                        href={previewJob.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline truncate max-w-[180px]"
                      >
                        فتح على يوتيوب
                      </a>
                    </div>
                  )}
                </div>

                {(previewJob.status === "draft_ready" || (previewJob.status === "failed" && previewJob.videoUrl)) && (
                  <button
                    type="button"
                    onClick={() => handlePublishDraft(previewJob.id)}
                    disabled={busyAction !== null}
                    className="w-full py-3 rounded-xl bg-primary hover:brightness-110 text-primary-foreground text-xs font-black flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
                  >
                    {busyAction === `pub_${previewJob.id}` ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>اعتماد ونشر هذا الفيديو على يوتيوب الآن</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
