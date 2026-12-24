"use client";

import React, { useState, useEffect, useRef } from "react";
import {
   X, User, Phone, Eye, EyeOff,
   Save, Loader2, CheckCircle, LogOut, ShieldCheck,
   BookOpen, Headphones, Trophy, PlayCircle, Compass, Settings, AlertTriangle, Trash2,
   Crown, MessageCircle, Users, UserCheck, ShieldAlert, Search, Video, Flame, ChevronDown, ChevronUp
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc, updateDoc, collection, getDocs, deleteDoc, query, where, setDoc, serverTimestamp } from "firebase/firestore";
import { deleteUser } from "firebase/auth";
import { BADGES } from "@/lib/badges";

function HalfEyeIcon({ className = "w-4 h-4" }: { className?: string }) {
   return (
      <svg
         xmlns="http://www.w3.org/2000/svg"
         viewBox="0 0 24 24"
         fill="none"
         stroke="currentColor"
         strokeWidth="2"
         strokeLinecap="round"
         strokeLinejoin="round"
         className={className}
      >
         <path d="M2 12c3-3 7-3 10-3s7 0 10 3c0 0-3 7-10 7S2 12 2 12Z" />
         <circle cx="12" cy="13" r="2.5" />
         <path d="M5 8c1-1.5 3-2.5 7-2.5s6 1 7 2.5" strokeDasharray="3 3" />
      </svg>
   );
}

interface PrivacySelectorProps {
   value: "public" | "friends" | "private";
   onChange: (val: "public" | "friends" | "private") => void;
}

function PrivacySelector({ value, onChange }: PrivacySelectorProps) {
   return (
      <div className="flex items-center gap-1 bg-secondary/70 border border-border rounded-full p-1">
         <button
            type="button"
            onClick={() => onChange("private")}
            title="خاص (أنا فقط)"
            className={`p-1.5 rounded-full transition-all ${value === "private" ? "bg-red-500/15 text-red-600 dark:text-red-400 scale-105" : "text-muted-foreground hover:text-foreground"}`}
         >
            <EyeOff className="w-3.5 h-3.5" />
         </button>
         <button
            type="button"
            onClick={() => onChange("friends")}
            title="الأصدقاء فقط"
            className={`p-1.5 rounded-full transition-all ${value === "friends" ? "bg-accent/20 text-accent scale-105" : "text-muted-foreground hover:text-foreground"}`}
         >
            <HalfEyeIcon className="w-3.5 h-3.5" />
         </button>
         <button
            type="button"
            onClick={() => onChange("public")}
            title="عام (للجميع)"
            className={`p-1.5 rounded-full transition-all ${value === "public" ? "bg-primary/15 text-primary scale-105" : "text-muted-foreground hover:text-foreground"}`}
         >
            <Eye className="w-3.5 h-3.5" />
         </button>
      </div>
   );
}

interface ProfileModalProps {
   isOpen: boolean;
   onClose: () => void;
}

export function ProfileModal({ isOpen, onClose }: ProfileModalProps) {
   const [activeTab, setActiveTab] = useState<"identity" | "stats" | "posts" | "social" | "account">("identity");
   const [showAllAvatars, setShowAllAvatars] = useState(false);
   const [formData, setFormData] = useState({
      displayName: "",
      username: "",
      photoURL: "",
      phoneNumber: "",
      gender: "male" as "male" | "female",
      country: "مصر",
      birthDate: "",
      privacyPhone: "public" as "public" | "friends" | "private",
      privacyBirthDate: "public" as "public" | "friends" | "private"
   });
   const [userStats, setUserStats] = useState<any>(null);
   const [loading, setLoading] = useState(false);
   const [saving, setSaving] = useState(false);
   const [success, setSuccess] = useState(false);
   const [deletingAccount, setDeletingAccount] = useState(false);
   const [myPosts, setMyPosts] = useState<any[]>([]);
   const [loadingMyPosts, setLoadingMyPosts] = useState(false);

   // Social features states
   const [searchQuery, setSearchQuery] = useState("");
   const [searchResults, setSearchResults] = useState<any[]>([]);
   const [searching, setSearching] = useState(false);
   const [friendRequests, setFriendRequests] = useState<any[]>([]);
   const [loadingRequests, setLoadingRequests] = useState(false);
   const [friendsList, setFriendsList] = useState<any[]>([]);
   const [loadingFriends, setLoadingFriends] = useState(false);
   const [blockedList, setBlockedList] = useState<any[]>([]);
   const [loadingBlocked, setLoadingBlocked] = useState(false);
   const blockedUsersRef = useRef<string[]>([]);
   const [showSearchSection, setShowSearchSection] = useState(false);
   const [showRequestsSection, setShowRequestsSection] = useState(false);

   const fetchMyPosts = async () => {
      if (!auth?.currentUser || !db) return;
      setLoadingMyPosts(true);
      try {
         const q = query(
            collection(db, "posts"),
            where("userId", "==", auth.currentUser.uid)
         );
         const snap = await getDocs(q);
         const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
         list.sort((a: any, b: any) => {
            const timeA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : new Date(a.createdAt || 0).getTime();
            const timeB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : new Date(b.createdAt || 0).getTime();
            return timeB - timeA;
         });
         setMyPosts(list);
      } catch (e) {
         console.error("Error fetching my posts:", e);
      } finally {
         setLoadingMyPosts(false);
      }
   };

   const handleDeleteMyPost = async (postId: string) => {
      if (!await window.confirm("هل أنت متأكد من حذف هذا المنشور؟")) return;
      try {
         await deleteDoc(doc(db, "posts", postId));
         setMyPosts(prev => prev.filter(p => p.id !== postId));
      } catch (e) {
         console.error("Error deleting post:", e);
         alert("حدث خطأ أثناء الحذف");
      }
   };

   // --- Social Helper Functions (via safe /api/users/public endpoint) ---
   const handleSearchFriends = async (queryText: string) => {
      setSearchQuery(queryText);
      if (!queryText.trim()) {
         setSearchResults([]);
         return;
      }
      setSearching(true);
      try {
         const searchLower = queryText.trim().toLowerCase();
         const headers: Record<string, string> = { "Content-Type": "application/json" };
         const token = await auth?.currentUser?.getIdToken().catch(() => null);
         if (token) headers["Authorization"] = `Bearer ${token}`;

         const res = await fetch("/api/users/public", {
            method: "POST",
            headers,
            body: JSON.stringify({ action: "search", query: searchLower, limit: 20 }),
         });
         if (res.ok) {
            const data = await res.json();
            const list = (Array.isArray(data?.list) ? data.list : Object.values(data?.users || {}))
               .filter((u: any) => u?.uid && u.uid !== auth?.currentUser?.uid);
            setSearchResults(list);
         } else {
            setSearchResults([]);
         }
      } catch (e) {
         console.error("Error searching friends:", e);
      } finally {
         setSearching(false);
      }
   };

   const fetchFriendRequests = async () => {
      if (!auth?.currentUser || !db) return;
      setLoadingRequests(true);
      try {
         const q = query(
            collection(db, "friend_requests"),
            where("receiverId", "==", auth.currentUser.uid),
            where("status", "==", "pending")
         );
         const snap = await getDocs(q);
         const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
         setFriendRequests(list);
      } catch (e) {
         console.error("Error fetching friend requests:", e);
      } finally {
         setLoadingRequests(false);
      }
   };

   const fetchFriends = async () => {
      if (!auth?.currentUser || !db) return;
      setLoadingFriends(true);
      try {
         const myUid = auth.currentUser.uid;
         const q = query(
            collection(db, "friendships"),
            where("users", "array-contains", myUid)
         );
         const snap = await getDocs(q);
         const friendships = snap.docs.map(d => ({ id: d.id, ...d.data() as any }));

         const friendUids = friendships
            .map((f: any) => f.users?.find((uid: string) => uid !== myUid))
            .filter(Boolean) as string[];

         if (friendUids.length === 0) {
            setFriendsList([]);
            setLoadingFriends(false);
            return;
         }

         const headers: Record<string, string> = { "Content-Type": "application/json" };
         const token = await auth.currentUser.getIdToken().catch(() => null);
         if (token) headers["Authorization"] = `Bearer ${token}`;

         let usersMap: Record<string, any> = {};
         try {
            const res = await fetch("/api/users/public", {
               method: "POST",
               headers,
               body: JSON.stringify({ action: "get", uids: friendUids }),
            });
            if (res.ok) {
               const data = await res.json();
               usersMap = data?.users || {};
            }
         } catch (apiErr) {
            console.warn("[ProfileModal] friends profile lookup error:", apiErr);
         }

         const list = friendships
            .map((f: any) => {
               const friendUid = f.users?.find((uid: string) => uid !== myUid);
               if (!friendUid) return null;
               const userProfile = usersMap[friendUid];
               if (userProfile) {
                  return { friendshipId: f.id, ...userProfile };
               }
               return { friendshipId: f.id, uid: friendUid, displayName: "مستخدم يقين", photoURL: "" };
            })
            .filter(Boolean);
         setFriendsList(list);
      } catch (e) {
         console.error("Error fetching friends:", e);
      } finally {
         setLoadingFriends(false);
      }
   };

   const fetchBlockedUsers = async (blockedUids: string[]) => {
      if (!blockedUids || blockedUids.length === 0) {
         setBlockedList([]);
         return;
      }
      setLoadingBlocked(true);
      try {
         const headers: Record<string, string> = { "Content-Type": "application/json" };
         const token = await auth?.currentUser?.getIdToken().catch(() => null);
         if (token) headers["Authorization"] = `Bearer ${token}`;

         let usersMap: Record<string, any> = {};
         const res = await fetch("/api/users/public", {
            method: "POST",
            headers,
            body: JSON.stringify({ action: "get", uids: blockedUids }),
         });
         if (res.ok) {
            const data = await res.json();
            usersMap = data?.users || {};
         }

         const list = blockedUids.map((uid) =>
            usersMap[uid] ? usersMap[uid] : { uid, displayName: "مستخدم محظور", photoURL: "" }
         );
         setBlockedList(list);
      } catch (e) {
         console.error("Error fetching blocked users:", e);
      } finally {
         setLoadingBlocked(false);
      }
   };

   const handleAcceptFriendRequest = async (request: any) => {
      if (!auth?.currentUser || !db) return;
      try {
         const myUid = auth.currentUser.uid;
         const friendshipId = myUid < request.senderId ? `${myUid}_${request.senderId}` : `${request.senderId}_${myUid}`;

         await setDoc(doc(db, "friendships", friendshipId), {
            users: [myUid, request.senderId],
            createdAt: serverTimestamp()
         });
         await deleteDoc(doc(db, "friend_requests", request.id));
         await setDoc(doc(db, "chats", friendshipId), {
            participants: [myUid, request.senderId],
            lastMessage: "تم قبول طلب الصداقة، ابدأوا الآن كلامكم الطيب",
            lastMessageAt: serverTimestamp(),
            unreadCount: {
               [myUid]: 0,
               [request.senderId]: 0
            }
         });

         fetchFriendRequests();
         fetchFriends();
         alert("تم قبول طلب الصداقة");
      } catch (e) {
         console.error(e);
      }
   };

   const handleRejectFriendRequest = async (requestId: string) => {
      if (!db) return;
      try {
         await deleteDoc(doc(db, "friend_requests", requestId));
         fetchFriendRequests();
      } catch (e) {
         console.error(e);
      }
   };

   const handleBlockUser = async (targetUid: string) => {
      if (!auth?.currentUser || !db) return;
      if (!await window.confirm("هل أنت متأكد من رغبتك في حظر هذا المستخدم نهائياً؟ لن يتمكن من إرسال طلبات صداقة لك مجدداً.")) return;
      try {
         const myUid = auth.currentUser.uid;

         const userRef = doc(db, "users", myUid);
         const userSnap = await getDoc(userRef);
         const currentBlocked = userSnap.exists() ? (userSnap.data().blockedUsers || []) : [];
         const updatedBlocked = currentBlocked.includes(targetUid) ? currentBlocked : [...currentBlocked, targetUid];

         if (!currentBlocked.includes(targetUid)) {
            await updateDoc(userRef, { blockedUsers: updatedBlocked });
            blockedUsersRef.current = updatedBlocked;
            setBlockedList(prev => [...prev.filter((u: any) => u.uid !== targetUid), { uid: targetUid }]);
            fetchBlockedUsers(updatedBlocked);
            setUserStats((prev: any) => prev ? { ...prev, blockedUsers: updatedBlocked } : prev);
         }

         try {
            await deleteDoc(doc(db, "friend_requests", `${myUid}_${targetUid}`));
         } catch {}
         try {
            await deleteDoc(doc(db, "friend_requests", `${targetUid}_${myUid}`));
         } catch {}

         const friendshipId = myUid < targetUid ? `${myUid}_${targetUid}` : `${targetUid}_${myUid}`;
         try {
            await deleteDoc(doc(db, "friendships", friendshipId));
         } catch {}

         fetchFriendRequests();
         fetchFriends();
         alert("تم حظر المستخدم نهائياً");
      } catch (e) {
         console.error(e);
      }
   };

   const handleUnblockUser = async (targetUid: string) => {
      if (!auth?.currentUser || !db) return;
      try {
         const myUid = auth.currentUser.uid;
         const userRef = doc(db, "users", myUid);
         const userSnap = await getDoc(userRef);
         const currentBlocked = userSnap.exists() ? (userSnap.data().blockedUsers || []) : [];
         const updatedBlocked = currentBlocked.filter((uid: string) => uid !== targetUid);
         await updateDoc(userRef, { blockedUsers: updatedBlocked });

         blockedUsersRef.current = updatedBlocked;
         fetchBlockedUsers(updatedBlocked);
         setUserStats((prev: any) => prev ? { ...prev, blockedUsers: updatedBlocked } : prev);
         alert("تم إلغاء الحظر");
      } catch (e) {
         console.error(e);
      }
   };

   const handleRemoveFriend = async (friendUid: string, friendshipId: string) => {
      if (!db) return;
      if (!await window.confirm("هل أنت متأكد من رغبتك في إزالة هذا الصديق؟")) return;
      try {
         await deleteDoc(doc(db, "friendships", friendshipId));
         fetchFriends();
         alert("تمت إزالة الصديق بنجاح");
      } catch (e) {
         console.error(e);
         alert("حدث خطأ أثناء إزالة الصديق");
      }
   };

   const AVATARS: Record<string, string[]> = {
      male: [
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Ahmed&top=shortFlat&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Omar&top=shortRound&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Ali&top=shortCurly&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Hassan&top=shortWaved&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Zaid&top=theCaesar&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Mustafa&top=shortFlat&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Youssef&top=shortRound&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Ibrahim&top=shortCurly&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Karim&top=shortWaved&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Amr&top=theCaesar&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Khaled&top=shortFlat&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Tariq&top=shortRound&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Bilal&top=shortCurly&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Hamza&top=shortWaved&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Salem&top=theCaesar&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Nasser&top=shortFlat&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Fahad&top=shortRound&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Majed&top=shortCurly&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Waleed&top=shortWaved&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Rami&top=theCaesar&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Sami&top=shortFlat&facialHairProbability=100&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Hussein&top=shortRound&facialHairProbability=100&accessoriesProbability=0"
      ],
      female: [
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Aisha&top=hijab&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Fatima&top=hijab&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Mariam&top=hijab&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Khadija&top=hijab&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Zaynab&top=hijab&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Sara&top=hijab&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Layla&top=hijab&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Hana&top=hijab&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Nour&top=hijab&accessoriesProbability=0",
         "https://api.dicebear.com/9.x/avataaars/svg?seed=Amira&top=hijab&accessoriesProbability=0"
      ]
   };

   const ARAB_COUNTRIES = [
      { name: "مصر", flag: "🇪🇬" },
      { name: "السعودية", flag: "🇸🇦" },
      { name: "الإمارات", flag: "🇦🇪" },
      { name: "الكويت", flag: "🇰🇼" },
      { name: "المغرب", flag: "🇲🇦" },
      { name: "الجزائر", flag: "🇩🇿" },
      { name: "تونس", flag: "🇹🇳" },
      { name: "الأردن", flag: "🇯🇴" },
      { name: "فلسطين", flag: "🇵🇸" },
      { name: "قطر", flag: "🇶🇦" },
      { name: "عمان", flag: "🇴🇲" },
      { name: "البحرين", flag: "🇧🇭" },
      { name: "العراق", flag: "🇮🇶" },
      { name: "سوريا", flag: "🇸🇾" },
      { name: "لبنان", flag: "🇱🇧" },
      { name: "اليمن", flag: "🇾🇪" },
      { name: "ليبيا", flag: "🇱🇾" },
      { name: "السودان", flag: "🇸🇩" },
      { name: "موريتانيا", flag: "🇲🇷" },
      { name: "الصومال", flag: "🇸🇴" },
      { name: "جيبوتي", flag: "🇩🇯" },
      { name: "جزر القمر", flag: "🇰🇲" },
      { name: "أخرى", flag: "🌍" }
   ];

   useEffect(() => {
      if (isOpen && auth?.currentUser) {
         fetchUserData();
      }
   }, [isOpen]);

   useEffect(() => {
      if (isOpen && auth?.currentUser) {
         if (activeTab === "posts") {
            fetchMyPosts();
         } else if (activeTab === "social") {
            fetchFriendRequests();
            fetchFriends();
            if (blockedUsersRef.current.length > 0) {
               fetchBlockedUsers(blockedUsersRef.current);
            }
         }
      }
   }, [activeTab, isOpen]);

   const fetchUserData = async () => {
      if (!auth?.currentUser || !db) return;
      setLoading(true);
      try {
         const s = await getDoc(doc(db, "users", auth.currentUser.uid));
         if (s.exists()) {
            const data = s.data();

            let completedSurahsCount = 0;
            try {
               const completedSurahsSnap = await getDocs(collection(db, "users", auth.currentUser.uid, "completed_surahs"));
               completedSurahsCount = completedSurahsSnap.size;
            } catch (e) {
               console.error("Error fetching completed surahs:", e);
            }

            setUserStats({
               ...data,
               completedSurahsCount
            });

            blockedUsersRef.current = Array.isArray(data.blockedUsers) ? data.blockedUsers : [];
            if (data.blockedUsers) {
               fetchBlockedUsers(data.blockedUsers);
            }

            setFormData({
               displayName: data.displayName || "",
               username: data.username || "",
               photoURL: data.photoURL || "",
               phoneNumber: data.phoneNumber || "",
               gender: data.gender || "male",
               country: data.country || data.governorate || "مصر",
               birthDate: data.birthDate || "",
               privacyPhone: data.privacySettings?.phone || "private",
               privacyBirthDate: data.privacySettings?.birthDate || "public"
            });
         }
      } catch (e) {
         console.error("Error fetching user data:", e);
      } finally {
         setLoading(false);
      }
   };

   const handleSave = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!auth?.currentUser || !db) return;
      setSaving(true);
      try {
         const { privacyPhone, privacyBirthDate, ...rest } = formData;
         await updateDoc(doc(db, "users", auth.currentUser.uid), {
            ...rest,
            privacySettings: {
               phone: privacyPhone,
               birthDate: privacyBirthDate
            },
            lastUpdated: new Date().toISOString()
         });
         setSuccess(true);
         setTimeout(() => {
            setSuccess(false);
         }, 1500);
      } catch (e) {
         console.error("Error saving profile:", e);
      } finally {
         setSaving(false);
      }
   };

   const handleDeleteAccount = async () => {
      if (!auth?.currentUser || !db) return;

      const confirmMessage = "تحذير\nهل أنت متأكد من رغبتك في حذف حسابك نهائياً؟ هذا الإجراء سيقوم بحذف جميع بياناتك وإنجازاتك ولا يمكن التراجع عنه أبداً.";
      if (!await window.confirm(confirmMessage)) return;

      setDeletingAccount(true);
      try {
         const user = auth.currentUser;
         await deleteDoc(doc(db, "users", user.uid));
         await deleteUser(user);

         alert("تم حذف الحساب بنجاح. نتمنى أن نراك مجدداً.");
         onClose();
         window.location.href = "/";
      } catch (e: any) {
         console.error("Error deleting account:", e);
         if (e.code === "auth/requires-recent-login") {
            alert("لأسباب أمنية، يجب عليك تسجيل الخروج أولاً، ثم تسجيل الدخول مرة أخرى قبل محاولة حذف حسابك.");
         } else {
            alert("حدث خطأ أثناء محاولة حذف الحساب. يرجى المحاولة لاحقاً.");
         }
      } finally {
         setDeletingAccount(false);
      }
   };

   if (!isOpen) return null;

   return (
      <div className="fixed inset-0 z-[2000] bg-black/55 dark:bg-black/80 backdrop-blur-md overflow-y-auto font-['Tajawal'] py-8 px-4 flex justify-center items-start no-scrollbar">
         <div className="fixed inset-0" onClick={onClose} />

         <div className="relative w-full max-w-2xl sanctuary-modal flex flex-col animate-in zoom-in-95 duration-500 overflow-hidden">
            <div className="absolute inset-0 islamic-pattern opacity-[0.03] pointer-events-none" />

            {/* Sticky Sanctuary Header Bar */}
            <div className="px-6 py-5 md:px-8 sanctuary-header-bar flex items-center justify-between sticky top-0 z-50">
               <button
                  onClick={onClose}
                  className="w-10 h-10 rounded-xl bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-all"
               >
                  <X className="w-5 h-5" />
               </button>
               <div className="text-right">
                  <h2 className="text-xl font-black text-foreground">الملف الشخصي</h2>
                  <p className="text-[10px] text-accent font-black uppercase tracking-[0.2em] mt-0.5">هويتك وإنجازاتك في يقين</p>
               </div>
            </div>

            <div className="p-6 md:p-8 relative z-10">
               {loading ? (
                  <div className="py-24 flex flex-col items-center gap-5">
                     <Loader2 className="w-10 h-10 text-primary animate-spin" />
                     <p className="text-muted-foreground font-black text-xs uppercase tracking-[0.3em]">جاري التحميل</p>
                  </div>
               ) : (
                  <div className="space-y-7">
                     {/* Elevated Avatar & Rank Sanctuary Header */}
                     <div className="relative rounded-[1.75rem] overflow-hidden border border-border bg-card shadow-sm flex flex-col">
                        <div className="h-28 w-full bg-gradient-to-l from-primary/20 via-accent/15 to-primary/10 relative">
                           <div className="absolute inset-0 islamic-pattern opacity-[0.06]" />
                           <div className="absolute inset-x-0 top-0 sanctuary-gold-hairline" />
                           <div className="absolute bottom-0 inset-x-0 h-14 bg-gradient-to-t from-card to-transparent" />
                        </div>

                        <div className="px-6 pb-6 pt-0 flex flex-col sm:flex-row sm:items-end gap-4 -mt-12 relative z-10">
                           <div className="relative shrink-0 self-center sm:self-auto">
                              <img
                                 src={formData.photoURL || AVATARS[formData.gender][0]}
                                 alt="Avatar"
                                 className="w-24 h-24 rounded-full border-4 border-card ring-2 ring-accent/45 bg-secondary shadow-md object-cover"
                              />
                              {userStats?.plan && userStats.plan !== "free" && (
                                 <span className="absolute -bottom-1 -left-1 w-7 h-7 rounded-full bg-accent text-accent-foreground border-2 border-card flex items-center justify-center shadow">
                                    <Crown className="w-3.5 h-3.5" />
                                 </span>
                              )}
                           </div>

                           <div className="flex-1 text-center sm:text-right">
                              <h3 className="text-2xl font-black text-foreground leading-tight flex items-center justify-center sm:justify-start gap-2">
                                 <span>{formData.displayName || "مستخدم جديد"}</span>
                                 {userStats?.plan && userStats.plan !== "free" && (
                                    <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-accent/15 text-accent border border-accent/35 uppercase">
                                       {userStats.plan}
                                    </span>
                                 )}
                              </h3>
                              <p className="text-primary text-xs font-bold font-mono tracking-wider mt-1">@{formData.username || "---"}</p>
                           </div>

                           {/* Quick Stats Summary */}
                           <div className="flex items-center justify-center gap-4 sm:border-r sm:border-border sm:pr-5 sm:py-1">
                              <div className="text-center">
                                 <span className="block text-lg font-black text-foreground tabular-nums">{userStats?.totalPoints || 0}</span>
                                 <span className="text-[10px] text-muted-foreground font-bold">نقطة</span>
                              </div>
                              <div className="w-px h-7 bg-border" />
                              <div className="text-center">
                                 <span className="block text-lg font-black text-foreground tabular-nums">{userStats?.readAyahs || 0}</span>
                                 <span className="text-[10px] text-muted-foreground font-bold">آية</span>
                              </div>
                           </div>
                        </div>
                        <div className="sanctuary-gold-hairline opacity-60" />
                     </div>

                     {/* Adaptive Navigation Tabs */}
                     <div className="flex bg-secondary/70 border border-border rounded-2xl p-1.5 overflow-x-auto no-scrollbar gap-1">
                        <button
                           type="button"
                           onClick={() => setActiveTab("identity")}
                           className={`flex-1 py-2.5 px-3 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                              activeTab === "identity"
                                 ? "bg-primary text-primary-foreground shadow-sm"
                                 : "text-muted-foreground hover:text-foreground"
                           }`}
                        >
                           <User className="w-3.5 h-3.5" />
                           <span>الهوية</span>
                        </button>
                        <button
                           type="button"
                           onClick={() => setActiveTab("stats")}
                           className={`flex-1 py-2.5 px-3 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                              activeTab === "stats"
                                 ? "bg-primary text-primary-foreground shadow-sm"
                                 : "text-muted-foreground hover:text-foreground"
                           }`}
                        >
                           <Trophy className="w-3.5 h-3.5" />
                           <span>الإحصائيات</span>
                        </button>
                        <button
                           type="button"
                           onClick={() => setActiveTab("social")}
                           className={`flex-1 py-2.5 px-3 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                              activeTab === "social"
                                 ? "bg-primary text-primary-foreground shadow-sm"
                                 : "text-muted-foreground hover:text-foreground"
                           }`}
                        >
                           <Users className="w-3.5 h-3.5" />
                           <span>الأصدقاء</span>
                        </button>
                        <button
                           type="button"
                           onClick={() => setActiveTab("account")}
                           className={`flex-1 py-2.5 px-3 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                              activeTab === "account"
                                 ? "bg-primary text-primary-foreground shadow-sm"
                                 : "text-muted-foreground hover:text-foreground"
                           }`}
                        >
                           <Settings className="w-3.5 h-3.5" />
                           <span>الحساب</span>
                        </button>
                     </div>

                     {/* ── Identity Tab ── */}
                     {activeTab === "identity" && (
                        <form onSubmit={handleSave} className="space-y-7 animate-in fade-in slide-in-from-bottom-4 duration-400">
                           {/* Avatar Selection */}
                           <div className="sanctuary-panel p-5 space-y-4">
                              <div className="flex items-center gap-2.5">
                                 <div className="w-1.5 h-1.5 rounded-full bg-accent" />
                                 <label className="text-[11px] font-black text-muted-foreground uppercase tracking-[0.2em]">اختر الشخصية الرقمية</label>
                              </div>
                              <div className="flex flex-wrap gap-3.5 justify-center">
                                 {(showAllAvatars ? AVATARS[formData.gender] : AVATARS[formData.gender].slice(0, 5)).map((url) => (
                                    <button
                                       key={url}
                                       type="button"
                                       onClick={() => setFormData(prev => ({ ...prev, photoURL: url }))}
                                       className={`relative w-16 h-16 rounded-full overflow-hidden border-2 transition-all duration-300 bg-secondary ${
                                          formData.photoURL === url
                                             ? "border-primary ring-2 ring-primary/25 scale-105 shadow-md"
                                             : "border-border opacity-60 hover:opacity-100 hover:scale-105"
                                       }`}
                                    >
                                       <img src={url} alt="Avatar" className="w-full h-full object-cover" />
                                       {formData.photoURL === url && (
                                          <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                                             <CheckCircle className="w-5 h-5 text-primary" />
                                          </div>
                                       )}
                                    </button>
                                 ))}
                              </div>
                              <div className="text-center">
                                 <button
                                    type="button"
                                    onClick={() => setShowAllAvatars(!showAllAvatars)}
                                    className="sanctuary-pill px-4 py-1.5 text-xs font-bold text-muted-foreground hover:text-foreground transition-all inline-flex items-center gap-1.5"
                                 >
                                    {showAllAvatars ? (
                                       <>
                                          <span>إخفاء</span>
                                          <ChevronUp className="w-3.5 h-3.5" />
                                       </>
                                    ) : (
                                       <>
                                          <span>عرض المزيد</span>
                                          <ChevronDown className="w-3.5 h-3.5" />
                                       </>
                                    )}
                                 </button>
                              </div>
                           </div>

                           <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                              {/* Display Name */}
                              <div className="space-y-2">
                                 <div className="flex items-center gap-2 px-1">
                                    <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                                    <label className="text-[11px] font-black text-muted-foreground">الاسم بالكامل</label>
                                 </div>
                                 <div className="relative">
                                    <input
                                       required
                                       value={formData.displayName}
                                       onChange={e => setFormData({ ...formData, displayName: e.target.value })}
                                       className="w-full sanctuary-input py-3.5 pr-4 pl-11 text-right text-sm font-bold placeholder:text-muted-foreground/60"
                                       placeholder="اسمك هنا..."
                                    />
                                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                                 </div>
                              </div>

                              {/* Username (Read Only) */}
                              <div className="space-y-2">
                                 <div className="flex items-center gap-2 px-1">
                                    <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                                    <label className="text-[11px] font-black text-muted-foreground">اسم المستخدم</label>
                                 </div>
                                 <div className="relative">
                                    <input
                                       disabled
                                       value={formData.username}
                                       className="w-full sanctuary-input py-3.5 pr-4 pl-11 text-right opacity-60 cursor-not-allowed font-mono text-sm"
                                    />
                                    <ShieldCheck className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                                 </div>
                              </div>
                           </div>

                           <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                              {/* Phone */}
                              <div className="space-y-2">
                                 <div className="flex items-center justify-between px-1">
                                    <div className="flex items-center gap-2">
                                       <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                                       <label className="text-[11px] font-black text-muted-foreground">رقم التواصل</label>
                                    </div>
                                    <PrivacySelector
                                       value={formData.privacyPhone}
                                       onChange={(val) => setFormData(prev => ({ ...prev, privacyPhone: val }))}
                                    />
                                 </div>
                                 <div className="relative">
                                    <input
                                       type="tel"
                                       value={formData.phoneNumber}
                                       onChange={e => setFormData({ ...formData, phoneNumber: e.target.value })}
                                       className="w-full sanctuary-input py-3.5 pr-4 pl-11 text-right font-mono text-sm placeholder:text-muted-foreground/60"
                                       placeholder="مثال: 9665xxxxxxxx"
                                    />
                                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                                 </div>
                              </div>

                              {/* Birthdate */}
                              <div className="space-y-2">
                                 <div className="flex items-center justify-between px-1">
                                    <div className="flex items-center gap-2">
                                       <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                                       <label className="text-[11px] font-black text-muted-foreground">تاريخ الميلاد</label>
                                    </div>
                                    <PrivacySelector
                                       value={formData.privacyBirthDate}
                                       onChange={(val) => setFormData(prev => ({ ...prev, privacyBirthDate: val }))}
                                    />
                                 </div>
                                 <div className="relative">
                                    <input
                                       type="date"
                                       value={formData.birthDate}
                                       onChange={e => setFormData({ ...formData, birthDate: e.target.value })}
                                       className="w-full sanctuary-input py-3.5 px-4 text-right text-sm font-bold [color-scheme:light] dark:[color-scheme:dark]"
                                    />
                                 </div>
                              </div>
                           </div>

                           {/* Privacy Legend */}
                           <div className="sanctuary-panel p-4 text-right space-y-3">
                              <p className="text-[11px] font-black text-primary flex items-center gap-2">
                                 <ShieldCheck className="w-4 h-4" />
                                 <span>دليل رموز خصوصية البيانات:</span>
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                 <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <div className="p-1.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0">
                                       <Eye className="w-3.5 h-3.5" />
                                    </div>
                                    <span className="font-bold">العين المفتوحة: عام للجميع</span>
                                 </div>
                                 <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <div className="p-1.5 rounded-full bg-accent/15 text-accent border border-accent/25 shrink-0">
                                       <HalfEyeIcon className="w-3.5 h-3.5" />
                                    </div>
                                    <span className="font-bold">نصف العين: الأصدقاء فقط</span>
                                 </div>
                                 <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                    <div className="p-1.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 shrink-0">
                                       <EyeOff className="w-3.5 h-3.5" />
                                    </div>
                                    <span className="font-bold">العين المغلقة: خاص بك فقط</span>
                                 </div>
                              </div>
                           </div>

                           <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                              {/* Country */}
                              <div className="space-y-2">
                                 <div className="flex items-center gap-2 px-1">
                                    <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                                    <label className="text-[11px] font-black text-muted-foreground">الدولة</label>
                                 </div>
                                 <div className="relative z-50">
                                    <CountrySelectProfile
                                       value={formData.country}
                                       onChange={(val) => setFormData({ ...formData, country: val })}
                                       countries={ARAB_COUNTRIES}
                                    />
                                 </div>
                              </div>

                              {/* Gender */}
                              <div className="space-y-2">
                                 <div className="flex items-center gap-2 px-1">
                                    <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                                    <label className="text-[11px] font-black text-muted-foreground">الجنس</label>
                                 </div>
                                 <div className="flex gap-2 p-1.5 bg-secondary/70 rounded-2xl border border-border">
                                    <button
                                       type="button"
                                       onClick={() => setFormData(prev => ({ ...prev, gender: "male" }))}
                                       className={`flex-1 py-3 rounded-xl text-xs font-black transition-all ${
                                          formData.gender === "male"
                                             ? "bg-primary text-primary-foreground shadow-sm"
                                             : "text-muted-foreground hover:text-foreground"
                                       }`}
                                    >
                                       ذكر
                                    </button>
                                    <button
                                       type="button"
                                       onClick={() => setFormData(prev => ({ ...prev, gender: "female" }))}
                                       className={`flex-1 py-3 rounded-xl text-xs font-black transition-all ${
                                          formData.gender === "female"
                                             ? "bg-primary text-primary-foreground shadow-sm"
                                             : "text-muted-foreground hover:text-foreground"
                                       }`}
                                    >
                                       أنثى
                                    </button>
                                 </div>
                              </div>
                           </div>

                           <div className="pt-2">
                              <button
                                 type="submit"
                                 disabled={saving || success}
                                 className="w-full py-4 rounded-2xl font-black text-sm sanctuary-btn-primary transition-all duration-300 flex items-center justify-center gap-2.5 disabled:opacity-70"
                              >
                                 {saving ? (
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                 ) : success ? (
                                    <CheckCircle className="w-5 h-5" />
                                 ) : (
                                    <Save className="w-5 h-5" />
                                 )}
                                 <span>{success ? "تم تحديث الهوية بنجاح" : "حفظ التعديلات"}</span>
                              </button>
                           </div>
                        </form>
                     )}

                     {/* ── Stats Tab ── */}
                     {activeTab === "stats" && (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-400 space-y-5">
                           <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                              <div className="sanctuary-panel p-3.5 flex items-center gap-3 text-right">
                                 <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent border border-accent/30 flex items-center justify-center shrink-0">
                                    <Trophy className="w-4 h-4" />
                                 </div>
                                 <div className="min-w-0">
                                    <span className="block text-base font-black text-foreground leading-none tabular-nums">{userStats?.totalPoints || 0}</span>
                                    <span className="text-[10px] text-muted-foreground font-bold mt-1 block truncate">إجمالي النقاط</span>
                                 </div>
                              </div>

                              <div className="sanctuary-panel p-3.5 flex items-center gap-3 text-right">
                                 <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary border border-primary/25 flex items-center justify-center shrink-0">
                                    <BookOpen className="w-4 h-4" />
                                 </div>
                                 <div className="min-w-0">
                                    <span className="block text-base font-black text-foreground leading-none tabular-nums">{userStats?.readAyahs || 0}</span>
                                    <span className="text-[10px] text-muted-foreground font-bold mt-1 block truncate">آيات قُرئت</span>
                                 </div>
                              </div>

                              <div className="sanctuary-panel p-3.5 flex items-center gap-3 text-right">
                                 <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary border border-primary/25 flex items-center justify-center shrink-0">
                                    <Headphones className="w-4 h-4" />
                                 </div>
                                 <div className="min-w-0">
                                    <span className="block text-base font-black text-foreground leading-none tabular-nums">{Math.floor((userStats?.audioSeconds || 0) / 60)}</span>
                                    <span className="text-[10px] text-muted-foreground font-bold mt-1 block truncate">دقائق استماع</span>
                                 </div>
                              </div>

                              <div className="sanctuary-panel p-3.5 flex items-center gap-3 text-right">
                                 <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent border border-accent/30 flex items-center justify-center shrink-0">
                                    <PlayCircle className="w-4 h-4" />
                                 </div>
                                 <div className="min-w-0">
                                    <span className="block text-base font-black text-foreground leading-none tabular-nums">{userStats?.completedSurahsCount || 0}</span>
                                    <span className="text-[10px] text-muted-foreground font-bold mt-1 block truncate">سور مكتملة</span>
                                 </div>
                              </div>
                           </div>

                           {/* Badges & Achievements */}
                           <div className="sanctuary-panel p-5 space-y-4">
                              <div className="flex items-center gap-2">
                                 <Trophy className="w-4 h-4 text-accent" />
                                 <h4 className="text-foreground font-black text-sm">الأوسمة والإنجازات</h4>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                 {BADGES.map((badge) => {
                                    const isUnlocked = userStats?.badges?.includes(badge.id);

                                    let progress = 0;
                                    let currentVal = 0;
                                    let targetVal = 1;
                                    if (badge.id === "streak_7") {
                                       currentVal = userStats?.streak || 0;
                                       targetVal = 7;
                                    } else if (badge.id === "streak_30") {
                                       currentVal = userStats?.streak || 0;
                                       targetVal = 30;
                                    } else if (badge.id === "ayahs_100") {
                                       currentVal = userStats?.readAyahs || 0;
                                       targetVal = 100;
                                    } else if (badge.id === "ayahs_500") {
                                       currentVal = userStats?.readAyahs || 0;
                                       targetVal = 500;
                                    } else if (badge.id === "surahs_5") {
                                       currentVal = userStats?.completedSurahsCount || 0;
                                       targetVal = 5;
                                    } else if (badge.id === "videos_5") {
                                       currentVal = userStats?.videoRendersCount || 0;
                                       targetVal = 5;
                                    }
                                    progress = Math.min(100, Math.floor((currentVal / targetVal) * 100));

                                    return (
                                       <div
                                          key={badge.id}
                                          className={`relative rounded-2xl border p-4 flex flex-col items-center text-center gap-3 transition-all duration-300 ${
                                             isUnlocked
                                                ? "bg-accent/5 border-accent/40 shadow-sm"
                                                : "bg-secondary/30 border-border opacity-75"
                                          }`}
                                       >
                                          <div
                                             className={`w-12 h-12 rounded-2xl flex items-center justify-center relative ${
                                                isUnlocked
                                                   ? "bg-primary text-primary-foreground shadow-sm"
                                                   : "bg-secondary text-muted-foreground"
                                             }`}
                                          >
                                             {badge.iconType === "quran" && <BookOpen className="w-5 h-5" />}
                                             {badge.iconType === "streak" && <Flame className="w-5 h-5" />}
                                             {badge.iconType === "surah" && <PlayCircle className="w-5 h-5" />}
                                             {badge.iconType === "video" && <Video className="w-5 h-5" />}

                                             {isUnlocked && (
                                                <span className="absolute -top-1 -right-1 w-5 h-5 bg-accent text-accent-foreground rounded-full border-2 border-card flex items-center justify-center text-[9px] font-black">
                                                   ✓
                                                </span>
                                             )}
                                          </div>

                                          <div className="space-y-1">
                                             <span className={`block text-xs font-black ${isUnlocked ? "text-foreground" : "text-muted-foreground"}`}>
                                                {badge.name}
                                             </span>
                                             <p className="text-[10px] text-muted-foreground leading-relaxed font-medium">
                                                {badge.description}
                                             </p>
                                          </div>

                                          {!isUnlocked && (
                                             <div className="w-full mt-1 space-y-1">
                                                <div className="flex justify-between text-[9px] text-muted-foreground font-bold font-mono">
                                                   <span>{progress}%</span>
                                                   <span>{currentVal}/{targetVal}</span>
                                                </div>
                                                <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
                                                   <div
                                                      className="h-full bg-gradient-to-r from-primary to-accent rounded-full transition-all duration-500"
                                                      style={{ width: `${progress}%` }}
                                                   />
                                                </div>
                                             </div>
                                          )}
                                       </div>
                                    );
                                 })}
                              </div>
                           </div>
                        </div>
                     )}

                     {/* ── Social Tab ── */}
                     {activeTab === "social" && (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-400 space-y-5">

                           {/* Toggle Toolbar */}
                           <div className="flex items-center justify-start gap-3">
                              <button
                                 type="button"
                                 onClick={() => setShowSearchSection(!showSearchSection)}
                                 className={`px-4 py-2.5 rounded-xl border transition-all flex items-center gap-2 text-xs font-black ${
                                    showSearchSection
                                       ? "bg-primary text-primary-foreground border-primary shadow-sm"
                                       : "bg-secondary/60 border-border text-muted-foreground hover:text-foreground"
                                 }`}
                                 title="البحث عن أصدقاء"
                              >
                                 <Search className="w-4 h-4" />
                                 <span>بحث عن صديق</span>
                              </button>

                              <button
                                 type="button"
                                 onClick={() => setShowRequestsSection(!showRequestsSection)}
                                 className={`relative px-4 py-2.5 rounded-xl border transition-all flex items-center gap-2 text-xs font-black ${
                                    showRequestsSection
                                       ? "bg-primary text-primary-foreground border-primary shadow-sm"
                                       : "bg-secondary/60 border-border text-muted-foreground hover:text-foreground"
                                 }`}
                                 title="طلبات الصداقة"
                              >
                                 <UserCheck className="w-4 h-4" />
                                 <span>الطلبات</span>
                                 <span
                                    className={`text-[10px] font-black px-1.5 py-0.5 rounded-full font-mono ${
                                       friendRequests.length > 0
                                          ? "bg-red-600 text-white"
                                          : "bg-card text-muted-foreground border border-border"
                                    }`}
                                 >
                                    {friendRequests.length}
                                 </span>
                              </button>
                           </div>

                           {/* Search for Friends */}
                           {showSearchSection && (
                              <div className="sanctuary-panel p-5 space-y-4 animate-in slide-in-from-top-2 duration-300">
                                 <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                       <Search className="w-4 h-4 text-primary" />
                                       <h4 className="text-foreground font-black text-sm">البحث عن صديق جديد</h4>
                                    </div>
                                    <span className="text-[10px] font-black text-accent bg-accent/15 border border-accent/30 px-2.5 py-0.5 rounded-full">المجتمع</span>
                                 </div>

                                 <div className="relative">
                                    <input
                                       type="text"
                                       value={searchQuery}
                                       onChange={(e) => handleSearchFriends(e.target.value)}
                                       placeholder="ابحث باسم المستخدم (مثال: ahmad)..."
                                       className="w-full sanctuary-input py-3.5 pr-11 pl-4 text-right text-sm font-bold placeholder:text-muted-foreground/60"
                                    />
                                    <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                                 </div>

                                 {searching ? (
                                    <div className="flex items-center justify-center py-6 gap-2">
                                       <Loader2 className="w-5 h-5 text-primary animate-spin" />
                                       <span className="text-muted-foreground text-xs font-bold">جاري البحث عن رفقاء الدرب...</span>
                                    </div>
                                 ) : searchQuery.trim() !== "" && searchResults.length === 0 ? (
                                    <div className="text-center text-muted-foreground text-xs py-5 font-bold bg-secondary/40 rounded-xl border border-dashed border-border">
                                       لا توجد نتائج مطابقة لمصطلح البحث
                                    </div>
                                 ) : searchResults.length > 0 ? (
                                    <div className="space-y-2.5 max-h-56 overflow-y-auto no-scrollbar pt-1">
                                       {searchResults.map((user: any) => (
                                          <div key={user.uid} className="flex items-center justify-between p-3 bg-secondary/35 border border-border rounded-2xl hover:border-accent/40 transition-colors">
                                             <div className="flex items-center gap-2">
                                                <button
                                                   type="button"
                                                   onClick={() => handleBlockUser(user.uid)}
                                                   className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl transition-all text-xs font-black flex items-center gap-1 border border-red-500/25"
                                                   title="حظر نهائي"
                                                >
                                                   <ShieldAlert className="w-3.5 h-3.5" />
                                                   <span>حظر</span>
                                                </button>
                                                <button
                                                   type="button"
                                                   onClick={() => {
                                                      window.dispatchEvent(new CustomEvent("show_user_profile", { detail: { userId: user.uid } }));
                                                   }}
                                                   className="px-3 py-1.5 bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground rounded-xl transition-all text-xs font-black flex items-center gap-1 border border-primary/25"
                                                >
                                                   <User className="w-3.5 h-3.5" />
                                                   <span>الملف</span>
                                                </button>
                                             </div>
                                             <div className="flex items-center gap-3">
                                                <div className="text-right">
                                                   <span className="block text-sm font-bold text-foreground leading-tight">{user.displayName || "مستمع قرآن"}</span>
                                                   <span className="block text-[10px] text-primary font-mono mt-0.5">@{user.username}</span>
                                                </div>
                                                <img
                                                   src={user.photoURL || AVATARS[user.gender || "male"][0]}
                                                   alt="Avatar"
                                                   className="w-10 h-10 rounded-full border-2 border-border bg-card object-cover"
                                                />
                                             </div>
                                          </div>
                                       ))}
                                    </div>
                                 ) : null}
                              </div>
                           )}

                           {/* Friend Requests */}
                           {showRequestsSection && (
                              <div className="sanctuary-panel p-5 space-y-4 animate-in slide-in-from-top-2 duration-300">
                                 <div className="flex items-center gap-2.5">
                                    <UserCheck className="w-4 h-4 text-primary" />
                                    <h4 className="text-foreground font-black text-sm">طلبات الصداقة الواردة ({friendRequests.length})</h4>
                                 </div>

                                 {loadingRequests ? (
                                    <div className="flex items-center justify-center py-6">
                                       <Loader2 className="w-6 h-6 text-primary animate-spin" />
                                    </div>
                                 ) : friendRequests.length === 0 ? (
                                    <div className="text-center text-muted-foreground text-xs py-7 font-bold bg-secondary/35 border border-dashed border-border rounded-2xl">
                                       لا توجد طلبات صداقة معلقة حالياً
                                    </div>
                                 ) : (
                                    <div className="space-y-3">
                                       {friendRequests.map((request: any) => (
                                          <div key={request.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between p-4 bg-secondary/35 border border-border rounded-2xl gap-3">
                                             <div className="flex items-center gap-2">
                                                <button
                                                   type="button"
                                                   onClick={() => handleAcceptFriendRequest(request)}
                                                   className="flex-1 sm:flex-initial px-4 py-2 sanctuary-btn-primary rounded-xl font-black text-xs transition-all flex items-center justify-center gap-1.5"
                                                >
                                                   <UserCheck className="w-3.5 h-3.5" />
                                                   <span>قبول</span>
                                                </button>
                                                <button
                                                   type="button"
                                                   onClick={() => handleRejectFriendRequest(request.id)}
                                                   className="flex-1 sm:flex-initial px-4 py-2 bg-card border border-border hover:bg-secondary text-foreground rounded-xl font-bold text-xs transition-all flex items-center justify-center"
                                                >
                                                   رفض
                                                </button>
                                                <button
                                                   type="button"
                                                   onClick={() => handleBlockUser(request.senderId)}
                                                   className="px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl transition-all text-xs font-black border border-red-500/25"
                                                   title="حظر نهائي لمنع إرسال طلبات أخرى"
                                                >
                                                   حظر
                                                </button>
                                             </div>

                                             <div className="flex items-center justify-end gap-3">
                                                <div className="text-right">
                                                   <span className="block text-sm font-bold text-foreground">{request.senderName || "قارئ جديد"}</span>
                                                   <span className="block text-[10px] text-muted-foreground mt-0.5">يرغب في أن يكون صديقاً لك</span>
                                                </div>
                                                <img
                                                   src={request.senderAvatar || AVATARS["male"][0]}
                                                   alt="Avatar"
                                                   className="w-10 h-10 rounded-full border-2 border-border bg-card object-cover"
                                                />
                                             </div>
                                          </div>
                                       ))}
                                    </div>
                                 )}
                              </div>
                           )}

                           {/* Friends List */}
                           <div className="sanctuary-panel p-5 space-y-4">
                              <div className="flex items-center gap-2.5">
                                 <Users className="w-4 h-4 text-primary" />
                                 <h4 className="text-foreground font-black text-sm">قائمة الأصدقاء ({friendsList.length})</h4>
                              </div>

                              {loadingFriends ? (
                                 <div className="flex items-center justify-center py-6">
                                    <Loader2 className="w-6 h-6 text-primary animate-spin" />
                                 </div>
                              ) : friendsList.length === 0 ? (
                                 <div className="text-center text-muted-foreground text-xs py-9 font-bold bg-secondary/35 border border-dashed border-border rounded-2xl">
                                    لم تقم بإضافة أصدقاء بعد. ابحث عن الأصدقاء وتفاعل معهم!
                                 </div>
                              ) : (
                                 <div className="space-y-2.5 max-h-64 overflow-y-auto no-scrollbar">
                                    {friendsList.map((friend: any) => (
                                       <div key={friend.uid} className="flex items-center justify-between p-3.5 bg-secondary/35 border border-border rounded-2xl hover:border-accent/40 transition-all">
                                          <div className="flex items-center gap-2">
                                             <button
                                                type="button"
                                                onClick={() => handleBlockUser(friend.uid)}
                                                className="px-2.5 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl transition-all text-xs font-black border border-red-500/25"
                                                title="حظر نهائي"
                                             >
                                                حظر
                                             </button>
                                             <button
                                                type="button"
                                                onClick={() => handleRemoveFriend(friend.uid, friend.friendshipId)}
                                                className="px-2.5 py-1.5 bg-card border border-border hover:bg-secondary text-muted-foreground hover:text-foreground rounded-xl transition-all text-xs font-bold"
                                                title="إزالة الصديق"
                                             >
                                                إزالة
                                             </button>
                                             <button
                                                type="button"
                                                onClick={() => {
                                                   window.dispatchEvent(new CustomEvent("open_direct_chat", { detail: { userId: friend.uid } }));
                                                }}
                                                className="px-3.5 py-1.5 bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground rounded-xl transition-all text-xs font-black flex items-center gap-1.5 border border-primary/25"
                                             >
                                                <MessageCircle className="w-3.5 h-3.5" />
                                                <span>دردشة</span>
                                             </button>
                                          </div>

                                          <div className="flex items-center gap-3">
                                             <div className="text-right">
                                                <span className="block text-sm font-bold text-foreground leading-tight">{friend.displayName || "مستمع يقين"}</span>
                                                <span className="block text-[10px] text-primary font-mono mt-0.5">@{friend.username}</span>
                                             </div>
                                             <img
                                                src={friend.photoURL || AVATARS[friend.gender || "male"][0]}
                                                alt="Avatar"
                                                className="w-10 h-10 rounded-full border-2 border-border bg-card object-cover"
                                             />
                                          </div>
                                       </div>
                                    ))}
                                 </div>
                              )}
                           </div>

                           {/* Blocked Users List */}
                           {blockedList.length > 0 && (
                              <div className="bg-red-500/5 border border-red-500/25 rounded-3xl p-5 space-y-4 animate-in slide-in-from-bottom-2 duration-300">
                                 <div className="flex items-center gap-2.5">
                                    <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                                    <h4 className="text-red-600 dark:text-red-400 font-black text-sm">المستخدمون المحظورون ({blockedList.length})</h4>
                                 </div>

                                 {loadingBlocked ? (
                                    <div className="flex items-center justify-center py-6">
                                       <Loader2 className="w-6 h-6 text-red-500 animate-spin" />
                                    </div>
                                 ) : (
                                    <div className="space-y-2.5 max-h-48 overflow-y-auto no-scrollbar">
                                       {blockedList.map((blocked: any) => (
                                          <div key={blocked.uid} className="flex items-center justify-between p-3 bg-card border border-border rounded-2xl">
                                             <button
                                                type="button"
                                                onClick={() => handleUnblockUser(blocked.uid)}
                                                className="px-3.5 py-1.5 bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground rounded-xl transition-all text-xs font-black border border-primary/25"
                                             >
                                                إلغاء الحظر
                                             </button>

                                             <div className="flex items-center gap-3">
                                                <div className="text-right">
                                                   <span className="block text-sm font-bold text-foreground">{blocked.displayName || "مستمع محظور"}</span>
                                                   {blocked.username && (
                                                      <span className="block text-[10px] text-muted-foreground font-mono mt-0.5">@{blocked.username}</span>
                                                   )}
                                                </div>
                                                <img
                                                   src={blocked.photoURL || AVATARS[blocked.gender || "male"][0]}
                                                   alt="Avatar"
                                                   className="w-10 h-10 rounded-full border-2 border-border bg-secondary object-cover opacity-65"
                                                />
                                             </div>
                                          </div>
                                       ))}
                                    </div>
                                 )}
                              </div>
                           )}
                        </div>
                     )}

                     {/* ── Account Tab ── */}
                     {activeTab === "account" && (
                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-400 space-y-5">
                           {formData.phoneNumber.length < 10 && (
                              <div className="bg-accent/10 border border-accent/35 rounded-2xl p-5 text-center space-y-2.5">
                                 <div className="flex items-center justify-center gap-2.5">
                                    <ShieldCheck className="w-5 h-5 text-accent" />
                                    <p className="text-accent text-sm font-black">حسابك غير مؤمن برقم هاتف!</p>
                                 </div>
                                 <p className="text-muted-foreground text-xs leading-relaxed">
                                    يرجى ربط رقم هاتفك من تبويب (الهوية) لتتمكن من استعادة حسابك بسهولة في حال نسيت كلمة المرور.
                                 </p>
                              </div>
                           )}

                           <div className="space-y-4">
                              <button
                                 type="button"
                                 onClick={async () => {
                                    if (await window.confirm("هل أنت متأكد من رغبتك في تسجيل الخروج؟")) {
                                       await auth.signOut();
                                       onClose();
                                       window.location.href = "/";
                                    }
                                 }}
                                 className="w-full py-4 rounded-2xl font-black text-sm text-foreground bg-secondary/70 border border-border hover:bg-secondary transition-all flex items-center justify-center gap-2.5"
                              >
                                 <LogOut className="w-4 h-4 text-muted-foreground" />
                                 <span>تسجيل الخروج</span>
                              </button>

                              <div className="sanctuary-gold-hairline my-4" />

                              <div className="border border-red-500/25 bg-red-500/5 rounded-3xl p-5 space-y-4">
                                 <div className="flex items-start gap-3.5">
                                    <div className="bg-red-500/15 p-2.5 rounded-xl shrink-0">
                                       <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
                                    </div>
                                    <div className="flex-1 text-right">
                                       <h4 className="text-red-600 dark:text-red-400 font-black text-sm">منطقة الخطر</h4>
                                       <p className="text-muted-foreground text-xs mt-1.5 leading-relaxed">
                                          حذف حسابك سيؤدي إلى إزالة جميع بياناتك الشخصية، إنجازاتك، ونقاطك بشكل نهائي من خوادمنا. لا يمكن التراجع عن هذه الخطوة أبداً.
                                       </p>
                                    </div>
                                 </div>
                                 <button
                                    type="button"
                                    onClick={handleDeleteAccount}
                                    disabled={deletingAccount}
                                    className="w-full py-3.5 rounded-xl font-black text-xs text-white bg-red-600 hover:bg-red-700 transition-all flex items-center justify-center gap-2.5 shadow-sm disabled:opacity-50"
                                 >
                                    {deletingAccount ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                    <span>حذف الحساب نهائياً</span>
                                 </button>
                              </div>
                           </div>
                        </div>
                     )}
                  </div>
               )}

               <div className="mt-8 pt-5 border-t border-border text-center">
                  <span className="text-[10px] font-bold text-muted-foreground tracking-[0.3em]">يقين القرآن الكريم</span>
               </div>
            </div>
         </div>
      </div>
   );
}

function CountrySelectProfile({ value, onChange, countries }: { value: string, onChange: (val: string) => void, countries: any[] }) {
   const [isOpen, setIsOpen] = useState(false);
   const selected = countries.find(c => c.name === value) || countries[0];

   return (
      <div className="relative w-full">
         <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className={`w-full sanctuary-input py-3.5 px-4 text-right flex items-center justify-between group ${isOpen ? "border-primary" : ""}`}
         >
            <span className="flex items-center gap-2.5 text-sm font-bold text-foreground">
               <span className="text-lg">{selected.flag}</span>
               <span>{selected.name}</span>
            </span>
            <div className="flex items-center gap-2 text-muted-foreground">
               <Compass className={`w-4 h-4 transition-colors ${isOpen ? "text-primary" : ""}`} />
               <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? "rotate-180 text-primary" : ""}`} />
            </div>
         </button>

         <AnimatePresence>
            {isOpen && (
               <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.96 }}
                  transition={{ duration: 0.18 }}
                  className="absolute top-full left-0 right-0 mt-2 bg-card border border-border rounded-2xl shadow-xl max-h-56 overflow-y-auto no-scrollbar z-[999] p-1.5 flex flex-col gap-1"
               >
                  {countries.map(country => (
                     <button
                        key={country.name}
                        type="button"
                        onClick={() => {
                           onChange(country.name);
                           setIsOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all ${
                           value === country.name
                              ? "bg-primary/10 text-primary border border-primary/25 font-black"
                              : "text-foreground hover:bg-secondary/70 font-bold"
                        }`}
                     >
                        <span className="text-sm">{country.name}</span>
                        <span className="text-lg">{country.flag}</span>
                     </button>
                  ))}
               </motion.div>
            )}
         </AnimatePresence>
      </div>
   );
}
