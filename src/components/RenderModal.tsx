"use client";

import React, { useState, useEffect, useRef } from "react";
import { Download, Loader2, CheckCircle2, AlertCircle, Play, Crown, Lock, Info, Zap, ChevronLeft, X, Clock, Video, Send, Tag, Shuffle, Copy, Check, ChevronDown, Scissors, Smartphone, Monitor, Cloud, Laptop } from "lucide-react";
import { useEditor } from "@/store/useEditor";
import { useSurahData } from "@/hooks/useSurahData";
import { RECITERS, getReciterEnglishName, getSheikhAsset } from "@/data/reciters";
import { getAudioUrl, fetchBatchVerseDurations, estimateVerseDurationFallback, findShortsOptimalEndAyah, getShortsDurationInfo } from "@/lib/quranUtils";
import { useCustomBackgrounds } from "@/hooks/useCustomBackgrounds";
import { db, auth } from "@/lib/firebase";
import { onAuthStateChanged, type User as FirebaseUser } from "firebase/auth";
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, getDocs, collection, addDoc } from "firebase/firestore";
import { incrementVideoRenderCount } from "@/lib/points";
import { generateIslamicSEO } from "@/lib/seoGenerator";
import surahsData from "@/data/surahs.json";


export function RenderModal({ isOpen, onClose, onOpenSubscription }: { 
  isOpen: boolean; 
  onClose: () => void;
  onOpenSubscription: () => void;
}) {
  const { state, updateState } = useEditor();
  const { data: surahData } = useSurahData(state.surahId);
  const { backgrounds, videos } = useCustomBackgrounds();
  
  const isRenderingRef = useRef(false);
  const isMountedRef = useRef(true);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeJobIdRef = useRef<string | null>(null);
  const activeAudiosRef = useRef<HTMLAudioElement[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const clearPollTimer = () => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeJobIdRef.current = null;
      isRenderingRef.current = false;
      clearPollTimer();
      activeAudiosRef.current.forEach(a => { try { a.pause(); a.src = ""; a.load(); a.remove(); } catch(e) {} });
      activeAudiosRef.current = [];
      if (audioCtxRef.current) { audioCtxRef.current.close().catch(() => {}); audioCtxRef.current = null; }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      activeJobIdRef.current = null;
      clearPollTimer();
    }
  }, [isOpen]);

  const [renderMode, setRenderMode] = useState<"browser" | "server">("server");
  const [status, setStatus] = useState<"idle" | "rendering" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const [progressPct, setProgressPct] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [renderedThumbnailUrl, setRenderedThumbnailUrl] = useState<string | null>(null);
  const [isDownloadingFile, setIsDownloadingFile] = useState(false);

  // Admin check (exact verified admin allowlist or custom admin claim)
  const [currentAuthUser, setCurrentAuthUser] = useState<FirebaseUser | null>(() => auth?.currentUser || null);
  const [hasAdminClaim, setHasAdminClaim] = useState(false);

  useEffect(() => {
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, (u) => {
      setCurrentAuthUser(u);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    let active = true;
    if (!currentAuthUser) {
      setHasAdminClaim(false);
      return;
    }
    currentAuthUser.getIdTokenResult()
      .then((res) => {
        if (active) setHasAdminClaim(res?.claims?.admin === true);
      })
      .catch(() => {
        if (active) setHasAdminClaim(false);
      });
    return () => { active = false; };
  }, [currentAuthUser]);

  const isAdmin = React.useMemo(() => {
    if (!currentAuthUser) return false;
    if (hasAdminClaim) return true;
    const email = (currentAuthUser.email || "").toLowerCase();
    const allowedAdminEmails = ["youssefosama@gmail.com", "youssef@yaqeen.app"];
    return Boolean(currentAuthUser.emailVerified && allowedAdminEmails.includes(email));
  }, [currentAuthUser, hasAdminClaim]);

  // TikTok Publishing States
  const [tiktokAccounts, setTiktokAccounts] = useState<any[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  // Unified Publishing Destination: "both" | "youtube" | "tiktok" (default to youtube)
  const [publishDestination, setPublishDestination] = useState<"both" | "youtube" | "tiktok">("youtube");
  const [tiktokCaption, setTiktokCaption] = useState("");
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledTime, setScheduledTime] = useState("");
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishSuccess, setPublishSuccess] = useState(false);
  const [publishError, setPublishError] = useState("");

  // Accounts & Metadata
  const [ytAccounts, setYtAccounts] = useState<any[]>([
    {
      id: "6a9cfafb77555aae01e37454",
      channelId: "UCN3RoN1VmXVeIQ5TmnVJ5uQ",
      channelTitle: "يقين القرآن",
      channelHandle: "@yaqeenalquran1",
    }
  ]);
  const [ytChannelId, setYtChannelId] = useState<string>("6a9cfafb77555aae01e37454");
  const [ytTitle, setYtTitle] = useState("");
  const [ytDescription, setYtDescription] = useState("");
  const [ytTags, setYtTags] = useState("");
  const [availableTitles, setAvailableTitles] = useState<string[]>([]);
  const [showTitlePicker, setShowTitlePicker] = useState<boolean>(false);
  const [allHashtags, setAllHashtags] = useState<string[]>([]);
  const [copiedTags, setCopiedTags] = useState<boolean>(false);

  // Live Duration Calculation for RenderModal (Exact — Batch API)
  const [modalVerseDurations, setModalVerseDurations] = useState<Record<string, number>>({});

  useEffect(() => {
    let isMounted = true;
    if (!isOpen || !surahData?.verses) return;

    const surahId = Number(state.surahId);
    if (!surahId || surahId <= 0) return;

    (async () => {
      try {
        const result = await fetchBatchVerseDurations(surahId, state.startAyah, state.endAyah, state.reciterId);
        if (!isMounted) return;

        const newDurations: Record<string, number> = {};
        for (const [ayahIdStr, dur] of Object.entries(result.durations)) {
          const cacheKey = `${state.reciterId}_${state.surahId}_${ayahIdStr}`;
          newDurations[cacheKey] = dur as number;
        }
        setModalVerseDurations(prev => ({ ...prev, ...newDurations }));
      } catch (e) {
        console.warn("[RenderModal] Batch duration fetch failed:", e);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [isOpen, state.surahId, state.startAyah, state.endAyah, state.reciterId, surahData]);

  const { modalTotalDuration, modalIsOverThreeMinutes, modalOptimalEndAyah, modalDurationInfo } = React.useMemo(() => {
    const versesInRange = surahData?.verses?.filter(v => v.id >= state.startAyah && v.id <= state.endAyah) || [];
    let sec = 0;
    if (versesInRange.length === 0) {
      sec = Math.max(1, state.endAyah - state.startAyah + 1) * (state.reciterId.includes("mjwd") ? 35 : 12);
    } else {
      versesInRange.forEach(v => {
        const cacheKey = `${state.reciterId}_${state.surahId}_${v.id}`;
        const measured = modalVerseDurations[cacheKey];
        if (measured) {
          sec += measured;
        } else {
          sec += estimateVerseDurationFallback(v.text, state.reciterId);
        }
      });
    }
    const info = getShortsDurationInfo(sec);
    const { optimalEndAyah: optEnd } = findShortsOptimalEndAyah(
      surahData?.verses || [],
      state.startAyah,
      state.reciterId,
      modalVerseDurations,
      179
    );

    return {
      modalTotalDuration: info.totalSeconds,
      modalIsOverThreeMinutes: info.isOverThreeMinutes,
      modalOptimalEndAyah: optEnd,
      modalDurationInfo: info,
    };
  }, [surahData, state.startAyah, state.endAyah, state.reciterId, modalVerseDurations]);

  useEffect(() => {
    if (isOpen && isAdmin && db) {
      // Fetch TikTok accounts
      getDocs(collection(db, "tiktok_accounts")).then((snap: any) => {
        const list: any[] = [];
        snap.forEach((d: any) => list.push(d.data()));
        setTiktokAccounts(list);
        if (list.length > 0) {
          setSelectedAccountId(list[0].id);
        } else {
          setSelectedAccountId("make_com");
        }
      }).catch((e: any) => {
        console.error("Error fetching tiktok accounts in modal:", e);
        setSelectedAccountId("make_com");
      });

      // Fetch YouTube accounts
      getDocs(collection(db, "youtube_accounts")).then((snap: any) => {
        if (!snap.empty) {
          const list: any[] = [];
          snap.forEach((d: any) => list.push({ id: d.id, ...d.data() }));
          setYtAccounts(list);
          if (list.length > 0) setYtChannelId(list[0].id);
        }
      }).catch(() => {});
    } else if (isOpen && isAdmin) {
      setSelectedAccountId("make_com");
    }
  }, [isOpen, isAdmin]);

  const lastVideoIdentityRef = useRef<string>("");

  const handleRegenerateSEO = (force = true) => {
    const surahEntry = surahsData.find(s => s.id.toString() === state.surahId?.toString());
    const surahName = surahData?.name || surahEntry?.name || "القرآن الكريم";
    const surahNumber = surahData?.id || surahEntry?.id || parseInt(state.surahId) || 1;
    const reciter = RECITERS.find(r => r.id === state.reciterId);

    const seo = generateIslamicSEO({
      surahName: surahName,
      surahNumber: surahNumber,
      reciterName: reciter?.name,
      reciterId: state.reciterId,
      startAyah: state.startAyah,
      endAyah: state.endAyah,
    });

    const titleList = (seo as any).titles || [seo.title];
    setAvailableTitles(titleList);
    setAllHashtags((seo as any).hashtags || []);

    if (force || !tiktokCaption) setTiktokCaption(seo.tiktokCaption);
    if (force || !ytTitle) setYtTitle(seo.title);
    if (force || !ytDescription) setYtDescription(seo.description);
    if (force || !ytTags) setYtTags(seo.tagsString);
  };

  const handleShuffleTitle = () => {
    if (!availableTitles.length) return;
    const currentIndex = availableTitles.indexOf(ytTitle);
    const nextIndex = (currentIndex + 1) % availableTitles.length;
    setYtTitle(availableTitles[nextIndex]);
  };

  const handleCopyTags = () => {
    if (!ytTags) return;
    navigator.clipboard.writeText(ytTags);
    setCopiedTags(true);
    setTimeout(() => setCopiedTags(false), 2000);
  };

  const handleAppendViralHashtags = () => {
    if (!allHashtags.length) return;
    const block = "\n\n" + allHashtags.join(" ");
    if (!ytDescription.includes(allHashtags[0])) {
      setYtDescription((prev) => prev.trim() + block);
    }
  };

  useEffect(() => {
    if (isOpen) {
      const currentIdentity = `${state.surahId}_${state.reciterId}_${state.startAyah || 1}_${state.endAyah || 1}`;
      if (lastVideoIdentityRef.current !== currentIdentity) {
        lastVideoIdentityRef.current = currentIdentity;
        // Video changed to a different Surah / Reciter / Ayah: force update all SEO fields!
        handleRegenerateSEO(true);
      }
    }
  }, [isOpen, state.surahId, state.reciterId, state.startAyah, state.endAyah, surahData]);

  const handleUnifiedPublish = async () => {
    if (!downloadUrl) {
      alert("لا يوجد فيديو لنشره");
      return;
    }
    if (isScheduled && !scheduledTime) {
      alert("يرجى تحديد وقت وتاريخ الجدولة.");
      return;
    }

    setIsPublishing(true);
    setPublishError("");
    setPublishSuccess(false);

    try {
      const adminToken = await auth.currentUser?.getIdToken();

      const surahEntry = surahsData.find(s => s.id.toString() === state.surahId?.toString());
      const sName = surahData?.name || surahEntry?.name || "القرآن الكريم";
      const sNumber = surahData?.id || surahEntry?.id || parseInt(state.surahId) || 1;
      const reciter = RECITERS.find(r => r.id === state.reciterId);
      const rName = reciter?.name || "";
      const ayahText = state.startAyah === state.endAyah ? `آية ${state.startAyah}` : `الآيات من ${state.startAyah} إلى ${state.endAyah}`;
      const defaultTitle = `سورة ${sName} - ${ayahText} - الشيخ ${rName} 📖`.trim();
      const defaultTags = ["قرآن", "قران كريم", "تلاوة قرآنية", `سورة ${sName}`, rName, "يقين القرآن", "Quran", "Islam"].filter(Boolean);

      const finalYtTitle = (ytTitle.trim() || defaultTitle).substring(0, 100);
      const finalYtTags = ytTags.trim() 
        ? ytTags.split(",").map((t: string) => t.trim()).filter(Boolean)
        : defaultTags;
      const finalYtTagsString = ytTags.trim() || defaultTags.join(", ");
      const finalYtDesc = ytDescription.trim() || tiktokCaption;
      const finalFirstComment = 
        `سبحان الله وبحمده، سبحان الله العظيم 🌸\n` +
        `لا تنسوا الإعجاب بالفيديو والاشتراك في القناة وتفعيل زر الجرس 🔔 لتصلكم التلاوات اليومية المباركة.\n` +
        `🔗 صمم فيديوهاتك القرآنية بنفسك مجاناً عبر موقع يقين القرآن:\n` +
        `https://yaqeenalquran.online`;
      const finalCaption = tiktokCaption.trim() || `${sName} - ${ayahText} بصوت ${rName} 📖\n#يقين_القران #قرآن`;

      if (publishDestination === "youtube") {
        // --- 1. YOUTUBE ONLY ---
        if (!finalYtTitle) {
          throw new Error("يرجى كتابة عنوان للفيديو");
        }

        const res = await fetch("/api/youtube/publish/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channelId: ytChannelId || ytAccounts[0]?.id || "6a9cfafb77555aae01e37454",
            videoUrl: downloadUrl,
            thumbnailUrl: renderedThumbnailUrl || undefined,
            title: finalYtTitle,
            description: finalYtDesc,
            tags: finalYtTags,
            firstComment: finalFirstComment,
            scheduledFor: isScheduled ? scheduledTime : null,
            adminToken,
            surahName: sName,
            surahNumber: sNumber,
            reciterName: rName,
            startAyah: state.startAyah,
            endAyah: state.endAyah,
          }),
        });

        const resData = await res.json();
        if (!res.ok) throw new Error(resData.error || "فشل نشر الفيديو على يوتيوب");
      } else if (publishDestination === "tiktok") {
        // --- 2. TIKTOK ONLY ---
        if (!finalCaption) {
          throw new Error("يرجى كتابة وصف للفيديو");
        }

        const res = await fetch("/api/tiktok/publish/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accountId: selectedAccountId || "6a4c75f09d9472faaea0b774",
            videoUrl: downloadUrl,
            thumbnailUrl: renderedThumbnailUrl || undefined,
            caption: finalCaption,
            scheduledFor: isScheduled ? scheduledTime : null,
            adminToken,
            publishToYouTube: false,
            title: finalYtTitle,
            tags: finalYtTags,
            tagsString: finalYtTagsString,
            description: finalYtDesc,
            firstComment: finalFirstComment,
            surahName: sName,
            surahNumber: sNumber,
            reciterName: rName,
            startAyah: state.startAyah,
            endAyah: state.endAyah,
          }),
        });

        const resData = await res.json();
        if (!res.ok) throw new Error(resData.error || "فشل نشر الفيديو على تيك توك");
      } else {
        // --- 3. BOTH PLATFORMS ---
        if (!finalCaption) {
          throw new Error("يرجى كتابة وصف لفيديو تيك توك");
        }

        const res = await fetch("/api/tiktok/publish/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accountId: selectedAccountId || "6a4c75f09d9472faaea0b774",
            videoUrl: downloadUrl,
            thumbnailUrl: renderedThumbnailUrl || undefined,
            caption: finalCaption,
            scheduledFor: isScheduled ? scheduledTime : null,
            adminToken,
            publishToYouTube: true,
            youtubeAccountId: ytChannelId || ytAccounts[0]?.id || "6a9cfafb77555aae01e37454",
            title: finalYtTitle,
            tags: finalYtTags,
            tagsString: finalYtTagsString,
            description: finalYtDesc,
            firstComment: finalFirstComment,
            surahName: sName,
            surahNumber: sNumber,
            reciterName: rName,
            startAyah: state.startAyah,
            endAyah: state.endAyah,
          }),
        });

        const resData = await res.json();
        if (!res.ok) throw new Error(resData.error || "فشل نشر الفيديو");
      }

      // Automatically add to Showcase collection on successful publish
      if (db && downloadUrl) {
        await addDoc(collection(db, "showcase"), {
          videoUrl: downloadUrl,
          userName: auth.currentUser?.displayName || "مشرف يقين",
          surahName: surahData?.name || sName || "تلاوة قرآنية",
          createdAt: serverTimestamp()
        }).catch((err) => {
          console.error("Failed to auto-add to showcase:", err);
        });
      }

      setPublishSuccess(true);
    } catch (e: any) {
      setPublishError(e.message || "حدث خطأ غير متوقع.");
    } finally {
      setIsPublishing(false);
    }
  };

  const [userPlan, setUserPlan] = useState<any>(null);
  const [isLimitReached, setIsLimitReached] = useState(false);
  const [cooldownTimeLeft, setCooldownTimeLeft] = useState<number | null>(null);
  
  const [renderConfig, setRenderConfig] = useState<{
    enabled: boolean;
    message: string;
    reason: string;
    allowPlans: string[];
  }>({ enabled: true, message: "", reason: "maintenance", allowPlans: ["free", "starter", "supporter", "premium"] });

  const isRenderDisabled = React.useMemo(() => {
    if (renderConfig.enabled) return false;
    if (isAdmin) return false;
    return true;
  }, [renderConfig, isAdmin]);

  useEffect(() => {
    if (isOpen) {
      fetchUserPlan();
    }
  }, [isOpen]);

  useEffect(() => {
    let timer: any = null;
    if (isOpen && isLimitReached && cooldownTimeLeft !== null && cooldownTimeLeft > 0) {
      timer = setInterval(() => {
        setCooldownTimeLeft(prev => {
          if (prev === null || prev <= 1) {
            clearInterval(timer);
            setIsLimitReached(false);
            return null;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isOpen, isLimitReached, cooldownTimeLeft]);

  const fetchUserPlan = async () => {
    const user = auth?.currentUser;
    
    let cooldownFree = 30;
    let cooldownStarter = 15;
    let cooldownSupporter = 10;
    let cooldownPremium = 5;

    if (db) {
      try {
        const pricingDoc = await getDoc(doc(db, "settings", "pricing"));
        if (pricingDoc.exists()) {
          const pData = pricingDoc.data();
          if (pData.cooldownFree !== undefined) cooldownFree = pData.cooldownFree;
          if (pData.cooldownStarter !== undefined) cooldownStarter = pData.cooldownStarter;
          if (pData.cooldownSupporter !== undefined) cooldownSupporter = pData.cooldownSupporter;
          if (pData.cooldownPremium !== undefined) cooldownPremium = pData.cooldownPremium;
        }
      } catch (err) {
        console.warn("Failed to load pricing/cooldown configurations:", err);
      }

      try {
        const configDoc = await getDoc(doc(db, "settings", "render_config"));
        if (configDoc.exists()) {
          const cData = configDoc.data();
          setRenderConfig({
            enabled: cData.enabled ?? true,
            message: cData.message ?? "",
            reason: cData.reason ?? "maintenance",
            allowPlans: cData.allowPlans ?? ["free", "starter", "supporter", "premium"]
          });
        }
      } catch (err) {
        console.warn("Failed to load render_config:", err);
      }
    }

    if (!user) {
      setUserPlan(null);
      setRenderMode("server");
      
      const lastGuestRenderStr = localStorage.getItem("last_guest_render_time");
      if (lastGuestRenderStr) {
        const lastGuestRender = parseInt(lastGuestRenderStr);
        const elapsedMinutes = (Date.now() - lastGuestRender) / (60 * 1000);
        if (elapsedMinutes < cooldownFree) {
          setIsLimitReached(true);
          setCooldownTimeLeft(Math.ceil(cooldownFree * 60 - (Date.now() - lastGuestRender) / 1000));
          return;
        }
      }
      setIsLimitReached(false);
      setCooldownTimeLeft(null);
      return;
    }

    if (!db) return;
    try {
      const s = await getDoc(doc(db, "users", user.uid));
      if (s.exists()) {
        const data = s.data();
        const plan = data.plan || "free";
        const count = data.videoRendersCount || 0;
        setUserPlan({ ...data, plan, count });

        let cooldownMinutes = cooldownFree;
        if (plan === "starter") cooldownMinutes = cooldownStarter;
        else if (plan === "supporter") cooldownMinutes = cooldownSupporter;
        else if (plan === "premium" || plan === "vip") cooldownMinutes = cooldownPremium;

        const totalPoints = data.totalPoints || 0;
        const email = (user.email || "").toLowerCase();
        const allowedAdminEmails = ["youssefosama@gmail.com", "youssef@yaqeen.app"];
        let tokenAdmin = hasAdminClaim;
        if (!tokenAdmin) {
          try {
            const tokenRes = await user.getIdTokenResult();
            tokenAdmin = tokenRes?.claims?.admin === true;
          } catch {}
        }
        const isBypassedUser =
          tokenAdmin ||
          Boolean(user.emailVerified && allowedAdminEmails.includes(email));

        if (isBypassedUser || totalPoints >= 10000) {
          setIsLimitReached(false);
          setCooldownTimeLeft(null);
          setRenderMode("server");
          return;
        }

        const lastRenderedAtVal = data.lastRenderedAt;
        if (lastRenderedAtVal) {
          const lastRenderTime = lastRenderedAtVal.toDate ? lastRenderedAtVal.toDate().getTime() : new Date(lastRenderedAtVal).getTime();
          const elapsedMinutes = (Date.now() - lastRenderTime) / (60 * 1000);
          if (elapsedMinutes < cooldownMinutes) {
            setIsLimitReached(true);
            setCooldownTimeLeft(Math.ceil(cooldownMinutes * 60 - (Date.now() - lastRenderTime) / 1000));
            return;
          }
        }

        setIsLimitReached(false);
        setCooldownTimeLeft(null);

        setRenderMode("server");
      }
    } catch (e) {
      console.error(e);
      setRenderMode("browser");
    }
  };

  const handleStart = async () => {
    if (renderMode === "server") handleServerRender();
    else handleBrowserRender();
  };

  const handleServerRender = async () => {
    if (!surahData || status === "rendering") return;
    setStatus("rendering");
    setMessage("جاري إرسال الطلب للسيرفر السحابي...");
    setProgressPct(5);

    try {
      const selectedReciter = RECITERS.find(r => r.id === state.reciterId);
      let quranComData: any = null;
      if (selectedReciter?.quranComId) {
        try {
          const res = await fetch(`https://api.quran.com/api/v4/quran/recitations/${selectedReciter.quranComId}?chapter_number=${state.surahId}`);
          if (res.ok) {
            quranComData = await res.json();
          }
        } catch(e) { console.warn("Failed to fetch premium sync data", e); }
      }

      const verses = surahData.verses
        .filter((v: any) => v.id >= state.startAyah && v.id <= state.endAyah)
        .map((v: any) => {
          let quranComVerse = null;
          if (quranComData?.audio_files) {
            const verseKey = `${state.surahId}:${v.id}`;
            quranComVerse = quranComData.audio_files.find((af:any) => af.verse_key === verseKey);
          }
          const premiumAudio = quranComVerse?.url 
            ? (quranComVerse.url.startsWith('http') 
                ? quranComVerse.url 
                : (quranComVerse.url.startsWith('//') 
                    ? `https:${quranComVerse.url}` 
                    : `https://verses.quran.com/${quranComVerse.url}`)) 
            : null;
            
          return {
            ...v,
            audio: getAudioUrl(Number(state.surahId), v.id, state.reciterId),
            words: quranComVerse?.words || undefined
          };
        });

      const isPlayerTemplate = ["dossary_player", "minshawi_player", "youssef_player", "basit_player"].includes(state.videoTemplate || "") || (state.videoTemplate || "").endsWith("_player");
      let finalBackgroundUrl = isPlayerTemplate ? "" : state.backgroundUrl;
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || window.location.origin;

      if (finalBackgroundUrl && finalBackgroundUrl.startsWith("/")) {
        finalBackgroundUrl = `${baseUrl.replace(/\/$/, "")}${finalBackgroundUrl}`;
      }
      if (finalBackgroundUrl && finalBackgroundUrl.includes("/api/background/")) {
        finalBackgroundUrl += (finalBackgroundUrl.includes("?") ? "&" : "?") + "direct=true";
      }

      // Format multi-background URLs if present
      const finalBackgroundUrls = (state.backgroundUrls || []).map(url => {
        let u = url;
        if (u.startsWith("/")) u = `${baseUrl.replace(/\/$/, "")}${u}`;
        if (u.includes("/api/background/")) u += (u.includes("?") ? "&" : "?") + "direct=true";
        return u;
      });

      const resolvedFit = state.aspectRatio === "16:9" ? "cover" : (state.backgroundFit === "cover" ? "cover" : "contain");

      const response = await fetch("https://yousef891238-render-server.hf.space/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        mode: "cors",
        body: JSON.stringify({
          surahName: surahData.name,
          verses,
          backgroundUrl: finalBackgroundUrl,
          backgroundUrls: finalBackgroundUrls.length > 0 ? finalBackgroundUrls : undefined,
          backgroundFit: resolvedFit,
          backgroundOnly: Boolean(state.backgroundOnly),
          aspectRatio: state.aspectRatio || "9:16",
          orientation: state.aspectRatio === "16:9" ? "landscape" : "portrait",
          width: state.aspectRatio === "16:9" ? 1920 : 720,
          height: state.aspectRatio === "16:9" ? 1080 : 1280,
          textColor: state.textColor,
          fontSize: state.fontSize,
          fontWeight: state.fontWeight,
          fontFamily: state.fontFamily || "Amiri",
          filter: state.filter || "none",
          overlay: state.overlay || "none",
          animation: state.animation || "fade",
          textPosition: state.textPosition || "center",
          textVerticalOffset: state.textVerticalOffset ?? 0,
          showVisualizer: state.showVisualizer ?? false,
          visualizerColor: state.visualizerColor ?? "#D4AF37",
          visualizerStyle: state.visualizerStyle ?? "bars",
          tiktokHandle: state.tiktokHandle ?? "",
          instaHandle: state.instaHandle ?? "",
          particles: state.particles ?? "none",
          userPlan: userPlan?.plan || "free",
           ayahDecoration: state.ayahDecoration || "bracket1",
          videoTemplate: state.videoTemplate || "default",
          reciterName: getReciterEnglishName(state.reciterId),
          reciterNameAr: RECITERS.find(r => r.id === state.reciterId)?.name || "",
          reciterId: state.reciterId,
          introThumbnail: true,
          introDurationSec: state.aspectRatio === "16:9" ? 1.8 : 1.0,
          verseRangeLabel: state.startAyah && state.endAyah ? `الآيات ${state.startAyah} - ${state.endAyah}` : "",
          showVerseText: state.showVerseText !== false,
          showDetoxTitle: state.showDetoxTitle !== false,
          detoxTitleText: state.detoxTitleText || "علاج التعفن الدماغي",
          showDetoxTimer: state.showDetoxTimer !== false,
          showDetoxProgressBar: state.showDetoxProgressBar !== false,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        const detailedMsg = errData.details?.join(" - ") || errData.error || "فشل التواصل مع سيرفر الرندرة";
        throw new Error(detailedMsg);
      }
      const { jobId } = await response.json();
      const startTime = Date.now();
      clearPollTimer();
      activeJobIdRef.current = jobId;

      // Log render job start to Firestore
      if (db) {
        try {
          const user = auth?.currentUser;
          const isVideoBg = !!state.backgroundUrl?.match(/\.(mp4|webm|mov)$/i);
          await setDoc(doc(db, "video_renders", jobId), {
            jobId,
            userId: user?.uid || "guest",
            userEmail: user?.email || "guest@guest.com",
            surahId: state.surahId,
            surahName: surahData.name,
            reciterId: state.reciterId,
            reciterName: getReciterEnglishName(state.reciterId),
            videoTemplate: state.videoTemplate || "default",
            backgroundUrl: state.backgroundUrl || "",
            isVideoBg,
            status: "rendering",
            createdAt: serverTimestamp(),
            completedAt: null,
            renderTime: 0,
            error: null,
            userPlan: userPlan?.plan || "free"
          });
        } catch (err) {
          console.error("Failed to create video_renders log:", err);
        }
      }

      if (!isMountedRef.current || activeJobIdRef.current !== jobId) return;
      setMessage("بدأت الرندرة في الخلفية. يمكنك الانتظار...");

      const MAX_TRANSIENT_RETRIES = 5;
      let transientErrorCount = 0;

      const scheduleNextPoll = (delayMs: number) => {
        if (!isMountedRef.current || activeJobIdRef.current !== jobId) return;
        clearPollTimer();
        pollTimerRef.current = setTimeout(checkStatus, delayMs);
      };

      const checkStatus = async () => {
        if (!isMountedRef.current || activeJobIdRef.current !== jobId) return;

        let jobData: any = null;
        try {
          const statusRes = await fetch(`https://yousef891238-render-server.hf.space/status/${jobId}`);
          if (!isMountedRef.current || activeJobIdRef.current !== jobId) return;

          if (!statusRes.ok) {
            transientErrorCount += 1;
            if (transientErrorCount <= MAX_TRANSIENT_RETRIES) {
              const backoffMs = Math.min(20000, 3000 * Math.pow(2, transientErrorCount - 1));
              setMessage(`انقطع الاتصال مؤقتاً بسيرفر الرندرة، جاري إعادة المحاولة (${transientErrorCount}/${MAX_TRANSIENT_RETRIES})...`);
              scheduleNextPoll(backoffMs);
              return;
            }
            activeJobIdRef.current = null;
            clearPollTimer();
            setStatus("error");
            setMessage(`تعذر متابعة حالة الفيديو من السيرفر (HTTP ${statusRes.status}). يرجى المحاولة مرة أخرى.`);
            return;
          }

          jobData = await statusRes.json();
          transientErrorCount = 0;
        } catch (netErr: any) {
          if (!isMountedRef.current || activeJobIdRef.current !== jobId) return;
          transientErrorCount += 1;
          if (transientErrorCount <= MAX_TRANSIENT_RETRIES) {
            const backoffMs = Math.min(20000, 3000 * Math.pow(2, transientErrorCount - 1));
            setMessage(`جاري إعادة الاتصال بسيرفر الرندرة (${transientErrorCount}/${MAX_TRANSIENT_RETRIES})...`);
            scheduleNextPoll(backoffMs);
            return;
          }
          activeJobIdRef.current = null;
          clearPollTimer();
          setStatus("error");
          setMessage(netErr?.message || "انقطع الاتصال بسيرفر الرندرة. يرجى المحاولة مرة أخرى.");
          return;
        }

        if (!isMountedRef.current || activeJobIdRef.current !== jobId) return;

        try {
          if (jobData.status === "processing" || jobData.status === "merging") {
            setProgressPct(jobData.progress || 5);
            setMessage(jobData.message || "جاري المعالجة...");

            if (db && jobData.status === "merging") {
              updateDoc(doc(db, "video_renders", jobId), {
                status: "merging"
              }).catch(() => {});
            }

            scheduleNextPoll(7000);
          } else if (jobData.status === "completed") {
            activeJobIdRef.current = null;
            clearPollTimer();
            const fullUrl = jobData.url.startsWith("http")
              ? jobData.url
              : `https://yousef891238-render-server.hf.space${jobData.url}`;
            const fullThumbUrl = jobData.thumbnailUrl
              ? (jobData.thumbnailUrl.startsWith("http")
                ? jobData.thumbnailUrl
                : `https://yousef891238-render-server.hf.space${jobData.thumbnailUrl}`)
              : null;
            setDownloadUrl(fullUrl);
            setRenderedThumbnailUrl(fullThumbUrl);
            setStatus("success");
            setProgressPct(100);
            setMessage("تم تجهيز الفيديو بنجاح! جاري فتح الفيديو في المتصفح...");

            try {
              window.open(fullUrl, "_blank");
            } catch (err) {
              console.log("Auto popup blocked by browser", err);
            }

            if (db) {
              try {
                await updateDoc(doc(db, "video_renders", jobId), {
                  status: "completed",
                  completedAt: serverTimestamp(),
                  renderTime: Math.round((Date.now() - startTime) / 1000)
                });
              } catch (err) {
                console.error("Failed to update video_renders log for success:", err);
              }
            }

            if (!auth?.currentUser) {
              localStorage.setItem("guest_video_renders", "1");
              localStorage.setItem("last_guest_render_time", Date.now().toString());
            } else {
              await incrementVideoRenderCount();
            }
          } else if (jobData.status === "failed") {
            activeJobIdRef.current = null;
            clearPollTimer();
            let detailStr = "";
            if (jobData.details) {
              if (jobData.details.audioUrl) detailStr += ` (الرابط: ${jobData.details.audioUrl})`;
              if (jobData.details.backgroundUrl) detailStr += ` (رابط الخلفية: ${jobData.details.backgroundUrl})`;
              if (jobData.details.error) detailStr += ` - التفاصيل: ${jobData.details.error}`;
            }
            const errMsg = jobData.message || jobData.error || "فشلت عملية الرندرة";
            const fullErrorText = `${errMsg}${detailStr}`;

            if (db) {
              try {
                await updateDoc(doc(db, "video_renders", jobId), {
                  status: "failed",
                  completedAt: serverTimestamp(),
                  error: fullErrorText,
                  phase: jobData.phase || "UNKNOWN",
                  details: jobData.details || {}
                });
              } catch (err) {
                console.error("Failed to update video_renders log for failure:", err);
              }
            }
            setStatus("error");
            setMessage(fullErrorText);
          } else {
            scheduleNextPoll(7000);
          }
        } catch (e: any) {
          if (!isMountedRef.current) return;
          activeJobIdRef.current = null;
          clearPollTimer();
          setStatus("error");
          setMessage(e.message || "خطأ أثناء متابعة حالة الفيديو");
        }
      };
      scheduleNextPoll(5000);
    } catch (e: any) {
      console.error(e);
      setStatus("error");
      setMessage(e.message || "حدث خطأ في السيرفر.");
    }
  };
  const handleDownloadFile = async () => {
    if (!downloadUrl) return;
    setIsDownloadingFile(true);
    try {
      const directUrl = `${downloadUrl}${downloadUrl.includes("?") ? "&" : "?"}download=true`;
      const res = await fetch(directUrl);
      if (!res.ok) throw new Error("فشل تنزيل الملف من السيرفر");
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `quran-video-${Date.now()}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    } catch (err) {
      console.warn("Blob download failed, falling back to direct navigation:", err);
      const fallbackUrl = `${downloadUrl}${downloadUrl.includes("?") ? "&" : "?"}download=true`;
      window.location.href = fallbackUrl;
    } finally {
      setIsDownloadingFile(false);
    }
  };

  const handleBrowserRender = async () => {
    if (!surahData || status === "rendering") return;
    if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
      setStatus("error");
      setMessage("متصفحك لا يدعم تسجيل الفيديو.");
      return;
    }
    
    isRenderingRef.current = true;
    activeAudiosRef.current = [];

    let audioCtx: AudioContext;
    try {
        audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        audioCtxRef.current = audioCtx;
        if (audioCtx.state === "suspended") await audioCtx.resume();
    } catch (e) {
        setStatus("error");
        setMessage("تعذر تشغيل معالج الصوت.");
        return;
    }

    setStatus("rendering");
    setMessage("جاري البدء وتجهيز الموارد...");
    setProgressPct(0);

    try {
      let bgVideo: HTMLVideoElement | null = null;
      let bgImage: HTMLImageElement | null = null;
      const canvas = canvasRef.current;
      if (!canvas) throw new Error("Canvas missing");
      const ctx = canvas.getContext("2d", { alpha: false })!;
      const isWide = state.aspectRatio === "16:9";
      canvas.width = isWide ? 1920 : 720;
      canvas.height = isWide ? 1080 : 1280;

      const verses = surahData.verses.filter((v: any) => v.id >= state.startAyah && v.id <= state.endAyah);
      const dest = audioCtx.createMediaStreamDestination();
      const canvasStream = canvas.captureStream(30);
      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ]);
      const isDossary = state.videoTemplate === "dossary_player";
      const isYoussef = state.videoTemplate === "youssef_player";
      const dossaryBgUrl = "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782871516/12_gahaqi.png";
      const youssefBgUrl = "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1783004228/Untitled_design_zawi7h.png";
      const actualBgUrl = isDossary ? dossaryBgUrl : (isYoussef ? youssefBgUrl : (state.backgroundUrl || ""));

      const isColorOrGradient = actualBgUrl.startsWith("color:") || actualBgUrl.startsWith("gradient:");
      const hasLoadableBgUrl = Boolean(actualBgUrl && actualBgUrl.trim().length > 0 && !isColorOrGradient);
      const isVideo = !isDossary && !isYoussef && hasLoadableBgUrl && (/\.(mp4|webm|mov|ogg|m4v|3gp|flv|avi)(\?.*|#.*)?$/i.test(actualBgUrl) || actualBgUrl.includes("video"));

      if (isVideo) bgVideo = await loadVideo(actualBgUrl);
      else if (hasLoadableBgUrl) bgImage = await loadImage(actualBgUrl);

      let templatePhoto: HTMLImageElement | null = null;
      let templateCalligraphy: HTMLImageElement | null = null;
      const isPlayerTemplate = ["dossary_player", "minshawi_player", "youssef_player", "basit_player"].includes(state.videoTemplate || "");

      if (isPlayerTemplate) {
        const sheikh = getSheikhAsset(state.reciterId || "");
        if (sheikh.photoUrl) {
          templatePhoto = await loadImage(sheikh.photoUrl);
        }
        if ((state.videoTemplate === "youssef_player" || state.videoTemplate === "basit_player") && sheikh.calligraphyUrl) {
          templateCalligraphy = await loadImage(sheikh.calligraphyUrl);
        }
      }

      if (!isRenderingRef.current) return;

      let mimeType = "video/webm";
      let options: any = { videoBitsPerSecond: 5000000 };

      if (typeof MediaRecorder.isTypeSupported === "function") {
        if (MediaRecorder.isTypeSupported("video/mp4;codecs=avc1.42E01E,mp4a.40.2")) {
          mimeType = "video/mp4;codecs=avc1.42E01E,mp4a.40.2";
        } else if (MediaRecorder.isTypeSupported("video/mp4")) {
          mimeType = "video/mp4";
        } else if (MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")) {
          mimeType = "video/webm;codecs=vp9,opus";
        } else if (MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")) {
          mimeType = "video/webm;codecs=vp8,opus";
        } else if (MediaRecorder.isTypeSupported("video/webm;codecs=vp9")) {
          mimeType = "video/webm;codecs=vp9";
        } else if (MediaRecorder.isTypeSupported("video/webm;codecs=vp8")) {
          mimeType = "video/webm;codecs=vp8";
        }
        options.mimeType = mimeType;
        console.log("[RenderModal] Browser rendering using mimeType:", mimeType);
      }

      const recorder = new MediaRecorder(combinedStream, options);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      recorder.start(100);

      const verseAudios = [];
      for (let v of verses) {
        if (!isRenderingRef.current) break;
        const audio = new Audio();
        audio.crossOrigin = "anonymous";
        audio.src = getAudioUrl(Number(state.surahId), v.id, state.reciterId);
        activeAudiosRef.current.push(audio);
        const loaded = await new Promise(r => { 
          audio.onloadedmetadata = () => r(true); 
          audio.onerror = () => r(false);
          setTimeout(() => r(false), 10000); 
        });
        verseAudios.push({ verse: v, audio, duration: loaded ? audio.duration : 5, failed: !loaded });
      }

      const totalDuration = verseAudios.reduce((a, b) => a + Number(b.duration), 0);
      let elapsed = 0;

      for (let i = 0; i < verseAudios.length; i++) {
        if (!isRenderingRef.current) break;
        const item = verseAudios[i];
        if (!item.failed) {
          const source = audioCtx.createMediaElementSource(item.audio);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          source.connect(analyser);
          analyser.connect(dest);
          try { await item.audio.play(); } catch(e) {}
          const startTime = Date.now();
          while (isRenderingRef.current && !item.audio.ended && (Date.now() - startTime) < (item.duration * 1000 + 1000)) {
            analyser.getByteFrequencyData(dataArray);
            const ayahProgress = item.audio.currentTime / item.duration;
            renderFrame(ctx, canvas, bgImage, bgVideo, item.verse, state, userPlan, ayahProgress, dataArray, surahData?.name || "", templatePhoto, templateCalligraphy, elapsed + item.audio.currentTime, totalDuration);
            const progress = Math.min(99, Math.round(((elapsed + item.audio.currentTime) / totalDuration) * 100));
            setProgressPct(progress);
            setMessage(`جاري التصميم: ${progress}%`);
            await new Promise(r => requestAnimationFrame(r));
          }
          item.audio.pause();
          source.disconnect();
          analyser.disconnect();
        } else {
          for (let s = 0; s < 5 * 30; s++) {
            if (!isRenderingRef.current) break;
            const ayahProgress = s / (5 * 30);
            renderFrame(ctx, canvas, bgImage, bgVideo, item.verse, state, userPlan, ayahProgress, null, surahData?.name || "", templatePhoto, templateCalligraphy, elapsed + (s/30), totalDuration);
            const progress = Math.min(99, Math.round(((elapsed + (s/30)) / totalDuration) * 100));
            setProgressPct(progress);
            await new Promise(r => setTimeout(r, 33));
          }
        }
        elapsed += item.duration;
      }

      recorder.stop();
      recorder.onstop = async () => {
        const recordedMime = recorder.mimeType || mimeType || "video/webm";
        const finalBlob = new Blob(chunks, { type: recordedMime });
        setDownloadUrl(URL.createObjectURL(finalBlob));
        setStatus("success");
        if (!auth?.currentUser) {
          localStorage.setItem("guest_video_renders", "1");
          localStorage.setItem("last_guest_render_time", Date.now().toString());
        } else {
          await incrementVideoRenderCount();
        }
      };
    } catch (e: any) {
      console.error(e);
      if (isRenderingRef.current) {
        setStatus("error");
        setMessage(e.message || "حدث خطأ غير متوقع");
      }
    }
  };

  const handleClose = () => {
    isRenderingRef.current = false;
    activeJobIdRef.current = null;
    clearPollTimer();
    activeAudiosRef.current.forEach(a => { try { a.pause(); a.src = ""; a.load(); a.remove(); } catch(e) {} });
    activeAudiosRef.current = [];
    if (audioCtxRef.current) { audioCtxRef.current.close().catch(() => {}); audioCtxRef.current = null; }
    onClose();
    setStatus("idle");
    setMessage("");
    setProgressPct(0);
    setDownloadUrl(null);
  };

  const drawCanvasGradient = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, gradientStr: string) => {
    const colors: string[] = [];
    const colorMatches = gradientStr.match(/#(?:[0-9a-fA-F]{3}){1,2}\b|rgba?\([^)]+\)/g);
    if (colorMatches && colorMatches.length > 0) {
      colors.push(...colorMatches);
    }
    
    if (colors.length === 0) {
      ctx.fillStyle = "#0c0d10";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return;
    }
    
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    colors.forEach((color, idx) => {
      grad.addColorStop(idx / (colors.length - 1), color);
    });
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const renderFrame = (
    ctx: CanvasRenderingContext2D, 
    canvas: HTMLCanvasElement, 
    bg: HTMLImageElement | null, 
    video: HTMLVideoElement | null, 
    verse: any, 
    state: any, 
    userPlan: any, 
    ayahProgress: number = 1, 
    freqData: Uint8Array | null = null,
    surahName: string = "",
    templatePhoto: HTMLImageElement | null = null,
    templateCalligraphy: HTMLImageElement | null = null,
    elapsedTime: number = 0,
    totalTime: number = 0
  ) => {
    ctx.save();
    
    // 1. Background & Filter
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Apply unified CSS filters matching VideoPreview and VideoComposition
    const filterMap: Record<string, string> = {
      none: "none",
      vintage: "sepia(0.5) contrast(1.1) brightness(0.9)",
      cool: "saturate(0.8) hue-rotate(20deg) brightness(1.05)",
      warm: "saturate(1.3) hue-rotate(-10deg) brightness(1.05)",
      bw: "grayscale(1) contrast(1.2)",
      dramatic: "contrast(1.4) brightness(0.7) saturate(1.2)",
      blur: "blur(20px) brightness(0.8)",
      invert: "invert(1) hue-rotate(180deg)",
      midnight: "brightness(0.5) contrast(1.3) saturate(0.7) hue-rotate(20deg)",
      oceanic: "hue-rotate(30deg) brightness(1.05) saturate(1.2) contrast(1.1)",
      sepia: "sepia(1) contrast(0.9) brightness(1.1)",
      saturated: "saturate(2.2) contrast(1.15)",
      cinematic: "contrast(1.25) brightness(0.85) saturate(1.1) sepia(0.15)",
      golden: "sepia(0.35) contrast(1.15) brightness(1.05) saturate(1.3) hue-rotate(-5deg)",
      teal_orange: "contrast(1.2) saturate(1.25) hue-rotate(-15deg) sepia(0.1) brightness(0.9)",
      noir: "grayscale(1) contrast(1.7) brightness(0.75)",
      dreamy: "saturate(0.95) brightness(1.15) contrast(0.9) blur(1.5px)",
      neon: "saturate(2) hue-rotate(60deg) brightness(1.25) contrast(1.1)",
      pastel: "saturate(0.65) brightness(1.2) contrast(0.95)",
      lut_autumn: "sepia(0.2) saturate(1.45) hue-rotate(-20deg) contrast(1.15) brightness(0.95)",
      lut_forest: "hue-rotate(50deg) saturate(1.25) contrast(1.2) brightness(0.85)",
      high_contrast: "contrast(1.5) saturate(1.35) brightness(1.1)",
      faded: "contrast(0.8) brightness(1.15) saturate(0.65)",
      vignette: "brightness(0.95) contrast(1.05)",
      cross_process: "contrast(1.35) saturate(1.15) hue-rotate(10deg) sepia(0.12)",
    };
    ctx.filter = filterMap[state.filter || "none"] || "none";

    // Proportional scaling factors for both 9:16 (720x1280) and 16:9 (1920x1080)
    const baseW = 720;
    const baseH = 1280;
    const uScale = Math.min(canvas.width / baseW, canvas.height / baseH);
    const scaleY = canvas.height / baseH;
    const offsetX = (canvas.width - baseW * uScale) / 2;
    const offsetY = (canvas.height - baseH * uScale) / 2;

    const formatClock = (secs: number) => {
      const safe = Math.max(0, Math.floor(Number.isFinite(secs) ? secs : 0));
      const m = Math.floor(safe / 60);
      const s = safe % 60;
      return `${m}:${s < 10 ? "0" : ""}${s}`;
    };

    if (state.videoTemplate === "minshawi_player") {
        ctx.fillStyle = "#383838";
        ctx.fillRect(0, 380 * scaleY, canvas.width, 520 * scaleY);
    } else if (state.videoTemplate === "dossary_player") {
        if (bg && bg.width > 0 && bg.height > 0) {
            const bandY = 380 * scaleY;
            const middleH = 520 * scaleY;
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, bandY, canvas.width, middleH);
            ctx.clip();
            const sc = Math.max(canvas.width / bg.width, middleH / bg.height);
            ctx.drawImage(bg, (canvas.width - bg.width * sc) / 2, bandY + (middleH - bg.height * sc) / 2, bg.width * sc, bg.height * sc);
            ctx.restore();
        }
    } else if (state.videoTemplate === "youssef_player") {
        if (bg && bg.width > 0 && bg.height > 0) {
            ctx.save();
            ctx.translate(offsetX, offsetY);
            ctx.scale(uScale, uScale);
            const cardX = 20;
            const cardY = 380;
            const cardW = 680;
            const cardH = 520;
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
                ctx.roundRect(cardX, cardY, cardW, cardH, 32);
            } else {
                ctx.rect(cardX, cardY, cardW, cardH);
            }
            ctx.closePath();
            ctx.clip();

            const sc = Math.max(cardW / bg.width, cardH / bg.height);
            ctx.drawImage(bg, cardX + (cardW - bg.width * sc) / 2, cardY + (cardH - bg.height * sc) / 2, bg.width * sc, bg.height * sc);
            ctx.restore();
        }
    } else if (state.videoTemplate === "basit_player") {
        ctx.fillStyle = "#c5beb8";
        ctx.fillRect(0, 380 * scaleY, canvas.width, 520 * scaleY);
    } else {
        const useContain = state.backgroundFit === "contain";
        if (state.backgroundUrl?.startsWith("color:")) {
            ctx.fillStyle = state.backgroundUrl.substring(6);
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        } else if (state.backgroundUrl?.startsWith("gradient:")) {
            drawCanvasGradient(ctx, canvas, state.backgroundUrl);
        } else if (video && video.videoWidth > 0 && video.videoHeight > 0) {
            const sc = useContain
              ? Math.min(canvas.width / video.videoWidth, canvas.height / video.videoHeight)
              : Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
            ctx.drawImage(video, (canvas.width - video.videoWidth * sc) / 2, (canvas.height - video.videoHeight * sc) / 2, video.videoWidth * sc, video.videoHeight * sc);
        } else if (bg && bg.width > 0 && bg.height > 0) {
            const sc = useContain
              ? Math.min(canvas.width / bg.width, canvas.height / bg.height)
              : Math.max(canvas.width / bg.width, canvas.height / bg.height);
            ctx.drawImage(bg, (canvas.width - bg.width * sc) / 2, (canvas.height - bg.height * sc) / 2, bg.width * sc, bg.height * sc);
        }
    }
    ctx.filter = "none"; // Reset filter for overlays and text

    // 2. Overlays (12 effects implemented in 2D Canvas)
    if (state.overlay === "dust") {
      ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
      for(let i=0; i<30; i++) {
        const x = (Math.sin(i * 1000 + Date.now()/2000) * 0.5 + 0.5) * canvas.width;
        const y = ((i * 50 - Date.now()/50) % canvas.height + canvas.height) % canvas.height;
        ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI*2); ctx.fill();
      }
    } else if (state.overlay === "rays") {
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, "rgba(212,175,55,0)");
      grad.addColorStop(0.5, "rgba(212,175,55,0.05)");
      grad.addColorStop(1, "rgba(212,175,55,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (state.overlay === "bokeh") {
      for(let i=0; i<10; i++) {
        const x = (Math.cos(i * 500 + Date.now()/3000) * 0.4 + 0.5) * canvas.width;
        const y = (Math.sin(i * 800 + Date.now()/4000) * 0.4 + 0.5) * canvas.height;
        const rad = 50 + Math.sin(Date.now()/2000 + i) * 20;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, "rgba(212,175,55,0.1)");
        g.addColorStop(1, "rgba(212,175,55,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x-rad, y-rad, rad*2, rad*2);
      }
    } else if (state.overlay === "snow") {
      ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
      for (let i = 0; i < 40; i++) {
        const x = ((Math.sin(i * 500 + Date.now() / 2500) * 80) + (i * 30)) % canvas.width;
        const y = ((i * 45 + Date.now() / 15) % (canvas.height + 40)) - 20;
        const r = (i % 3) + 1.5;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    } else if (state.overlay === "rain") {
      ctx.strokeStyle = "rgba(174, 194, 224, 0.35)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 50; i++) {
        const x = (i * 25 + Date.now() / 4) % (canvas.width + 100) - 50;
        const y = (i * 35 + Date.now() / 1.5) % (canvas.height + 100) - 50;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 10, y + 35);
        ctx.stroke();
      }
    } else if (state.overlay === "fireflies") {
      for (let i = 0; i < 20; i++) {
        const x = (Math.cos(i * 123 + Date.now() / 3000) * 0.45 + 0.5) * canvas.width;
        const y = (Math.sin(i * 456 + Date.now() / 2500) * 0.45 + 0.5) * canvas.height;
        const size = 3 + Math.sin(Date.now() / 1000 + i) * 1.5;
        if (size > 0.5) {
          ctx.save();
          ctx.shadowColor = "#D4AF37";
          ctx.shadowBlur = 10;
          ctx.fillStyle = "rgba(212, 175, 55, 0.8)";
          ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
    } else if (state.overlay === "smoke") {
      for (let i = 0; i < 6; i++) {
        const x = (Math.sin(i * 100 + Date.now() / 4000) * 0.35 + 0.5) * canvas.width;
        const y = canvas.height - ((i * 250 + Date.now() / 20) % (canvas.height + 300));
        const r = 120 + Math.sin(Date.now() / 3000 + i) * 40;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "rgba(255, 255, 255, 0.05)");
        g.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    } else if (state.overlay === "sparkle") {
      for (let i = 0; i < 15; i++) {
        const x = (Math.sin(i * 789) * 0.45 + 0.5) * canvas.width;
        const y = (Math.cos(i * 456) * 0.45 + 0.5) * canvas.height;
        const alpha = Math.max(0, Math.sin(Date.now() / 800 + i));
        if (alpha > 0.1) {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = "#FFD700";
          ctx.shadowColor = "#FFD700";
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.moveTo(x, y - 10);
          ctx.lineTo(x + 6, y);
          ctx.lineTo(x, y + 10);
          ctx.lineTo(x - 6, y);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    } else if (state.overlay === "film_grain") {
      ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
      for (let i = 0; i < 2000; i++) {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height;
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    } else if (state.overlay === "light_leak") {
      const time = Date.now() / 5000;
      const x = (Math.sin(time) * 0.2 + 0.1) * canvas.width;
      const y = (Math.cos(time * 0.7) * 0.2 + 0.1) * canvas.height;
      const r = canvas.width * 0.7;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(255, 99, 71, 0.25)");
      g.addColorStop(0.5, "rgba(255, 165, 0, 0.1)");
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    } else if (state.overlay === "aurora") {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = 0.25;
      const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
      grad.addColorStop(0, "rgba(0, 255, 136, 0.4)");
      grad.addColorStop(0.5, "rgba(0, 136, 255, 0.4)");
      grad.addColorStop(1, "rgba(200, 0, 255, 0.4)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let x = 0; x <= canvas.width; x += 20) {
        const y = Math.sin((x / 150) + (Date.now() / 1500)) * 40 + 80;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(canvas.width, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3. Dark Overlay & Vignette
    const vignette = ctx.createRadialGradient(canvas.width/2, canvas.height/2, 0, canvas.width/2, canvas.height/2, canvas.height);
    vignette.addColorStop(0, "rgba(0,0,0,0.3)");
    vignette.addColorStop(1, "rgba(0,0,0,0.7)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 4. Watermark (Removed by request)

    // 4.5 Visualizer & Social Handles
    if (state.showVisualizer && freqData) {
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.globalCompositeOperation = "screen";
        const barWidth = (canvas.width / freqData.length) * 1.5;
        let x = (canvas.width - (barWidth * freqData.length)) / 2;
        for(let i = 0; i < freqData.length; i++) {
            const barHeight = (freqData[i] / 255) * (canvas.height * 0.3);
            ctx.fillStyle = state.visualizerColor || '#D4AF37';
            ctx.fillRect(x, canvas.height - barHeight, barWidth - 2, barHeight);
            x += barWidth;
        }
        ctx.restore();
    }

    if (state.tiktokHandle || state.instaHandle) {
        ctx.save();
        ctx.textAlign = "center";
        ctx.font = "bold 26px Arial";
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.shadowColor = "rgba(0,0,0,0.8)";
        ctx.shadowBlur = 10;
        let yPos = canvas.height - 50;
        if (state.instaHandle) {
           ctx.fillText(`Insta: @${state.instaHandle}`, canvas.width/2, yPos);
           yPos -= 40;
        }
        if (state.tiktokHandle) {
           ctx.fillText(`TikTok: @${state.tiktokHandle}`, canvas.width/2, yPos);
        }
        ctx.restore();
    }

    // 4.7 Draw Surah Name Badge at the top
    if (surahName && !state.backgroundOnly && state.videoTemplate !== "dossary_player" && state.videoTemplate !== "minshawi_player" && state.videoTemplate !== "youssef_player" && state.videoTemplate !== "basit_player" && state.videoTemplate !== "brainrot_detox") {
        ctx.save();
        ctx.textAlign = "center";
        ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
        ctx.shadowBlur = 10;
        
        const text = `سورة ${surahName}`;
        ctx.font = `800 28px "${state.fontFamily || 'Amiri'}", serif`;
        const textWidth = ctx.measureText(text).width;
        
        const badgeW = textWidth + 60;
        const badgeH = 54;
        const badgeX = (canvas.width - badgeW) / 2;
        const badgeY = 80;
        
        ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
        ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
        ctx.lineWidth = 2;
        
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 27);
        } else {
          ctx.rect(badgeX, badgeY, badgeW, badgeH);
        }
        ctx.fill();
        ctx.stroke();
        
        ctx.fillStyle = "#FFD700";
        ctx.fillText(text, canvas.width / 2, badgeY + 36);
        ctx.restore();
    }

    if (state.videoTemplate === "youssef_player") {
      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(uScale, uScale);

      // 1. Draw Sheikh Photo on the left (y=[480,790])
      const rx = 35;
      const photoX = 45;
      const photoY = 480;
      const photoW = 235;
      const photoH = 310;
      
      if (templatePhoto) {
        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.15)";
        ctx.shadowBlur = 15;
        ctx.strokeStyle = "rgba(0, 0, 0, 0.1)";
        ctx.lineWidth = 2;
        
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(photoX, photoY, photoW, photoH, rx);
        } else {
          ctx.rect(photoX, photoY, photoW, photoH);
        }
        ctx.closePath();
        ctx.stroke();
        
        ctx.clip();
        ctx.drawImage(templatePhoto, photoX, photoY, photoW, photoH);
        ctx.restore();
      }

      // 2. Draw Calligraphy on the top right
      if (templateCalligraphy) {
        ctx.save();
        const callW = 300;
        const callH = 70;
        const callX = 345;
        const callY = 465;
        ctx.drawImage(templateCalligraphy, callX, callY, callW, callH);
        ctx.restore();
      }

      // 3. Draw Active Verse Text (Middle right)
      if (state.showVerseText !== false && verse && verse.text) {
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#1a0f00"; // Dark ink
        ctx.font = `600 30px "Amiri", serif`;
        
        const rightAreaW = 360;
        const textCenterX = 305 + rightAreaW / 2; // 485
        const lines = wrapText(ctx, verse.text, rightAreaW - 20);
        if (lines.length > 0) {
          const progressPct = ayahProgress || 0;
          const activeLineIdx = Math.min(lines.length - 1, Math.floor(progressPct * lines.length));
          const activeLineText = lines[activeLineIdx];
          
          const startY = 585;
          ctx.fillText(activeLineText, textCenterX, startY);
        }
        ctx.restore();
      }

      // 4. Visualizer
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      const visX = 305;
      const visY = 740;
      const barCount = 40;
      const barW = 4;
      const barGap = 5;
      for (let i = 0; i < barCount; i++) {
        const timeFactor = (elapsedTime || 0) * 3;
        const wave = Math.sin(i * 0.15 + timeFactor) * 0.4 + 0.6;
        const randomHeight = (i % 3 === 0 ? 12 : i % 2 === 0 ? 25 : 8) * wave;
        const h = Math.max(3, randomHeight);
        ctx.fillRect(visX + i * (barW + barGap), visY - h / 2, barW, h);
      }
      ctx.restore();

      // 5. Player Controls
      const ctrlY = 765;
      const ctrlCenterX = 485;
      
      // Shuffle Icon
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
      ctx.lineWidth = 2.5;
      ctx.translate(ctrlCenterX - 90, ctrlY);
      ctx.beginPath();
      ctx.moveTo(0, 4); ctx.bezierCurveTo(8, 4, 12, 16, 20, 16);
      ctx.moveTo(0, 16); ctx.bezierCurveTo(8, 16, 12, 4, 20, 4);
      ctx.stroke();
      ctx.restore();

      // Prev Icon
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.translate(ctrlCenterX - 45, ctrlY);
      ctx.beginPath();
      ctx.moveTo(15, 17); ctx.lineTo(5, 10); ctx.lineTo(15, 3);
      ctx.fill();
      ctx.fillRect(2, 3, 2.5, 14);
      ctx.restore();

      // Play/Pause (Circle Pause)
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ctrlCenterX + 10, ctrlY + 10, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#a88a50";
      ctx.fillRect(ctrlCenterX + 5, ctrlY + 4, 3.5, 12);
      ctx.fillRect(ctrlCenterX + 12, ctrlY + 4, 3.5, 12);
      ctx.restore();

      // Next Icon
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.translate(ctrlCenterX + 50, ctrlY);
      ctx.beginPath();
      ctx.moveTo(5, 17); ctx.lineTo(15, 10); ctx.lineTo(5, 3);
      ctx.fill();
      ctx.fillRect(15.5, 3, 2.5, 14);
      ctx.restore();

      // Repeat Icon
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
      ctx.lineWidth = 2.5;
      ctx.translate(ctrlCenterX + 85, ctrlY);
      ctx.beginPath();
      ctx.arc(10, 10, 7, -Math.PI/4, 5*Math.PI/4);
      ctx.stroke();
      ctx.restore();

      // 6. Draw Sheikh Name on RIGHT side above verse text (scaled cleanly inside 720px design frame)
      ctx.save();
      let writeProgress = 1.0;
      if (elapsedTime < 2.0) {
        writeProgress = elapsedTime < 0.5 ? 0 : Math.min(1.0, (elapsedTime - 0.5) / 1.5);
      }

      const rightEdgeX = 675;
      const textWidth = 370;
      const textHeight = 60;
      const clipW = textWidth * writeProgress;
      const clipX = rightEdgeX - clipW;

      ctx.beginPath();
      ctx.rect(clipX, 395, clipW, textHeight);
      ctx.closePath();
      ctx.clip();

      ctx.textAlign = "right";
      ctx.textBaseline = "middle";

      const nameText = `القارئ الشيخ ${getSheikhAsset(state.reciterId || "").nameAr}`;
      ctx.font = `bold 24px "Reem Kufi Fun", "Amiri", serif`;

      ctx.fillStyle = "#1a0f00";
      ctx.fillText(nameText, rightEdgeX, 428);

      ctx.restore();
      ctx.restore();
    } else if (state.videoTemplate === "dossary_player") {
      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(uScale, uScale);

      // 1. Draw Sheikh Photo on the left (y=[480,800])
      const rx = 35;
      const photoX = 70;
      const photoY = 480;
      const photoW = 240;
      const photoH = 320;
      
      if (templatePhoto) {
        ctx.save();
        ctx.shadowColor = "rgba(255, 255, 255, 0.5)";
        ctx.shadowBlur = 20;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3;
        
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(photoX, photoY, photoW, photoH, rx);
        } else {
          ctx.rect(photoX, photoY, photoW, photoH);
        }
        ctx.closePath();
        ctx.stroke();
        
        ctx.clip();
        ctx.drawImage(templatePhoto, photoX, photoY, photoW, photoH);
        ctx.restore();
      }

      const rightAreaX = 345;
      const rightAreaW = 330;
      const textCenterX = rightAreaX + rightAreaW / 2; // 510

      // 2. Draw Active Verse Text (Top part of right area y=[480,620])
      if (state.showVerseText !== false && verse && verse.text) {
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
        ctx.shadowBlur = 15;
        ctx.shadowOffsetY = 6;
        ctx.fillStyle = "#ffffff";
        ctx.font = `600 32px "Noto Naskh Arabic", serif`;
        
        const lines = wrapText(ctx, verse.text, rightAreaW);
        if (lines.length > 0) {
          const progressPct = ayahProgress || 0;
          const activeLineIdx = Math.min(lines.length - 1, Math.floor(progressPct * lines.length));
          const activeLineText = lines[activeLineIdx];
          
          const startY = 480 + 150 / 2;
          ctx.fillText(activeLineText, textCenterX, startY);
        }
        ctx.restore();
      }

      // 3. Progress Bar & Controls (in right area y=[640,800])
      const progressPct = totalTime > 0
        ? Math.min(1, Math.max(0, elapsedTime / totalTime))
        : (ayahProgress || 0);
      const barWidth = 300;
      const progressWidth = barWidth * progressPct;
      const barX = rightAreaX + (rightAreaW - barWidth) / 2; // 360
      const barY = 660;
      
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(barX, barY, barWidth, 3, 1.5);
      } else {
        ctx.rect(barX, barY, barWidth, 3);
      }
      ctx.fill();
      
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(barX, barY, progressWidth, 3, 1.5);
      } else {
        ctx.rect(barX, barY, progressWidth, 3);
      }
      ctx.fill();
      
      ctx.beginPath();
      ctx.arc(barX + progressWidth, barY + 1.5, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
      ctx.font = "12px monospace";
      ctx.textAlign = "left";
      ctx.fillText(formatClock(elapsedTime), barX, barY + 20);
      ctx.textAlign = "right";
      ctx.fillText(formatClock(totalTime), barX + barWidth, barY + 20);
      ctx.restore();
      
      // Control Buttons (y around 715)
      const btnY = 715;
      
      // Heart Button
      ctx.save();
      ctx.translate(360, btnY);
      ctx.scale(0.9, 0.9);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(12, 6);
      ctx.bezierCurveTo(12, 6, 11, 2, 6.5, 2);
      ctx.bezierCurveTo(2, 2, 2, 7.5, 2, 7.5);
      ctx.bezierCurveTo(2, 12, 12, 20, 12, 20);
      ctx.bezierCurveTo(12, 20, 22, 12, 22, 7.5);
      ctx.bezierCurveTo(22, 7.5, 22, 2, 17.5, 2);
      ctx.bezierCurveTo(13, 2, 12, 6, 12, 6);
      ctx.stroke();
      ctx.restore();
      
      // Prev Button
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.translate(430, btnY);
      ctx.scale(0.9, 0.9);
      ctx.beginPath();
      ctx.moveTo(19, 20); ctx.lineTo(9, 12); ctx.lineTo(19, 4);
      ctx.fill();
      ctx.fillRect(5, 4, 2, 16);
      ctx.restore();
      
      // Play Button (Circle Pause)
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(510, btnY + 11, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#000000";
      ctx.fillRect(503, btnY + 2, 4, 18);
      ctx.fillRect(513, btnY + 2, 4, 18);
      ctx.restore();
      
      // Next Button
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.translate(590, btnY);
      ctx.scale(0.9, 0.9);
      ctx.beginPath();
      ctx.moveTo(5, 4); ctx.lineTo(15, 12); ctx.lineTo(5, 20);
      ctx.fill();
      ctx.fillRect(17, 4, 2, 16);
      ctx.restore();
      
      // Minus Circle Button
      ctx.save();
      ctx.translate(660, btnY);
      ctx.scale(0.9, 0.9);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(12, 12, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(7, 12); ctx.lineTo(17, 12);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
      ctx.font = "500 22px 'Inter', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(getSheikhAsset(state.reciterId).nameEn, baseW / 2, 1140);
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
      ctx.font = "bold 18px monospace";
      ctx.textAlign = "center";
      const startAyah = state.startAyah || 1;
      const endAyah = state.endAyah || 1;
      const rangeText = startAyah === endAyah ? `AYAH ${startAyah}` : `AYAH ${startAyah} - ${endAyah}`;
      ctx.fillText(rangeText, baseW / 2, 1170);
      ctx.restore();
      ctx.restore();
    } else if (state.videoTemplate === "basit_player") {
      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(uScale, uScale);

      // Draw centered oval/ellipse photo of reciter
      const ovalW = 360;
      const ovalH = 260;
      const ovalX = 360;
      const ovalY = 525;

      if (templatePhoto) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(ovalX, ovalY, ovalW / 2, ovalH / 2, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(templatePhoto, ovalX - ovalW / 2, ovalY - ovalH / 2, ovalW, ovalH);
        ctx.restore();
        
        ctx.save();
        ctx.strokeStyle = "rgba(0, 0, 0, 0.08)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(ovalX, ovalY, ovalW / 2, ovalH / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Progress bar below the oval
      const progressPct = totalTime > 0
        ? Math.min(1, Math.max(0, elapsedTime / totalTime))
        : (ayahProgress || 0);
      const barX = 180;
      const barY = 690;
      const barW = 360;
      
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
      ctx.fillRect(barX, barY, barW, 2.5);
      ctx.fillStyle = "#000000";
      ctx.fillRect(barX, barY, barW * progressPct, 2.5);
      ctx.beginPath();
      ctx.arc(barX + barW * progressPct, barY + 1.25, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Controls Row
      const ctrlY = 740;

      ctx.save();
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.arc(360, ctrlY, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(353, ctrlY - 7, 4, 14);
      ctx.fillRect(363, ctrlY - 7, 4, 14);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 2.5;
      ctx.translate(220, ctrlY - 10);
      ctx.beginPath();
      ctx.moveTo(0, 5); ctx.lineTo(5, 5); ctx.lineTo(13, 15); ctx.lineTo(18, 15);
      ctx.moveTo(0, 15); ctx.lineTo(5, 15); ctx.lineTo(13, 5); ctx.lineTo(18, 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(15, 2); ctx.lineTo(18, 5); ctx.lineTo(15, 8);
      ctx.moveTo(15, 12); ctx.lineTo(18, 15); ctx.lineTo(15, 18);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "#000000";
      ctx.translate(280, ctrlY - 10);
      ctx.beginPath();
      ctx.moveTo(17, 18); ctx.lineTo(5, 10); ctx.lineTo(17, 2);
      ctx.fill();
      ctx.fillRect(4, 2, 2.5, 16);
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "#000000";
      ctx.translate(420, ctrlY - 10);
      ctx.beginPath();
      ctx.moveTo(2, 2); ctx.lineTo(14, 10); ctx.lineTo(2, 18);
      ctx.fill();
      ctx.fillRect(14, 2, 2.5, 16);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 2.5;
      ctx.translate(480, ctrlY - 10);
      ctx.beginPath();
      ctx.arc(9, 10, 7, -Math.PI/4, 1.25 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(13, 2); ctx.lineTo(16, 5); ctx.lineTo(13, 8);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0, 0, 0, 0.15)";
      ctx.shadowBlur = 4;
      ctx.font = "bold 22px 'Times New Roman', Georgia, serif";
      ctx.fillText(getReciterEnglishName(state.reciterId), 360, 815);
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 34px 'Noto Naskh Arabic', Amiri, sans-serif";
      ctx.fillText(surahName || "سورة", 360, 1090);
      ctx.restore();
      ctx.restore();
    } else if (state.videoTemplate === "minshawi_player") {
      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(uScale, uScale);

      // Draw Minshawi player
      const cardX = 80;
      const cardY = 450;
      const cardW = 560;
      const cardH = 380;
      
      ctx.save();
      ctx.fillStyle = "#000000";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(cardX, cardY, cardW, cardH, 95);
      } else {
        ctx.rect(cardX, cardY, cardW, cardH);
      }
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      
      if (templatePhoto) {
        ctx.save();
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(190, 475, 340, 200, 45);
        } else {
          ctx.rect(190, 475, 340, 200);
        }
        ctx.clip();
        ctx.drawImage(templatePhoto, 190, 475, 340, 200);
        ctx.restore();
      }
      
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 24px 'Noto Naskh Arabic', serif";
      ctx.fillText(surahName || "سورة", 190, 707);
      ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
      ctx.font = "15px Arial";
      ctx.fillText(getReciterEnglishName(state.reciterId), 190, 733);
      ctx.restore();
      
      const progressPct = totalTime > 0
        ? Math.min(1, Math.max(0, elapsedTime / totalTime))
        : (ayahProgress || 0);
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
      ctx.fillRect(190, 760, 340, 4);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(190, 760, 340 * progressPct, 4);
      ctx.beginPath();
      ctx.arc(190 + 340 * progressPct, 762, 6, 0, Math.PI*2);
      ctx.fill();
      ctx.restore();
      
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(360, 805, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#000000";
      ctx.fillRect(351, 799, 4, 12);
      ctx.fillRect(359, 799, 4, 12);
      ctx.restore();
      ctx.restore();
    } else if (state.videoTemplate === "brainrot_detox") {
      const centerY = canvas.height / 2;

      // 1. Title: "علاج التعفن الدماغي"
      if (state.showDetoxTitle !== false) {
        ctx.save();
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
        ctx.shadowBlur = 15;
        ctx.shadowOffsetY = 3;
        ctx.font = `800 ${Math.round(26 * uScale)}px "Rubik", "IBM Plex Sans Arabic", "Tajawal", sans-serif`;
        ctx.fillText(state.detoxTitleText || "علاج التعفن الدماغي", canvas.width / 2, centerY - 95 * uScale);
        ctx.restore();
      }

      // 2. Huge Countdown Timer (MM:SS) in Montserrat/Inter Black Font!
      if (state.showDetoxTimer !== false) {
        const totalDurationSecs = totalTime > 0 ? totalTime : 300;
        const remainingSecs = Math.max(0, Math.ceil(totalDurationSecs - elapsedTime));
        const mins = Math.floor(remainingSecs / 60);
        const secs = remainingSecs % 60;
        const timerText = `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;

        ctx.save();
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
        ctx.shadowBlur = 30;
        ctx.font = `900 ${Math.round(150 * uScale)}px 'Montserrat', 'Inter', 'Poppins', sans-serif`;
        ctx.fillText(timerText, canvas.width / 2, centerY + 40 * uScale);
        ctx.restore();
      }

      // 3. Sleek minimalist progress line
      if (state.showDetoxProgressBar !== false) {
        const progressW = 240 * uScale;
        const progressH = Math.max(3, 3.5 * uScale);
        const progressX = (canvas.width - progressW) / 2;
        const progressY = centerY + 75 * uScale;
        const totalDurationSecs = totalTime > 0 ? totalTime : 300;
        const progressRatio = Math.min(1, Math.max(0, elapsedTime / totalDurationSecs));

        ctx.save();
        ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(progressX, progressY, progressW, progressH, 2);
        } else {
          ctx.rect(progressX, progressY, progressW, progressH);
        }
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(255, 255, 255, 0.9)";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(progressX, progressY, progressW * progressRatio, progressH, 2);
        } else {
          ctx.rect(progressX, progressY, progressW * progressRatio, progressH);
        }
        ctx.fill();
        ctx.restore();
      }

      // 4. Optional Quranic Verse Text below
      if (state.showVerseText === true && verse?.text) {
        ctx.save();
        ctx.textAlign = "center";
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
        ctx.shadowBlur = 15;
        ctx.shadowOffsetY = 4;
        ctx.font = `700 ${Math.round(36 * uScale)}px "Amiri", serif`;
        const vLines = wrapText(ctx, verse.text, canvas.width - 160 * uScale);
        let vStartY = centerY + 170 * uScale;
        const lineStep = 52 * uScale;
        for (const vLine of vLines) {
          if (vStartY > canvas.height - 40) break;
          ctx.fillText(vLine, canvas.width / 2, vStartY);
          vStartY += lineStep;
        }
        ctx.restore();
      }
    } else if (state.showVerseText !== false && !state.backgroundOnly) {
      // 5. Text Animation & Rendering
      let opacity = 1;
      let scale = 1;
      let translateY = state.textVerticalOffset || 0;
      let blur = 0;
      let rotationDeg = 0;

      const ap = Math.min(1, ayahProgress * 2);
      if (state.animation === "fade") { opacity = ap; }
      if (state.animation === "scale") { scale = 0.8 + (ap * 0.2); opacity = ap; }
      if (state.animation === "slide") { translateY += (1 - ap) * 100; opacity = ap; }
      if (state.animation === "blur") { blur = (1 - ap) * 20; opacity = ap; }
      if (state.animation === "zoom") { scale = 1.5 - (ap * 0.5); opacity = ap; }
      if (state.animation === "flip") { scale = 1 - (1 - ap) * 0.5; opacity = ap; }
      if (state.animation === "bounce") { scale = 0.9 + Math.sin(ap * Math.PI * 3) * 0.1; opacity = ap; }
      if (state.animation === "glitch") { if (ap < 0.9) { opacity = Math.random() > 0.9 ? 0 : 1; translateY += (Math.random() - 0.5) * 20; } else { opacity = 1; } }
      if (state.animation === "rotate") { opacity = ap; scale = ap; rotationDeg = (1 - ap) * -180; }
      if (state.animation === "wave") { translateY += Math.sin(Date.now() / 200) * (1 - ap) * 30; opacity = ap; }
      if (state.animation === "elastic") { scale = 0.5 + (ap * 0.5) + Math.sin(ap * Math.PI * 4) * (1 - ap) * 0.2; opacity = ap; }
      if (state.animation === "swing") { rotationDeg = (1 - ap) * 30 * Math.sin(ap * Math.PI * 2); opacity = ap; }
      if (state.animation === "typewriter") { opacity = ap; }
      if (state.animation === "spiral") { translateY += (1 - ap) * 200; rotationDeg = (1 - ap) * 720; opacity = ap; }
      if (state.animation === "cinematic") { scale = 1 + (1 - ap) * 0.3; opacity = Math.min(1, ap * 3); }
      if (state.animation === "split") { opacity = ap; }

      ctx.save();
      let centerY = canvas.height / 2;
      if (state.textPosition === "top") centerY = canvas.height * 0.28;
      else if (state.textPosition === "bottom") centerY = canvas.height * 0.72;
      ctx.translate(canvas.width / 2, centerY + translateY);
      if (rotationDeg !== 0) {
        ctx.rotate((rotationDeg * Math.PI) / 180);
      }
      ctx.scale(scale, scale);
      ctx.globalAlpha = opacity;
      if (blur > 0) ctx.filter = `blur(${blur}px)`;

      ctx.textAlign = "center";
      ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
      ctx.shadowBlur = 15;
      ctx.shadowOffsetY = 6;
      
      // Main Text (drawn relative to (0, 0))
      ctx.fillStyle = state.textColor || "#ffffff";
      ctx.font = `${state.fontWeight || 700} ${state.fontSize * 1.8}px "${state.fontFamily || 'Amiri'}", serif`;
      const lines = wrapText(ctx, verse.text, canvas.width - 140);
      const lineHeight = state.fontSize * 2.2;
      const startY = -(lines.length * lineHeight / 2);
      
      lines.forEach((l, idx) => ctx.fillText(l, 0, startY + (idx * lineHeight)));
      
      // Translation
      if (verse.translation) {
        ctx.globalAlpha = opacity * 0.8;
        ctx.fillStyle = "#ffffff";
        ctx.font = `500 44px Tajawal`;
        const tLines = wrapText(ctx, verse.translation, canvas.width - 160);
        const transStartY = startY + (lines.length * lineHeight) + 80;
        tLines.forEach((l, idx) => ctx.fillText(l, 0, transStartY + (idx * 60)));
      }
      
      ctx.restore();

      // 6. Verse Number (Bottom)
      ctx.save();
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(212,175,55,0.9)";
      ctx.font = `bold ${Math.round(45 * uScale)}px Amiri`;
      let decoratedNum = `﴿ ${verse.id} ﴾`;
      if (state.ayahDecoration === "none") decoratedNum = `${verse.id}`;
      else if (state.ayahDecoration === "bracket1") decoratedNum = `﴿ ${verse.id} ﴾`;
      else if (state.ayahDecoration === "bracket2") decoratedNum = `﴾ ${verse.id} ﴿`;
      else if (state.ayahDecoration === "star") decoratedNum = `✧ ${verse.id} ✧`;
      else if (state.ayahDecoration === "diamond") decoratedNum = `✥ ${verse.id} ✥`;
      else if (state.ayahDecoration === "ornament") decoratedNum = `۞ ${verse.id} ۞`;
      ctx.fillText(decoratedNum, canvas.width / 2, canvas.height - Math.round(180 * uScale));
      ctx.restore();
    }

    ctx.restore();
  };

  if (!isOpen) return null;

  return (
    <div className={`fixed inset-0 z-[1200] flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-xl font-['Tajawal']`}>
      <canvas ref={canvasRef} style={{ position: 'fixed', left: '-10000px', top: 0 }} />
      
      <div className="relative w-full max-w-lg bg-[#0E1310] border border-accent/25 rounded-[2rem] p-6 flex flex-col items-center shadow-[0_36px_110px_rgba(0,0,0,0.75)] max-h-[92vh] overflow-y-auto no-scrollbar force-dark">
        {/* Pattern */}
        <div className="absolute inset-0 islamic-pattern opacity-[0.03] pointer-events-none" />
        
        {/* Close Button */}
        <button onClick={handleClose} className="absolute top-5 left-5 text-white/20 hover:text-white transition-all">
            <X className="w-6 h-6" />
        </button>

        {isRenderDisabled ? (
          <div className="animate-in fade-in zoom-in duration-500 flex flex-col items-center py-10">
            <div className="w-24 h-24 rounded-[2rem] bg-red-500/10 flex items-center justify-center mb-8 border border-red-500/20">
              <AlertCircle className="w-12 h-12 text-red-500 animate-bounce" />
            </div>
            <h3 className="text-2xl font-black text-white mb-4">خدمة الرندر غير متوفرة حالياً</h3>
            <p className="text-white/60 text-sm text-center mb-10 px-8 leading-relaxed font-arabic">
              {renderConfig.message || "السيرفر تحت الصيانة حالياً لترقية وتحسين خوادم المعالجة السحابية. يرجى المحاولة مرة أخرى لاحقاً."}
            </p>
            <button 
              onClick={handleClose} 
              className="w-full bg-white/5 text-white/70 py-5 rounded-[1.5rem] font-black border border-white/10 hover:bg-white/10 transition-all"
            >
              إغلاق النافذة
            </button>
          </div>
        ) : !auth?.currentUser && isLimitReached ? (
          <div className="animate-in fade-in zoom-in duration-500 flex flex-col items-center py-10">
            <div className="w-24 h-24 rounded-[2rem] bg-red-500/10 flex items-center justify-center mb-8 border border-red-500/20">
              <Lock className="w-12 h-12 text-red-500" />
            </div>
            <h3 className="text-2xl font-black text-white mb-4">فترة انتظار الزوار</h3>
            <p className="text-white/40 text-sm text-center mb-10 px-8 leading-relaxed font-arabic">
              يرجى الانتظار <span className="text-primary font-bold font-mono">{cooldownTimeLeft !== null ? `${Math.floor(cooldownTimeLeft / 60)} دقيقة و ${cooldownTimeLeft % 60} ثانية` : '30 دقيقة'}</span> لإنشاء فيديو آخر كزائر. نطبق هذا الانتظار لنحافظ على مجانية الخدمة وتغطية تكاليف الخوادم لنساعد أكبر عدد ممكن من المسلمين في نشر كتاب الله. يمكنك تسجيل الدخول لتقليل الانتظار.
            </p>
            <button 
              onClick={() => {
                window.dispatchEvent(new CustomEvent("show_auth_gate"));
                onClose();
              }} 
              className="w-full bg-primary text-primary-foreground py-5 rounded-[1.5rem] font-black shadow-md hover:scale-105 transition-all"
            >
              تسجيل الدخول الآن
            </button>
          </div>
        ) : isLimitReached ? (
          <div className="animate-in fade-in zoom-in duration-500 flex flex-col items-center py-10">
            <div className="w-24 h-24 rounded-[2rem] bg-amber-500/10 flex items-center justify-center mb-8 border border-amber-500/20">
              <Clock className="w-12 h-12 text-amber-500" />
            </div>
            <h3 className="text-2xl font-black text-white mb-4">فترة انتظار التصدير</h3>
            <p className="text-white/40 text-sm text-center mb-10 px-8 leading-relaxed font-arabic">
              طبقاً لخطة تبرعك الحالي، يرجى الانتظار <span className="text-primary font-bold font-mono">{cooldownTimeLeft !== null ? `${Math.floor(cooldownTimeLeft / 60)} دقيقة و ${cooldownTimeLeft % 60} ثانية` : '15 دقيقة'}</span> قبل تصدير الفيديو التالي. نطبق فترات الانتظار لضمان استقرار السيرفرات السحابية وتوزيع الموارد بشكل عادل، لنحافظ على مجانية الموقع ونساعد أكبر عدد من المستخدمين في تصميم ونشر القرآن الكريم.
            </p>
            <button onClick={() => { onClose(); onOpenSubscription(); }} className="w-full bg-primary text-primary-foreground py-5 rounded-[1.5rem] font-black shadow-md hover:scale-105 transition-all">ترقية خطة التبرع لسرعة أكبر</button>
          </div>
        ) : status === "idle" ? (
          <>
            <div className="w-full flex items-center justify-between mb-6 px-1">
                <div className="text-right">
                    <span className="text-[10px] text-primary font-black uppercase tracking-[0.2em] mb-0.5 block">الحالة الحالية</span>
                    <span className="text-sm font-black text-white">{!auth?.currentUser ? 'زائر' : userPlan?.plan === 'free' ? 'العضوية المجانية' : 'عضوية التميز'}</span>
                </div>
                <div className="w-px h-8 bg-white/10" />
                <div className="text-right">
                    <span className="text-[10px] text-primary font-black uppercase tracking-[0.2em] mb-0.5 block">الرندرة المتاحة</span>
                    <span className="text-sm font-black text-white">{!auth?.currentUser ? '1 فيديو' : userPlan?.plan === 'free' ? `${5 - (userPlan?.count || 0)} فيديوهات` : 'غير محدود'}</span>
                </div>
            </div>

            <div className="w-16 h-16 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center mb-5 shadow-md">
              <Video className="w-8 h-8 text-primary" />
            </div>
            
            <h3 className="font-['Amiri'] text-3xl font-black text-white mb-1">تجهيز وتصدير الفيديو</h3>
            <p className="text-white/50 text-xs text-center mb-5">اختر أبعاد الإخراج ومحرك المعالجة المناسب</p>
            
            {/* مدة الفيديو وتوافق YouTube Shorts */}
            <div className="w-full mb-3.5 bg-white/[0.03] border border-white/10 rounded-2xl p-3.5 text-right space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary" />
                  <span className="text-xs font-black text-white">مدة الفيديو المقدرة</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-black text-primary bg-primary/10 px-2.5 py-0.5 rounded-lg border border-primary/20">
                    {Math.floor(modalTotalDuration / 60).toString().padStart(2, "0")}:{(modalTotalDuration % 60).toString().padStart(2, "0")}
                  </span>
                  <span className="text-[10px] text-white/50 font-bold">
                    ({Math.floor(modalTotalDuration / 60) > 0 ? `${Math.floor(modalTotalDuration / 60)}د ` : ""}{modalTotalDuration % 60}ث)
                  </span>
                </div>
              </div>

              {!modalIsOverThreeMinutes ? (
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between text-[10px] text-emerald-300 font-bold">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>متوافق مع YouTube Shorts (المدة أقل من 3 دقائق)</span>
                  </div>
                  <span className="text-[9px] font-mono opacity-80">{modalTotalDuration}/180ث</span>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-2 text-right">
                  <div className="flex items-start gap-2 text-[10px] text-amber-300 font-bold leading-relaxed">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="flex flex-col gap-0.5">
                      <span>يتجاوز 3 دقائق ({modalDurationInfo.formattedArabic}): سينشر كفيديو عادي كامل على يوتيوب وليس كـ Short.</span>
                    </div>
                  </div>

                  {modalOptimalEndAyah >= state.startAyah && modalOptimalEndAyah < state.endAyah && (
                    <button
                      type="button"
                      onClick={() => updateState({ endAyah: modalOptimalEndAyah })}
                      className="w-full py-2 px-3 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      <span>ضبط فوري لـ Shorts (تقليص لآية {modalOptimalEndAyah})</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* أبعاد ومقاس الفيديو (طولي 9:16 أو عرضي 16:9) */}
            <div className="w-full mb-3.5 bg-white/[0.03] border border-white/10 rounded-2xl p-3 text-right">
              <span className="text-[11px] font-black text-white/70 mb-2 block px-1">
                أبعاد وتنسيق الفيديو
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updateState({ aspectRatio: "9:16" })}
                  className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all flex flex-col items-center justify-center gap-1 border ${
                    (state.aspectRatio || "9:16") === "9:16"
                      ? "bg-primary text-primary-foreground border-primary shadow-md"
                      : "bg-white/5 text-white/65 border-white/10 hover:bg-white/10"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs">
                    <Smartphone className="w-3.5 h-3.5" />
                    طولي (9:16)
                  </span>
                  <span className="text-[9.5px] opacity-80">تيك توك · ريلز · شورتس</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateState({ aspectRatio: "16:9" })}
                  className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all flex flex-col items-center justify-center gap-1 border ${
                    state.aspectRatio === "16:9"
                      ? "bg-accent text-accent-foreground border-accent shadow-md"
                      : "bg-white/5 text-white/65 border-white/10 hover:bg-white/10"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs">
                    <Monitor className="w-3.5 h-3.5" />
                    عرضي (16:9)
                  </span>
                  <span className="text-[9.5px] opacity-80">يوتيوب كامل · شاشات</span>
                </button>
              </div>
            </div>

            {/* خيار وضع خلفية فقط (Hyper Render v24) */}
            <div className={`w-full mb-4 border rounded-2xl p-3.5 text-right transition-all ${
              state.backgroundOnly 
                ? "bg-amber-500/10 border-amber-500/40" 
                : "bg-white/[0.02] border-white/10 hover:border-white/20"
            }`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-col text-right">
                  <span className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    وضع «خلفية فقط» فائق السرعة
                    <span className="text-[9px] bg-amber-400/20 text-amber-300 px-1.5 py-0.5 rounded font-mono font-bold">v24</span>
                  </span>
                  <span className="text-[10px] text-white/55 mt-1 leading-relaxed">
                    دمج الخلفية مع الصوت بدون طبقة نصوص عبر Stream Copy المباشر.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => updateState({ backgroundOnly: !state.backgroundOnly })}
                  className={`w-11 h-6 flex items-center rounded-full p-0.5 cursor-pointer transition-colors shrink-0 ${
                    state.backgroundOnly ? "bg-amber-500 justify-end" : "bg-white/20 justify-start"
                  }`}
                >
                  <div className="w-4 h-4 bg-white rounded-full shadow-sm" />
                </button>
              </div>
            </div>

            <div className="w-full space-y-2.5 mb-5">
                <button type="button" onClick={() => setRenderMode("server")} className={`w-full p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 text-right ${renderMode === "server" ? "border-primary bg-primary/10" : "border-white/10 bg-white/5 hover:bg-white/10"}`}>
                    <div className="flex flex-col items-start gap-1 flex-1">
                        <span className="text-sm font-black text-white flex items-center gap-2">
                          الرندرة السحابية الفائقة
                          <span className="text-[9px] font-black text-emerald-400 bg-emerald-400/15 px-2 py-0.5 rounded-md">موصى به</span>
                        </span>
                        <span className="text-[10px] text-white/55 font-bold">فيديو MP4 متوافق مع كل الأجهزة والآيفون والواتساب</span>
                    </div>
                    <Cloud className="w-5 h-5 text-primary shrink-0" />
                </button>
                <button type="button" onClick={() => setRenderMode("browser")} className={`w-full p-4 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 text-right ${renderMode === "browser" ? "border-primary bg-primary/10" : "border-white/10 bg-white/5 hover:bg-white/10"}`}>
                    <div className="flex flex-col items-start gap-1 flex-1">
                      <span className="text-sm font-black text-white">رندرة المتصفح الفورية</span>
                      <span className="text-[10px] text-white/55 font-bold">تصدير محلي مباشر من جهازك بدون انتظار السيرفر</span>
                    </div>
                    <Laptop className="w-5 h-5 text-white/50 shrink-0" />
                </button>
            </div>

            <button type="button" onClick={handleStart} className="w-full bg-primary hover:brightness-110 text-primary-foreground py-4 rounded-2xl font-black text-sm shadow-md active:scale-[0.98] transition-all flex items-center justify-center gap-2">
              <Download className="w-4 h-4" />
              <span>بدء التصميم والتصدير الآن</span>
            </button>
          </>
        ) : (
          <div className="w-full flex flex-col items-center py-4">
            <div className="mb-4">
              {status === "rendering" ? (
                <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center border border-white/10 relative overflow-hidden">
                   <div className="absolute inset-0 bg-primary/20 animate-pulse" />
                   <Loader2 className="w-8 h-8 text-primary animate-spin relative z-10" />
                </div>
              ) : status === "success" ? (
                <div className="w-16 h-16 rounded-2xl bg-green-500/10 flex items-center justify-center border border-green-500/20 shadow-[0_10px_30px_rgba(34,197,94,0.15)]">
                    <CheckCircle2 className="w-8 h-8 text-green-500" />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-red-500/10 flex items-center justify-center border border-red-500/20">
                    <AlertCircle className="w-8 h-8 text-red-500" />
                </div>
              )}
            </div>
            
            <h3 className="text-lg font-black text-white mb-2">
              {status === "rendering" ? "جاري إنشاء الفيديو..." : status === "success" ? "تم الانتهاء بنجاح!" : "عذراً، حدث خطأ ما"}
            </h3>
            
            {status === "rendering" && (
              <div className="w-full space-y-6 mb-10">
                <div className="w-full h-3 bg-white/10 rounded-full overflow-hidden border border-white/5">
                    <div className="h-full bg-primary shadow-[0_0_30px_rgba(212,175,55,0.6)] transition-all duration-700" style={{ width: `${progressPct}%` }} />
                </div>
                <p className="text-[10px] text-primary font-black uppercase tracking-[0.4em] text-center">{message} ({progressPct}%)</p>
              </div>
            )}
            
            {status === "success" && downloadUrl && (
              <button 
                type="button"
                onClick={handleDownloadFile}
                disabled={isDownloadingFile}
                className="w-full bg-white text-black py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl disabled:opacity-75 disabled:cursor-wait cursor-pointer"
              >
                {isDownloadingFile ? (
                  <>
                    <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                    <span>جاري تنزيل وحفظ الفيديو...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>تحميل الملف النهائي (MP4)</span>
                  </>
                )}
              </button>
            )}

            {status === "success" && downloadUrl && isAdmin && (
              <div className="w-full mt-4 border-t border-white/10 pt-4 space-y-3 text-right">
                {/* ── Destination Selector: YouTube Only / Both / TikTok Only ── */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-white/60 block">منصة النشر والجدولة:</label>
                  <div className="grid grid-cols-3 gap-2 p-1 bg-white/[0.03] border border-white/[0.08] rounded-xl">
                    <button
                      type="button"
                      onClick={() => setPublishDestination("youtube")}
                      className={`py-2 px-1 rounded-lg text-[11px] font-black transition flex items-center justify-center gap-1.5 ${
                        publishDestination === "youtube"
                          ? "bg-red-600 text-white shadow-lg shadow-red-600/30"
                          : "text-white/60 hover:text-white hover:bg-white/[0.04]"
                      }`}
                    >
                      <span>يوتيوب فقط</span>
                      <span>🎬</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPublishDestination("both")}
                      className={`py-2 px-1 rounded-lg text-[11px] font-black transition flex items-center justify-center gap-1.5 ${
                        publishDestination === "both"
                          ? "bg-gradient-to-r from-red-600 to-amber-500 text-white shadow-lg shadow-amber-500/20"
                          : "text-white/60 hover:text-white hover:bg-white/[0.04]"
                      }`}
                    >
                      <span>المنصتين معاً</span>
                      <span>🚀</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPublishDestination("tiktok")}
                      className={`py-2 px-1 rounded-lg text-[11px] font-black transition flex items-center justify-center gap-1.5 ${
                        publishDestination === "tiktok"
                          ? "bg-[#fbbf24] text-black shadow-lg shadow-[#fbbf24]/30"
                          : "text-white/60 hover:text-white hover:bg-white/[0.04]"
                      }`}
                    >
                      <span>تيك توك فقط</span>
                      <span>🎵</span>
                    </button>
                  </div>
                </div>

                {/* ── Account Selection ── */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(publishDestination === "tiktok" || publishDestination === "both") && (
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-white/40 block">حساب TikTok</label>
                      {tiktokAccounts.length === 0 ? (
                        <div className="w-full bg-white/[0.02] border border-white/[0.04] rounded-lg p-2.5 text-xs text-white/50 text-right font-bold">
                          تلقائياً (عبر Make.com / Zernio)
                        </div>
                      ) : (
                        <select
                          value={selectedAccountId}
                          onChange={(e) => setSelectedAccountId(e.target.value)}
                          className="w-full bg-[#151c18] border border-white/15 rounded-lg p-2 text-xs text-white outline-none text-right focus:border-[#D4A253]"
                        >
                          {tiktokAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id} className="bg-[#151c18] text-white">
                              @{acc.username} ({acc.displayName})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}

                  {(publishDestination === "youtube" || publishDestination === "both") && (
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-white/40 block">قناة YouTube</label>
                      {ytAccounts.length === 0 ? (
                        <div className="text-[10px] text-white/40 bg-white/[0.02] border border-white/[0.04] rounded-lg p-2 font-bold">
                          يقين القرآن (@yaqeenalquran1)
                        </div>
                      ) : (
                        <select
                          value={ytChannelId}
                          onChange={(e) => setYtChannelId(e.target.value)}
                          className="w-full bg-[#151c18] border border-white/15 rounded-lg p-2 text-xs text-white outline-none text-right focus:border-red-500/40"
                        >
                          {ytAccounts.map((acc: any) => (
                            <option key={acc.id} value={acc.id} className="bg-[#151c18] text-white">
                              {acc.channelTitle} {acc.channelHandle ? `(${acc.channelHandle})` : ""}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </div>

                {/* ── YouTube Shorts vs Long Video Status Banner ── */}
                {(publishDestination === "youtube" || publishDestination === "both") && (
                  <div className={`p-2.5 rounded-xl border flex items-center gap-2.5 text-[10px] font-bold ${
                    (state.aspectRatio || "9:16") === "9:16" && !modalIsOverThreeMinutes
                      ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                      : "bg-amber-500/10 border-amber-500/25 text-amber-300"
                  }`}>
                    {(state.aspectRatio || "9:16") === "9:16" && !modalIsOverThreeMinutes ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <div className="flex flex-col gap-0.5">
                          <span className="font-black text-emerald-200">⚡ سينشر كـ YouTube Short تلقائياً</span>
                          <span className="text-[9px] text-emerald-400/80">المقطع طولي (9:16) ومدته أقل من 3 دقائق ({Math.floor(modalTotalDuration / 60)}:{(modalTotalDuration % 60).toString().padStart(2, "0")}) — مؤهل تماماً لخوارزميات الشورتس.</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                        <div className="flex flex-col gap-0.5">
                          <span className="font-black text-amber-200">⚠️ سينشر كـ فيديو يوتيوب عادي كامل</span>
                          <span className="text-[9px] text-amber-400/80">
                            {modalIsOverThreeMinutes 
                              ? `مدة الفيديو تتجاوز 3 دقائق (${Math.floor(modalTotalDuration / 60)}:{(modalTotalDuration % 60).toString().padStart(2, "0")}) — حد شورتس الأقصى هو 180 ثانية.`
                              : "الفيديو بتنسيق عرضي (16:9)."}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* ── Smart SEO Generator Button ── */}
                <div className="flex justify-between items-center bg-gradient-to-r from-red-950/30 to-amber-950/20 border border-white/10 p-2.5 rounded-xl">
                  <span className="text-[10px] font-black text-white/80">خوارزميات السيو والبحث الذكية (SEO)</span>
                  <button
                    type="button"
                    onClick={() => handleRegenerateSEO(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-red-600/40 to-amber-500/40 border border-amber-500/40 rounded-lg text-xs font-black text-white hover:brightness-125 transition cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-300" />
                    <span>توليد العناوين والتاجز الذكية ⚡</span>
                  </button>
                </div>

                {/* ── Form Fields ── */}
                {/* 1. YouTube Title (For YouTube or Both) */}
                {(publishDestination === "youtube" || publishDestination === "both") && (
                  <div className="space-y-2 bg-white/[0.02] border border-white/[0.05] p-3 rounded-xl">
                    <div className="flex justify-between items-center text-[9px] font-bold text-white/40">
                      <span>{ytTitle.length}/100 حرف</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleShuffleTitle}
                          className="flex items-center gap-1 px-2 py-0.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 rounded text-[10px] font-bold transition cursor-pointer"
                          title="تغيير العنوان لنمط فيروسي آخر"
                        >
                          <Shuffle className="w-3 h-3" />
                          <span>عنوان بديل 🎲</span>
                        </button>
                        {availableTitles.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowTitlePicker(!showTitlePicker)}
                            className="flex items-center gap-1 px-2 py-0.5 bg-red-600/20 hover:bg-red-600/30 text-red-300 rounded text-[10px] font-bold transition cursor-pointer"
                          >
                            <Tag className="w-3 h-3 text-red-400" />
                            <span>11 عنوان فيروسي ({showTitlePicker ? "إخفاء" : "عرض"})</span>
                            <ChevronDown className={`w-3 h-3 transition-transform ${showTitlePicker ? "rotate-180" : ""}`} />
                          </button>
                        )}
                        <label className="text-[10px] font-black text-white/80 block">عنوان الفيديو ليوتيوب *</label>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={ytTitle}
                      onChange={(e) => setYtTitle(e.target.value)}
                      maxLength={100}
                      className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg p-2.5 text-xs text-white outline-none text-right focus:border-red-500/50 placeholder:text-white/20 font-medium"
                      placeholder="عنوان الفيديو المخصص ليوتيوب..."
                    />

                    {/* قائمة العناوين الفيروسية المقترحة */}
                    {showTitlePicker && availableTitles.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-white/5 max-h-48 overflow-y-auto pr-1">
                        <span className="text-[9px] text-white/40 block text-right">اضغط على أي عنوان لاختياره فوراً:</span>
                        {availableTitles.map((t, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setYtTitle(t);
                              setShowTitlePicker(false);
                            }}
                            className={`w-full text-right p-2 rounded-lg text-[11px] leading-relaxed transition cursor-pointer flex items-center justify-between gap-2 ${
                              ytTitle === t
                                ? "bg-red-600/30 border border-red-500/50 text-white font-bold"
                                : "bg-white/[0.02] hover:bg-white/[0.06] text-white/80 border border-white/[0.03]"
                            }`}
                          >
                            <span className="text-[9px] text-white/30 shrink-0 font-mono">#{idx + 1}</span>
                            <span className="truncate">{t}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 2. TikTok Caption (For TikTok or Both) */}
                {(publishDestination === "tiktok" || publishDestination === "both") && (
                  <div className="space-y-1">
                    <div className="flex justify-between items-center text-[9px] font-bold text-white/40">
                      <span>{tiktokCaption.length} حرف</span>
                      <label className="text-[9px] font-black text-white/70 block">وصف تيك توك والهاشتاجات (Caption) *</label>
                    </div>
                    <textarea
                      value={tiktokCaption}
                      onChange={(e) => setTiktokCaption(e.target.value)}
                      rows={publishDestination === "both" ? 3 : 4}
                      className="w-full bg-white/[0.04] border border-white/[0.06] rounded-lg p-2.5 text-xs text-white outline-none resize-none text-right focus:border-[#fbbf24]/40 placeholder:text-white/20"
                      placeholder="وصف تيك توك مع الهاشتاجات..."
                    />
                  </div>
                )}

                {/* 3. YouTube Description & Tags (For YouTube or Both) */}
                {(publishDestination === "youtube" || publishDestination === "both") && (
                  <>
                    <div className="space-y-1">
                      <div className="flex justify-between items-center text-[9px] font-bold text-white/40">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleCopyTags}
                            className="flex items-center gap-1 text-[9px] text-white/60 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] px-2 py-0.5 rounded transition cursor-pointer"
                          >
                            {copiedTags ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Copy className="w-2.5 h-2.5" />}
                            <span>{copiedTags ? "تم النسخ!" : "نسخ التاجز"}</span>
                          </button>
                          <span>{ytTags ? ytTags.split(",").length : 0} كلمة مفتاحية</span>
                        </div>
                        <label className="text-[9px] font-black text-white/70 block">Tags (الكلمات الدلالية لمحركات البحث)</label>
                      </div>
                      <input
                        type="text"
                        value={ytTags}
                        onChange={(e) => setYtTags(e.target.value)}
                        className="w-full bg-white/[0.04] border border-white/[0.06] rounded-lg p-2.5 text-xs text-white outline-none text-right focus:border-red-500/40 placeholder:text-white/20"
                        placeholder="قرآن, تلاوة خاشعة, Quran..."
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between items-center text-[9px] font-bold text-white/40">
                        <button
                          type="button"
                          onClick={handleAppendViralHashtags}
                          className="flex items-center gap-1 text-[9px] text-amber-300 hover:text-amber-200 bg-amber-500/10 hover:bg-amber-500/20 px-2 py-0.5 rounded transition cursor-pointer"
                        >
                          <span>#️⃣ إضافة 35+ هاشتاج فيروسي</span>
                        </button>
                        <div className="flex items-center gap-1.5">
                          <span>{ytDescription.length} حرف (شامل الفضائل والدعاء)</span>
                          <label className="text-[9px] font-black text-white/70 block">الوصف التفصيلي لليوتيوب (SEO)</label>
                        </div>
                      </div>
                      <textarea
                        value={ytDescription}
                        onChange={(e) => setYtDescription(e.target.value)}
                        rows={publishDestination === "both" ? 4 : 6}
                        className="w-full bg-white/[0.04] border border-white/[0.06] rounded-lg p-2.5 text-xs text-white outline-none resize-none text-right focus:border-red-500/40 placeholder:text-white/20 leading-relaxed font-sans"
                        placeholder="الوصف الشامل مع فضائل السورة والدعاء وروابط الحسابات والهاشتاغات..."
                      />
                    </div>
                  </>
                )}

                {/* ── Scheduling Section ── */}
                <div className="flex items-center justify-between bg-white/[0.01] border border-white/[0.03] rounded-lg p-2.5">
                  <input
                    type="checkbox"
                    id="unified-schedule-toggle"
                    checked={isScheduled}
                    onChange={(e) => setIsScheduled(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-white/10 accent-primary cursor-pointer"
                  />
                  <label htmlFor="unified-schedule-toggle" className="text-[11px] font-bold text-white/80 cursor-pointer flex items-center gap-1.5">
                    جدولة النشر لوقت لاحق ⏰
                    <Clock className="w-3.5 h-3.5 text-primary" />
                  </label>
                </div>

                {isScheduled && (
                  <input
                    type="datetime-local"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="w-full bg-white/[0.04] border border-white/[0.06] rounded-lg p-2.5 text-xs text-white outline-none focus:border-primary"
                  />
                )}

                {/* ── Status Messages ── */}
                {publishError && (
                  <p className="text-[10px] text-red-500 font-bold bg-red-500/10 border border-red-500/20 p-2.5 rounded-lg leading-relaxed">
                    {publishError}
                  </p>
                )}
                {publishSuccess && (
                  <p className="text-[10px] text-emerald-400 font-bold bg-emerald-500/10 border border-emerald-500/20 p-2.5 rounded-lg flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      {isScheduled
                        ? publishDestination === "youtube"
                          ? "تمت جدولة الفيديو على YouTube بنجاح! 🎉"
                          : publishDestination === "tiktok"
                          ? "تمت جدولة الفيديو على TikTok بنجاح! 🎉"
                          : "تمت جدولة الفيديو على المنصتين معاً (YouTube + TikTok) بنجاح! 🎉"
                        : publishDestination === "youtube"
                        ? "تم نشر الفيديو على YouTube بنجاح! 🎉"
                        : publishDestination === "tiktok"
                        ? "تم نشر الفيديو على TikTok بنجاح! 🎉"
                        : "تم نشر الفيديو على المنصتين معاً بنجاح! 🎉"}
                    </span>
                  </p>
                )}

                {/* ── Action Button ── */}
                <button
                  onClick={handleUnifiedPublish}
                  disabled={isPublishing || publishSuccess}
                  className={`w-full py-3 font-black rounded-xl transition disabled:opacity-50 text-xs flex items-center justify-center gap-2 shadow-xl ${
                    publishDestination === "youtube"
                      ? "bg-red-600 hover:bg-red-500 text-white shadow-red-600/20"
                      : publishDestination === "tiktok"
                      ? "bg-[#fbbf24] hover:bg-amber-400 text-black shadow-amber-500/20"
                      : "bg-gradient-to-r from-red-600 via-amber-500 to-amber-400 hover:brightness-110 text-white shadow-amber-500/20"
                  }`}
                >
                  {isPublishing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{isScheduled ? "جاري الجدولة..." : "جاري النشر..."}</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>
                        {isScheduled
                          ? publishDestination === "youtube"
                            ? "جدولة على YouTube فقط 🎬"
                            : publishDestination === "tiktok"
                            ? "جدولة على TikTok فقط 🎵"
                            : "جدولة على المنصتين معاً (TikTok + YouTube) 🚀"
                          : publishDestination === "youtube"
                          ? "نشر الآن على YouTube 🎬"
                          : publishDestination === "tiktok"
                          ? "نشر الآن على TikTok 🎵"
                          : "نشر الآن على المنصتين معاً 🚀"}
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}
            
            {status === "error" && (
              <>
                <p className="text-red-500 text-xs md:text-sm font-bold text-center mb-8 px-6 leading-relaxed font-arabic bg-red-500/10 p-4 rounded-2xl border border-red-500/20">
                  {message || "حدث خطأ غير متوقع أثناء المعالجة."}
                </p>
                <button onClick={() => setStatus("idle")} className="w-full bg-white/5 text-white py-5 rounded-[1.5rem] font-black border border-white/10 hover:bg-white/10 transition-all">إعادة المحاولة</button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((r, j) => { 
    const i = new Image(); 
    i.crossOrigin = "anonymous"; 
    i.onload = () => {
      console.log("[Render] Image loaded successfully:", src.substring(0, 50));
      r(i);
    };
    i.onerror = (e) => {
      console.error("[Render] Image load error:", src, e);
      j(new Error("فشل في تحميل الصورة. تأكد من أن الرابط يعمل."));
    };
    i.src = src; 
    setTimeout(() => j(new Error("Image timeout: " + src.substring(0, 30))), 20000);
  });
}

function loadVideo(src: string): Promise<HTMLVideoElement> {
  return new Promise((r, j) => { 
    const v = document.createElement("video"); 
    v.src = src; 
    v.crossOrigin = "anonymous"; 
    v.muted = true; 
    v.loop = true; 
    v.playsInline = true;
    v.oncanplaythrough = () => { 
      console.log("[Render] Video loaded successfully:", src.substring(0, 50));
      v.play().catch(() => {}); 
      r(v); 
    }; 
    v.onerror = (e) => {
      console.error("[Render] Video load error:", src, e);
      j(new Error("فشل في تحميل الفيديو. تأكد من اتصالك بالإنترنت."));
    };
    setTimeout(() => j(new Error("انتهت مهلة تحميل الفيديو. حاول مرة أخرى.")), 45000);
    v.load();
  });
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (!text) return [];
  const words = text.split(' '); const lines = []; let currentLine = words[0];
  for (let i = 1; i < words.length; i++) {
    if (ctx.measureText(currentLine + " " + words[i]).width < maxWidth) { currentLine += " " + words[i]; }
    else { lines.push(currentLine); currentLine = words[i]; }
  }
  lines.push(currentLine); return lines;
}
