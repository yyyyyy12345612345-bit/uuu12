"use client";

import React, { useState, useEffect, useRef } from "react";
import { 
  Trophy, Medal, Users, MapPin, 
  Search, ShieldCheck, ChevronRight, LogIn,
  TrendingUp, Award, Crown, Phone, User, X,
  BookOpen, Headphones, Fingerprint, Calendar,
  ArrowLeft, LayoutDashboard, ChevronLeft,
  Heart, HandHeart, Swords, Plus, Clock, Timer, Target
} from "lucide-react";
import { useEditor } from "@/store/useEditor";
import { Capacitor } from '@capacitor/core';
import { auth, db } from "@/lib/firebase";
import { 
  signInWithPopup, 
  signInWithCredential,
  GoogleAuthProvider, 
  onAuthStateChanged,
  User as FirebaseUser
} from "firebase/auth";
import { 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc,
  collection, 
  query, 
  orderBy, 
  limit, 
  getDocs,
  where,
  onSnapshot,
  increment,
  addDoc,
  serverTimestamp,
  deleteDoc
} from "firebase/firestore";

const COUNTRIES = [
  "مصر", "السعودية", "الإمارات", "الكويت", "المغرب", "الجزائر", "تونس", "الأردن", "فلسطين",
  "قطر", "عمان", "البحرين", "العراق", "سوريا", "لبنان", "اليمن", "ليبيا", "السودان",
  "موريتانيا", "الصومال", "جيبوتي", "جزر القمر"
];

const getCleanCountry = (entry: any) => {
  const country = entry.country || entry.governorate;
  if (!country) return "مصر";
  if (
    country.toLowerCase() === entry.username?.toLowerCase() ||
    /^[A-Za-z0-9_@.-]+$/.test(country)
  ) {
    return "مصر";
  }
  return country;
};

interface LeaderboardProps {
  onEditProfile?: () => void;
}

export function Leaderboard({ onEditProfile }: LeaderboardProps) {
  const [user, setUser] = useState<FirebaseUser | null | undefined>(undefined);
  const [userData, setUserData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showProfileSetup, setShowProfileSetup] = useState(false);
  const [leaderboardData, setLeaderboardData] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<"global" | "governorate" | "quran" | "athkar" | "listen" | "istighfar" | "salawat">("global");
  const [leaderboardMode, setLeaderboardMode] = useState<"rank" | "duels">("rank");
  const [duels, setDuels] = useState<any[]>([]);
  const [loadingDuels, setLoadingDuels] = useState(false);
  const [friends, setFriends] = useState<any[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [showChallengeModal, setShowChallengeModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [activeQuests, setActiveQuests] = useState<any[]>([]);
  const [completedQuests, setCompletedQuests] = useState<string[]>([]);
  const { updateState } = useEditor();

  useEffect(() => {
    if (!auth || !db) return;

    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          const userDoc = await getDoc(doc(db, "users", u.uid));
          if (userDoc.exists()) {
            const data = userDoc.data();
            if (u.email && !data.email) {
              await updateDoc(doc(db, "users", u.uid), { email: u.email });
              data.email = u.email;
            }
            setUserData(data);
            setShowProfileSetup(false);
          } else {
            setShowProfileSetup(true);
          }
        } catch (e) {
          console.error("Error checking user doc:", e);
        }
      }
      setLoading(false);
      fetchQuests();
      if (u) fetchCompletedQuests(u.uid);
    });

    const authTimeout = setTimeout(() => {
      if (loading) setLoading(false);
    }, 5000);

    const handlePointsUpdate = () => {
      if (auth.currentUser) {
        getDoc(doc(db, "users", auth.currentUser.uid)).then(s => {
          if (s.exists()) setUserData(s.data());
        });
      }
    };

    window.addEventListener('pointsUpdated', handlePointsUpdate);

    return () => {
      unsubscribe();
      clearTimeout(authTimeout);
      window.removeEventListener('pointsUpdated', handlePointsUpdate);
    };
  }, []);

  // Re-fetch leaderboard whenever activeTab changes
  useEffect(() => {
    fetchLeaderboard(activeTab);
  }, [activeTab]);

  // Listen to active duels
  useEffect(() => {
    if (!db) return;
    setLoadingDuels(true);
    const q = query(collection(db, "duels"), orderBy("createdAt", "desc"), limit(20));
    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setDuels(list);
      setLoadingDuels(false);
    }, (err) => {
      console.error(err);
      setLoadingDuels(false);
    });
    return () => unsub();
  }, []);

  const lastSyncedPointsRef = useRef<number>(-1);

  // Sync user current points in active duels only when points meaningfully change
  useEffect(() => {
    if (!auth?.currentUser || !db || duels.length === 0 || !userData) return;
    const myUid = auth.currentUser.uid;
    const myCurrentPoints = Math.round(userData.totalPoints || 0);
    if (lastSyncedPointsRef.current === myCurrentPoints) return;
    lastSyncedPointsRef.current = myCurrentPoints;

    duels.forEach(async (duel) => {
      if (duel.status === "active" && duel.participants?.includes(myUid)) {
        if (Math.round(duel.currentPoints?.[myUid] || 0) !== myCurrentPoints) {
          try {
            await updateDoc(doc(db, "duels", duel.id), {
              [`currentPoints.${myUid}`]: myCurrentPoints
            });
          } catch (_) {}
        }
      }
    });
  }, [duels, userData]);

  // Load friends for challenge modal via safe public users API
  const fetchFriends = async () => {
    if (!auth?.currentUser || !db) return;
    setLoadingFriends(true);
    try {
      const myUid = auth.currentUser.uid;
      const q = query(collection(db, "friendships"), where("users", "array-contains", myUid));
      const snap = await getDocs(q);
      const friendUids = snap.docs
        .map(d => {
          const data = d.data();
          return data.users?.find((id: string) => id !== myUid);
        })
        .filter(Boolean) as string[];

      if (friendUids.length === 0) {
        setFriends([]);
        setLoadingFriends(false);
        return;
      }

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      const token = await auth.currentUser.getIdToken().catch(() => null);
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/users/public", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "get", uids: friendUids }),
      });

      if (res.ok) {
        const data = await res.json();
        const usersMap = data?.users || {};
        const list = friendUids
          .map(fUid => (usersMap[fUid] ? { id: fUid, ...usersMap[fUid] } : null))
          .filter(Boolean);
        setFriends(list);
      } else {
        setFriends([]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingFriends(false);
    }
  };

  useEffect(() => {
    if (showChallengeModal) {
      fetchFriends();
    }
  }, [showChallengeModal]);

  const handleCheer = async (duelId: string, participantUid: string) => {
    if (!auth?.currentUser || !db) {
      alert("سجل دخولك أولاً لتشجيع المتسابقين!");
      return;
    }
    const myUid = auth.currentUser.uid;
    const duel = duels.find(d => d.id === duelId);
    if (!duel) return;

    const cheerersArray = duel.cheerers?.[participantUid] || [];
    const isCheering = cheerersArray.includes(myUid);
    const duelRef = doc(db, "duels", duelId);

    try {
      const { arrayUnion, arrayRemove } = await import("firebase/firestore");
      if (isCheering) {
        await updateDoc(duelRef, {
          [`cheerers.${participantUid}`]: arrayRemove(myUid),
          [`likes.${participantUid}`]: increment(-1)
        });
      } else {
        await updateDoc(duelRef, {
          [`cheerers.${participantUid}`]: arrayUnion(myUid),
          [`likes.${participantUid}`]: increment(1)
        });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleStartDuel = async (friendId: string) => {
    if (!auth?.currentUser || !db || actionLoading) return;
    const friend = friends.find(f => f.id === friendId);
    if (!friend) return;

    setActionLoading(true);
    try {
      const myUid = auth.currentUser.uid;
      const existingDuel = duels.find(d => 
        (d.status === "active" || d.status === "pending") && 
        d.participants.includes(myUid) && 
        d.participants.includes(friendId)
      );

      if (existingDuel) {
        if (existingDuel.status === "active") {
          alert("توجد مبارزة نشطة بالفعل بينكما حالياً!");
        } else {
          alert("لقد قمت بالفعل بإرسال دعوة تحدي لهذا الصديق، بانتظار قبوله.");
        }
        setActionLoading(false);
        return;
      }

      const duelData = {
        participants: [myUid, friendId],
        names: {
          [myUid]: userData?.displayName || "أنا",
          [friendId]: friend.displayName || "صديقي"
        },
        avatars: {
          [myUid]: userData?.photoURL || "",
          [friendId]: friend.photoURL || ""
        },
        creatorId: myUid,
        status: "pending",
        createdAt: serverTimestamp(),
        endsAt: null,
        startPoints: {
          [myUid]: userData?.totalPoints || 0,
          [friendId]: friend.totalPoints || 0
        },
        currentPoints: {
          [myUid]: userData?.totalPoints || 0,
          [friendId]: friend.totalPoints || 0
        },
        likes: {
          [myUid]: 0,
          [friendId]: 0
        },
        cheerers: {
          [myUid]: [],
          [friendId]: []
        }
      };

      await addDoc(collection(db, "duels"), duelData);
      alert("⚔️ تم إرسال طلب التحدي بنجاح! بانتظار قبول صديقك لتنطلق المبارزة.");
      setShowChallengeModal(false);
    } catch (e) {
      console.error(e);
      alert("حدث خطأ أثناء بدء التحدي");
    } finally {
      setActionLoading(false);
    }
  };

  const handleAcceptDuel = async (duelId: string) => {
    if (!auth?.currentUser || !db || actionLoading) return;
    setActionLoading(true);
    try {
      const duel = duels.find(d => d.id === duelId);
      if (!duel) {
        setActionLoading(false);
        return;
      }
      
      const p1 = duel.participants[0];
      const p2 = duel.participants[1];
      let p1Points = duel.startPoints?.[p1] || 0;
      let p2Points = duel.startPoints?.[p2] || 0;

      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        const token = await auth.currentUser.getIdToken().catch(() => null);
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const res = await fetch("/api/users/public", {
          method: "POST",
          headers,
          body: JSON.stringify({ action: "get", uids: [p1, p2] }),
        });
        if (res.ok) {
          const data = await res.json();
          const usersMap = data?.users || {};
          if (usersMap[p1]) p1Points = usersMap[p1].totalPoints || 0;
          if (usersMap[p2]) p2Points = usersMap[p2].totalPoints || 0;
        }
      } catch (fetchErr) {
        console.warn("[Leaderboard] duel points lookup error:", fetchErr);
      }
      
      const endsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
      await updateDoc(doc(db, "duels", duelId), {
        status: "active",
        createdAt: serverTimestamp(),
        endsAt: endsAt.toISOString(),
        startPoints: {
          [p1]: p1Points,
          [p2]: p2Points
        },
        currentPoints: {
          [p1]: p1Points,
          [p2]: p2Points
        }
      });
      alert("⚔️ تم قبول التحدي بنجاح! لتبدأ المنافسة الآن!");
    } catch (e) {
      console.error(e);
      alert("حدث خطأ أثناء قبول التحدي");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectDuel = async (duelId: string) => {
    if (!auth?.currentUser || !db || actionLoading) return;
    if (!await window.confirm("هل أنت متأكد من رفض هذا التحدي؟")) return;
    setActionLoading(true);
    try {
      await deleteDoc(doc(db, "duels", duelId));
      alert("تم رفض وإلغاء التحدي 🚫");
    } catch (e) {
      console.error(e);
      alert("حدث خطأ أثناء رفض التحدي");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelDuel = async (duelId: string) => {
    if (!auth?.currentUser || !db || actionLoading) return;
    if (!await window.confirm("هل تريد إلغاء طلب التحدي هذا؟")) return;
    setActionLoading(true);
    try {
      await deleteDoc(doc(db, "duels", duelId));
      alert("تم إلغاء طلب التحدي ❌");
    } catch (e) {
      console.error(e);
      alert("حدث خطأ أثناء إلغاء التحدي");
    } finally {
      setActionLoading(false);
    }
  };

  const fetchQuests = async () => {
    if (!db) return;
    const q = query(collection(db, "global_quests"), orderBy("createdAt", "desc"), limit(5));
    const snapshot = await getDocs(q);
    setActiveQuests(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
  };

  const fetchCompletedQuests = async (uid: string) => {
    if (!db) return;
    const snapshot = await getDocs(collection(db, "users", uid, "completed_quests"));
    setCompletedQuests(snapshot.docs.map(d => d.id));
  };

  const handleQuestClick = async (quest: any) => {
    const rawTarget = String(quest.target || quest.type || "").toLowerCase();
    if (!rawTarget) return;

    await handleClaimPoints(quest);

    if (rawTarget === "mushaf") {
      updateState({ view: "mushaf", ...(quest.surahId ? { surahId: String(quest.surahId), startAyah: 1 } : {}) });
      window.location.href = "/mushaf";
    } else if (rawTarget === "mushaf-full" || rawTarget === "digital") {
      window.location.href = "/mushaf-full";
    } else if (rawTarget === "daily" || rawTarget === "athkar") {
      updateState({ view: "daily" });
      window.location.href = "/daily";
    } else if (rawTarget === "video") {
      window.location.href = "/video";
    } else if (rawTarget === "surah" || rawTarget === "quran") {
      const surahId = quest.surahId || (/^\d+$/.test(String(quest.target || "")) ? String(quest.target) : "");
      if (surahId) {
        updateState({ view: "mushaf", surahId, startAyah: 1 });
        window.location.href = `/audio?surahId=${surahId}`;
      } else {
        window.location.href = "/audio";
      }
    } else if (rawTarget === "rank" || rawTarget === "leaderboard") {
      // Already on leaderboard
    } else if (quest.type === "quran" || quest.type === "surah") {
      updateState({ view: "mushaf", surahId: String(quest.target), startAyah: 1 });
      window.location.href = "/mushaf";
    }
  };

  const handleClaimPoints = async (quest: any) => {
    if (completedQuests.includes(quest.id)) return;
    const { claimQuestPoints } = await import("@/lib/points");
    const result = await claimQuestPoints(quest.id, quest.points || 10);
    if (result.success) {
      setCompletedQuests(prev => [...prev, quest.id]);
      fetchLeaderboard(activeTab);
    }
  };

  const fetchLeaderboard = async (tab: string = activeTab) => {
    try {
      const res = await fetch(`/api/leaderboard?tab=${encodeURIComponent(tab)}&limit=100`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.users)) {
          setLeaderboardData(json.users.slice(0, 50));
          return;
        }
      }
    } catch (e) {
      console.warn("Leaderboard API error:", e);
    }
  };

  const handleGoogleLogin = async () => {
    if (!auth) return;
    try {
      if (Capacitor.isNativePlatform()) {
        const { GoogleSignIn } = await import('@capawesome/capacitor-google-sign-in');
        await GoogleSignIn.initialize({ clientId: "194649785258-818jpl0c7it5dsmn7a7mufu8jc1i1uud.apps.googleusercontent.com" });
        try { await GoogleSignIn.signOut(); } catch (e) {}
        const result = await GoogleSignIn.signIn();
        if (result && result.idToken) {
          const credential = GoogleAuthProvider.credential(result.idToken);
          await signInWithCredential(auth, credential);
          return;
        }
      }
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (e: any) {
      console.error("Login Error:", e);
    }
  };

  const [setupError, setSetupError] = useState("");
  const [setupData, setSetupData] = useState({
    username: "",
    displayName: "",
    phone: "",
    governorate: COUNTRIES[0]
  });

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !db) return;
    setSetupError("");
    const username = setupData.username.trim().toLowerCase();
    const displayName = setupData.displayName.trim();

    if (username.length < 3 || username.length > 15) { setSetupError("يجب أن يكون الاسم المميز بين 3 و 15 حرفاً"); return; }
    if (displayName.length < 2) { setSetupError("يرجى إدخال اسمك بشكل صحيح"); return; }
    if (!/^[a-z0-9_]+$/.test(username)) { setSetupError("الاسم المميز يجب أن يحتوي على حروف إنجليزية وأرقام فقط"); return; }

    try {
      const checkRes = await fetch("/api/auth/resolve-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "check-username", username }),
      });
      if (checkRes.ok) {
        const checkData = await checkRes.json();
        if (checkData?.success && checkData.available === false) {
          setSetupError("هذا الاسم محجوز بالفعل، اختر اسماً آخر");
          return;
        }
      }

      const newUserData = {
        uid: user.uid,
        username: username,
        displayName: displayName,
        email: user.email || "",
        photoURL: user.photoURL || "",
        phoneNumber: setupData.phone,
        country: setupData.governorate,
        governorate: setupData.governorate,
        totalPoints: 0,
        quranPoints: 0,
        athkarPoints: 0,
        listenPoints: 0,
        istighfarPoints: 0,
        salawatPoints: 0,
        streak: 0,
        badges: [],
        createdAt: new Date().toISOString(),
        lastActive: new Date().toISOString(),
        isBanned: false
      };

      await setDoc(doc(db, "users", user.uid), newUserData);
      setUserData(newUserData);
      setShowProfileSetup(false);
      fetchLeaderboard(activeTab);
    } catch (e) {
      setSetupError("حدث خطأ أثناء حفظ البيانات");
    }
  };

  const sortedLeaderboard = leaderboardData
    .filter((entry: any) => activeTab === "governorate" ? (userData && (entry.country || entry.governorate) === (userData.country || userData.governorate)) : true)
    .sort((a: any, b: any) => {
      if (activeTab === "quran") return (b.quranPoints || 0) - (a.quranPoints || 0);
      if (activeTab === "athkar") return (b.athkarPoints || 0) - (a.athkarPoints || 0);
      if (activeTab === "listen") return (b.listenPoints || 0) - (a.listenPoints || 0);
      if (activeTab === "istighfar") return (b.istighfarPoints || 0) - (a.istighfarPoints || 0);
      if (activeTab === "salawat") return (b.salawatPoints || 0) - (a.salawatPoints || 0);
      return (b.totalPoints || 0) - (a.totalPoints || 0);
    });

  const topThree = sortedLeaderboard.slice(0, 3);
  const others = sortedLeaderboard.slice(3);

  const getTabPoints = (entry: any) => {
    if (activeTab === "quran") return Math.round(entry.quranPoints || 0);
    if (activeTab === "athkar") return Math.round(entry.athkarPoints || 0);
    if (activeTab === "listen") return Math.round(entry.listenPoints || 0);
    if (activeTab === "istighfar") return Math.round(entry.istighfarPoints || 0);
    if (activeTab === "salawat") return Math.round(entry.salawatPoints || 0);
    return Math.round(entry.totalPoints || 0);
  };

  const myRankIndex = userData
    ? sortedLeaderboard.findIndex((e: any) => (e.uid || e.id) === (userData.uid || user?.uid))
    : -1;
  const myRank = myRankIndex >= 0 ? myRankIndex + 1 : null;

  if (loading || user === undefined) return (
    <div className="flex h-full items-center justify-center">
      <div className="w-11 h-11 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
    </div>
  );

  return (
    <div dir="rtl" className="w-full h-full font-arabic overflow-y-auto no-scrollbar pb-32 relative">

      {/* ══════════════════════════════════════════
          SERENE ARCHITECTURAL HONOR HALL HEADER
      ══════════════════════════════════════════ */}
      <div className="relative pt-8 pb-14 md:pt-11 md:pb-16 px-4 sm:px-6 overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-72 sanctuary-canopy-glow opacity-75" />
        <div className="pointer-events-none absolute inset-0 islamic-pattern opacity-[0.04]" />

        <div className="max-w-4xl mx-auto relative z-10 flex flex-col items-center text-center gap-3">
          <div className="w-13 h-13 rounded-2xl bg-primary/10 border border-accent/40 flex items-center justify-center text-primary shadow-sm">
            <Trophy className="w-6 h-6 text-accent" />
          </div>

          <h1 className="text-3xl md:text-4xl font-black text-foreground tracking-tight">
            لوحة الشرف
          </h1>

          <p className="text-muted-foreground font-bold text-sm md:text-base max-w-xl leading-relaxed">
            سابقوا إلى مغفرة من ربكم وجنة عرضها السموات والأرض
          </p>

          {/* Compact Current Rank & Points Summary Pill */}
          {user && userData ? (
            <div className="sanctuary-pill mt-1 px-4 py-1.5 border-accent/35 inline-flex items-center gap-3 text-xs font-black">
              <span className="inline-flex items-center gap-1.5 text-accent">
                <Award className="w-3.5 h-3.5" />
                <span>{myRank ? `المركز #${myRank}` : "متسابق نشط"}</span>
              </span>
              <span className="w-px h-3.5 bg-border" />
              <span className="text-primary tabular-nums">
                {Math.round(userData.totalPoints || 0)} نقطة
              </span>
            </div>
          ) : (
            <div className="sanctuary-pill mt-1 px-4 py-1.5 border-accent/35 inline-flex items-center gap-2 text-xs font-bold text-muted-foreground">
              <Medal className="w-3.5 h-3.5 text-accent" />
              <span>سجّل دخولك لتوثيق نقاطك والانضمام إلى قاعة الشرف</span>
            </div>
          )}

          <div className="sanctuary-gold-hairline w-44 mt-2" />
        </div>
      </div>

      {/* ══════════════════════════════════════════
          MAIN HONOR HALL CONTENT
      ══════════════════════════════════════════ */}
      <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 -mt-6 relative z-20 space-y-8 md:space-y-10">

        {/* User Status / Profile Trigger Card */}
        {user && userData ? (
          <div className="sanctuary-card rounded-3xl p-4 sm:p-5 flex flex-col md:flex-row items-center justify-between gap-4 group">
            <div className="flex items-center gap-3.5 w-full md:w-auto">
              <div className="relative shrink-0">
                <div className="w-13 h-13 md:w-15 md:h-15 rounded-2xl border-2 border-primary p-0.5 bg-card overflow-hidden">
                  <img
                    src={userData.photoURL || "/logo/logo.png"}
                    alt={userData.displayName || "User"}
                    className="w-full h-full object-cover rounded-[0.8rem]"
                  />
                </div>
                <div className="absolute -bottom-1 -left-1 w-5 h-5 bg-primary rounded-md flex items-center justify-center border border-card text-primary-foreground shadow-sm">
                  <ShieldCheck className="w-3 h-3" />
                </div>
              </div>
              <div className="text-right min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-[10px] font-black text-accent bg-accent/12 border border-accent/30 px-2 py-0.5 rounded-full">
                    الحافظ المتميز
                  </span>
                  {myRank && (
                    <span className="text-[10px] font-black text-primary bg-primary/10 px-2 py-0.5 rounded-full tabular-nums">
                      #{myRank}
                    </span>
                  )}
                </div>
                <h2 className="text-lg md:text-xl font-black text-foreground truncate">
                  {userData.displayName || userData.username}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-3 bg-secondary/60 px-4 py-2.5 rounded-2xl border border-border w-full md:w-auto justify-between md:justify-start">
              <div className="text-center px-2">
                <p className="text-[10px] font-bold text-muted-foreground">إجمالي النقاط</p>
                <p className="text-xl font-black text-primary tabular-nums">
                  {Math.round(userData.totalPoints || 0)}
                </p>
              </div>
              <div className="w-px h-8 bg-border" />
              <button
                onClick={onEditProfile}
                className="sanctuary-btn-primary px-5 py-2 rounded-xl font-black text-xs transition-all active:scale-95"
              >
                تصفح ملفك
              </button>
            </div>
          </div>
        ) : (
          <div className="sanctuary-panel p-5 sm:p-6 flex flex-col md:flex-row items-center justify-between gap-4 relative overflow-hidden">
            <div className="absolute inset-0 islamic-pattern opacity-[0.03] pointer-events-none" />
            <div className="flex items-center gap-3.5 w-full md:w-auto relative z-10">
              <div className="w-13 h-13 rounded-2xl border border-dashed border-accent/50 bg-secondary flex items-center justify-center text-primary shrink-0">
                <User className="w-6 h-6" />
              </div>
              <div className="text-right flex-1 min-w-0">
                <p className="text-[10px] font-black text-accent mb-0.5">حساب زائر</p>
                <h2 className="text-base sm:text-lg font-black text-foreground truncate">
                  لم تقم بتسجيل الدخول بعد
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5 font-bold leading-relaxed">
                  سجّل حساباً الآن لتجميع النقاط والظهور في لوحة الشرف ومنافسة القراء.
                </p>
              </div>
            </div>
            <div className="relative z-10 shrink-0 w-full md:w-auto">
              <button
                onClick={() => window.dispatchEvent(new CustomEvent("show_auth_gate"))}
                className="sanctuary-btn-primary w-full md:w-auto px-6 py-3 rounded-xl font-black text-xs flex items-center justify-center gap-2 active:scale-95 transition-all"
              >
                <LogIn className="w-4 h-4" />
                <span>سجّل دخولك الآن</span>
              </button>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════
            ELEVATED ARCHITECTURAL TOP-3 PODIUM
        ══════════════════════════════════════════ */}
        {topThree.length > 0 && (
          <section className="pt-2">
            <div className="grid grid-cols-3 items-end gap-2.5 sm:gap-5 max-w-3xl mx-auto">
              {/* Rank #2 — Architectural Silver */}
              <div className="flex flex-col">
                {topThree[1] && (
                  <button
                    onClick={() => window.dispatchEvent(new CustomEvent("show_user_profile", { detail: { userId: topThree[1].uid || topThree[1].id } }))}
                    className="sanctuary-panel border-t-[3px] border-t-slate-400 dark:border-t-slate-300 p-3 sm:p-5 pt-5 sm:pt-6 flex flex-col items-center gap-2.5 hover:-translate-y-1 transition-all cursor-pointer group text-center"
                  >
                    <div className="relative">
                      <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-full border-[3px] border-slate-400 dark:border-slate-300 p-0.5 bg-card overflow-hidden shadow-md">
                        <img
                          src={topThree[1].photoURL || "/logo/logo.png"}
                          alt="المركز الثاني"
                          className="w-full h-full object-cover rounded-full"
                        />
                      </div>
                      <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-300 text-slate-900 font-black text-[10px] sm:text-xs border-2 border-card shadow-sm tabular-nums">
                        #2
                      </span>
                    </div>
                    <div className="mt-1 min-w-0 w-full">
                      <h3 className="font-black text-foreground text-xs sm:text-base truncate">
                        {topThree[1].displayName?.split(" ")[0] || topThree[1].username}
                      </h3>
                      <p className="text-[10px] text-muted-foreground font-bold truncate mt-0.5">
                        {getCleanCountry(topThree[1])}
                      </p>
                    </div>
                    <div className="w-full py-1.5 px-2 rounded-xl bg-secondary border border-border text-primary font-black text-[11px] sm:text-sm tabular-nums">
                      {getTabPoints(topThree[1])} نقطة
                    </div>
                  </button>
                )}
              </div>

              {/* Rank #1 — Oud Gold Elevated Pedestal */}
              <div className="flex flex-col">
                {topThree[0] && (
                  <button
                    onClick={() => window.dispatchEvent(new CustomEvent("show_user_profile", { detail: { userId: topThree[0].uid || topThree[0].id } }))}
                    className="sanctuary-panel border-t-[3px] border-t-accent border-accent/45 p-3.5 sm:p-6 pt-6 sm:pt-8 pb-5 sm:pb-7 flex flex-col items-center gap-3 hover:-translate-y-1.5 transition-all cursor-pointer group text-center relative overflow-hidden shadow-lg"
                  >
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-accent/12 to-transparent" />
                    <div className="relative z-10 flex flex-col items-center">
                      <Crown className="w-5 h-5 sm:w-7 sm:h-7 text-accent mb-1.5" />
                      <div className="relative">
                        <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-full border-[3.5px] border-accent p-1 bg-card overflow-hidden shadow-lg">
                          <img
                            src={topThree[0].photoURL || "/logo/logo.png"}
                            alt="المركز الأول"
                            className="w-full h-full object-cover rounded-full"
                          />
                        </div>
                        <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-accent text-accent-foreground font-black text-[11px] sm:text-xs border-2 border-card shadow-sm tabular-nums">
                          #1
                        </span>
                      </div>
                    </div>

                    <div className="mt-1.5 min-w-0 w-full relative z-10">
                      <h3 className="font-black text-foreground text-sm sm:text-lg truncate">
                        {topThree[0].displayName?.split(" ")[0] || topThree[0].username}
                      </h3>
                      <p className="text-[10px] sm:text-xs text-muted-foreground font-bold truncate mt-0.5">
                        {getCleanCountry(topThree[0])}
                      </p>
                    </div>

                    <div className="w-full py-2 px-2 rounded-xl bg-accent/14 border border-accent/35 text-accent font-black text-xs sm:text-base tabular-nums relative z-10">
                      {getTabPoints(topThree[0])} نقطة
                    </div>
                  </button>
                )}
              </div>

              {/* Rank #3 — Warm Bronze */}
              <div className="flex flex-col">
                {topThree[2] && (
                  <button
                    onClick={() => window.dispatchEvent(new CustomEvent("show_user_profile", { detail: { userId: topThree[2].uid || topThree[2].id } }))}
                    className="sanctuary-panel border-t-[3px] border-t-amber-700/80 dark:border-t-amber-600/80 p-3 sm:p-5 pt-4 sm:pt-5 flex flex-col items-center gap-2.5 hover:-translate-y-1 transition-all cursor-pointer group text-center"
                  >
                    <div className="relative">
                      <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-full border-[3px] border-amber-700/80 dark:border-amber-600/80 p-0.5 bg-card overflow-hidden shadow-md">
                        <img
                          src={topThree[2].photoURL || "/logo/logo.png"}
                          alt="المركز الثالث"
                          className="w-full h-full object-cover rounded-full"
                        />
                      </div>
                      <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-amber-800 dark:bg-amber-700 text-amber-50 font-black text-[10px] sm:text-xs border-2 border-card shadow-sm tabular-nums">
                        #3
                      </span>
                    </div>
                    <div className="mt-1 min-w-0 w-full">
                      <h3 className="font-black text-foreground text-xs sm:text-base truncate">
                        {topThree[2].displayName?.split(" ")[0] || topThree[2].username}
                      </h3>
                      <p className="text-[10px] text-muted-foreground font-bold truncate mt-0.5">
                        {getCleanCountry(topThree[2])}
                      </p>
                    </div>
                    <div className="w-full py-1.5 px-2 rounded-xl bg-secondary border border-border text-primary font-black text-[11px] sm:text-sm tabular-nums">
                      {getTabPoints(topThree[2])} نقطة
                    </div>
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Quests Section */}
        {activeQuests.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2.5">
                <Target className="w-5 h-5 text-primary" />
                <h3 className="text-xl sm:text-2xl font-black text-foreground">المهام والمنافسات</h3>
              </div>
              <LayoutDashboard className="w-5 h-5 text-accent" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeQuests.map(q => {
                const isDone = completedQuests.includes(q.id);
                return (
                  <button
                    key={q.id}
                    disabled={isDone}
                    onClick={() => handleQuestClick(q)}
                    className={`flex items-center justify-between p-5 rounded-3xl transition-all text-right group ${
                      isDone
                        ? "sanctuary-panel opacity-60 cursor-default"
                        : "sanctuary-card hover:-translate-y-0.5 active:scale-[0.99]"
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                          isDone
                            ? "bg-secondary text-muted-foreground"
                            : "bg-primary/10 text-primary border border-primary/20 group-hover:bg-primary group-hover:text-primary-foreground"
                        }`}
                      >
                        {isDone ? <ShieldCheck className="w-6 h-6" /> : <Target className="w-6 h-6" />}
                      </div>
                      <div className="text-right min-w-0">
                        <p className="text-base font-black text-foreground truncate">{q.title}</p>
                        <p className="text-xs font-bold text-muted-foreground mt-0.5">
                          {isDone ? "تم إكمال المهمة بنجاح" : "ابدأ الآن واجمع النقاط"}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`px-4 py-1.5 rounded-full text-xs font-black shrink-0 tabular-nums border ${
                        isDone
                          ? "bg-secondary text-muted-foreground border-border"
                          : "bg-accent/14 text-accent border-accent/35"
                      }`}
                    >
                      {isDone ? "مكتملة" : `+${q.points}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Mode Toggle: Rank vs Duels */}
        <div className="flex items-center justify-center">
          <div className="sanctuary-surface p-1.5 rounded-2xl inline-flex items-center gap-1.5">
            <button
              onClick={() => setLeaderboardMode("rank")}
              className={`flex items-center gap-2 px-5 sm:px-6 py-2.5 rounded-xl font-black text-xs transition-all ${
                leaderboardMode === "rank"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>الترتيب العام</span>
            </button>
            <button
              onClick={() => setLeaderboardMode("duels")}
              className={`flex items-center gap-2 px-5 sm:px-6 py-2.5 rounded-xl font-black text-xs transition-all ${
                leaderboardMode === "duels"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Swords className="w-4 h-4" />
              <span>جولات الأصدقاء</span>
            </button>
          </div>
        </div>

        {leaderboardMode === "rank" ? (
          <section className="space-y-5">
            {/* Section Title & Category Tabs */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <TrendingUp className="w-5 h-5 text-primary" />
                <h3 className="text-xl sm:text-2xl font-black text-foreground">ترتيب المتسابقين</h3>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {[
                  { id: "global", label: "العام" },
                  { id: "governorate", label: "الدولة" },
                  { id: "quran", label: "القرآن" },
                  { id: "athkar", label: "الأذكار" },
                  { id: "listen", label: "الاستماع" },
                  { id: "istighfar", label: "الاستغفار" },
                  { id: "salawat", label: "الصلاة على النبي" }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`px-3.5 py-1.5 rounded-full font-black text-xs transition-all border ${
                      activeTab === tab.id
                        ? "bg-primary text-primary-foreground border-primary shadow-sm"
                        : "sanctuary-pill text-muted-foreground hover:text-foreground hover:border-accent/40"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Crisp Ranked List */}
            <div className="sanctuary-panel overflow-hidden">
              <div className="px-5 md:px-6 py-3.5 border-b border-border bg-secondary/45 hidden md:flex items-center text-[11px] font-black text-muted-foreground tracking-wider">
                <div className="w-16 text-center">المركز</div>
                <div className="flex-1 pr-2">المتسابق</div>
                <div className="w-52 text-center">تفاصيل النقاط</div>
                <div className="w-28 text-left">النقاط</div>
              </div>

              <div className="divide-y divide-border/75">
                {others.length === 0 && topThree.length === 0 ? (
                  <div className="p-16 text-center text-muted-foreground font-bold text-sm">
                    لا توجد بيانات حالياً.. كن أول المنافسين في لوحة الشرف.
                  </div>
                ) : (
                  sortedLeaderboard.map((entry, index) => {
                    const isMe = userData?.uid && userData.uid === (entry.uid || entry.id);
                    const rankBadgeClass =
                      index === 0
                        ? "bg-accent text-accent-foreground border-accent"
                        : index === 1
                        ? "bg-slate-200 dark:bg-slate-300 text-slate-900 border-slate-300"
                        : index === 2
                        ? "bg-amber-800 dark:bg-amber-700 text-amber-50 border-amber-700"
                        : "bg-secondary text-muted-foreground border-border";

                    return (
                      <div
                        key={entry.id}
                        onClick={() => window.dispatchEvent(new CustomEvent("show_user_profile", { detail: { userId: entry.uid || entry.id } }))}
                        className={`flex items-center px-4 md:px-6 py-3.5 hover:bg-secondary/45 transition-colors group gap-3 md:gap-5 cursor-pointer ${
                          isMe ? "bg-primary/[0.07] border-r-[3px] border-r-primary" : ""
                        }`}
                      >
                        {/* Rank Badge */}
                        <div className="w-9 md:w-16 flex items-center justify-center shrink-0">
                          <span className={`w-8 h-8 md:w-10 md:h-10 rounded-xl border flex items-center justify-center font-black text-xs md:text-sm tabular-nums ${rankBadgeClass}`}>
                            {index + 1}
                          </span>
                        </div>

                        {/* Avatar & Identity */}
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <div className="w-10 h-10 md:w-12 md:h-12 rounded-xl border border-border p-0.5 bg-card shrink-0 overflow-hidden group-hover:border-accent/55 transition-colors">
                            <img
                              src={entry.photoURL || "/logo/logo.png"}
                              alt={entry.username || "User"}
                              className="w-full h-full object-cover rounded-[0.55rem]"
                            />
                          </div>
                          <div className="text-right min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-black text-sm md:text-base text-foreground truncate">
                                {entry.displayName || entry.username}
                              </span>
                              {index < 3 && <Trophy className="w-3.5 h-3.5 text-accent shrink-0" />}
                              {isMe && (
                                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-primary/12 text-primary">
                                  أنت
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 mt-1">
                              <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground font-bold bg-secondary px-2 py-0.5 rounded-full border border-border/70">
                                <MapPin className="w-2.5 h-2.5 text-primary" />
                                <span>{getCleanCountry(entry)}</span>
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Stats Breakdown (Desktop) */}
                        <div className="hidden lg:flex items-center gap-4 w-52 justify-center text-muted-foreground">
                          <div className="flex flex-col items-center gap-0.5 group-hover:text-foreground transition-colors" title="نقاط القرآن">
                            <BookOpen className="w-3.5 h-3.5 text-primary/80" />
                            <span className="text-[10px] font-black tabular-nums">{Math.round(entry.quranPoints || 0)}</span>
                          </div>
                          <div className="flex flex-col items-center gap-0.5 group-hover:text-foreground transition-colors" title="نقاط الأذكار">
                            <Fingerprint className="w-3.5 h-3.5 text-accent" />
                            <span className="text-[10px] font-black tabular-nums">{Math.round(entry.athkarPoints || 0)}</span>
                          </div>
                          <div className="flex flex-col items-center gap-0.5 group-hover:text-foreground transition-colors" title="نقاط الاستماع">
                            <Headphones className="w-3.5 h-3.5 text-primary/80" />
                            <span className="text-[10px] font-black tabular-nums">{Math.round(entry.listenPoints || 0)}</span>
                          </div>
                          <div className="flex flex-col items-center gap-0.5 group-hover:text-foreground transition-colors" title="نقاط الاستغفار">
                            <Heart className="w-3.5 h-3.5 text-accent" />
                            <span className="text-[10px] font-black tabular-nums">{Math.round(entry.istighfarPoints || 0)}</span>
                          </div>
                          <div className="flex flex-col items-center gap-0.5 group-hover:text-foreground transition-colors" title="نقاط الصلاة على النبي">
                            <HandHeart className="w-3.5 h-3.5 text-primary/80" />
                            <span className="text-[10px] font-black tabular-nums">{Math.round(entry.salawatPoints || 0)}</span>
                          </div>
                        </div>

                        {/* Points Pill */}
                        <div className="text-left shrink-0 w-auto md:w-28 flex justify-end">
                          <div className="px-3.5 py-1.5 bg-secondary border border-border group-hover:border-accent/40 rounded-xl transition-colors">
                            <span className="text-sm md:text-base font-black text-primary tabular-nums">
                              {getTabPoints(entry)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </section>
        ) : (
          /* ======= FRIEND DUELS MODE ======= */
          <section className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Swords className="w-5 h-5 text-primary" />
                <h3 className="text-xl sm:text-2xl font-black text-foreground">جولات الأصدقاء</h3>
              </div>
              {user && (
                <button
                  onClick={() => setShowChallengeModal(true)}
                  className="sanctuary-btn-primary flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-xs active:scale-95 transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>تحدي صديق</span>
                </button>
              )}
            </div>

            {loadingDuels ? (
              <div className="flex justify-center py-12">
                <div className="w-9 h-9 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
              </div>
            ) : duels.length === 0 ? (
              <div className="sanctuary-panel p-12 text-center flex flex-col items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-secondary border border-border flex items-center justify-center text-muted-foreground">
                  <Swords className="w-6 h-6" />
                </div>
                <p className="text-foreground font-black text-lg">لا توجد مبارزات حالياً</p>
                <p className="text-muted-foreground text-xs sm:text-sm font-bold">
                  ابدأ تحدياً مع صديقك وسابقه في جمع النقاط خلال 3 أيام.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {duels.map(duel => {
                  const isPending = duel.status === "pending";
                  const myUid = auth?.currentUser?.uid;
                  const isParticipant = duel.participants.includes(myUid);

                  if (isPending && !isParticipant) return null;

                  const isActive = duel.status === "active";
                  const p1 = duel.participants[0];
                  const p2 = duel.participants[1];
                  const p1Gained = (duel.currentPoints?.[p1] || 0) - (duel.startPoints?.[p1] || 0);
                  const p2Gained = (duel.currentPoints?.[p2] || 0) - (duel.startPoints?.[p2] || 0);
                  const endsAt = duel.endsAt ? new Date(duel.endsAt) : null;
                  const isExpired = endsAt && endsAt < new Date();
                  const timeRemaining = endsAt ? Math.max(0, Math.ceil((endsAt.getTime() - Date.now()) / (1000 * 60 * 60))) : 0;
                  const winner = isExpired ? (p1Gained > p2Gained ? p1 : p2Gained > p1Gained ? p2 : null) : null;

                  if (isPending) {
                    const isCreator = duel.creatorId === myUid;
                    return (
                      <div key={duel.id} className="sanctuary-card rounded-3xl p-5 border-dashed border-accent/45 relative overflow-hidden">
                        <div className="flex items-center justify-between mb-4">
                          <div className={`inline-flex items-center gap-1.5 text-[11px] font-black px-3 py-1 rounded-full border ${isCreator ? "bg-accent/12 text-accent border-accent/35" : "bg-primary/10 text-primary border-primary/25"}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${isCreator ? "bg-accent" : "bg-primary animate-pulse"}`} />
                            <span>{isCreator ? "بانتظار قبول صديقك" : "دعوة تحدي جديدة"}</span>
                          </div>
                          <span className="text-[10px] font-bold text-muted-foreground">تحدي متبادل</span>
                        </div>

                        <div className="flex items-center justify-between gap-3 mb-5">
                          <div className="flex flex-col items-center gap-2 flex-1 min-w-0">
                            <div className="w-13 h-13 rounded-full border-2 border-border p-0.5 overflow-hidden bg-card">
                              <img src={duel.avatars?.[p1] || "/logo/logo.png"} alt="" className="w-full h-full object-cover rounded-full" />
                            </div>
                            <p className="text-xs font-black text-foreground truncate max-w-[100px]">{duel.names?.[p1]}</p>
                          </div>

                          <div className="w-10 h-10 rounded-full bg-secondary border border-accent/35 flex items-center justify-center shrink-0">
                            <Swords className="w-4 h-4 text-primary" />
                          </div>

                          <div className="flex flex-col items-center gap-2 flex-1 min-w-0">
                            <div className="w-13 h-13 rounded-full border-2 border-border p-0.5 overflow-hidden bg-card">
                              <img src={duel.avatars?.[p2] || "/logo/logo.png"} alt="" className="w-full h-full object-cover rounded-full" />
                            </div>
                            <p className="text-xs font-black text-foreground truncate max-w-[100px]">{duel.names?.[p2]}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          {isCreator ? (
                            <button
                              onClick={() => handleCancelDuel(duel.id)}
                              className="w-full py-2.5 rounded-xl border border-destructive/30 bg-destructive/10 hover:bg-destructive/15 text-destructive font-black text-xs transition-all"
                            >
                              إلغاء طلب التحدي
                            </button>
                          ) : (
                            <>
                              <button
                                onClick={() => handleAcceptDuel(duel.id)}
                                className="sanctuary-btn-primary flex-1 py-2.5 rounded-xl font-black text-xs transition-all active:scale-95"
                              >
                                قبول التحدي
                              </button>
                              <button
                                onClick={() => handleRejectDuel(duel.id)}
                                className="flex-1 py-2.5 rounded-xl border border-border bg-secondary hover:bg-muted text-muted-foreground hover:text-foreground font-black text-xs transition-all"
                              >
                                رفض
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={duel.id}
                      className={`sanctuary-card rounded-3xl p-5 transition-all ${
                        isActive && !isExpired ? "border-accent/40" : "opacity-85"
                      }`}
                    >
                      {/* Duel Status Header */}
                      <div className="flex items-center justify-between mb-4">
                        <div className={`inline-flex items-center gap-1.5 text-[11px] font-black px-3 py-1 rounded-full border ${isActive && !isExpired ? "bg-primary/10 text-primary border-primary/25" : "bg-secondary text-muted-foreground border-border"}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${isActive && !isExpired ? "bg-primary animate-pulse" : "bg-muted-foreground"}`} />
                          <span>{isActive && !isExpired ? "جارية الآن" : isExpired ? "انتهت" : duel.status}</span>
                        </div>

                        {isActive && !isExpired && timeRemaining > 0 && (
                          <div className="inline-flex items-center gap-1 text-[11px] text-muted-foreground font-bold tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-accent" />
                            <span>باقي {timeRemaining} ساعة</span>
                          </div>
                        )}
                      </div>

                      {/* Versus Display */}
                      <div className="flex items-center justify-between gap-3">
                        {/* Player 1 */}
                        <div className="flex flex-col items-center gap-2 flex-1 min-w-0">
                          <button
                            onClick={() => window.dispatchEvent(new CustomEvent("show_user_profile", { detail: { userId: p1 } }))}
                            className="flex flex-col items-center gap-1.5 group cursor-pointer"
                          >
                            <div className={`w-13 h-13 rounded-full border-2 p-0.5 overflow-hidden bg-card transition-colors ${winner === p1 ? "border-accent" : "border-border group-hover:border-primary"}`}>
                              <img src={duel.avatars?.[p1] || "/logo/logo.png"} alt="" className="w-full h-full object-cover rounded-full" />
                            </div>
                            <p className="text-xs font-black text-foreground truncate max-w-[95px]">{duel.names?.[p1] || "لاعب 1"}</p>
                          </button>

                          <div className={`px-3 py-1 rounded-xl font-black text-sm tabular-nums border ${p1Gained >= p2Gained ? "bg-primary/10 text-primary border-primary/25" : "bg-secondary text-muted-foreground border-border"}`}>
                            +{Math.round(p1Gained)}
                          </div>

                          <button
                            onClick={() => handleCheer(duel.id, p1)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black transition-all border ${
                              duel.cheerers?.[p1]?.includes(auth?.currentUser?.uid)
                                ? "bg-accent/15 text-accent border-accent/35"
                                : "bg-secondary text-muted-foreground border-border hover:text-accent hover:border-accent/35"
                            }`}
                          >
                            <Heart className={`w-3 h-3 ${duel.cheerers?.[p1]?.includes(auth?.currentUser?.uid) ? "fill-current" : ""}`} />
                            <span className="tabular-nums">{duel.likes?.[p1] || 0}</span>
                          </button>
                        </div>

                        {/* VS Emblem */}
                        <div className="flex flex-col items-center gap-1 shrink-0">
                          <div className="w-10 h-10 rounded-full bg-secondary border border-accent/35 flex items-center justify-center">
                            <Swords className="w-4 h-4 text-primary" />
                          </div>
                          <span className="text-[10px] font-black text-muted-foreground">VS</span>
                        </div>

                        {/* Player 2 */}
                        <div className="flex flex-col items-center gap-2 flex-1 min-w-0">
                          <button
                            onClick={() => window.dispatchEvent(new CustomEvent("show_user_profile", { detail: { userId: p2 } }))}
                            className="flex flex-col items-center gap-1.5 group cursor-pointer"
                          >
                            <div className={`w-13 h-13 rounded-full border-2 p-0.5 overflow-hidden bg-card transition-colors ${winner === p2 ? "border-accent" : "border-border group-hover:border-primary"}`}>
                              <img src={duel.avatars?.[p2] || "/logo/logo.png"} alt="" className="w-full h-full object-cover rounded-full" />
                            </div>
                            <p className="text-xs font-black text-foreground truncate max-w-[95px]">{duel.names?.[p2] || "لاعب 2"}</p>
                          </button>

                          <div className={`px-3 py-1 rounded-xl font-black text-sm tabular-nums border ${p2Gained >= p1Gained ? "bg-primary/10 text-primary border-primary/25" : "bg-secondary text-muted-foreground border-border"}`}>
                            +{Math.round(p2Gained)}
                          </div>

                          <button
                            onClick={() => handleCheer(duel.id, p2)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black transition-all border ${
                              duel.cheerers?.[p2]?.includes(auth?.currentUser?.uid)
                                ? "bg-accent/15 text-accent border-accent/35"
                                : "bg-secondary text-muted-foreground border-border hover:text-accent hover:border-accent/35"
                            }`}
                          >
                            <Heart className={`w-3 h-3 ${duel.cheerers?.[p2]?.includes(auth?.currentUser?.uid) ? "fill-current" : ""}`} />
                            <span className="tabular-nums">{duel.likes?.[p2] || 0}</span>
                          </button>
                        </div>
                      </div>

                      {/* Winner / Tie Banner */}
                      {isExpired && winner && (
                        <div className="mt-4 bg-accent/12 border border-accent/35 rounded-2xl p-2.5 text-center flex items-center justify-center gap-2">
                          <Trophy className="w-4 h-4 text-accent" />
                          <p className="text-xs font-black text-foreground">
                            الفائز: <span className="text-accent">{duel.names?.[winner]}</span>
                          </p>
                        </div>
                      )}
                      {isExpired && !winner && (
                        <div className="mt-4 bg-secondary border border-border rounded-2xl p-2.5 text-center">
                          <p className="text-xs font-black text-muted-foreground">انتهت الجولة بالتعادل</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* ══════════════════════════════════════════
          CHALLENGE FRIEND MODAL (SANCTUARY)
      ══════════════════════════════════════════ */}
      {showChallengeModal && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-foreground/35 dark:bg-black/75 backdrop-blur-md"
            onClick={() => setShowChallengeModal(false)}
          />
          <div className="relative w-full max-w-md sanctuary-modal p-6 sm:p-7 animate-in zoom-in-95 duration-200">
            <button
              onClick={() => setShowChallengeModal(false)}
              aria-label="إغلاق"
              className="absolute top-5 left-5 p-2 bg-secondary border border-border rounded-xl text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="text-center mb-5">
              <div className="w-13 h-13 rounded-2xl bg-primary/10 border border-accent/35 flex items-center justify-center mx-auto mb-3 text-primary">
                <Swords className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-black text-foreground">ابدأ تحدياً مع صديق</h3>
              <p className="text-xs text-muted-foreground font-bold mt-1">
                سابق صديقك في جمع النقاط لمدة 3 أيام متتالية
              </p>
            </div>

            <div className="sanctuary-gold-hairline mb-4" />

            {loadingFriends ? (
              <div className="flex justify-center py-8">
                <div className="w-8 h-8 border-3 border-primary/20 border-t-primary rounded-full animate-spin" />
              </div>
            ) : friends.length === 0 ? (
              <div className="text-center py-8 space-y-2">
                <Users className="w-10 h-10 text-muted-foreground/40 mx-auto" />
                <p className="text-sm text-foreground font-black">لا يوجد أصدقاء حالياً</p>
                <p className="text-xs text-muted-foreground font-bold">
                  أضف أصدقاء من خلال الملفات الشخصية لبدء التحديات
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto no-scrollbar">
                {friends.map(friend => (
                  <button
                    key={friend.id}
                    onClick={() => handleStartDuel(friend.id)}
                    disabled={actionLoading}
                    className="w-full flex items-center gap-3 p-3 rounded-2xl bg-background/80 border border-border hover:border-accent/45 hover:bg-secondary/60 transition-all text-right group disabled:opacity-40"
                  >
                    <div className="w-10 h-10 rounded-xl border border-border overflow-hidden shrink-0">
                      <img src={friend.photoURL || "/logo/logo.png"} alt="" className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-black text-foreground truncate">{friend.displayName}</p>
                      <p className="text-[10px] text-muted-foreground font-bold tabular-nums">
                        {Math.round(friend.totalPoints || 0)} نقطة
                      </p>
                    </div>
                    <span className="px-3.5 py-1.5 bg-primary/10 text-primary border border-primary/25 rounded-xl text-xs font-black group-hover:bg-primary group-hover:text-primary-foreground transition-all shrink-0 flex items-center gap-1">
                      <Swords className="w-3.5 h-3.5" />
                      <span>تحدي</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════
          PROFILE SETUP MODAL (ADAPTIVE SANCTUARY)
      ══════════════════════════════════════════ */}
      {showProfileSetup && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-foreground/35 dark:bg-black/75 backdrop-blur-md" />
          <div className="relative w-full max-w-lg sanctuary-modal p-6 sm:p-9 flex flex-col items-center animate-in zoom-in-95 duration-300 overflow-hidden max-h-[92dvh] overflow-y-auto no-scrollbar">
            <div className="absolute inset-0 islamic-pattern opacity-[0.04] pointer-events-none" />

            <div className="relative z-10 w-full flex flex-col items-center">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-accent/40 flex items-center justify-center mb-5 text-primary">
                <ShieldCheck className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-black text-foreground mb-1.5">إكمال الملف الشخصي</h3>
              <p className="text-muted-foreground text-xs sm:text-sm font-bold mb-6 text-center">
                أهلاً بك في رحاب القرآن! يرجى إدخال بياناتك للمشاركة في لوحة الشرف
              </p>

              <form onSubmit={handleProfileSubmit} className="w-full space-y-4">
                {setupError && (
                  <div className="bg-destructive/10 border border-destructive/35 text-destructive text-xs font-bold p-3.5 rounded-xl text-center">
                    {setupError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-muted-foreground block">
                    الاسم الذي سيظهر للناس
                  </label>
                  <input
                    required
                    maxLength={20}
                    value={setupData.displayName}
                    onChange={e => setSetupData({ ...setupData, displayName: e.target.value })}
                    className="sanctuary-input w-full py-3 px-4 text-right text-sm font-bold placeholder:text-muted-foreground/60"
                    placeholder="مثلاً: خادم القرآن"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-muted-foreground block">
                    الاسم المميز (إنجليزي فقط)
                  </label>
                  <input
                    required
                    maxLength={15}
                    dir="ltr"
                    value={setupData.username}
                    onChange={e => setSetupData({ ...setupData, username: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") })}
                    className="sanctuary-input w-full py-3 px-4 text-left text-sm font-mono placeholder:text-muted-foreground/60"
                    placeholder="username123"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-muted-foreground block">
                      الدولة
                    </label>
                    <select
                      value={setupData.governorate}
                      onChange={e => setSetupData({ ...setupData, governorate: e.target.value })}
                      className="sanctuary-input w-full py-3 px-4 text-right text-sm font-bold"
                    >
                      {COUNTRIES.map(gov => (
                        <option key={gov} value={gov} className="bg-card text-foreground">
                          {gov}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-black text-muted-foreground block">
                      رقم الهاتف
                    </label>
                    <input
                      required
                      type="tel"
                      dir="ltr"
                      value={setupData.phone}
                      onChange={e => setSetupData({ ...setupData, phone: e.target.value })}
                      className="sanctuary-input w-full py-3 px-4 text-center text-sm font-mono placeholder:text-muted-foreground/60"
                      placeholder="01XXXXXXXX"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="sanctuary-btn-primary w-full py-3.5 rounded-2xl font-black text-sm active:scale-[0.98] transition-all mt-3"
                >
                  بدء المنافسة الآن
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
