"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Send, Heart, MessageCircle, Share2, MoreHorizontal, Trash2,
  Loader2, User, EyeOff, X, AlertCircle, Bookmark, BookmarkCheck,
  Crown, BookOpen, HandHeart, Award, Users, Search,
  Trophy, Shield, Ban, Flag, Check, Image as ImageIcon, Video, HelpCircle,
  FileText, ArrowRight, UserCheck, UserPlus, LogOut, Info,
  Home, Folder, Menu
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { db, auth } from "@/lib/firebase";
import {
  collection, addDoc, getDocs, query, orderBy, limit, startAfter,
  doc, deleteDoc, updateDoc, increment, serverTimestamp, getDoc,
  setDoc, arrayUnion, arrayRemove, onSnapshot, where
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { checkAndAwardBadges } from "@/lib/badges";
import { navigateInstantly } from "@/lib/navigation";

/* ─── Helpers ─── */
const timeAgo = (date: any) => {
  if (!date) return "";
  const d = date?.toDate ? date.toDate() : new Date(date);
  const now = new Date();
  const diff = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (diff < 60) return "الآن";
  if (diff < 3600) return `منذ ${Math.floor(diff / 60)} دقيقة`;
  if (diff < 86400) return `منذ ${Math.floor(diff / 3600)} ساعة`;
  if (diff < 604800) return `منذ ${Math.floor(diff / 86400)} يوم`;
  return d.toLocaleDateString("ar-EG", { day: "numeric", month: "short" });
};

const checkModerationStatus = (text: string): "block" | "flag" | "clean" => {
  if (!text) return "clean";
  const SEVERE_PROFANITY = [
    "كسم", "خول", "عرص", "ديوث", "قحبة", "قحبه", "زبي", "طيز", "نيك", 
    "قواد", "عاهرة", "عاهره", "عاهر", "احا", "منيوك", "منيوكة", "منيوكه", 
    "كسخت", "كس", "كس اختك", "كس امك", "ياعرص", "يا خول", "يا ديوث", "شرموط", "شرموطة", "شرموطه", "شرمو",
    "طز", "قرف", "طز فيك"
  ];
  const MILD_QUESTIONABLE = [
    "كلب", "وسخ", "تفه", "تفوه", "زبالة", "زباله", "حمار", "تيس", "جحش",
    "بضان", "شخاخ", "بول", "نجس", "حيوان", "سافل", "حقير", "منحط", "قذر",
    "ابن الحرام", "اولاد الحرام", "ولاد الحرام", "ابن الكلب", "ابن كلب",
    "بنت كلب", "بنت الكلب", "يا كلب", "يا حمار", "يا حيوان", "تف عليك", "تفو عليك"
  ];
  
  let normalized = text.replace(/[\u064B-\u0652\u0670]/g, "");
  normalized = normalized
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[ؤئ]/g, "ء");

  const strippedOfSymbols = normalized.replace(/[0-9\s\-_*.,!?()؛؟?"'«»[\]{}|<>/\\@#$%^&+=~`:]/g, "");
  const cleanWithSpaces = normalized
    .replace(/[0-9\-_*.,!?()؛؟?"'«»[\]{}|<>/\\@#$%^&+=~`:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const collapseDuplicates = (str: string) => {
    let result = "";
    for (let i = 0; i < str.length; i++) {
      if (i === 0 || str[i] !== str[i - 1]) {
        result += str[i];
      }
    }
    return result;
  };

  const collapsedStripped = collapseDuplicates(strippedOfSymbols);
  const wordsList = cleanWithSpaces.split(" ");
  const collapsedWordsList = wordsList.map(w => collapseDuplicates(w));

  const severeSubstrings = [
    "كسم", "شرمو", "منيوك", "كسخت", "عرص", "ديوث", "قحبة", "قحبه", "طيز", "زبي", "نيك", "شرمط"
  ];

  for (const sub of severeSubstrings) {
    if (collapsedStripped.includes(sub) || strippedOfSymbols.includes(sub)) {
      return "block";
    }
  }

  for (const word of SEVERE_PROFANITY) {
    if (word.includes(" ")) {
      if (cleanWithSpaces.includes(word) || collapseDuplicates(cleanWithSpaces).includes(collapseDuplicates(word))) {
        return "block";
      }
    } else {
      if (wordsList.includes(word) || collapsedWordsList.includes(word)) {
        return "block";
      }
    }
  }

  for (const word of MILD_QUESTIONABLE) {
    if (word.includes(" ")) {
      if (cleanWithSpaces.includes(word) || collapseDuplicates(cleanWithSpaces).includes(collapseDuplicates(word))) {
        return "flag";
      }
    } else {
      if (wordsList.includes(word) || collapsedWordsList.includes(word)) {
        return "flag";
      }
    }
  }

  return "clean";
};

interface Post {
  id: string;
  userId: string;
  userName: string;
  userAvatar: string;
  content: string;
  createdAt: any;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  category?: string;
  backgroundStyle?: string;
  reactions?: Record<string, number>;
  isBlocked?: boolean;
  
  // Group association
  groupId?: string;

  // Reflection fields
  isReflection?: boolean;
  verseKey?: string;
  surahName?: string;
  verseText?: string;
  reflectionText?: string;
  theme?: string;

  // Poll fields
  isPoll?: boolean;
  pollQuestion?: string;
  pollOptions?: string[];
  pollVotes?: Record<string, string[]>; // optionIndex -> list of user Uids
  
  // Media attachments
  imageUrl?: string;
  videoUrl?: string;
}

interface Comment {
  id: string;
  userId: string | null;
  userName: string;
  userAvatar: string;
  content: string;
  isAnonymous: boolean;
  createdAt: any;
  isBlocked?: boolean;
  autoFlagged?: boolean;
  parentId?: string | null;
  replyToName?: string | null;
  likes?: string[];
  likesCount?: number;
}

interface RealGroup {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  category: string;
  creatorId: string;
  createdAt: any;
}

const CATEGORIES = [
  { id: "all", label: "الكل", icon: Users },
  { id: "dua", label: "أدعية 🤲", icon: HandHeart },
  { id: "reflection", label: "تدبر آية 📖", icon: BookOpen },
  { id: "hadith", label: "حديث شريف 📚", icon: Award },
  { id: "good", label: "كلمة طيبة 🌿", icon: Heart },
  { id: "saved", label: "المحفوظات 🔖", icon: Bookmark }
];

const REACTION_EMOJIS = [
  { type: "like", emoji: "❤️", label: "أعجبني" },
  { type: "amin", emoji: "🤲", label: "آمين" },
  { type: "inspired", emoji: "💡", label: "ألهمتني" },
  { type: "reflected", emoji: "📖", label: "تدبرت" }
];

// Styling configuration mapping for real group categories (Light & Dark adaptive)
const getGroupStyle = (category: string) => {
  switch (category) {
    case "reflection":
      return { gradient: "bg-primary/12 border-primary/25 text-primary", icon: BookOpen };
    case "dua":
      return { gradient: "bg-accent/15 border-accent/35 text-accent", icon: HandHeart };
    case "hadith":
      return { gradient: "bg-primary/10 border-accent/35 text-primary", icon: Award };
    default:
      return { gradient: "bg-secondary border-border text-foreground", icon: Users };
  }
};

const REFLECTION_TEMPLATES = [
  {
    id: "emerald-gold",
    label: "زمردي وعود",
    swatch: "bg-gradient-to-br from-[#0D5C4B] to-[#B58238]",
    cardClass:
      "bg-gradient-to-br from-primary/10 via-card to-accent/10 border-accent/35 text-foreground",
    verseClass: "text-primary",
  },
  {
    id: "midnight",
    label: "ليل السكينة",
    swatch: "bg-gradient-to-br from-[#0D1A15] to-[#1D352C]",
    cardClass:
      "force-dark bg-gradient-to-br from-[#0C1713] via-[#0F1E18] to-[#15241D] border-[#D4A253]/35 text-white",
    verseClass: "text-[#D4A253]",
  },
  {
    id: "royal-purple",
    label: "عنبر دافئ",
    swatch: "bg-gradient-to-br from-[#6B4A24] to-[#B58238]",
    cardClass:
      "bg-gradient-to-br from-accent/15 via-card to-secondary border-accent/40 text-foreground",
    verseClass: "text-accent",
  },
  {
    id: "glass",
    label: "رقّ هادئ",
    swatch: "bg-gradient-to-br from-[#EFECE3] to-[#DDD5C7]",
    cardClass: "bg-secondary/65 border-border text-foreground",
    verseClass: "text-primary",
  },
] as const;

const MOCK_ACTIVE_PEOPLE = [
  { id: "m1", name: "عبدالله محمد", points: "5,820 نقطة", avatar: "https://api.dicebear.com/9.x/avataaars/svg?seed=Abdullah" },
  { id: "m2", name: "أحمد الراشد", points: "1,230 نقطة", avatar: "https://api.dicebear.com/9.x/avataaars/svg?seed=Ahmed" },
  { id: "m3", name: "سارة محمد", points: "1,020 نقطة", avatar: "https://api.dicebear.com/9.x/avataaars/svg?seed=Sara" },
  { id: "m4", name: "محمد العتيبي", points: "5,560 نقطة", avatar: "https://api.dicebear.com/9.x/avataaars/svg?seed=Otaibi" },
  { id: "m5", name: "فاطمة الزهراء", points: "5,010 نقطة", avatar: "https://api.dicebear.com/9.x/avataaars/svg?seed=Fatima" }
];

const MOCK_TAGS = [
  "#القرآن_الكريم", "أذكار", "استغفار", "الدعاء", "#قصص_الأنبياء", "#نصائح", "العلم", "رمضان"
];

export function SocialFeed() {
  const [user, setUser] = useState<any>(null);
  const [userData, setUserData] = useState<any>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [newPost, setNewPost] = useState("");
  const [posting, setPosting] = useState(false);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lastDoc, setLastDoc] = useState<any>(null);
  const [hasMore, setHasMore] = useState(true);
  
  // Filtration States
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [activeSortTab, setActiveSortTab] = useState("latest"); // latest, interactive, following
  const [activeMobileTab, setActiveMobileTab] = useState("feed"); // feed, groups, dashboard
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  
  // Real Group States
  const [groups, setGroups] = useState<RealGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [joinedGroupIds, setJoinedGroupIds] = useState<Set<string>>(new Set());
  
  // Group creation modal states
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [newGroupCat, setNewGroupCat] = useState("reflection");

  // Real Follow States for the logged-in user
  const [userFollowersCount, setUserFollowersCount] = useState(0);
  const [userFollowingCount, setUserFollowingCount] = useState(0);
  const [userPostsCount, setUserPostsCount] = useState(0);
  const [followingUids, setFollowingUids] = useState<string[]>([]);

  // Composer Enhancements
  const [composerMode, setComposerMode] = useState<"text" | "reflection" | "poll" | "image" | "video">("text");
  const [selectedComposerGroupId, setSelectedComposerGroupId] = useState("");
  // Reflection Composer states
  const [composeVerseText, setComposeVerseText] = useState("");
  const [composeSurahName, setComposeSurahName] = useState("");
  const [composeReflectionText, setComposeReflectionText] = useState("");
  const [composeTheme, setComposeTheme] = useState("emerald-gold");
  // Poll Composer states
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  // Media Composer states
  const [attachedImageUrl, setAttachedImageUrl] = useState("");
  const [attachedVideoUrl, setAttachedVideoUrl] = useState("");

  // Social feed states
  const [creatorCategory, setCreatorCategory] = useState("good");
  const [creatorTheme, setCreatorTheme] = useState("glass");
  const [bookmarkedPosts, setBookmarkedPosts] = useState<Set<string>>(new Set());
  const [authorsData, setAuthorsData] = useState<Record<string, any>>({});
  const [userReactions, setUserReactions] = useState<Record<string, string>>({});
  const [activeReactionPopup, setActiveReactionPopup] = useState<string | null>(null);

  // Comments states
  const [expandedComments, setExpandedComments] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [commentText, setCommentText] = useState<Record<string, string>>({});
  const [isAnonymous, setIsAnonymous] = useState<Record<string, boolean>>({});
  const [postingComment, setPostingComment] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<{ postId: string; commentId: string; userName: string } | null>(null);
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const POSTS_PER_PAGE = 15;

  // Leaderboard dynamic query
  const [dbActivePeople, setDbActivePeople] = useState<any[]>([]);

  // Daily Challenge Interactive state
  const [dailyChallengeCompleted, setDailyChallengeCompleted] = useState(false);
  const [hasPostedToday, setHasPostedToday] = useState(false);
  const [claimingChallenge, setClaimingChallenge] = useState(false);

  // Clean Sanctuary confirmation modals for Delete & Report
  const [deleteTargetPostId, setDeleteTargetPostId] = useState<string | null>(null);
  const [reportTargetPostId, setReportTargetPostId] = useState<string | null>(null);
  const [modalActionLoading, setModalActionLoading] = useState(false);

  // Check Daily Challenge Status on mount
  useEffect(() => {
    const today = new Date().toDateString();
    const isCompleted = localStorage.getItem(`daily_challenge_${today}`) === "completed";
    setDailyChallengeCompleted(isCompleted);
  }, []);

  // Auth & Load saved bookmarks
  useEffect(() => {
    const saved = localStorage.getItem("bookmarked_posts");
    if (saved) {
      try { setBookmarkedPosts(new Set(JSON.parse(saved))); } catch (e) { console.error(e); }
    }

    let unsub: (() => void) | undefined;
    if (auth) {
      unsub = onAuthStateChanged(auth, async (u) => {
        setUser(u);
        if (u && db) {
          try {
            // Listen to active user profile details
            const snap = await getDoc(doc(db, "users", u.uid));
            if (snap.exists()) setUserData(snap.data());
          } catch (err) {
            console.error("SocialFeed profile fetch error:", err);
          }
        }
      });
    }
    return () => { if (unsub) unsub(); };
  }, []);

  // Fetch / Seed real groups
  useEffect(() => {
    if (!db) return;
    const unsub = onSnapshot(collection(db, "groups"), async (snap) => {
      if (snap.empty) {
        // Seed initial groups matching visual aesthetics
        const initial = [
          { name: "محبي القرآن الكريم", description: "مجلس تدبر آيات كتاب الله العزيز ومشاركتها.", memberCount: 12500, category: "reflection", creatorId: "system", createdAt: new Date() },
          { name: "أذكار وأدعية", description: "أدعية من القلوب ومشاركة الأذكار والأوراد اليومية.", memberCount: 8300, category: "dua", creatorId: "system", createdAt: new Date() },
          { name: "تفسير وعلوم القرآن", description: "مباحث تفسير القرآن الكريم والحديث النبوي الشريف.", memberCount: 7100, category: "hadith", creatorId: "system", createdAt: new Date() },
          { name: "المسلمون الجدد", description: "نصائح وإرشادات وكلمات طيبة للمسلمين الجدد والمهتمين.", memberCount: 5400, category: "good", creatorId: "system", createdAt: new Date() }
        ];
        for (const grp of initial) {
          await addDoc(collection(db, "groups"), grp);
        }
      } else {
        const grpList = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as RealGroup));
        setGroups(grpList);
      }
    }, (err) => {
      console.warn("[SocialFeed] groups snapshot error:", err.message);
    });
    return () => unsub();
  }, []);

  // Listen to current user's joined groups
  useEffect(() => {
    if (!user || !db) return;
    const qMembers = query(collection(db, "group_members"), where("userId", "==", user.uid));
    const unsubMembers = onSnapshot(qMembers, (snap) => {
      const ids = new Set(snap.docs.map(doc => doc.data().groupId));
      setJoinedGroupIds(ids);
    }, (err) => {
      console.warn("[SocialFeed] group_members snapshot error:", err.message);
    });
    return () => unsubMembers();
  }, [user]);

  // Listen to current user's followers, following, and posts counts (Real data stats)
  useEffect(() => {
    if (!user || !db) return;
    
    // Followers query
    const qFollowers = query(collection(db, "follows"), where("followingId", "==", user.uid));
    const unsubFollowers = onSnapshot(qFollowers, (snap) => {
      setUserFollowersCount(snap.size);
    }, (err) => {
      console.warn("[SocialFeed] followers snapshot error:", err.message);
    });

    // Following query
    const qFollowing = query(collection(db, "follows"), where("followerId", "==", user.uid));
    const unsubFollowing = onSnapshot(qFollowing, (snap) => {
      setUserFollowingCount(snap.size);
      const uids = snap.docs.map(doc => doc.data().followingId);
      setFollowingUids(uids);
    }, (err) => {
      console.warn("[SocialFeed] following snapshot error:", err.message);
    });

    // User's own posts count query & check whether user actually submitted a post today
    const qPosts = query(collection(db, "posts"), where("userId", "==", user.uid));
    const unsubPosts = onSnapshot(qPosts, (snap) => {
      setUserPostsCount(snap.size);
      const todayStr = new Date().toDateString();
      const postedToday = snap.docs.some((d) => {
        const created = d.data()?.createdAt;
        if (!created) return false;
        const dt = created?.toDate ? created.toDate() : new Date(created);
        return dt.toDateString() === todayStr;
      });
      setHasPostedToday(postedToday);
    }, (err) => {
      console.warn("[SocialFeed] posts snapshot error:", err.message);
    });

    return () => {
      unsubFollowers();
      unsubFollowing();
      unsubPosts();
    };
  }, [user]);

  // Fetch active people ordered by points dynamically (once on mount)
  useEffect(() => {
    const fetchActivePeople = async () => {
      try {
        const res = await fetch("/api/leaderboard?limit=5");
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.users)) {
            setDbActivePeople(json.users);
          }
        }
      } catch (e) {
        console.warn("Error loading active people:", e);
      }
    };
    fetchActivePeople();
  }, []);

  // Load Posts from Firestore
  const loadPosts = useCallback(async (isLoadMore = false) => {
    if (isLoadMore) setLoadingMore(true);
    else setLoadingPosts(true);

    try {
      let q;
      if (isLoadMore && lastDoc) {
        q = query(collection(db, "posts"), orderBy("createdAt", "desc"), startAfter(lastDoc), limit(POSTS_PER_PAGE));
      } else {
        q = query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(POSTS_PER_PAGE));
      }

      const snap = await getDocs(q);
      const rawPosts = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
      
      // Filter blocked posts client-side
      const newPosts = rawPosts.filter(p => p.isBlocked !== true || p.userId === user?.uid) as Post[];

      if (isLoadMore) {
        setPosts(prev => [...prev, ...newPosts]);
      } else {
        setPosts(newPosts);
      }

      setLastDoc(snap.docs[snap.docs.length - 1] || null);
      setHasMore(snap.docs.length === POSTS_PER_PAGE);

      // Batch-fetch authors data via safe public profile API (avoids N+1 and PERMISSION_DENIED)
      const uniqueUids = Array.from(new Set(newPosts.map(p => p.userId).filter(Boolean)));
      if (uniqueUids.length > 0) {
        try {
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          const token = await auth?.currentUser?.getIdToken().catch(() => null);
          if (token) headers["Authorization"] = `Bearer ${token}`;

          const res = await fetch("/api/users/public", {
            method: "POST",
            headers,
            body: JSON.stringify({ action: "get", uids: uniqueUids }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.users && typeof data.users === "object") {
              setAuthorsData(prev => ({ ...prev, ...data.users }));
            }
          }
        } catch (authorErr) {
          console.warn("[SocialFeed] Failed to batch-fetch authors:", authorErr);
        }
      }

      // Check user active reactions
      if (user) {
        const allPostIds = isLoadMore ? [...posts, ...newPosts].map(p => p.id) : newPosts.map(p => p.id);
        const reactionChecks = await Promise.all(
          allPostIds.map(async (pid) => {
            const likeSnap = await getDoc(doc(db, "posts", pid, "likes", user.uid));
            return likeSnap.exists() ? { pid, type: likeSnap.data().reactionType || "like" } : null;
          })
        );
        const reactionMap: Record<string, string> = {};
        reactionChecks.forEach(r => {
          if (r) reactionMap[r.pid] = r.type;
        });
        setUserReactions(prev => ({ ...prev, ...reactionMap }));
      }
    } catch (e) {
      console.error("Error loading posts:", e);
    } finally {
      setLoadingPosts(false);
      setLoadingMore(false);
    }
  }, [lastDoc, user, posts]);

  useEffect(() => {
    loadPosts();
  }, [user]);

  // Handle Post Creation
  const handleCreatePost = async () => {
    if (!user || posting) return;

    let contentToPost = newPost.trim();
    let isReflectionType = false;
    let isPollType = false;

    if (composerMode === "reflection") {
      if (!composeVerseText.trim() || !composeReflectionText.trim()) {
        alert("يرجى ملء تفاصيل التدبر أولاً.");
        return;
      }
      contentToPost = `💡 تدبر في سورة ${composeSurahName || "كريمة"}:\n\n« ${composeVerseText} »\n\n💡 ${composeReflectionText}`;
      isReflectionType = true;
    } else if (composerMode === "poll") {
      if (!pollQuestion.trim() || pollOptions.filter(o => o.trim()).length < 2) {
        alert("يرجى كتابة سؤال الاستطلاع وإضافة خيارين على الأقل.");
        return;
      }
      contentToPost = `📊 استطلاع رأي: ${pollQuestion.trim()}`;
      isPollType = true;
    } else if (composerMode === "image" && !attachedImageUrl.trim()) {
      alert("يرجى إدخال رابط الصورة.");
      return;
    } else if (composerMode === "video" && !attachedVideoUrl.trim()) {
      alert("يرجى إدخال رابط الفيديو.");
      return;
    }

    if (!contentToPost && !newPost.trim()) {
      alert("لا يمكن نشر منشور فارغ.");
      return;
    }

    // AI Moderation Checks
    const modStatus = checkModerationStatus(contentToPost);
    if (modStatus === "block") {
      alert("⚠️ عذراً، لا يمكن نشر محتوى يحتوي على كلمات غير لائقة.");
      return;
    }
    const isAutoBlocked = modStatus === "flag";

    setPosting(true);
    try {
      let isOffTopic = false;
      let isProfane = false;
      let reason = "";
      try {
        const modRes = await fetch("/api/moderate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: contentToPost })
        });
        if (modRes.ok) {
          const modData = await modRes.json();
          isOffTopic = !!modData.isOffTopic;
          isProfane = !!modData.isProfane;
          reason = modData.reason || "";
        }
      } catch (err) {
        console.error("Moderation check failed:", err);
      }

      if (isProfane) {
        alert(`⚠️ عذراً، لا يمكن نشر هذا المحتوى لأنه يحتوي على ألفاظ غير لائقة: ${reason}`);
        setPosting(false);
        return;
      }

      if (isOffTopic) {
        alert(`⚠️ عذراً، هذا المنشور غير متعلق بالإسلام أو المواضيع الدعوية. السبب: ${reason || "محتوى خارج السياق"}`);
        setPosting(false);
        return;
      }

      const postData: any = {
        userId: user.uid,
        userName: userData?.displayName || user.displayName || "مستخدم",
        userAvatar: userData?.photoURL || user.photoURL || `https://api.dicebear.com/9.x/avataaars/svg?seed=${user.uid}`,
        content: contentToPost,
        createdAt: serverTimestamp(),
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        category: composerMode === "reflection" ? "reflection" : creatorCategory,
        backgroundStyle: creatorTheme,
        reactions: { like: 0, amin: 0, inspired: 0, reflected: 0 },
        isBlocked: isAutoBlocked,
        autoFlagged: isAutoBlocked,
        reportsCount: isAutoBlocked ? 1 : 0
      };

      // Add real group association if posted in a group
      if (selectedComposerGroupId) {
        postData.groupId = selectedComposerGroupId;
      }

      // Add reflection metadata
      if (isReflectionType) {
        postData.isReflection = true;
        postData.verseText = composeVerseText.trim();
        postData.surahName = composeSurahName.trim() || "غير محدد";
        postData.reflectionText = composeReflectionText.trim();
        postData.theme = composeTheme;
        postData.verseKey = "1:1";
      }

      // Add poll metadata
      if (isPollType) {
        postData.isPoll = true;
        postData.pollQuestion = pollQuestion.trim();
        postData.pollOptions = pollOptions.filter(o => o.trim());
        postData.pollVotes = {};
        postData.pollOptions.forEach((_: any, idx: number) => {
          postData.pollVotes[idx.toString()] = [];
        });
      }

      // Add media metadata
      if (composerMode === "image") {
        postData.imageUrl = attachedImageUrl.trim();
      } else if (composerMode === "video") {
        postData.videoUrl = attachedVideoUrl.trim();
      }

      const docRef = await addDoc(collection(db, "posts"), postData);
      setPosts(prev => [{ id: docRef.id, ...postData, createdAt: new Date() } as Post, ...prev]);
      setHasPostedToday(true);

      // Complete Daily Challenge automatically after a verified post submission
      if (!dailyChallengeCompleted) {
        completeDailyChallenge(true);
      }

      // Reset composer states
      setNewPost("");
      setComposeVerseText("");
      setComposeReflectionText("");
      setComposeSurahName("");
      setPollQuestion("");
      setPollOptions(["", ""]);
      setAttachedImageUrl("");
      setAttachedVideoUrl("");
      setComposerMode("text");
      setCreatorTheme("glass");
      setSelectedComposerGroupId("");

      if (isAutoBlocked) {
        alert("ℹ️ تم نشر مشاركتك وهي قيد مراجعة الإدارة حالياً ولا تظهر للآخرين.");
      }
    } catch (e) {
      console.error("Error creating post:", e);
      alert("حدث خطأ أثناء نشر المنشور");
    } finally {
      setPosting(false);
    }
  };

  // Complete Daily Challenge Interactive Action (requires actually posting today)
  const completeDailyChallenge = async (verifiedPostedToday = false) => {
    if (!user || claimingChallenge || dailyChallengeCompleted) return;
    if (!verifiedPostedToday && !hasPostedToday) {
      alert("يرجى نشر مشاركة (آية، حديث، أو كلمة طيبة) اليوم أولاً لإتمام التحدي اليومي والحصول على +50 نقطة.");
      setActiveMobileTab("feed");
      return;
    }
    setClaimingChallenge(true);
    try {
      const userRef = doc(db, "users", user.uid);
      await updateDoc(userRef, {
        totalPoints: increment(50)
      });
      // Update local state
      setUserData((prev: any) => prev ? { ...prev, totalPoints: (prev.totalPoints || 0) + 50 } : prev);
      
      const today = new Date().toDateString();
      localStorage.setItem(`daily_challenge_${today}`, "completed");
      setDailyChallengeCompleted(true);
      alert("🎉 مبارك! تم إنجاز التحدي اليومي وحصلت على +50 نقطة إضافية!");
    } catch (e) {
      console.error("Error completing challenge:", e);
    } finally {
      setClaimingChallenge(false);
    }
  };

  // Real Group Join Toggle Function
  const handleToggleJoinGroup = async (groupId: string) => {
    if (!user || !db) {
      alert("يجب تسجيل الدخول أولاً للانضمام للمجموعة.");
      return;
    }
    const memberDocId = `${groupId}_${user.uid}`;
    const memberRef = doc(db, "group_members", memberDocId);
    const grpRef = doc(db, "groups", groupId);
    const isJoined = joinedGroupIds.has(groupId);

    try {
      if (isJoined) {
        await deleteDoc(memberRef);
        await updateDoc(grpRef, { memberCount: increment(-1) });
      } else {
        await setDoc(memberRef, {
          groupId,
          userId: user.uid,
          joinedAt: serverTimestamp()
        });
        await updateDoc(grpRef, { memberCount: increment(1) });
      }
    } catch (e) {
      console.error("Error toggling group membership:", e);
    }
  };

  // Real Group creation submission
  const handleCreateGroup = async () => {
    if (!user || !newGroupName.trim() || !db) return;
    try {
      const grpData = {
        name: newGroupName.trim(),
        description: newGroupDesc.trim(),
        memberCount: 1,
        category: newGroupCat,
        creatorId: user.uid,
        createdAt: serverTimestamp()
      };
      const grpRef = await addDoc(collection(db, "groups"), grpData);
      
      // Auto join creator to the group
      const memberDocId = `${grpRef.id}_${user.uid}`;
      await setDoc(doc(db, "group_members", memberDocId), {
        groupId: grpRef.id,
        userId: user.uid,
        joinedAt: serverTimestamp()
      });
      
      setNewGroupName("");
      setNewGroupDesc("");
      setShowCreateGroupModal(false);
      alert("🎉 تم إنشاء المجموعة وانضمامك إليها بنجاح!");
    } catch (e) {
      console.error(e);
      alert("حدث خطأ أثناء إنشاء المجموعة");
    }
  };

  // Toggle Reactions
  const handleReact = async (postId: string, reactionType: string) => {
    if (!user) {
      alert("يجب تسجيل الدخول أولاً للتفاعل");
      return;
    }
    
    const oldReaction = userReactions[postId];
    const likeRef = doc(db, "posts", postId, "likes", user.uid);
    const postRef = doc(db, "posts", postId);
    
    // Optimistic Update
    setUserReactions(prev => {
      const next = { ...prev };
      if (oldReaction === reactionType) {
        delete next[postId];
      } else {
        next[postId] = reactionType;
      }
      return next;
    });

    setPosts(prev => prev.map(p => {
      if (p.id !== postId) return p;
      const reactions = { ...(p.reactions || { like: 0, amin: 0, inspired: 0, reflected: 0 }) };
      
      if (oldReaction) {
        reactions[oldReaction as keyof typeof reactions] = Math.max(0, (reactions[oldReaction as keyof typeof reactions] || 0) - 1);
      }
      if (oldReaction !== reactionType) {
        reactions[reactionType as keyof typeof reactions] = (reactions[reactionType as keyof typeof reactions] || 0) + 1;
      }
      
      const totalLikes = Object.values(reactions).reduce((a, b) => a + b, 0);
      return {
        ...p,
        reactions,
        likesCount: totalLikes
      };
    }));

    try {
      if (oldReaction === reactionType) {
        await deleteDoc(likeRef);
        
        const updates: any = {};
        updates[`reactions.${reactionType}`] = increment(-1);
        updates.likesCount = increment(-1);
        await updateDoc(postRef, updates);
      } else {
        await setDoc(likeRef, { reactionType, createdAt: serverTimestamp() });
        
        const updates: any = {};
        updates[`reactions.${reactionType}`] = increment(1);
        if (oldReaction) {
          updates[`reactions.${oldReaction}`] = increment(-1);
        } else {
          updates.likesCount = increment(1);
        }
        await updateDoc(postRef, updates);
      }
    } catch (e) {
      console.error("Error setting reaction:", e);
    }
  };

  // Poll Vote Interaction
  const handleVotePoll = async (postId: string, optionIndex: number) => {
    if (!user) {
      alert("يجب تسجيل الدخول للتصويت.");
      return;
    }

    const postRef = doc(db, "posts", postId);
    const post = posts.find(p => p.id === postId);
    if (!post || !post.pollVotes) return;

    // Check if user already voted in this option or another
    let votedIndex: string | null = null;
    Object.entries(post.pollVotes).forEach(([idx, voters]) => {
      if (voters.includes(user.uid)) {
        votedIndex = idx;
      }
    });

    // Optimistic Update
    setPosts(prev => prev.map(p => {
      if (p.id !== postId) return p;
      const nextVotes = { ...p.pollVotes };
      
      if (votedIndex !== null) {
        nextVotes[votedIndex] = nextVotes[votedIndex].filter(id => id !== user.uid);
      }
      
      if (votedIndex !== optionIndex.toString()) {
        nextVotes[optionIndex.toString()] = [...(nextVotes[optionIndex.toString()] || []), user.uid];
      }

      return {
        ...p,
        pollVotes: nextVotes
      };
    }));

    try {
      const nextVotes = { ...post.pollVotes };
      if (votedIndex !== null) {
        nextVotes[votedIndex] = nextVotes[votedIndex].filter(id => id !== user.uid);
      }
      if (votedIndex !== optionIndex.toString()) {
        nextVotes[optionIndex.toString()] = [...(nextVotes[optionIndex.toString()] || []), user.uid];
      }
      await updateDoc(postRef, { pollVotes: nextVotes });
    } catch (e) {
      console.error("Error voting:", e);
    }
  };

  // Bookmark Toggle
  const toggleBookmark = (postId: string) => {
    setBookmarkedPosts(prev => {
      const next = new Set(prev);
      if (next.has(postId)) {
        next.delete(postId);
      } else {
        next.add(postId);
      }
      localStorage.setItem("bookmarked_posts", JSON.stringify(Array.from(next)));
      return next;
    });
  };

  // Report Post
  const handleReportPost = async (postId: string) => {
    if (!user) {
      alert("يجب تسجيل الدخول أولاً للإبلاغ عن منشور.");
      return;
    }
    const postRef = doc(db, "posts", postId);
    const reportUserRef = doc(db, "posts", postId, "reports", user.uid);
    
    try {
      const reportSnap = await getDoc(reportUserRef);
      if (reportSnap.exists()) {
        alert("لقد قمت بالإبلاغ عن هذا المنشور مسبقاً.");
        return;
      }
      
      await setDoc(reportUserRef, { createdAt: serverTimestamp() });
      
      const postSnap = await getDoc(postRef);
      const currentReports = (postSnap.data()?.reportsCount || 0) + 1;
      const isBlocked = currentReports >= 2;
      
      await updateDoc(postRef, {
        reportsCount: increment(1),
        isBlocked: isBlocked
      });
      
      if (isBlocked) {
        setPosts(prev => prev.filter(p => p.id !== postId));
        alert("شكرًا لك. تم حجب المنشور مؤقتاً لمراجعته من قِبل الإدارة لكثرة البلاغات.");
      } else {
        alert("تم تسجيل بلاغك بنجاح وستقوم الإدارة بمراجعته. شكرًا لك.");
      }
    } catch (e) {
      console.error("Error reporting post:", e);
      alert("حدث خطأ أثناء تقديم البلاغ.");
    }
  };

  // Share post
  const handleShare = async (post: Post) => {
    const shareText = `${post.content.slice(0, 100)}...\n\nعبر تطبيق يقين القرآن`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "منشور من يقين القرآن", text: shareText, url: window.location.origin });
      } else {
        await navigator.clipboard.writeText(shareText);
        alert("تم نسخ المنشور ✅");
      }
      const postRef = doc(db, "posts", post.id);
      await updateDoc(postRef, { sharesCount: increment(1) });
      setPosts(prev => prev.map(p => p.id === post.id ? { ...p, sharesCount: p.sharesCount + 1 } : p));
    } catch (e) { console.error(e); }
  };

  // Load Comments
  const loadComments = async (postId: string) => {
    try {
      const q = query(collection(db, "posts", postId, "comments"), orderBy("createdAt", "asc"));
      const snap = await getDocs(q);
      const cmts = snap.docs.map(d => ({ id: d.id, ...d.data() } as Comment));
      setComments(prev => ({ ...prev, [postId]: cmts }));
    } catch (e) {
      console.error("Error loading comments:", e);
    }
  };

  const toggleComments = (postId: string) => {
    if (expandedComments === postId) {
      setExpandedComments(null);
    } else {
      setExpandedComments(postId);
      if (!comments[postId]) loadComments(postId);
    }
  };

  // Post Comment
  const handlePostComment = async (postId: string) => {
    const text = commentText[postId]?.trim();
    if (!text || postingComment) return;
    
    const modStatus = checkModerationStatus(text);
    if (modStatus === "block") {
      alert("⚠️ عذراً، لا يمكن نشر تعليق يحتوي على كلمات غير لائقة.");
      return;
    }
    const isAutoBlocked = modStatus === "flag";

    if (!user) {
      alert("يجب تسجيل الدخول أولاً لإضافة تعليق (ويمكنك اختيار إخفاء هويتك بعد تسجيل الدخول).");
      window.dispatchEvent(new CustomEvent("show_auth_gate"));
      return;
    }
    const anon = isAnonymous[postId] ?? false;

    const activeReply = replyingTo && replyingTo.postId === postId ? replyingTo : null;
    const parentId = activeReply ? activeReply.commentId : null;
    const replyToName = activeReply ? activeReply.userName : null;

    setPostingComment(postId);
    try {
      let isOffTopic = false;
      let isProfane = false;
      let reason = "";
      try {
        const modRes = await fetch("/api/moderate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: text })
        });
        if (modRes.ok) {
          const modData = await modRes.json();
          isOffTopic = !!modData.isOffTopic;
          isProfane = !!modData.isProfane;
          reason = modData.reason || "";
        }
      } catch (err) {
        console.error("Comment moderation check failed:", err);
      }

      if (isProfane) {
        alert(`⚠️ عذراً، لا يمكن نشر التعليق لأنه يحتوي على ألفاظ غير لائقة: ${reason}`);
        setPostingComment(null);
        return;
      }

      if (isOffTopic) {
        alert(`⚠️ عذراً، هذا التعليق غير متعلق بالإسلام أو المواضيع الدعوية والمفيدة. السبب: ${reason}`);
        setPostingComment(null);
        return;
      }

      const commentData = {
        userId: anon ? null : user.uid,
        commenterId: user.uid,
        userName: anon ? "مجهول" : (userData?.displayName || user?.displayName || "مستخدم"),
        userAvatar: anon ? "" : (userData?.photoURL || user?.photoURL || ""),
        content: text,
        isAnonymous: anon,
        createdAt: serverTimestamp(),
        isBlocked: isAutoBlocked,
        autoFlagged: isAutoBlocked,
        parentId: parentId || null,
        replyToName: replyToName || null,
        likes: [],
        likesCount: 0
      };
      const docRef = await addDoc(collection(db, "posts", postId, "comments"), commentData);

      setComments(prev => ({
        ...prev,
        [postId]: [...(prev[postId] || []), { id: docRef.id, ...commentData, createdAt: new Date() } as Comment],
      }));
      setCommentText(prev => ({ ...prev, [postId]: "" }));
      setReplyingTo(null);

      const postRef = doc(db, "posts", postId);
      await updateDoc(postRef, { commentsCount: increment(1) });
      setPosts(prev => prev.map(p => p.id === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p));

      if (user && !isAutoBlocked) {
        try {
          await updateDoc(doc(db, "users", user.uid), {
            commentsCount: increment(1)
          });
          checkAndAwardBadges(user.uid).catch(console.error);
        } catch (err) {
          console.error(err);
        }
      }

      if (isAutoBlocked) {
        alert("ℹ️ تم نشر تعليقك وهو قيد مراجعة الإدارة حالياً.");
      }
    } catch (e) {
      console.error("Error posting comment:", e);
      alert("حدث خطأ أثناء نشر التعليق");
    } finally {
      setPostingComment(null);
    }
  };

  // Like Comment
  const handleLikeComment = async (postId: string, commentId: string) => {
    if (!user) {
      alert("يجب تسجيل الدخول أولاً للتفاعل مع التعليقات");
      return;
    }

    const postComments = comments[postId] || [];
    const cmt = postComments.find(c => c.id === commentId);
    if (!cmt) return;

    const isLiked = cmt.likes?.includes(user.uid) ?? false;

    setComments(prev => {
      const list = prev[postId] || [];
      const updated = list.map(c => {
        if (c.id !== commentId) return c;
        const currentLikes = c.likes || [];
        const nextLikes = isLiked
          ? currentLikes.filter(uid => uid !== user.uid)
          : [...currentLikes, user.uid];
        return {
          ...c,
          likes: nextLikes,
          likesCount: nextLikes.length
        };
      });
      return { ...prev, [postId]: updated };
    });

    try {
      const commentRef = doc(db, "posts", postId, "comments", commentId);
      if (isLiked) {
        await updateDoc(commentRef, {
          likes: arrayRemove(user.uid),
          likesCount: increment(-1)
        });
      } else {
        await updateDoc(commentRef, {
          likes: arrayUnion(user.uid),
          likesCount: increment(1)
        });
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Delete Post
  const handleDeletePost = async (postId: string) => {
    setModalActionLoading(true);
    try {
      await deleteDoc(doc(db, "posts", postId));
      setPosts(prev => prev.filter(p => p.id !== postId));
      setDeleteTargetPostId(null);
    } catch (e) {
      console.error(e);
      alert("حدث خطأ أثناء الحذف");
    } finally {
      setModalActionLoading(false);
    }
  };

  const handleConfirmReportPost = async (postId: string) => {
    setModalActionLoading(true);
    try {
      await handleReportPost(postId);
      setReportTargetPostId(null);
    } finally {
      setModalActionLoading(false);
    }
  };

  // Infinite Scroll
  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || loadingMore || !hasMore) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    if (scrollHeight - scrollTop - clientHeight < 200) {
      loadPosts(true);
    }
  };

  // Filter and Sort Posts
  const filteredPosts = posts.filter(p => {
    // 1. Search Query Filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const inContent = p.content?.toLowerCase().includes(q);
      const inUserName = p.userName?.toLowerCase().includes(q);
      const inVerse = p.verseText?.toLowerCase().includes(q);
      const inReflection = p.reflectionText?.toLowerCase().includes(q);
      if (!inContent && !inUserName && !inVerse && !inReflection) return false;
    }

    // 2. Tag Filter
    if (selectedTag) {
      const tagClean = selectedTag.replace("#", "");
      const inContent = p.content?.includes(tagClean) || p.content?.includes(selectedTag);
      const inVerse = p.verseText?.includes(tagClean) || p.verseText?.includes(selectedTag);
      const inReflection = p.reflectionText?.includes(tagClean) || p.reflectionText?.includes(selectedTag);
      if (!inContent && !inVerse && !inReflection) return false;
    }

    // 3. Real Group Filtration
    if (selectedGroupId) {
      return p.groupId === selectedGroupId;
    }

    // 4. Category Filter
    if (selectedCategory === "saved") {
      return bookmarkedPosts.has(p.id);
    }
    if (selectedCategory === "all") {
      // 5. Real Follow Tab Filtration
      if (activeSortTab === "following") {
        return followingUids.includes(p.userId) || p.userId === user?.uid;
      }
      return true;
    }
    return p.category === selectedCategory;
  }).sort((a, b) => {
    if (activeSortTab === "interactive") {
      return (b.likesCount + b.commentsCount) - (a.likesCount + a.commentsCount);
    }
    return 0; // Default uses Firestore desc order
  });

  // Filter Groups by Search Query
  const filteredGroups = groups.filter(g => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return g.name.toLowerCase().includes(q) || (g.description && g.description.toLowerCase().includes(q));
  });

  // Load dynamic active members
  const displayActivePeople = dbActivePeople.length > 0
    ? dbActivePeople.map((p) => ({
        id: p.id,
        name: p.displayName || "مستخدم يقين",
        points: `${Math.round(p.totalPoints || 0).toLocaleString()} نقطة`,
        avatar: p.photoURL || `https://api.dicebear.com/9.x/avataaars/svg?seed=${p.id}`
      }))
    : MOCK_ACTIVE_PEOPLE;

  const currentActiveGroup = selectedGroupId ? groups.find(g => g.id === selectedGroupId) : null;

  return (
    <div
      dir="rtl"
      className="h-full w-full overflow-hidden font-arabic relative flex flex-col bg-background text-foreground"
    >
      {/* Serene Sanctuary Ambient Canopy */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute top-0 inset-x-0 h-72 sanctuary-canopy-glow" />
        <div className="absolute bottom-12 right-1/4 w-96 h-96 sanctuary-emerald-breath rounded-full" />
      </div>

      {/* Sanctuary Majlis Sticky Header */}
      <header className="sanctuary-header-bar sticky top-0 z-50 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shrink-0 select-none">
        {/* Search Input */}
        <div className="flex items-center gap-2 w-full max-w-[155px] sm:max-w-[220px] md:max-w-[260px]">
          <div className="relative w-full">
            <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث في المجلس..."
              className="sanctuary-input w-full !rounded-full py-2 pr-10 pl-8 text-xs font-bold placeholder:text-muted-foreground text-right"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute left-3 top-1/2 -translate-y-1/2 p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Brand & Drawer Menu Trigger */}
        <div className="flex items-center gap-2.5 md:gap-3">
          <button
            type="button"
            onClick={() => {
              window.location.hash = "menu";
              window.dispatchEvent(new HashChangeEvent("hashchange"));
            }}
            aria-label="فتح القائمة"
            className="flex items-center justify-center w-9 h-9 rounded-xl bg-secondary border border-border hover:border-accent/45 text-muted-foreground hover:text-foreground transition-all"
          >
            <Menu className="w-4 h-4 text-accent" />
          </button>
          <div className="text-right">
            <h1 className="text-xs md:text-sm font-black text-foreground leading-none">
              مجلس يقين
            </h1>
            <span className="text-[7px] md:text-[8px] font-bold text-accent tracking-[0.18em] mt-1 block uppercase">
              YAQEEN MAJLIS
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl border border-accent/35 p-1 bg-card flex items-center justify-center shrink-0 shadow-sm">
            <img
              src="/logo/yaqeen-official.png"
              alt="Yaqeen Logo"
              className="w-full h-full object-contain rounded-lg"
            />
          </div>
        </div>
      </header>

      {/* Mobile Sticky Tab Selector */}
      <div className="sticky top-[60px] z-40 bg-card/90 backdrop-blur-md border-b border-border flex items-center justify-around py-2.5 px-3 gap-2 lg:hidden shrink-0">
        {[
          { id: "feed", label: "الخلاصة" },
          { id: "groups", label: "المجالس والأعضاء" },
          { id: "dashboard", label: "لوحة معلوماتي" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveMobileTab(tab.id)}
            className={`px-4 py-1.5 text-xs font-black rounded-full transition-all border ${
              activeMobileTab === tab.id
                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                : "bg-secondary/70 border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Categories Horizontal Pills */}
      <div className="relative w-full overflow-x-auto no-scrollbar flex items-center gap-2.5 px-4 sm:px-6 py-3 z-10 select-none snap-x border-b border-border/70 bg-background/60 shrink-0">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const isSelected = selectedCategory === cat.id && !selectedGroupId;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedGroupId(null);
                setSelectedCategory(cat.id);
                if (activeMobileTab !== "feed") setActiveMobileTab("feed");
              }}
              className={`flex items-center gap-2 py-2 px-4 rounded-full transition-all shrink-0 snap-center border font-bold text-xs ${
                isSelected
                  ? "bg-primary text-primary-foreground border-primary shadow-sm"
                  : "sanctuary-pill text-muted-foreground hover:text-foreground hover:border-accent/45"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main 3-Column Sanctuary Majlis Grid */}
      <div className="relative z-10 flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-7xl mx-auto px-4 py-4 w-full h-full min-h-0">
        {/* ===================== COLUMN 1: LEFT SIDEBAR (GROUPS, ACTIVE, TAGS) ===================== */}
        <aside
          className={`lg:col-span-3 flex-col h-full overflow-y-auto no-scrollbar pb-8 gap-5 ${
            activeMobileTab === "groups" ? "flex" : "hidden lg:flex"
          }`}
        >
          {/* Suggested Groups */}
          <div className="sanctuary-panel p-5 relative overflow-hidden shrink-0">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-black text-foreground">المجالس الدعوية</h3>
              <span className="text-[10px] font-bold text-accent">
                {filteredGroups.length} مجلس
              </span>
            </div>
            <div className="sanctuary-gold-hairline mb-4" />

            <div className="space-y-3">
              {filteredGroups.map((g) => {
                const style = getGroupStyle(g.category);
                const GrpIcon = style.icon;
                const isJoined = joinedGroupIds.has(g.id);
                const isSelectedGroup = selectedGroupId === g.id;

                return (
                  <div
                    key={g.id}
                    className={`w-full flex flex-col p-3.5 rounded-2xl border transition-all text-right group gap-2.5 ${
                      isSelectedGroup
                        ? "bg-primary/10 border-primary/40"
                        : "bg-secondary/55 border-border/80 hover:border-accent/40"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGroupId(g.id);
                        setSelectedCategory("all");
                        setActiveMobileTab("feed");
                      }}
                      className="flex items-center gap-3 text-right w-full"
                    >
                      <div
                        className={`w-10 h-10 rounded-xl ${style.gradient} flex items-center justify-center border shrink-0 transition-transform group-hover:scale-105`}
                      >
                        <GrpIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-black text-foreground group-hover:text-primary transition-colors truncate">
                          {g.name}
                        </h4>
                        <p className="text-[10px] text-muted-foreground font-bold mt-0.5">
                          {(g.memberCount || 0).toLocaleString()} عضو
                        </p>
                      </div>
                    </button>

                    <div className="flex justify-between items-center border-t border-border/60 pt-2 gap-2">
                      <p
                        className="text-[10px] text-muted-foreground truncate flex-1"
                        title={g.description}
                      >
                        {g.description || "لا يوجد وصف"}
                      </p>
                      {user && (
                        <button
                          type="button"
                          onClick={() => handleToggleJoinGroup(g.id)}
                          className={`px-3 py-1 rounded-full text-[10px] font-black transition-all shrink-0 ${
                            isJoined
                              ? "bg-card border border-border text-muted-foreground hover:text-destructive hover:border-destructive/40"
                              : "bg-primary text-primary-foreground hover:brightness-110"
                          }`}
                        >
                          {isJoined ? "غادر" : "انضم"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                if (!user) {
                  alert("يرجى تسجيل الدخول أولاً لإنشاء مجموعة.");
                  return;
                }
                setShowCreateGroupModal(true);
              }}
              className="w-full py-3 border border-accent/40 hover:border-accent text-accent hover:bg-accent/10 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 mt-4 active:scale-95"
            >
              <span>+ إنشاء مجلس جديد</span>
            </button>
          </div>

          {/* Active Members / Leaderboard */}
          <div className="sanctuary-panel p-5 shrink-0">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-black text-foreground">أهل الهمة والنشاط</h3>
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("show_user_profile", { detail: { userId: user?.uid } })
                  )
                }
                className="text-[10px] font-bold text-accent hover:underline"
              >
                ملفي
              </button>
            </div>
            <div className="sanctuary-gold-hairline mb-3.5" />

            <div className="space-y-2">
              {displayActivePeople.map((p, idx) => (
                <div
                  key={p.id}
                  onClick={() =>
                    p.id &&
                    window.dispatchEvent(
                      new CustomEvent("show_user_profile", { detail: { userId: p.id } })
                    )
                  }
                  className="flex items-center justify-between p-2 rounded-xl hover:bg-secondary/70 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative shrink-0">
                      <img
                        src={p.avatar}
                        alt=""
                        className="w-9 h-9 rounded-full border border-accent/35 bg-secondary object-cover"
                      />
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-primary border-2 border-card rounded-full" />
                    </div>
                    <div className="text-right min-w-0">
                      <h4 className="text-xs font-black text-foreground truncate">{p.name}</h4>
                      <p className="text-[10px] text-accent font-bold mt-0.5">{p.points}</p>
                    </div>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-black font-mono shrink-0">
                    #{idx + 1}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Popular Tags */}
          <div className="sanctuary-panel p-5 shrink-0">
            <h3 className="text-sm font-black text-foreground mb-3">الوسوم الشائعة</h3>
            <div className="sanctuary-gold-hairline mb-3.5" />
            <div className="flex flex-wrap gap-2">
              {MOCK_TAGS.map((tag) => {
                const isActive = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setSelectedTag(isActive ? null : tag);
                      setActiveMobileTab("feed");
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                      isActive
                        ? "bg-primary text-primary-foreground border-primary shadow-sm"
                        : "sanctuary-pill text-muted-foreground hover:text-foreground hover:border-accent/45"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* ===================== COLUMN 2: MAIN MAJLIS FEED ===================== */}
        <main
          ref={scrollRef}
          onScroll={handleScroll}
          className={`lg:col-span-6 flex flex-col h-full overflow-y-auto no-scrollbar pb-24 gap-5 ${
            activeMobileTab === "feed" ? "flex" : "hidden lg:flex"
          }`}
        >
          {/* Active Group Banner */}
          {selectedGroupId && currentActiveGroup && (
            <div className="sanctuary-card p-5 rounded-3xl text-right space-y-3 shrink-0">
              <div className="flex justify-between items-start gap-3">
                <div className="flex gap-3 items-center min-w-0">
                  <div
                    className={`w-12 h-12 rounded-2xl ${getGroupStyle(currentActiveGroup.category).gradient} flex items-center justify-center border shrink-0`}
                  >
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-black text-foreground leading-snug truncate">
                      {currentActiveGroup.name}
                    </h2>
                    <p className="text-[11px] text-accent font-bold">
                      {(currentActiveGroup.memberCount || 0).toLocaleString()} عضو نشط
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {user && (
                    <button
                      type="button"
                      onClick={() => handleToggleJoinGroup(currentActiveGroup.id)}
                      className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
                        joinedGroupIds.has(currentActiveGroup.id)
                          ? "bg-secondary text-foreground border border-border hover:border-destructive/40 hover:text-destructive"
                          : "sanctuary-btn-primary"
                      }`}
                    >
                      {joinedGroupIds.has(currentActiveGroup.id) ? "مغادرة" : "انضمام"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedGroupId(null)}
                    aria-label="العودة للخلاصة العامة"
                    className="p-2 rounded-xl bg-secondary border border-border text-muted-foreground hover:text-foreground"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed font-medium">
                {currentActiveGroup.description || "مجلس نقاش ودعوة للأعضاء المباركين."}
              </p>
            </div>
          )}

          {/* Post Composer inside .sanctuary-panel */}
          {user ? (
            <div className="sanctuary-panel p-5 sm:p-6 relative overflow-hidden shrink-0">
              <div className="flex gap-3.5 items-start">
                <img
                  src={
                    userData?.photoURL ||
                    user.photoURL ||
                    `https://api.dicebear.com/9.x/avataaars/svg?seed=${user.uid}`
                  }
                  alt=""
                  className="w-11 h-11 rounded-full border-2 border-accent/35 object-cover shrink-0 bg-secondary"
                />

                <div className="flex-1 min-w-0 space-y-4">
                  {/* Text Mode */}
                  {composerMode === "text" && (
                    <textarea
                      value={newPost}
                      onChange={(e) => setNewPost(e.target.value)}
                      placeholder="شارك المجلس دعاءً، خاطرة إيمانية، أو كلمة طيبة..."
                      rows={3}
                      className="sanctuary-input w-full py-3 px-4 text-xs sm:text-sm font-medium resize-none text-right leading-relaxed placeholder:text-muted-foreground"
                      maxLength={500}
                    />
                  )}

                  {/* Reflection Mode */}
                  {composerMode === "reflection" && (
                    <div className="space-y-3 p-4 bg-secondary/55 border border-accent/30 rounded-2xl">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-accent">
                          تدبر آية أو حديث شريف 📖
                        </span>
                        <button
                          type="button"
                          onClick={() => setComposerMode("text")}
                          className="p-1.5 hover:bg-card rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        value={composeSurahName}
                        onChange={(e) => setComposeSurahName(e.target.value)}
                        placeholder="السورة أو المصدر (مثال: سورة البقرة، صحيح البخاري)"
                        className="sanctuary-input w-full py-2.5 px-3.5 text-xs font-bold placeholder:text-muted-foreground"
                      />
                      <textarea
                        value={composeVerseText}
                        onChange={(e) => setComposeVerseText(e.target.value)}
                        placeholder="نص الآية الكريمة أو الحديث الشريف..."
                        rows={2}
                        className="sanctuary-input w-full py-2.5 px-3.5 text-sm font-bold font-arabic resize-none placeholder:text-muted-foreground"
                      />
                      <textarea
                        value={composeReflectionText}
                        onChange={(e) => setComposeReflectionText(e.target.value)}
                        placeholder="خاطرتك وتدبرك للآية..."
                        rows={2}
                        className="sanctuary-input w-full py-2.5 px-3.5 text-xs font-medium resize-none placeholder:text-muted-foreground"
                      />

                      {/* Gradient Template Chips */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] font-bold text-muted-foreground">
                          قالب بطاقة التدبر:
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {REFLECTION_TEMPLATES.map((tpl) => {
                            const active = composeTheme === tpl.id;
                            return (
                              <button
                                key={tpl.id}
                                type="button"
                                onClick={() => setComposeTheme(tpl.id)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border transition-all ${
                                  active
                                    ? "bg-card border-accent text-foreground shadow-sm ring-1 ring-accent/50"
                                    : "bg-card/60 border-border text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                <span
                                  className={`w-3.5 h-3.5 rounded-full border border-border/60 ${tpl.swatch}`}
                                />
                                <span>{tpl.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Poll Mode */}
                  {composerMode === "poll" && (
                    <div className="space-y-3 p-4 bg-secondary/55 border border-accent/30 rounded-2xl">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-accent">
                          إنشاء استطلاع رأي 📊
                        </span>
                        <button
                          type="button"
                          onClick={() => setComposerMode("text")}
                          className="p-1.5 hover:bg-card rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        value={pollQuestion}
                        onChange={(e) => setPollQuestion(e.target.value)}
                        placeholder="ما هو سؤال استطلاع الرأي؟"
                        className="sanctuary-input w-full py-2.5 px-3.5 text-xs font-bold placeholder:text-muted-foreground"
                      />
                      <div className="space-y-2">
                        {pollOptions.map((opt, idx) => (
                          <div key={idx} className="flex gap-2 items-center">
                            <span className="text-xs text-muted-foreground font-bold shrink-0 w-4 text-center">
                              {idx + 1}.
                            </span>
                            <input
                              value={opt}
                              onChange={(e) => {
                                const next = [...pollOptions];
                                next[idx] = e.target.value;
                                setPollOptions(next);
                              }}
                              placeholder={`الخيار ${idx + 1}`}
                              className="sanctuary-input flex-1 py-2 px-3 text-xs font-medium placeholder:text-muted-foreground"
                            />
                            {pollOptions.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPollOptions(pollOptions.filter((_, oIdx) => oIdx !== idx))
                                }
                                className="p-1.5 text-muted-foreground hover:text-destructive transition-colors"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      {pollOptions.length < 5 && (
                        <button
                          type="button"
                          onClick={() => setPollOptions([...pollOptions, ""])}
                          className="text-xs text-primary font-bold hover:underline"
                        >
                          + إضافة خيار تصويت
                        </button>
                      )}
                    </div>
                  )}

                  {/* Image Mode */}
                  {composerMode === "image" && (
                    <div className="space-y-3 p-4 bg-secondary/55 border border-accent/30 rounded-2xl">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-accent">
                          إرفاق صورة دعوية
                        </span>
                        <button
                          type="button"
                          onClick={() => setComposerMode("text")}
                          className="p-1.5 hover:bg-card rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        value={attachedImageUrl}
                        onChange={(e) => setAttachedImageUrl(e.target.value)}
                        placeholder="أدخل رابط الصورة (URL)..."
                        className="sanctuary-input w-full py-2.5 px-3.5 text-xs font-mono placeholder:text-muted-foreground"
                      />
                      <textarea
                        value={newPost}
                        onChange={(e) => setNewPost(e.target.value)}
                        placeholder="اكتب تعليقاً نافعاً على الصورة..."
                        rows={2}
                        className="sanctuary-input w-full py-2.5 px-3.5 text-xs font-medium resize-none placeholder:text-muted-foreground"
                      />
                    </div>
                  )}

                  {/* Video Mode */}
                  {composerMode === "video" && (
                    <div className="space-y-3 p-4 bg-secondary/55 border border-accent/30 rounded-2xl">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-accent">
                          إرفاق رابط فيديو
                        </span>
                        <button
                          type="button"
                          onClick={() => setComposerMode("text")}
                          className="p-1.5 hover:bg-card rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        value={attachedVideoUrl}
                        onChange={(e) => setAttachedVideoUrl(e.target.value)}
                        placeholder="أدخل رابط فيديو مباشر..."
                        className="sanctuary-input w-full py-2.5 px-3.5 text-xs font-mono placeholder:text-muted-foreground"
                      />
                      <textarea
                        value={newPost}
                        onChange={(e) => setNewPost(e.target.value)}
                        placeholder="اكتب تعليقاً على الفيديو..."
                        rows={2}
                        className="sanctuary-input w-full py-2.5 px-3.5 text-xs font-medium resize-none placeholder:text-muted-foreground"
                      />
                    </div>
                  )}

                  {/* Group Target Selector */}
                  <div className="flex items-center justify-between gap-3 bg-secondary/50 border border-border rounded-xl px-3.5 py-2.5">
                    <span className="text-[11px] font-bold text-muted-foreground">
                      انشر في مجلس:
                    </span>
                    <select
                      value={selectedComposerGroupId}
                      onChange={(e) => setSelectedComposerGroupId(e.target.value)}
                      className="sanctuary-input px-3 py-1.5 text-xs font-bold"
                    >
                      <option value="">الخلاصة العامة</option>
                      {groups
                        .filter((g) => joinedGroupIds.has(g.id) || g.creatorId === user?.uid)
                        .map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  {/* Category Selector */}
                  {composerMode !== "reflection" && (
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold text-muted-foreground">
                        تصنيف المشاركة
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {CATEGORIES.filter(
                          (c) => c.id !== "all" && c.id !== "saved" && c.id !== "reflection"
                        ).map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCreatorCategory(cat.id)}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all border ${
                              creatorCategory === cat.id
                                ? "bg-primary/15 border-primary text-primary"
                                : "bg-secondary/60 border-border text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="sanctuary-gold-hairline" />

                  {/* Composer Action Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5 items-center">
                      <button
                        type="button"
                        onClick={() => setComposerMode("text")}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all border ${
                          composerMode === "text"
                            ? "bg-primary/12 border-primary/35 text-primary"
                            : "border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
                        }`}
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>نص</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setComposerMode("reflection")}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all border ${
                          composerMode === "reflection"
                            ? "bg-accent/15 border-accent/40 text-accent"
                            : "border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
                        }`}
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">تدبر آية</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setComposerMode("poll")}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all border ${
                          composerMode === "poll"
                            ? "bg-accent/15 border-accent/40 text-accent"
                            : "border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">استطلاع</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setComposerMode("image")}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all border ${
                          composerMode === "image"
                            ? "bg-accent/15 border-accent/40 text-accent"
                            : "border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
                        }`}
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">صورة</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleCreatePost}
                      disabled={posting}
                      className="sanctuary-btn-primary flex items-center gap-2 px-5 py-2 rounded-xl font-black text-xs active:scale-95 transition-all disabled:opacity-35 disabled:cursor-not-allowed"
                    >
                      {posting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5 rtl:rotate-180" />
                      )}
                      <span>نشر في المجلس</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="sanctuary-panel p-7 text-center flex flex-col items-center gap-3.5 shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/25 flex items-center justify-center text-primary">
                <User className="w-6 h-6" />
              </div>
              <p className="text-sm text-muted-foreground font-bold leading-relaxed max-w-md">
                سجّل دخولك الآن لنشر كلمة طيبة أو مشاركة الأدعية وتدبرات الآيات في مجلس يقين.
              </p>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("show_auth_gate"))}
                className="sanctuary-btn-primary px-6 py-2.5 font-black text-xs rounded-xl transition-all active:scale-95"
              >
                تسجيل الدخول / إنشاء حساب
              </button>
            </div>
          )}

          {/* Sort Tabs Bar */}
          <div className="sanctuary-panel flex items-center justify-between px-5 py-3 shrink-0">
            <span className="text-xs text-muted-foreground font-bold">ترتيب المشاركات</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSortTab("latest")}
                className={`px-4 py-1.5 text-xs font-black rounded-full transition-all border ${
                  activeSortTab === "latest"
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-transparent border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                الأحدث
              </button>
              <button
                type="button"
                onClick={() => setActiveSortTab("interactive")}
                className={`px-4 py-1.5 text-xs font-black rounded-full transition-all border ${
                  activeSortTab === "interactive"
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-transparent border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                الأكثر تفاعلاً
              </button>
            </div>
          </div>

          {/* Posts Feed List */}
          {loadingPosts ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3.5">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
              <p className="text-xs text-muted-foreground font-bold">
                جاري تحميل مشاركات المجلس...
              </p>
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="sanctuary-panel flex flex-col items-center justify-center py-16 px-6 gap-3 text-center">
              <div className="w-14 h-14 rounded-2xl bg-secondary border border-border flex items-center justify-center text-muted-foreground">
                <MessageCircle className="w-7 h-7" />
              </div>
              <p className="text-sm text-foreground font-black">لا توجد مشاركات في هذا القسم بعد</p>
              <p className="text-xs text-muted-foreground font-medium">
                كن أول من يشارك كلمة طيبة أو تدبراً لآية كريمة!
              </p>
            </div>
          ) : (
            filteredPosts.map((post, idx) => {
              const author = authorsData[post.userId];
              const authorPoints = author?.totalPoints || 0;
              const emailLower = author?.email?.toLowerCase() || "";
              const isUserAdmin =
                emailLower === "youssefosama@gmail.com" ||
                emailLower === "youssef@yaqeen.app";
              const activeReact = userReactions[post.id];
              const reflectionStyle =
                REFLECTION_TEMPLATES.find((t) => t.id === post.theme) || REFLECTION_TEMPLATES[0];

              return (
                <motion.article
                  key={post.id}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.04, 0.25) }}
                  className="sanctuary-card rounded-3xl overflow-hidden relative shrink-0"
                >
                  {/* Post Header */}
                  <div className="flex items-center justify-between gap-2 p-5 pb-3.5">
                    <button
                      type="button"
                      onClick={() =>
                        post.userId &&
                        window.dispatchEvent(
                          new CustomEvent("show_user_profile", {
                            detail: { userId: post.userId },
                          })
                        )
                      }
                      className="flex items-center gap-3 min-w-0 cursor-pointer hover:opacity-85 transition-opacity text-right"
                    >
                      <img
                        src={
                          post.userAvatar ||
                          `https://api.dicebear.com/9.x/avataaars/svg?seed=${post.userId}`
                        }
                        alt=""
                        className="w-11 h-11 rounded-full border border-accent/35 object-cover bg-secondary shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-black truncate text-foreground">
                            {post.userName}
                          </p>

                          {isUserAdmin ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-black bg-accent/15 text-accent border border-accent/35 px-2 py-0.5 rounded-md">
                              <Crown className="w-2.5 h-2.5" /> مشرف
                            </span>
                          ) : authorPoints > 1000 ? (
                            <span className="inline-flex items-center text-[10px] font-black bg-primary/12 text-primary border border-primary/25 px-2 py-0.5 rounded-md">
                              طالب علم
                            </span>
                          ) : authorPoints > 500 ? (
                            <span className="inline-flex items-center text-[10px] font-black bg-secondary text-foreground border border-border px-2 py-0.5 rounded-md">
                              نشط
                            </span>
                          ) : null}

                          {authorPoints > 0 && (
                            <span className="text-[10px] font-bold border border-border px-1.5 py-0.5 rounded-md text-muted-foreground bg-secondary/70">
                              Lvl {Math.floor(authorPoints / 100) + 1}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] font-bold mt-0.5 text-muted-foreground">
                          {timeAgo(post.createdAt)}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {post.category && (
                        <span className="sanctuary-pill text-[10px] font-bold px-2.5 py-1 text-muted-foreground hidden sm:inline-flex">
                          {CATEGORIES.find((c) => c.id === post.category)?.label || post.category}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleBookmark(post.id)}
                        className="p-2 rounded-xl transition-colors bg-secondary/75 hover:bg-secondary border border-border text-muted-foreground hover:text-accent"
                        title={bookmarkedPosts.has(post.id) ? "إزالة الحفظ" : "حفظ المنشور"}
                      >
                        {bookmarkedPosts.has(post.id) ? (
                          <BookmarkCheck className="w-4 h-4 text-accent" />
                        ) : (
                          <Bookmark className="w-4 h-4" />
                        )}
                      </button>

                      {user && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setMenuOpen(menuOpen === post.id ? null : post.id)}
                            aria-label="خيارات المنشور"
                            className="p-2 rounded-xl transition-colors bg-secondary/75 hover:bg-secondary border border-border text-muted-foreground hover:text-foreground"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                          <AnimatePresence>
                            {menuOpen === post.id && (
                              <motion.div
                                initial={{ opacity: 0, scale: 0.94 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.94 }}
                                className="absolute left-0 top-full mt-1.5 bg-card border border-border rounded-2xl shadow-xl overflow-hidden z-50 min-w-[155px]"
                              >
                                {user.uid === post.userId ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteTargetPostId(post.id);
                                      setMenuOpen(null);
                                    }}
                                    className="w-full flex items-center gap-2 px-4 py-3 text-destructive text-xs font-bold hover:bg-destructive/10 transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    حذف المنشور
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReportTargetPostId(post.id);
                                      setMenuOpen(null);
                                    }}
                                    className="w-full flex items-center gap-2 px-4 py-3 text-accent text-xs font-bold hover:bg-accent/10 transition-colors"
                                  >
                                    <AlertCircle className="w-3.5 h-3.5" />
                                    الإبلاغ عن المنشور
                                  </button>
                                )}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="sanctuary-gold-hairline mx-5" />

                  {/* Post Content */}
                  <div className="px-5 sm:px-6 py-4">
                    {post.isReflection ? (
                      <div
                        className={`p-6 md:p-7 rounded-2xl border relative overflow-hidden text-center ${reflectionStyle.cardClass}`}
                      >
                        <div className="relative z-10 space-y-4">
                          <p
                            className={`font-arabic text-xl md:text-2xl font-bold leading-relaxed select-text ${reflectionStyle.verseClass}`}
                            dir="rtl"
                          >
                            « {post.verseText} »
                          </p>
                          <p className="text-[11px] opacity-70 font-bold">
                            [ {post.surahName} ]
                          </p>
                          <div className="sanctuary-gold-hairline max-w-[120px] mx-auto" />
                          <p
                            className="text-xs md:text-sm leading-relaxed font-medium whitespace-pre-wrap text-right opacity-90"
                            dir="rtl"
                          >
                            {post.reflectionText}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <p className="text-sm md:text-[15px] leading-relaxed whitespace-pre-wrap break-words font-medium text-right text-foreground">
                          {post.content}
                        </p>

                        {/* Interactive Poll */}
                        {post.isPoll && post.pollOptions && post.pollVotes && (
                          <div className="p-4 bg-secondary/55 border border-border rounded-2xl space-y-2.5 mt-3">
                            <p className="text-xs font-black text-accent">استطلاع رأي 📊</p>
                            {(() => {
                              const allVotesCount = Object.values(post.pollVotes).reduce(
                                (sum, vList) => sum + vList.length,
                                0
                              );
                              return post.pollOptions.map((opt, optIdx) => {
                                const optionVotes = post.pollVotes?.[optIdx.toString()] || [];
                                const hasVoted = user && optionVotes.includes(user.uid);
                                const percentage =
                                  allVotesCount > 0
                                    ? Math.round((optionVotes.length / allVotesCount) * 100)
                                    : 0;

                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    onClick={() => handleVotePoll(post.id, optIdx)}
                                    className={`w-full relative p-3 rounded-xl border overflow-hidden text-right flex items-center justify-between transition-all ${
                                      hasVoted
                                        ? "border-primary bg-card"
                                        : "border-border bg-card/70 hover:border-accent/45"
                                    }`}
                                  >
                                    <div
                                      className="absolute inset-y-0 right-0 bg-primary/15 border-l border-primary/30 transition-all duration-500"
                                      style={{ width: `${percentage}%` }}
                                    />
                                    <span className="relative z-10 text-xs font-bold text-foreground flex items-center gap-2">
                                      {hasVoted && <Check className="w-3.5 h-3.5 text-primary" />}
                                      <span>{opt}</span>
                                    </span>
                                    <span className="relative z-10 text-[11px] font-mono text-primary font-black">
                                      {percentage}% ({optionVotes.length})
                                    </span>
                                  </button>
                                );
                              });
                            })()}
                          </div>
                        )}

                        {/* Image attachment */}
                        {post.imageUrl && (
                          <div className="rounded-2xl border border-border overflow-hidden shadow-sm max-h-[340px] mt-2 bg-secondary">
                            <img
                              src={post.imageUrl}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}

                        {/* Video attachment */}
                        {post.videoUrl && (
                          <div className="rounded-2xl border border-border overflow-hidden shadow-sm aspect-video mt-2 bg-black flex items-center justify-center">
                            <video
                              src={post.videoUrl}
                              controls
                              className="w-full h-full object-contain"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {post.isBlocked && (
                      <div className="mt-3 p-3 rounded-xl bg-destructive/10 border border-destructive/25 text-destructive text-xs font-bold flex items-center gap-2 justify-end">
                        <span>هذا المنشور قيد مراجعة الإدارة حالياً ولا يظهر للعامة.</span>
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      </div>
                    )}
                  </div>

                  {/* Reaction & Comment Counts Bar */}
                  {(post.likesCount > 0 || post.commentsCount > 0) && (
                    <div className="flex items-center justify-between px-5 py-2.5 border-t border-border/60 bg-secondary/35">
                      <div className="flex items-center gap-1">
                        {post.reactions &&
                          Object.entries(post.reactions).map(([type, count]) => {
                            if (count <= 0) return null;
                            const rx = REACTION_EMOJIS.find((r) => r.type === type);
                            return (
                              <span key={type} className="text-xs" title={`${rx?.label}: ${count}`}>
                                {rx?.emoji}
                              </span>
                            );
                          })}
                        <span className="text-[11px] font-bold mr-1.5 text-muted-foreground">
                          {post.likesCount} تفاعل
                        </span>
                      </div>

                      {post.commentsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleComments(post.id)}
                          className="text-[11px] font-bold transition-colors text-muted-foreground hover:text-primary"
                        >
                          {post.commentsCount} تعليق
                        </button>
                      )}
                    </div>
                  )}

                  {/* Social Action Bar */}
                  <div className="flex border-t border-border/80 relative bg-card">
                    {/* Reaction Button + Popover */}
                    <div
                      className="flex-1 relative"
                      onMouseLeave={() => setActiveReactionPopup(null)}
                    >
                      <button
                        type="button"
                        onClick={() => handleReact(post.id, "like")}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setActiveReactionPopup(post.id);
                        }}
                        onDoubleClick={() => setActiveReactionPopup(post.id)}
                        className={`w-full flex items-center justify-center gap-2 py-3 text-xs font-black transition-all active:scale-95 ${
                          activeReact
                            ? "text-primary"
                            : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                        }`}
                      >
                        {activeReact ? (
                          <span className="text-base">
                            {REACTION_EMOJIS.find((r) => r.type === activeReact)?.emoji}
                          </span>
                        ) : (
                          <Heart className="w-4 h-4" />
                        )}
                        <span>
                          {activeReact
                            ? REACTION_EMOJIS.find((r) => r.type === activeReact)?.label
                            : "تفاعل"}
                        </span>
                      </button>

                      {activeReactionPopup === post.id && (
                        <div className="sanctuary-surface absolute bottom-full right-1/2 translate-x-1/2 mb-2 rounded-full px-4 py-2 flex gap-3.5 shadow-xl z-50 animate-in fade-in slide-in-from-bottom-2 duration-150">
                          {REACTION_EMOJIS.map((r) => (
                            <button
                              key={r.type}
                              type="button"
                              onClick={() => {
                                handleReact(post.id, r.type);
                                setActiveReactionPopup(null);
                              }}
                              className="hover:scale-125 active:scale-90 transition-all text-xl flex flex-col items-center select-none"
                              title={r.label}
                            >
                              <span>{r.emoji}</span>
                              <span className="text-[8px] text-muted-foreground font-black mt-0.5">
                                {r.label}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleComments(post.id)}
                      className="flex-1 flex items-center justify-center gap-2 py-3 text-xs font-black transition-all active:scale-95 border-r border-border/80 text-muted-foreground hover:text-primary hover:bg-secondary/50"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>تعليق</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleShare(post)}
                      className="flex-1 flex items-center justify-center gap-2 py-3 text-xs font-black transition-all active:scale-95 border-r border-border/80 text-muted-foreground hover:text-accent hover:bg-secondary/50"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>مشاركة</span>
                    </button>
                  </div>

                  {/* Comments Drawer */}
                  <AnimatePresence>
                    {expandedComments === post.id && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="border-t border-border overflow-hidden bg-secondary/35"
                      >
                        <div className="p-4 space-y-3.5 max-h-[380px] overflow-y-auto no-scrollbar">
                          {(() => {
                            const allCmts = comments[post.id] || [];
                            const visibleCmts = allCmts.filter(
                              (cmt) => !cmt.isBlocked || cmt.userId === user?.uid
                            );
                            const parentCmts = visibleCmts.filter((cmt) => !cmt.parentId);
                            const repliesCmts = visibleCmts.filter((cmt) => !!cmt.parentId);

                            const sortedParents = [...parentCmts].sort((a, b) => {
                              const likesA = a.likesCount || 0;
                              const likesB = b.likesCount || 0;
                              if (likesB !== likesA) return likesB - likesA;
                              const timeA = a.createdAt?.toDate
                                ? a.createdAt.toDate().getTime()
                                : new Date(a.createdAt).getTime();
                              const timeB = b.createdAt?.toDate
                                ? b.createdAt.toDate().getTime()
                                : new Date(b.createdAt).getTime();
                              return timeA - timeB;
                            });

                            if (sortedParents.length === 0) {
                              return (
                                <p className="text-center text-xs text-muted-foreground py-4 font-bold">
                                  لا توجد تعليقات بعد — كن أول من يعلّق بكلمة طيبة!
                                </p>
                              );
                            }

                            return sortedParents.map((cmt) => {
                              const commentReplies = repliesCmts.filter(
                                (r) => r.parentId === cmt.id
                              );
                              const userLiked = user && cmt.likes?.includes(user.uid);

                              return (
                                <div
                                  key={cmt.id}
                                  className="space-y-3 border-b border-border/60 pb-3 last:border-b-0 last:pb-0"
                                >
                                  {/* Parent Comment */}
                                  <div className="flex gap-3 items-start text-right">
                                    {cmt.isAnonymous ? (
                                      <div className="w-8 h-8 rounded-full bg-card flex items-center justify-center shrink-0 border border-border">
                                        <EyeOff className="w-3.5 h-3.5 text-muted-foreground" />
                                      </div>
                                    ) : (
                                      <img
                                        src={
                                          cmt.userAvatar ||
                                          `https://api.dicebear.com/9.x/avataaars/svg?seed=${cmt.userId}`
                                        }
                                        alt=""
                                        className="w-8 h-8 rounded-full border border-border shrink-0 object-cover bg-card"
                                      />
                                    )}
                                    <div className="flex-1 min-w-0">
                                      <div className="border rounded-2xl px-3.5 py-2.5 bg-card border-border">
                                        <p className="text-[11px] font-black mb-1 flex items-center justify-between gap-2 text-foreground">
                                          <span>
                                            {cmt.isAnonymous ? "مجهول" : cmt.userName}
                                          </span>
                                          {cmt.isBlocked && (
                                            <span className="text-[9px] bg-destructive/10 text-destructive border border-destructive/25 px-2 py-0.5 rounded-full font-bold">
                                              قيد المراجعة
                                            </span>
                                          )}
                                        </p>
                                        <p className="text-xs leading-relaxed break-words font-medium text-foreground/90">
                                          {cmt.content}
                                        </p>
                                      </div>

                                      <div className="flex items-center gap-4 mt-1.5 px-2">
                                        <span className="text-[10px] font-bold text-muted-foreground">
                                          {timeAgo(cmt.createdAt)}
                                        </span>

                                        <button
                                          type="button"
                                          onClick={() => handleLikeComment(post.id, cmt.id)}
                                          className={`text-[10px] font-black transition-colors flex items-center gap-1 ${
                                            userLiked
                                              ? "text-destructive"
                                              : "text-muted-foreground hover:text-foreground"
                                          }`}
                                        >
                                          <Heart
                                            className={`w-3 h-3 ${userLiked ? "fill-destructive" : ""}`}
                                          />
                                          <span>
                                            أعجبني{" "}
                                            {(cmt.likesCount || 0) > 0
                                              ? `(${cmt.likesCount})`
                                              : ""}
                                          </span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => {
                                            setReplyingTo({
                                              postId: post.id,
                                              commentId: cmt.id,
                                              userName: cmt.isAnonymous ? "مجهول" : cmt.userName,
                                            });
                                            const inputEl = document.getElementById(
                                              `comment-input-${post.id}`
                                            );
                                            if (inputEl) inputEl.focus();
                                          }}
                                          className="text-[10px] font-black transition-colors text-muted-foreground hover:text-primary"
                                        >
                                          رد
                                        </button>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Nested Replies */}
                                  {commentReplies.length > 0 && (
                                    <div className="mr-8 pr-3 border-r-2 border-accent/30 space-y-2.5 mt-2">
                                      {commentReplies.map((reply) => {
                                        const replyLiked = user && reply.likes?.includes(user.uid);
                                        return (
                                          <div
                                            key={reply.id}
                                            className="flex gap-2.5 items-start text-right"
                                          >
                                            {reply.isAnonymous ? (
                                              <div className="w-7 h-7 rounded-full bg-card flex items-center justify-center shrink-0 border border-border">
                                                <EyeOff className="w-3 h-3 text-muted-foreground" />
                                              </div>
                                            ) : (
                                              <img
                                                src={
                                                  reply.userAvatar ||
                                                  `https://api.dicebear.com/9.x/avataaars/svg?seed=${reply.userId}`
                                                }
                                                alt=""
                                                className="w-7 h-7 rounded-full border border-border shrink-0 object-cover bg-card"
                                              />
                                            )}
                                            <div className="flex-1 min-w-0">
                                              <div className="border rounded-2xl px-3 py-2 bg-card border-border">
                                                <p className="text-[10px] font-black mb-0.5 flex items-center justify-between gap-2 text-foreground">
                                                  <span>
                                                    {reply.isAnonymous ? "مجهول" : reply.userName}
                                                    {reply.replyToName && (
                                                      <span className="text-[9px] text-primary font-bold mr-1.5">
                                                        رداً على @{reply.replyToName}
                                                      </span>
                                                    )}
                                                  </span>
                                                  {reply.isBlocked && (
                                                    <span className="text-[9px] bg-destructive/10 text-destructive border border-destructive/25 px-1.5 py-0.5 rounded-full font-bold">
                                                      قيد المراجعة
                                                    </span>
                                                  )}
                                                </p>
                                                <p className="text-xs leading-relaxed break-words font-medium text-foreground/90">
                                                  {reply.content}
                                                </p>
                                              </div>

                                              <div className="flex items-center gap-4 mt-1 px-2">
                                                <span className="text-[10px] font-bold text-muted-foreground">
                                                  {timeAgo(reply.createdAt)}
                                                </span>

                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleLikeComment(post.id, reply.id)
                                                  }
                                                  className={`text-[10px] font-black transition-colors flex items-center gap-1 ${
                                                    replyLiked
                                                      ? "text-destructive"
                                                      : "text-muted-foreground hover:text-foreground"
                                                  }`}
                                                >
                                                  <Heart
                                                    className={`w-3 h-3 ${
                                                      replyLiked ? "fill-destructive" : ""
                                                    }`}
                                                  />
                                                  <span>
                                                    أعجبني{" "}
                                                    {(reply.likesCount || 0) > 0
                                                      ? `(${reply.likesCount})`
                                                      : ""}
                                                  </span>
                                                </button>

                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setReplyingTo({
                                                      postId: post.id,
                                                      commentId: cmt.id,
                                                      userName: reply.isAnonymous
                                                        ? "مجهول"
                                                        : reply.userName,
                                                    });
                                                    const inputEl = document.getElementById(
                                                      `comment-input-${post.id}`
                                                    );
                                                    if (inputEl) inputEl.focus();
                                                  }}
                                                  className="text-[10px] font-black transition-colors text-muted-foreground hover:text-primary"
                                                >
                                                  رد
                                                </button>
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            });
                          })()}
                        </div>

                        {/* Comment Compose Input */}
                        <div className="p-4 pt-3 border-t border-border bg-card/65">
                          {replyingTo && replyingTo.postId === post.id && (
                            <div className="flex items-center justify-between bg-primary/10 border border-primary/25 rounded-xl px-3 py-1.5 mb-2 text-right">
                              <span className="text-[11px] font-bold text-primary flex items-center gap-1">
                                <span>الرد على:</span>
                                <span className="underline font-black">@{replyingTo.userName}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setReplyingTo(null)}
                                className="text-muted-foreground hover:text-foreground p-1"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          <div className="flex items-center justify-end gap-2 mb-2">
                            <button
                              type="button"
                              onClick={() =>
                                setIsAnonymous((prev) => ({
                                  ...prev,
                                  [post.id]: !(prev[post.id] ?? false),
                                }))
                              }
                              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold transition-all border ${
                                isAnonymous[post.id]
                                  ? "bg-accent/15 border-accent/40 text-accent"
                                  : "bg-secondary border-border text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <EyeOff className="w-3 h-3" />
                              <span>
                                {isAnonymous[post.id] ? "تعليق كمجهول" : "تعليق بحسابي"}
                              </span>
                            </button>
                          </div>

                          <div className="flex gap-2 items-center">
                            <input
                              id={`comment-input-${post.id}`}
                              value={commentText[post.id] || ""}
                              onChange={(e) =>
                                setCommentText((prev) => ({ ...prev, [post.id]: e.target.value }))
                              }
                              onKeyDown={(e) =>
                                e.key === "Enter" && !e.shiftKey && handlePostComment(post.id)
                              }
                              placeholder={
                                isAnonymous[post.id]
                                  ? "اكتب تعليقاً مجهولاً..."
                                  : "اكتب تعليقاً نافعاً..."
                              }
                              className="sanctuary-input flex-1 py-2.5 px-4 text-xs font-medium text-right placeholder:text-muted-foreground"
                              maxLength={300}
                            />
                            <button
                              type="button"
                              onClick={() => handlePostComment(post.id)}
                              disabled={!commentText[post.id]?.trim() || postingComment === post.id}
                              className="sanctuary-btn-primary p-2.5 rounded-xl active:scale-95 transition-all disabled:opacity-35"
                            >
                              {postingComment === post.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Send className="w-4 h-4 rtl:rotate-180" />
                              )}
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.article>
              );
            })
          )}

          {/* Load More Indicator */}
          {loadingMore && (
            <div className="flex justify-center py-6">
              <Loader2 className="w-6 h-6 text-primary animate-spin" />
            </div>
          )}

          {!hasMore && filteredPosts.length > 0 && (
            <p className="text-center text-[11px] text-muted-foreground font-bold py-6">
              — نهاية المشاركات • تم تحميل جميع منشورات المجلس —
            </p>
          )}
        </main>

        {/* ===================== COLUMN 3: RIGHT SIDEBAR (PROFILE, CHALLENGE, RULES) ===================== */}
        <aside
          className={`lg:col-span-3 flex-col h-full overflow-y-auto no-scrollbar pb-8 gap-5 ${
            activeMobileTab === "dashboard" ? "flex" : "hidden lg:flex"
          }`}
        >
          {/* User Profile Card */}
          {user ? (
            <div className="sanctuary-card rounded-3xl p-6 relative overflow-hidden text-center flex flex-col items-center shrink-0">
              <div className="absolute top-0 inset-x-0 h-28 sanctuary-canopy-glow pointer-events-none" />

              <div className="relative mt-2">
                <div className="absolute -inset-2 rounded-full border border-dashed border-accent/40" />
                <img
                  src={
                    userData?.photoURL ||
                    user.photoURL ||
                    `https://api.dicebear.com/9.x/avataaars/svg?seed=${user.uid}`
                  }
                  alt=""
                  className="w-20 h-20 rounded-full border-2 border-primary/50 object-cover bg-secondary relative z-10"
                />
              </div>

              <h3 className="text-base font-black text-foreground mt-4 relative z-10">
                {userData?.displayName || user.displayName || "مستخدم يقين"}
              </h3>
              <p className="text-[11px] font-bold text-muted-foreground mt-0.5 relative z-10">
                طالب علم
              </p>

              <div className="mt-3.5 px-4 py-1.5 bg-accent/15 border border-accent/35 rounded-full text-xs font-black text-accent">
                {(userData?.totalPoints || 0).toLocaleString()} نقطة
              </div>

              <div className="sanctuary-gold-hairline w-full mt-5 mb-4" />

              <div className="grid grid-cols-3 gap-2 w-full text-center">
                <div>
                  <span className="block text-sm font-black text-foreground">{userPostsCount}</span>
                  <span className="text-[10px] text-muted-foreground font-bold">المنشورات</span>
                </div>
                <div className="border-x border-border/70">
                  <span className="block text-sm font-black text-foreground">
                    {userFollowersCount}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-bold">المتابعون</span>
                </div>
                <div>
                  <span className="block text-sm font-black text-foreground">
                    {userFollowingCount}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-bold">يتابع</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("show_user_profile", { detail: { userId: user.uid } })
                  )
                }
                className="w-full mt-5 py-3 bg-secondary hover:bg-primary/10 hover:text-primary border border-border hover:border-primary/35 rounded-2xl text-xs font-black text-foreground transition-all active:scale-95"
              >
                عرض الملف الشخصي
              </button>
            </div>
          ) : (
            <div className="sanctuary-panel p-6 text-center flex flex-col items-center shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-secondary border border-border flex items-center justify-center text-muted-foreground mb-3">
                <User className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-black text-foreground mb-1.5">لوحة التحكم الشخصية</h3>
              <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
                سجّل دخولك لمتابعة تحدياتك اليومية وإحصائيات نقاطك في لوحة الشرف.
              </p>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("show_auth_gate"))}
                className="sanctuary-btn-primary w-full py-2.5 font-black text-xs rounded-xl transition-all"
              >
                تسجيل الدخول
              </button>
            </div>
          )}

          {/* Daily Challenge Card */}
          <div className="sanctuary-panel p-5 shrink-0">
            <h3 className="text-sm font-black text-foreground mb-3 text-right">التحدي اليومي</h3>
            <div className="sanctuary-gold-hairline mb-4" />

            <div className="flex gap-3 items-start text-right">
              <div className="w-11 h-11 rounded-2xl bg-accent/15 flex items-center justify-center border border-accent/35 shrink-0">
                <Trophy className="w-5 h-5 text-accent" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-center gap-2">
                  <h4 className="text-xs font-black text-foreground leading-snug">
                    شارك آية أو حديثاً نبوياً
                  </h4>
                  <span className="text-[11px] font-black text-accent shrink-0">
                    {dailyChallengeCompleted ? "1/1" : "0/1"}
                  </span>
                </div>

                <div className="w-full bg-secondary h-2 rounded-full overflow-hidden mt-2.5 border border-border">
                  <div
                    className="bg-primary h-full rounded-full transition-all duration-700"
                    style={{ width: dailyChallengeCompleted ? "100%" : "15%" }}
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => completeDailyChallenge(false)}
              disabled={claimingChallenge || dailyChallengeCompleted}
              className={`w-full py-3 rounded-xl text-xs font-black transition-all mt-4 flex items-center justify-center gap-1.5 active:scale-95 ${
                dailyChallengeCompleted
                  ? "bg-primary/12 border border-primary/30 text-primary cursor-default"
                  : "sanctuary-btn-primary"
              }`}
            >
              <span>
                {dailyChallengeCompleted
                  ? "تم إنجاز التحدي بنجاح"
                  : hasPostedToday
                    ? "استلام مكافأة التحدي (+50)"
                    : "شارك منشوراً اليوم لإتمام التحدي"}
              </span>
            </button>
            <p className="text-center text-[10px] text-muted-foreground font-bold mt-2">
              يحصل منجز التحدي على +50 نقطة
            </p>
          </div>

          {/* Community Rules */}
          <div className="sanctuary-panel p-5 shrink-0">
            <h3 className="text-sm font-black text-foreground mb-3 text-right">آداب المجلس</h3>
            <div className="sanctuary-gold-hairline mb-4" />

            <div className="space-y-3.5">
              {[
                {
                  icon: Shield,
                  title: "احترام الآخرين",
                  desc: "احترم جميع الأعضاء وآرائهم بأدب ولطف",
                },
                {
                  icon: BookOpen,
                  title: "محتوى نافع",
                  desc: "شارك تدبراً، دعاءً، أو فائدة علمية موثوقة",
                },
                {
                  icon: Ban,
                  title: "تجنب المخالفات",
                  desc: "التزم بالآداب الشرعية واللفظ الحسن",
                },
                {
                  icon: Flag,
                  title: "الإبلاغ عن المخالفات",
                  desc: "ساهم معنا في حفظ سكينة المجلس ونقائه",
                },
              ].map((rule) => {
                const RuleIcon = rule.icon;
                return (
                  <div key={rule.title} className="flex gap-3 items-start text-right">
                    <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 text-primary">
                      <RuleIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-foreground leading-snug">
                        {rule.title}
                      </h4>
                      <p className="text-[10px] text-muted-foreground font-medium mt-0.5">
                        {rule.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Support Banner */}
          <div className="sanctuary-card rounded-3xl p-5 relative overflow-hidden flex items-center justify-between gap-3 shrink-0">
            <div className="text-right flex-1 min-w-0">
              <h4 className="text-xs font-black text-foreground">ادعم رسالة يقين</h4>
              <p className="text-[10px] text-muted-foreground font-medium mt-1 leading-relaxed">
                ساهم في استمرار المنصة ونشر الخير ولك الأجر
              </p>

              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("open_subscription_modal"))}
                className="sanctuary-btn-primary mt-3 px-4 py-2 rounded-xl text-[11px] font-black active:scale-95 transition-all"
              >
                ادعم الآن
              </button>
            </div>

            <div className="w-11 h-14 shrink-0 flex items-center justify-center text-accent opacity-85 select-none pointer-events-none">
              <svg viewBox="0 0 100 120" className="w-full h-full">
                <path
                  d="M50 10 C45 25 30 35 30 55 C30 75 40 85 50 85 C60 85 70 75 70 55 C70 35 55 25 50 10 Z"
                  fill="currentColor"
                  fillOpacity="0.14"
                  stroke="currentColor"
                  strokeWidth="2.5"
                />
                <circle cx="50" cy="52" r="9" fill="currentColor" fillOpacity="0.7" />
                <path d="M45 85 L55 85 L52 108 L48 108 Z" fill="currentColor" />
                <circle cx="50" cy="114" r="3.5" fill="currentColor" />
              </svg>
            </div>
          </div>
        </aside>
      </div>

      {/* ===================== CREATE GROUP MODAL ===================== */}
      <AnimatePresence>
        {showCreateGroupModal && (
          <div className="fixed inset-0 z-[3000] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="absolute inset-0" onClick={() => setShowCreateGroupModal(false)} />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="sanctuary-modal w-full max-w-md p-6 sm:p-7 relative z-10 text-right"
            >
              <button
                type="button"
                onClick={() => setShowCreateGroupModal(false)}
                aria-label="إغلاق"
                className="absolute top-5 left-5 w-9 h-9 rounded-xl bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              <h3 className="text-base font-black text-foreground mb-1.5">إنشاء مجلس دعوي جديد</h3>
              <p className="text-xs text-muted-foreground font-medium mb-5">
                أسّس مجلساً لتبادل تدبرات الآيات والأدعية والكلم الطيب مع إخوتك.
              </p>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    اسم المجلس
                  </label>
                  <input
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="مثال: مجالس السنن النبوية"
                    className="sanctuary-input w-full py-2.5 px-4 text-xs font-bold placeholder:text-muted-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    وصف المجلس
                  </label>
                  <textarea
                    value={newGroupDesc}
                    onChange={(e) => setNewGroupDesc(e.target.value)}
                    placeholder="اكتب وصفاً موجزاً لأهداف هذا المجلس..."
                    rows={3}
                    className="sanctuary-input w-full py-2.5 px-4 text-xs font-medium resize-none leading-relaxed placeholder:text-muted-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    تصنيف المحتوى الرئيسي
                  </label>
                  <select
                    value={newGroupCat}
                    onChange={(e) => setNewGroupCat(e.target.value)}
                    className="sanctuary-input w-full py-2.5 px-3 text-xs font-bold"
                  >
                    <option value="reflection">تدبر آية 📖</option>
                    <option value="dua">أدعية 🤲</option>
                    <option value="hadith">حديث شريف 📚</option>
                    <option value="good">كلمة طيبة 🌿</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleCreateGroup}
                  disabled={!newGroupName.trim()}
                  className="sanctuary-btn-primary w-full py-3.5 font-black text-xs rounded-2xl active:scale-98 transition-all disabled:opacity-35 mt-2"
                >
                  تأكيد وإنشاء المجلس
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ===================== DELETE POST CONFIRMATION MODAL ===================== */}
      <AnimatePresence>
        {deleteTargetPostId && (
          <div className="fixed inset-0 z-[3000] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
            <div
              className="absolute inset-0"
              onClick={() => !modalActionLoading && setDeleteTargetPostId(null)}
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="sanctuary-modal w-full max-w-sm p-6 relative z-10 text-right space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-destructive/12 border border-destructive/30 flex items-center justify-center text-destructive shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-foreground">حذف المشاركة</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    هل أنت متأكد من حذف هذا المنشور نهائياً؟
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={modalActionLoading}
                  onClick={() => handleDeletePost(deleteTargetPostId)}
                  className="flex-1 py-2.5 rounded-xl bg-destructive text-destructive-foreground font-black text-xs hover:opacity-90 transition-opacity disabled:opacity-40"
                >
                  {modalActionLoading ? "جاري الحذف..." : "تأكيد الحذف"}
                </button>
                <button
                  type="button"
                  disabled={modalActionLoading}
                  onClick={() => setDeleteTargetPostId(null)}
                  className="flex-1 py-2.5 rounded-xl bg-secondary border border-border text-foreground font-bold text-xs hover:border-accent/45 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ===================== REPORT POST CONFIRMATION MODAL ===================== */}
      <AnimatePresence>
        {reportTargetPostId && (
          <div className="fixed inset-0 z-[3000] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
            <div
              className="absolute inset-0"
              onClick={() => !modalActionLoading && setReportTargetPostId(null)}
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="sanctuary-modal w-full max-w-sm p-6 relative z-10 text-right space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-accent/15 border border-accent/35 flex items-center justify-center text-accent shrink-0">
                  <Flag className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-foreground">الإبلاغ عن مشاركة</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    سيُراجع فريق الإشراف هذا المنشور حفاظاً على سكينة المجلس وآدابه.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={modalActionLoading}
                  onClick={() => handleConfirmReportPost(reportTargetPostId)}
                  className="sanctuary-btn-primary flex-1 py-2.5 rounded-xl font-black text-xs disabled:opacity-40"
                >
                  {modalActionLoading ? "جاري الإرسال..." : "تأكيد البلاغ"}
                </button>
                <button
                  type="button"
                  disabled={modalActionLoading}
                  onClick={() => setReportTargetPostId(null)}
                  className="flex-1 py-2.5 rounded-xl bg-secondary border border-border text-foreground font-bold text-xs hover:border-accent/45 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
