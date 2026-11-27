"use client";

import React, { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  Loader2, User, KeyRound, Eye, EyeOff, Check, ArrowLeft,
  Phone, Wrench, Mail, RefreshCw, ShieldCheck,
  MessageSquare, Send, X, MessageCircle, AlertTriangle, ChevronDown
} from "lucide-react";
import { auth, db, initFirebase, fetchFirestoreDoc } from "@/lib/firebase";
import {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
} from "firebase/auth";
import {
  doc, getDoc, setDoc, collection, query, where,
  getDocs, addDoc, onSnapshot, serverTimestamp
} from "firebase/firestore";
import { motion, AnimatePresence } from "framer-motion";

const VERCEL_BASE = process.env.NEXT_PUBLIC_APP_URL || "https://yaqeenalquran.online";

function getApiUrl(path: string): string {
  if (typeof window !== "undefined" && (window as any).Capacitor) {
    return `${VERCEL_BASE}${path}`;
  }
  return path;
}

interface AuthGateProps { children: React.ReactNode; }

type View = "login" | "forgotPassword" | "forgotChooseAccount" | "forgotOtp" | "forgotReset" | "forgotSent" | "signupInfo" | "signupOtp" | "signupAvatar";

const AVATARS = {
  male: [
    // أطفال
    "https://api.dicebear.com/9.x/avataaars/svg?seed=AnasChild&top=shortRound&facialHairProbability=0",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=HamzaChild&top=shortFlat&facialHairProbability=0",
    // شباب
    "https://api.dicebear.com/9.x/avataaars/svg?seed=OmarYouth&top=shortCurly&facialHairProbability=100&facialHair=beardLight",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=AliYouth&top=theCaesar&facialHairProbability=100&facialHair=beardMedium",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=KarimYouth&top=shortWaved&facialHairProbability=100&facialHair=beardLight",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=YoussefYouth&top=shortFlat&facialHairProbability=100&facialHair=moustaches",
    // كبار السن وشيوخ
    "https://api.dicebear.com/9.x/avataaars/svg?seed=IbrahimElder&top=shortRound&hairColor=e8e1e1&facialHairProbability=100&facialHair=beardMajestic&facialHairColor=e8e1e1",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=HassanElder&top=shortFlat&hairColor=ffffff&facialHairProbability=100&facialHair=beardMajestic&facialHairColor=ffffff",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=MustafaElder&top=shortWaved&hairColor=e8e1e1&facialHairProbability=100&facialHair=beardMedium&facialHairColor=e8e1e1",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=ZaidElder&top=theCaesar&hairColor=ffffff&facialHairProbability=100&facialHair=beardMajestic&facialHairColor=ffffff",
  ],
  female: [
    // أطفال
    "https://api.dicebear.com/9.x/avataaars/svg?seed=SaraChild&top=longHair&accessoriesProbability=0",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=LinaChild&top=shortHair&accessoriesProbability=0",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=JanaChild&top=longHair&hairColor=724124&accessoriesProbability=0",
    // شابات
    "https://api.dicebear.com/9.x/avataaars/svg?seed=Aisha&top=hijab&accessoriesProbability=0&hatColor=3b82f6",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=Fatima&top=hijab&accessoriesProbability=0&hatColor=10b981",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=Mariam&top=hijab&accessoriesProbability=0&hatColor=8b5cf6",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=Zaynab&top=hijab&accessoriesProbability=0&hatColor=ec4899",
    // سيدات كبار السن
    "https://api.dicebear.com/9.x/avataaars/svg?seed=KhadijaElder&top=hijab&accessoriesProbability=0&hatColor=374151",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=FatimaElder&top=hijab&accessoriesProbability=0&hatColor=4b5563",
    "https://api.dicebear.com/9.x/avataaars/svg?seed=AminaElder&top=hijab&accessoriesProbability=0&hatColor=111827",
  ],
};

const ARAB_COUNTRIES = [
  { name: "مصر", flag: "🇪🇬" }, { name: "السعودية", flag: "🇸🇦" },
  { name: "الإمارات", flag: "🇦🇪" }, { name: "الكويت", flag: "🇰🇼" },
  { name: "المغرب", flag: "🇲🇦" }, { name: "الجزائر", flag: "🇩🇿" },
  { name: "تونس", flag: "🇹🇳" }, { name: "الأردن", flag: "🇯🇴" },
  { name: "فلسطين", flag: "🇵🇸" }, { name: "قطر", flag: "🇶🇦" },
  { name: "عمان", flag: "🇴🇲" }, { name: "البحرين", flag: "🇧🇭" },
  { name: "العراق", flag: "🇮🇶" }, { name: "سوريا", flag: "🇸🇾" },
  { name: "لبنان", flag: "🇱🇧" }, { name: "اليمن", flag: "🇾🇪" },
  { name: "ليبيا", flag: "🇱🇾" }, { name: "السودان", flag: "🇸🇩" },
  { name: "موريتانيا", flag: "🇲🇷" }, { name: "الصومال", flag: "🇸🇴" },
  { name: "أخرى", flag: "🌍" },
];

export function AuthGate({ children }: AuthGateProps) {
  const pathname = usePathname();

  const [user, setUser] = useState<FirebaseUser | null | undefined>(undefined);
  const [hasProfile, setHasProfile] = useState<boolean | null>(null);
  const [view, setView] = useState<View>("login");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSkipped, setIsSkipped] = useState<boolean>(() => {
    if (typeof window !== "undefined") return localStorage.getItem("auth_skipped") === "true";
    return false;
  });
  const [maintenance, setMaintenance] = useState<{ enabled: boolean; message: string; reason: string; duration: string } | null>(null);
  const [loginId, setLoginId] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [forgotEmail, setForgotEmail] = useState("");
  const [signupForm, setSignupForm] = useState({
    displayName: "", username: "", email: "", phone: "",
    password: "", gender: "male" as "male" | "female", country: "مصر", avatar: AVATARS.male[0],
    registrationType: "indirect" as "direct" | "indirect",
    privacyPhone: "private" as "public" | "friends" | "private",
  });
  const [otpCode, setOtpCode] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [showWeakPwWarn, setShowWeakPwWarn] = useState(false);
  const [forgotAccounts, setForgotAccounts] = useState<{ uid: string; username: string; displayName: string; photoURL: string; registrationType?: string }[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<{ uid: string; username: string; displayName: string; photoURL: string; registrationType?: string } | null>(null);
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [resetToken, setResetToken] = useState("");

  // Maintenance Contact States
  const [showMaintenanceContact, setShowMaintenanceContact] = useState(false);
  const [maintenanceContactStep, setMaintenanceContactStep] = useState<"options" | "complaint">("options");
  const [maintenanceName, setMaintenanceName] = useState("");
  const [maintenancePhone, setMaintenancePhone] = useState("");
  const [maintenanceMessage, setMaintenanceMessage] = useState("");
  const [maintenanceSubmitting, setMaintenanceSubmitting] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let interval: any = null;
    initFirebase().then(() => {
      if (!isMounted) return;
      const poll = async () => {
        if (!isMounted) return;
        try {
          const data = await fetchFirestoreDoc("admin", "config");
          if (data?.fields?.maintenance) {
            const m = data.fields.maintenance.mapValue?.fields;
            if (m) {
              setMaintenance({ enabled: m.enabled?.booleanValue === true, message: m.message?.stringValue || "", reason: m.reason?.stringValue || "", duration: m.duration?.stringValue || "" });
            }
          }
        } catch { setMaintenance({ enabled: false, message: "", reason: "", duration: "" }); }
      };
      poll();
      interval = setInterval(poll, 30000);
    });
    return () => { isMounted = false; if (interval) clearInterval(interval); };
  }, []);

  useEffect(() => {
    let isMounted = true;
    let unsub: (() => void) | null = null;
    (async () => {
      await initFirebase();
      if (!isMounted || !auth) return;
      unsub = onAuthStateChanged(auth, async (u) => {
        if (!isMounted) return;
        if (u && db) {
          try { const snap = await getDoc(doc(db, "users", u.uid)); setHasProfile(snap.exists()); }
          catch { setHasProfile(true); }
        } else { setHasProfile(null); }
        setUser(u);
      });
    })();
    return () => { isMounted = false; unsub?.(); };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifiedEmail = params.get("verified");
    if (verifiedEmail) {
      setSignupForm((p) => ({ ...p, email: verifiedEmail }));
      setEmailVerified(true); setView("signupAvatar");
      window.history.replaceState({}, "", "/");
    }
    const onShowAuth = (e: Event) => {
      setIsSkipped(false);
      localStorage.removeItem("auth_skipped");
      const detail = (e as CustomEvent)?.detail;
      if (detail?.view) {
        setView(detail.view);
      }
      if (detail?.registrationType) {
        setSignupForm(prev => ({ ...prev, registrationType: detail.registrationType }));
      }
    };
    window.addEventListener("show_auth_gate", onShowAuth);
    return () => window.removeEventListener("show_auth_gate", onShowAuth);
  }, []);

  function clearError() { setError(""); }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault(); clearError();
    if (!loginId.trim() || !loginPass) return setError("يرجى ملء جميع الحقول");
    setIsLoading(true);
    try {
      await initFirebase();
      const id = loginId.trim();
      const isEmail = id.includes("@") && !id.toLowerCase().endsWith("@yaqeen.app");
      let resolvedEmail: string = id;
      let docUsername: string | null = null;

      try {
        if (isEmail) {
          const q = query(collection(db, "users"), where("email", "==", id.toLowerCase()));
          const snap = await getDocs(q);
          if (!snap.empty) {
            if (snap.docs.length > 1) {
              await initFirebase();
              for (const d of snap.docs) {
                const ae = d.data().authEmail;
                if (ae) try { await signInWithEmailAndPassword(auth, ae, loginPass); window.location.reload(); return; } catch {}
              }
              setError("هذا البريد مرتبط بأكثر من حساب، يرجى تسجيل الدخول باستخدام اسم المستخدم.");
              setIsLoading(false);
              return;
            }
            resolvedEmail = snap.docs[0].data().authEmail || snap.docs[0].data().email || id;
            docUsername = snap.docs[0].data().username || null;
          }
        } else {
          const username = id.replace("@yaqeen.app", "").toLowerCase();
          const q = query(collection(db, "users"), where("username", "==", username));
          const snap = await getDocs(q);
          if (!snap.empty) {
            resolvedEmail = snap.docs[0].data().authEmail || snap.docs[0].data().email || `${username}@yaqeen.app`;
            docUsername = snap.docs[0].data().username || username;
          } else {
            resolvedEmail = `${username}@yaqeen.app`;
            docUsername = username;
          }
        }
      } catch {
        resolvedEmail = isEmail ? id : `${id.replace("@yaqeen.app", "").toLowerCase()}@yaqeen.app`;
      }

      try {
        await signInWithEmailAndPassword(auth, resolvedEmail, loginPass);
      } catch (firstErr: any) {
        if (docUsername) {
          const fallbackEmail = `${docUsername.toLowerCase()}@yaqeen.app`;
          if (fallbackEmail !== resolvedEmail) {
            await signInWithEmailAndPassword(auth, fallbackEmail, loginPass);
            return;
          }
        } else if (!isEmail) {
          const legacy = `${id.replace("@yaqeen.app", "").toLowerCase()}@yaqeen.app`;
          if (legacy !== resolvedEmail) {
            await signInWithEmailAndPassword(auth, legacy, loginPass);
            return;
          }
        }
        throw firstErr;
      }
    } catch (err: any) {
      const code = err?.code || "";
      if (code === "auth/wrong-password" || code === "auth/invalid-credential") setError("كلمة المرور غير صحيحة");
      else if (code === "auth/user-not-found") setError("الحساب غير موجود");
      else if (code === "auth/too-many-requests") setError("محاولات كثيرة، حاول لاحقاً");
      else setError("بيانات الدخول غير صحيحة");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault(); clearError();
    const email = forgotEmail.trim().toLowerCase();
    if (!email.includes("@")) return setError("يرجى إدخال بريد إلكتروني صحيح");
    setIsLoading(true);
    try {
      const res = await fetch(getApiUrl("/api/forgot-password/"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "لا يوجد حساب مرتبط بهذا البريد");
        setIsLoading(false);
        return;
      }
      setForgotAccounts(data.accounts);
      if (data.accounts.length === 1) {
        const acc = data.accounts[0];
        if (acc.registrationType === "indirect") {
          setError(`عذراً، هذا الحساب (@${acc.username}) تم إنشاؤه كحساب غير مباشر ولا يدعم استعادة كلمة المرور.`);
          setIsLoading(false);
          return;
        }
        setSelectedAccount(acc);
        await triggerSendForgotOtp(email, acc);
      } else {
        setView("forgotChooseAccount");
        setIsLoading(false);
      }
    } catch {
      setError("حدث خطأ، يرجى المحاولة مجدداً");
      setIsLoading(false);
    }
  }

  async function triggerSendForgotOtp(email: string, account: { uid: string; username: string; displayName: string }) {
    try {
      const res = await fetch(getApiUrl("/api/send-otp/"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          reason: "كود التحقق لإعادة تعيين كلمة المرور لحسابك",
          type: "reset",
          username: account.username
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "فشل إرسال كود التحقق");
        setView("forgotPassword");
      } else {
        setView("forgotOtp");
      }
    } catch {
      setError("فشل الاتصال بالخادم لإرسال الكود");
      setView("forgotPassword");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSelectAccount(account: { uid: string; username: string; displayName: string; photoURL: string; registrationType?: string }) {
    clearError();
    if (account.registrationType === "indirect") {
      setError(`عذراً، هذا الحساب (@${account.username}) تم إنشاؤه كحساب غير مباشر ولا يدعم استعادة كلمة المرور.`);
      return;
    }
    setIsLoading(true);
    setSelectedAccount(account);
    await triggerSendForgotOtp(forgotEmail.trim().toLowerCase(), account);
  }

  async function handleVerifyForgotOtp(e: React.FormEvent) {
    e.preventDefault(); clearError();
    if (!forgotOtp.trim()) return setError("يرجى إدخال الكود");
    if (!selectedAccount) return setError("لم يتم تحديد حساب");
    setIsLoading(true);
    try {
      const res = await fetch(getApiUrl("/api/verify-otp/"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          code: forgotOtp.trim(),
          uid: selectedAccount.uid
        }),
      });
      const data = await res.json();
      if (data.success && data.token) {
        setResetToken(data.token);
        setView("forgotReset");
      } else {
        setError(data.error || "الكود غير صحيح أو منتهي الصلاحية");
      }
    } catch {
      setError("فشل التحقق من الكود");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault(); clearError();
    if (forgotNewPassword.length < 6) return setError("كلمة المرور يجب أن تكون 6 أحرف على الأقل");
    setIsLoading(true);
    try {
      const res = await fetch(getApiUrl("/api/reset-password/"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: resetToken,
          newPassword: forgotNewPassword
        }),
      });
      const data = await res.json();
      if (data.success) {
        setView("forgotSent");
      } else {
        setError(data.error || "فشل إعادة تعيين كلمة المرور");
      }
    } catch {
      setError("فشل الاتصال بالخادم لتحديث كلمة المرور");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSignupNext(e: React.FormEvent) {
    e.preventDefault(); clearError(); setShowWeakPwWarn(false);
    const { displayName, username, email, password, phone, registrationType } = signupForm;
    if (displayName.trim().length < 2) return setError("الاسم يجب أن يكون حرفين على الأقل");
    if (username.trim().length < 3) return setError("اسم المستخدم 3 أحرف على الأقل");
    if (!email.trim().includes("@")) return setError("يرجى إدخال بريد إلكتروني صحيح");
    if (password.length < 6) return setError("كلمة المرور 6 أحرف على الأقل");
    if (!phone.trim()) return setError("يرجى إدخال رقم الهاتف");

    const strongPw = /[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password) && /[!@#$%^&*(),.?":{}|<>]/.test(password);
    if (!strongPw && !showWeakPwWarn) {
      setError("كلمة المرور ضعيفة. اضغط 'التالي' مرة أخرى للمتابعة.");
      setShowWeakPwWarn(true); return;
    }
    setIsLoading(true);
    try {
      await initFirebase();
      try {
        const uq = query(collection(db, "users"), where("username", "==", username.trim().toLowerCase()));
        const uSnap = await getDocs(uq);
        if (!uSnap.empty) { setError("اسم المستخدم محجوز، جرب اسماً آخر"); setIsLoading(false); return; }
      } catch { /* skip if firestore rules block */ }

      if (registrationType === "indirect") {
        setEmailVerified(false);
        setView("signupAvatar");
        setIsLoading(false);
        return;
      }

      const res = await fetch(getApiUrl("/api/send-otp/"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), reason: "تأكيد البريد الإلكتروني للتسجيل", type: "signup", username: username.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) { setError(data.error || "فشل إرسال كود التحقق، حاول لاحقاً"); setIsLoading(false); return; }
      try {
        const today = new Date().toISOString().split("T")[0];
        addDoc(collection(db, "emailLogs"), { email: email.trim().toLowerCase(), sentAt: new Date().toISOString(), date: today });
      } catch { /* ignore */ }
      setView("signupOtp");
    } catch { setError("حدث خطأ أثناء الاتصال"); } finally { setIsLoading(false); }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault(); clearError();
    if (!otpCode.trim()) return setError("يرجى إدخال الكود");
    setIsLoading(true);
    try {
      const res = await fetch(getApiUrl("/api/verify-otp/"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: signupForm.email.trim(), code: otpCode.trim() }),
      });
      const data = await res.json();
      if (data.success) { setEmailVerified(true); setView("signupAvatar"); }
      else setError(data.error || "الكود غير صحيح أو منتهي الصلاحية");
    } catch { setError("فشل التحقق من الكود"); } finally { setIsLoading(false); }
  }

  async function handleCreateAccount() {
    setIsLoading(true); clearError();
    const origEmail = signupForm.email.trim().toLowerCase();
    try {
      await initFirebase();
      const rnd = Math.random().toString(36).slice(2, 6);
      const authEmail = origEmail.replace("@", `+${rnd}@`);
      const cred = await createUserWithEmailAndPassword(auth, authEmail, signupForm.password);
      await setDoc(doc(db, "users", cred.user.uid), {
        uid: cred.user.uid, username: signupForm.username.trim().toLowerCase(),
        displayName: signupForm.displayName.trim(), email: origEmail, authEmail, emailVerified,
        phoneNumber: signupForm.phone.trim(), gender: signupForm.gender,
        country: signupForm.country, photoURL: signupForm.avatar,
        privacySettings: { phone: signupForm.privacyPhone, birthDate: "public" },
        totalPoints: 0, createdAt: new Date().toISOString(), lastActive: new Date().toISOString(),
        isBanned: false,
        registrationType: signupForm.registrationType || "direct",
      });
      window.location.reload();
    } catch (err: any) {
      const code = err?.code || "";
      if (code === "auth/email-already-in-use") {
        const rnd2 = Math.random().toString(36).slice(2, 8);
        const authEmail2 = origEmail.replace("@", `+${rnd2}@`);
        try {
          const cred2 = await createUserWithEmailAndPassword(auth, authEmail2, signupForm.password);
          await setDoc(doc(db, "users", cred2.user.uid), {
            uid: cred2.user.uid, username: signupForm.username.trim().toLowerCase(),
            displayName: signupForm.displayName.trim(), email: origEmail, authEmail: authEmail2, emailVerified,
            phoneNumber: signupForm.phone.trim(), gender: signupForm.gender,
            country: signupForm.country, photoURL: signupForm.avatar,
            privacySettings: { phone: signupForm.privacyPhone, birthDate: "public" },
            totalPoints: 0, createdAt: new Date().toISOString(), lastActive: new Date().toISOString(),
            isBanned: false,
            registrationType: signupForm.registrationType || "direct",
          });
          window.location.reload();
          return;
        } catch { setError("هذا البريد مسجل بالفعل. يرجى تسجيل الدخول."); }
      }
      else if (code === "auth/weak-password") setError("كلمة المرور ضعيفة جداً");
      else setError(err.message || "حدث خطأ أثناء إنشاء الحساب");
      setIsLoading(false);
    }
  }

  async function handleMaintenanceSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!maintenanceMessage.trim()) return;

    setMaintenanceSubmitting(true);
    try {
      await initFirebase();
      if (!db) throw new Error("Firebase not initialized");

      const ticketSubject = maintenanceMessage.length > 50 ? maintenanceMessage.substring(0, 50) + "..." : maintenanceMessage;

      await addDoc(collection(db, "support_tickets"), {
        userId: "guest",
        userName: maintenanceName.trim() || "زائر (وضع الصيانة)",
        phone: maintenancePhone.trim() || "غير محدد",
        subject: ticketSubject.trim(),
        message: maintenanceMessage.trim(),
        status: "new",
        createdAt: serverTimestamp()
      });

      alert("تم إرسال شكواك/اقتراحك بنجاح! شكراً لك.");
      setMaintenanceMessage("");
      setMaintenanceName("");
      setMaintenancePhone("");
      setShowMaintenanceContact(false);
    } catch (error) {
      console.error("Error submitting support ticket in maintenance:", error);
      alert("حدث خطأ أثناء إرسال الشكوى. يرجى المحاولة مرة أخرى.");
    } finally {
      setMaintenanceSubmitting(false);
    }
  }

  // ── Guards ──
  const isAdminRoute = pathname?.includes("admin");

  if (maintenance?.enabled && !isAdminRoute) {
    return (
      <div className="fixed inset-0 flex items-center justify-center p-6 z-[9999] bg-background text-foreground font-arabic overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[560px] h-[360px] rounded-full sanctuary-canopy-glow" />
          <div className="absolute inset-0 islamic-pattern opacity-[0.03]" />
        </div>

        <div className="relative z-10 max-w-sm w-full sanctuary-modal p-8 text-center space-y-5">
          <div className="sanctuary-gold-hairline w-24 mx-auto" />
          <div className="w-20 h-20 mx-auto rounded-3xl flex items-center justify-center border border-accent/35 bg-primary/10">
            <Wrench className="w-9 h-9 text-primary" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-foreground">وضع الصيانة</h1>
            <p className="text-primary font-bold text-sm">{maintenance.reason || "نعمل على تحسين التطبيق"}</p>
            {maintenance.message && <p className="text-muted-foreground text-sm leading-relaxed">{maintenance.message}</p>}
            {maintenance.duration && (
              <div className="inline-block sanctuary-pill px-3.5 py-1 text-xs font-bold text-muted-foreground">
                المدة المتوقعة: {maintenance.duration}
              </div>
            )}
          </div>
          <button
            onClick={() => { setShowMaintenanceContact(true); setMaintenanceContactStep("options"); }}
            className="w-full py-3 px-5 rounded-xl sanctuary-btn-primary text-xs font-black transition-all"
          >
            تواصل مع الإدارة
          </button>
        </div>

        {/* Contact Admin Modal */}
        <AnimatePresence>
          {showMaintenanceContact && (
            <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
              <div className="fixed inset-0" onClick={() => setShowMaintenanceContact(false)} />

              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative w-full max-w-sm sanctuary-modal p-6 font-arabic text-right z-10"
              >
                <div className="flex justify-between items-center mb-5 pb-3 border-b border-border">
                  <button
                    onClick={() => setShowMaintenanceContact(false)}
                    className="w-9 h-9 rounded-xl bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <h3 className="text-base font-black text-foreground">
                    {maintenanceContactStep === "options" ? "تواصل مع الإدارة" : "تقديم شكوى أو استفسار"}
                  </h3>
                </div>

                {maintenanceContactStep === "options" ? (
                  <div className="flex flex-col gap-3">
                    <p className="text-muted-foreground text-xs leading-relaxed text-center mb-1">
                      يسعدنا تواصلك معنا لحل أي مشكلة أو سماع اقتراحاتك أثناء فترة الصيانة.
                    </p>

                    <a
                      href="https://wa.me/201020451206"
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-3 px-4 bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 rounded-xl font-bold text-sm flex items-center justify-between hover:bg-emerald-500/15 transition-all"
                    >
                      <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                        <MessageCircle className="w-4 h-4" />
                      </div>
                      <span>الواتساب (WhatsApp)</span>
                    </a>

                    <a
                      href="https://www.instagram.com/youssef_osama04"
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-3 px-4 bg-accent/10 border border-accent/30 text-accent rounded-xl font-bold text-sm flex items-center justify-between hover:bg-accent/15 transition-all"
                    >
                      <div className="w-8 h-8 rounded-lg bg-accent text-accent-foreground flex items-center justify-center">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                          <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
                        </svg>
                      </div>
                      <span>إنستجرام (Instagram)</span>
                    </a>

                    <button
                      onClick={() => setMaintenanceContactStep("complaint")}
                      className="w-full py-3 px-4 bg-primary/10 border border-primary/25 text-primary rounded-xl font-bold text-sm flex items-center justify-between hover:bg-primary/15 transition-all"
                    >
                      <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <span>تواصل مع الدعم (إرسال شكوى)</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleMaintenanceSubmit} className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-muted-foreground mb-1">الاسم الكامل</label>
                      <input
                        type="text"
                        value={maintenanceName}
                        onChange={(e) => setMaintenanceName(e.target.value)}
                        className="w-full px-3.5 py-2.5 sanctuary-input text-xs text-right"
                        placeholder="الاسم (اختياري)"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-muted-foreground mb-1">رقم الهاتف</label>
                      <input
                        type="tel"
                        value={maintenancePhone}
                        onChange={(e) => setMaintenancePhone(e.target.value)}
                        className="w-full px-3.5 py-2.5 sanctuary-input text-xs text-left"
                        placeholder="01xxxxxxxxx (اختياري)"
                        dir="ltr"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-muted-foreground mb-1">تفاصيل الشكوى أو الرسالة *</label>
                      <textarea
                        required
                        rows={4}
                        value={maintenanceMessage}
                        onChange={(e) => setMaintenanceMessage(e.target.value)}
                        className="w-full px-3.5 py-2.5 sanctuary-input text-xs text-right resize-none"
                        placeholder="اكتب رسالتك أو الشكوى هنا..."
                      />
                    </div>

                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setMaintenanceContactStep("options")}
                        className="flex-1 py-2.5 bg-secondary hover:bg-secondary/80 border border-border text-foreground rounded-xl font-bold text-xs transition-colors flex items-center justify-center gap-1"
                      >
                        <ArrowLeft className="w-3.5 h-3.5 rotate-180" />
                        <span>رجوع</span>
                      </button>
                      <button
                        type="submit"
                        disabled={maintenanceSubmitting}
                        className="flex-1 py-2.5 sanctuary-btn-primary disabled:opacity-50 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-1.5"
                      >
                        {maintenanceSubmitting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>إرسال</span>
                      </button>
                    </div>
                  </form>
                )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  if (isAdminRoute || isSkipped || (user && hasProfile === true)) return <>{children}</>;

  if (user === undefined) {
    return (
      <div className="fixed inset-0 flex items-center justify-center z-[9999] bg-background text-foreground font-arabic">
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[420px] rounded-full sanctuary-canopy-glow" />
        </div>
        <div className="relative flex flex-col items-center gap-4">
          <div className="relative w-12 h-12">
            <div className="absolute inset-0 rounded-full border-2 border-accent/25 animate-ping" />
            <div className="absolute inset-1 rounded-full border-2 border-t-primary border-r-accent border-b-transparent border-l-transparent animate-spin" />
          </div>
          <p className="text-muted-foreground text-xs tracking-[0.25em] font-bold">جاري التحميل</p>
        </div>
      </div>
    );
  }

  const signupSteps: View[] = ["signupInfo", "signupOtp", "signupAvatar"];
  const signupStepIdx = signupSteps.indexOf(view);

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden bg-background text-foreground font-arabic">

      {/* Serene Sanctuary Canopy & Atmospheric Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <motion.div
          animate={{ x: [0, 20, 0], y: [0, -14, 0] }}
          transition={{ duration: 16, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-44 left-1/2 -translate-x-1/2 w-[680px] h-[420px] rounded-full sanctuary-canopy-glow"
        />
        <motion.div
          animate={{ x: [0, -18, 0], y: [0, 18, 0] }}
          transition={{ duration: 20, repeat: Infinity, ease: "easeInOut", delay: 3 }}
          className="absolute -bottom-48 -right-32 w-[560px] h-[560px] rounded-full sanctuary-emerald-breath"
        />
        <div className="absolute inset-0 islamic-pattern opacity-[0.035]" />
      </div>

      {/* Sanctuary Entry Gate Card */}
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full z-10 px-4"
        style={{ maxWidth: 424 }}
      >
        <div className="relative overflow-hidden sanctuary-modal">
          {/* Mihrab Golden Hairline */}
          <div className="absolute top-0 left-8 right-8 sanctuary-gold-hairline" />

          {/* Signup progress bar */}
          {signupStepIdx >= 0 && (
            <div className="absolute top-0 left-0 right-0 h-[3px] bg-secondary">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-primary via-accent to-primary"
                animate={{ width: `${((signupStepIdx + 1) / signupSteps.length) * 100}%` }}
                transition={{ duration: 0.45, ease: "easeOut" }}
              />
            </div>
          )}

          <div className="p-6 sm:p-7 max-h-[88vh] overflow-y-auto no-scrollbar">
            <AnimatePresence mode="wait">

              {/* ── LOGIN ── */}
              {view === "login" && (
                <Slide key="login">
                  <div className="flex justify-center mb-5">
                    <motion.div
                      className="relative"
                      animate={{ y: [0, -3, 0] }}
                      transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
                    >
                      <div className="absolute -inset-4 rounded-3xl sanctuary-canopy-glow opacity-80" />
                      <div className="relative w-16 h-16 rounded-2xl p-3 border border-accent/35 bg-primary/10 shadow-sm">
                        <img src="/logo/yaqeen-official.png" alt="Logo" className="w-full h-full object-cover" />
                      </div>
                    </motion.div>
                  </div>
                  <div className="text-center mb-6">
                    <h1 className="text-[22px] font-black text-foreground tracking-tight">أهلاً بك في يقين</h1>
                    <p className="text-accent text-[11px] mt-1 tracking-[0.22em] font-bold">محرابك القرآني اليومي</p>
                    <div className="sanctuary-gold-hairline w-20 mx-auto mt-3" />
                  </div>
                  <form onSubmit={handleLogin} className="space-y-3">
                    <FancyInput icon={<User />} type="text" value={loginId} onChange={setLoginId} placeholder="اسم المستخدم أو البريد الإلكتروني" />
                    <FancyInput icon={<KeyRound />} type="password" value={loginPass} onChange={setLoginPass} placeholder="كلمة المرور" showEye showPassword={showPassword} setShowPassword={setShowPassword} />
                    <ErrorBox text={error} />
                    <GoldBtn type="submit" loading={isLoading} label="تسجيل الدخول" />
                  </form>
                  <div className="flex items-center justify-between mt-5 px-1">
                    <button
                      type="button"
                      onClick={() => { setView("forgotPassword"); clearError(); }}
                      className="text-[11px] text-muted-foreground hover:text-primary transition-colors font-bold"
                    >
                      نسيت كلمة المرور؟
                    </button>
                    <button
                      type="button"
                      onClick={() => { setView("signupInfo"); clearError(); }}
                      className="text-[11px] font-black text-primary hover:text-accent flex items-center gap-1 hover:gap-2 transition-all"
                    >
                      حساب جديد <ArrowLeft className="w-3 h-3" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setIsSkipped(true); localStorage.setItem("auth_skipped", "true"); }}
                    className="w-full mt-4 py-2.5 text-[11px] text-muted-foreground hover:text-foreground hover:bg-secondary/70 transition-colors border border-border rounded-xl font-bold"
                  >
                    الدخول كزائر لاحقاً ←
                  </button>
                </Slide>
              )}

              {/* ── FORGOT PASSWORD ── */}
              {view === "forgotPassword" && (
                <Slide key="forgotPw">
                  <CircleIcon><KeyRound className="w-6 h-6" /></CircleIcon>
                  <div className="text-center mb-6">
                    <h2 className="text-xl font-black text-foreground">نسيت كلمة المرور؟</h2>
                    <p className="text-muted-foreground text-xs mt-2 leading-relaxed">أدخل بريدك الإلكتروني وسنرسل كود تحقق لاستعادة حسابك</p>
                  </div>
                  <form onSubmit={handleForgotPassword} className="space-y-3">
                    <FancyInput icon={<Mail />} type="email" value={forgotEmail} onChange={setForgotEmail} placeholder="البريد الإلكتروني" dir="ltr" />
                    <ErrorBox text={error} />
                    <GoldBtn type="submit" loading={isLoading} label="البحث عن الحسابات" />
                    <SubBtn onClick={() => { setView("login"); clearError(); }} label="العودة لتسجيل الدخول" />
                  </form>
                </Slide>
              )}

              {/* ── FORGOT CHOOSE ACCOUNT ── */}
              {view === "forgotChooseAccount" && (
                <Slide key="forgotChoose">
                  <CircleIcon><User className="w-6 h-6" /></CircleIcon>
                  <div className="text-center mb-4">
                    <h2 className="text-xl font-black text-foreground">اختر الحساب</h2>
                    <p className="text-muted-foreground text-[11px] mt-1">هذا البريد الإلكتروني مرتبط بأكثر من حساب، اختر الحساب الذي تود استعادة كلمة المرور له:</p>
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-2 mb-4 custom-scrollbar">
                    {forgotAccounts.map((acc) => (
                      <button
                        key={acc.uid}
                        type="button"
                        onClick={() => handleSelectAccount(acc)}
                        className="w-full flex items-center justify-between p-3 rounded-xl border border-border bg-secondary/40 hover:bg-secondary hover:border-primary/40 transition-all text-right"
                      >
                        <div className="flex items-center gap-3">
                          <img src={acc.photoURL || AVATARS.male[0]} alt="" className="w-10 h-10 rounded-xl object-cover bg-secondary border border-border" />
                          <div>
                            <div className="text-sm font-bold text-foreground">{acc.displayName}</div>
                            <div className="text-xs text-muted-foreground font-mono">@{acc.username}</div>
                          </div>
                        </div>
                        {acc.registrationType === "indirect" && (
                          <span className="text-[9px] bg-red-500/10 text-red-600 dark:text-red-400 px-2 py-0.5 rounded-lg border border-red-500/25 font-bold">غير مباشر</span>
                        )}
                      </button>
                    ))}
                  </div>
                  <ErrorBox text={error} />
                  <SubBtn onClick={() => { setView("forgotPassword"); clearError(); }} label="تراجع" />
                </Slide>
              )}

              {/* ── FORGOT OTP ── */}
              {view === "forgotOtp" && (
                <Slide key="forgotOtp">
                  <CircleIcon><Mail className="w-6 h-6" /></CircleIcon>
                  <div className="text-center mb-6">
                    <h2 className="text-xl font-black text-foreground">كود التحقق</h2>
                    <p className="text-muted-foreground text-xs mt-2 leading-relaxed">
                      أدخل كود التحقق المرسل إلى بريدك الإلكتروني<br />
                      لحساب <span className="text-primary font-bold font-mono">@{selectedAccount?.username}</span>
                    </p>
                  </div>
                  <form onSubmit={handleVerifyForgotOtp} className="space-y-4">
                    <OtpBoxes value={forgotOtp} onChange={setForgotOtp} />
                    <ErrorBox text={error} />
                    <GoldBtn type="submit" loading={isLoading} label="تأكيد الكود" />
                    <SubBtn
                      onClick={() => {
                        if (forgotAccounts.length > 1) {
                          setView("forgotChooseAccount");
                        } else {
                          setView("forgotPassword");
                        }
                        clearError();
                        setForgotOtp("");
                      }}
                      label="تراجع"
                    />
                  </form>
                </Slide>
              )}

              {/* ── FORGOT RESET ── */}
              {view === "forgotReset" && (
                <Slide key="forgotReset">
                  <CircleIcon><KeyRound className="w-6 h-6" /></CircleIcon>
                  <div className="text-center mb-6">
                    <h2 className="text-xl font-black text-foreground">كلمة مرور جديدة</h2>
                    <p className="text-muted-foreground text-xs mt-2">قم بتعيين كلمة مرور جديدة لحسابك</p>
                  </div>
                  <form onSubmit={handleResetPassword} className="space-y-4">
                    <FancyInput icon={<KeyRound />} type="password" value={forgotNewPassword} onChange={setForgotNewPassword} placeholder="كلمة المرور الجديدة" showEye showPassword={showPassword} setShowPassword={setShowPassword} />
                    <ErrorBox text={error} />
                    <GoldBtn type="submit" loading={isLoading} label="حفظ كلمة المرور" />
                  </form>
                </Slide>
              )}

              {/* ── FORGOT SENT (SUCCESS) ── */}
              {view === "forgotSent" && (
                <Slide key="forgotSent">
                  <div className="flex flex-col items-center py-4 text-center">
                    <motion.div
                      initial={{ scale: 0, rotate: -15 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: "spring", stiffness: 260, damping: 18 }}
                      className="w-20 h-20 rounded-[1.75rem] flex items-center justify-center mb-5 border border-primary/30 bg-primary/10"
                    >
                      <Check className="w-10 h-10 text-primary" />
                    </motion.div>
                    <h2 className="text-xl font-black text-foreground mb-2">تم التغيير بنجاح</h2>
                    <p className="text-muted-foreground text-sm mb-5">تمت إعادة تعيين كلمة المرور لحسابك بنجاح</p>
                    <button
                      onClick={() => { setView("login"); clearError(); setForgotEmail(""); setForgotOtp(""); setForgotNewPassword(""); setResetToken(""); setSelectedAccount(null); }}
                      className="text-primary font-black text-sm hover:underline"
                    >
                      العودة لتسجيل الدخول
                    </button>
                  </div>
                </Slide>
              )}

              {/* ── SIGNUP STEP 1 ── */}
              {view === "signupInfo" && (
                <Slide key="signupInfo">
                  <Dots total={3} current={0} />
                  <div className="text-center mb-5">
                    <h2 className="text-lg font-black text-foreground">إنشاء حساب جديد</h2>
                    <p className="text-muted-foreground text-[11px] mt-1">المعلومات الأساسية · الخطوة 1 من 3</p>
                  </div>
                  <form onSubmit={handleSignupNext} className="space-y-2.5">
                    {/* نوع التسجيل */}
                    <div className="grid grid-cols-2 gap-2 mb-2">
                      <button
                        type="button"
                        onClick={() => setSignupForm({ ...signupForm, registrationType: "indirect" })}
                        className={`py-2.5 px-2 rounded-xl text-xs font-black transition-all border flex flex-col items-center justify-center gap-0.5 ${
                          signupForm.registrationType === "indirect"
                            ? "border-primary bg-primary/10 text-primary shadow-sm"
                            : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <span className="text-[11px] font-black">تسجيل غير مباشر</span>
                        <span className="text-[9px] opacity-75 font-bold">بيانات عادية (بدون استرجاع)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSignupForm({ ...signupForm, registrationType: "direct" })}
                        className={`py-2.5 px-2 rounded-xl text-xs font-black transition-all border flex flex-col items-center justify-center gap-0.5 ${
                          signupForm.registrationType === "direct"
                            ? "border-primary bg-primary/10 text-primary shadow-sm"
                            : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <span className="text-[11px] font-black">تسجيل مباشر</span>
                        <span className="text-[9px] opacity-75 font-bold">كود تحقق (استرجاع متاح)</span>
                      </button>
                    </div>

                    <FancyInput icon={<User />} type="text" value={signupForm.displayName} onChange={(v: string) => setSignupForm({ ...signupForm, displayName: v })} placeholder="الاسم الكامل" />
                    <div className="grid grid-cols-2 gap-2">
                      <FancyInput icon={<User />} type="text" value={signupForm.username} onChange={(v: string) => setSignupForm({ ...signupForm, username: v.toLowerCase().replace(/[^a-z0-9_]/g, "") })} placeholder="اسم_المستخدم" dir="ltr" />
                      <FancyInput icon={<Phone />} type="text" value={signupForm.phone} onChange={(v: string) => setSignupForm({ ...signupForm, phone: v })} placeholder="الهاتف" dir="ltr" />
                    </div>

                    <div className="flex flex-col gap-2 p-3 rounded-xl border border-border bg-secondary/35">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black text-foreground">من يمكنه رؤية رقمك؟</span>
                        <span className="text-[9px] font-bold text-muted-foreground">
                          {signupForm.privacyPhone === "private" && "أنا فقط (مخفي للجميع)"}
                          {signupForm.privacyPhone === "friends" && "أصدقائك فقط"}
                          {signupForm.privacyPhone === "public" && "الجميع (عام)"}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSignupForm({ ...signupForm, privacyPhone: "private" })}
                          className={`py-1.5 flex items-center justify-center gap-1 rounded-lg text-[10px] font-bold transition-all border ${
                            signupForm.privacyPhone === "private"
                              ? "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400"
                              : "bg-card border-border text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <EyeOff className="w-3.5 h-3.5" /> أنا فقط
                        </button>
                        <button
                          type="button"
                          onClick={() => setSignupForm({ ...signupForm, privacyPhone: "friends" })}
                          className={`py-1.5 flex items-center justify-center gap-1 rounded-lg text-[10px] font-bold transition-all border ${
                            signupForm.privacyPhone === "friends"
                              ? "bg-accent/15 border-accent/35 text-accent"
                              : "bg-card border-border text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <User className="w-3.5 h-3.5" /> الأصدقاء
                        </button>
                        <button
                          type="button"
                          onClick={() => setSignupForm({ ...signupForm, privacyPhone: "public" })}
                          className={`py-1.5 flex items-center justify-center gap-1 rounded-lg text-[10px] font-bold transition-all border ${
                            signupForm.privacyPhone === "public"
                              ? "bg-primary/10 border-primary/35 text-primary"
                              : "bg-card border-border text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" /> الجميع
                        </button>
                      </div>
                    </div>

                    <FancyInput icon={<Mail />} type="email" value={signupForm.email} onChange={(v: string) => { setSignupForm({ ...signupForm, email: v }); setShowWeakPwWarn(false); }} placeholder="البريد الإلكتروني" dir="ltr" />
                    <FancyInput icon={<KeyRound />} type="password" value={signupForm.password} onChange={(v: string) => { setSignupForm({ ...signupForm, password: v }); setShowWeakPwWarn(false); if (error.includes("ضعيف")) clearError(); }} placeholder="كلمة المرور" showEye showPassword={showPassword} setShowPassword={setShowPassword} />
                    <StrengthBar pw={signupForm.password} />

                    {signupForm.registrationType === "direct" ? (
                      <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 text-right flex items-start gap-2">
                        <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <p className="text-[10px] text-primary leading-relaxed font-bold">احفظ كلمة المرور — يمكنك استعادتها في أي وقت عبر بريدك الإلكتروني المفعّل.</p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-red-500/25 bg-red-500/5 p-3 text-right flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                        <p className="text-[10px] text-red-600 dark:text-red-400 leading-relaxed font-bold">تنبيه: هذا الحساب غير مباشر ولا يدعم استعادة كلمة المرور إذا فقدتها.</p>
                      </div>
                    )}

                    <div className="relative z-50"><CountryPicker value={signupForm.country} onChange={(v) => setSignupForm({ ...signupForm, country: v })} /></div>
                    <div className="grid grid-cols-2 gap-2">
                      {(["male", "female"] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setSignupForm({ ...signupForm, gender: g, avatar: AVATARS[g][0] })}
                          className={`py-3 rounded-xl text-sm font-black transition-all border ${
                            signupForm.gender === g
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {g === "male" ? "ذكر" : "أنثى"}
                        </button>
                      ))}
                    </div>
                    <ErrorBox text={error} />
                    <GoldBtn type="submit" loading={isLoading} label={signupForm.registrationType === "direct" ? "التالي — إرسال كود التحقق" : "التالي — اختيار الصورة الرمزية"} />
                    <SubBtn onClick={() => { setView("login"); clearError(); }} label="العودة لتسجيل الدخول" />
                  </form>
                </Slide>
              )}

              {/* ── SIGNUP STEP 2 (OTP) ── */}
              {view === "signupOtp" && (
                <Slide key="signupOtp">
                  <Dots total={3} current={1} />
                  <CircleIcon><ShieldCheck className="w-6 h-6" /></CircleIcon>
                  <div className="text-center mb-6">
                    <h2 className="text-xl font-black text-foreground">تأكيد البريد الإلكتروني</h2>
                    <p className="text-muted-foreground text-xs mt-2">أدخل الرمز المكوّن من 6 أرقام</p>
                    <p className="text-primary text-xs font-bold mt-1 font-mono">{signupForm.email}</p>
                    <p className="text-[10px] text-muted-foreground leading-relaxed mt-2">
                      لم يصلك الكود؟ تحقق من <span className="text-foreground font-bold">البريد غير المرغوب فيه (Spam)</span> — قد يظهر هناك. ارجع واضغط على النقاط الثلاث ⋮ واختر "ليس بريداً عشوائياً"
                    </p>
                  </div>
                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <OtpBoxes value={otpCode} onChange={setOtpCode} />
                    <ErrorBox text={error} />
                    <GoldBtn type="submit" loading={isLoading} label="تأكيد ومتابعة" />
                    <button
                      type="button"
                      onClick={async () => {
                        clearError(); setIsLoading(true);
                        try {
                          const res = await fetch(getApiUrl("/api/send-otp/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: signupForm.email.trim(), reason: "إعادة إرسال كود التحقق", type: "signup", username: signupForm.username }) });
                          const data = await res.json();
                          if (!res.ok || !data.success) setError(data.error || "فشل إعادة الإرسال");
                        } catch { setError("فشل الاتصال"); } finally { setIsLoading(false); }
                      }}
                      className="w-full flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors py-1 font-bold"
                    >
                      <RefreshCw className="w-3 h-3" /> إعادة إرسال الكود
                    </button>
                    <SubBtn onClick={() => { setView("signupInfo"); clearError(); setOtpCode(""); }} />
                  </form>
                </Slide>
              )}

              {/* ── SIGNUP STEP 3 (AVATAR) ── */}
              {view === "signupAvatar" && (
                <Slide key="signupAvatar">
                  <Dots total={3} current={2} />
                  <div className="text-center mb-5">
                    <h2 className="text-xl font-black text-foreground">الصورة الرمزية</h2>
                    <p className="text-muted-foreground text-[11px] mt-1">الخطوة الأخيرة — اختر ما يعبر عنك</p>
                  </div>
                  <div className="grid grid-cols-5 gap-2 mb-5">
                    {AVATARS[signupForm.gender].map((url, i) => (
                      <motion.button
                        key={i}
                        type="button"
                        whileHover={{ scale: 1.06 }}
                        whileTap={{ scale: 0.94 }}
                        onClick={() => setSignupForm({ ...signupForm, avatar: url })}
                        className={`relative w-full aspect-square rounded-xl overflow-hidden border-2 transition-all duration-200 ${
                          signupForm.avatar === url
                            ? "border-primary ring-2 ring-primary/25 shadow-md"
                            : "border-border opacity-60 hover:opacity-100 grayscale-[40%] hover:grayscale-0"
                        }`}
                      >
                        <img src={url} alt="" className="w-full h-full object-cover bg-secondary" />
                        {signupForm.avatar === url && (
                          <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{ type: "spring", stiffness: 300 }}
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow"
                          >
                            <Check className="w-2.5 h-2.5" />
                          </motion.div>
                        )}
                      </motion.button>
                    ))}
                  </div>
                  <ErrorBox text={error} />
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => { setView(emailVerified ? "signupInfo" : (signupForm.registrationType === "indirect" ? "signupInfo" : "signupOtp")); clearError(); }}
                      className="w-11 h-11 rounded-xl flex items-center justify-center border border-border bg-secondary text-muted-foreground hover:text-foreground flex-shrink-0 transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4 rotate-180" />
                    </button>
                    <div className="flex-1">
                      <GoldBtn type="button" loading={isLoading} label="إنشاء الحساب والبدء" onClick={handleCreateAccount} />
                    </div>
                  </div>
                </Slide>
              )}

            </AnimatePresence>
          </div>

          <div className="absolute bottom-0 left-10 right-10 sanctuary-gold-hairline opacity-60" />
        </div>
      </motion.div>
    </div>
  );
}

// ════════════════════════════════════════════
// Sanctuary UI Primitives
// ════════════════════════════════════════════

function Slide({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18, filter: "blur(4px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      exit={{ opacity: 0, y: -10, filter: "blur(4px)" }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >{children}</motion.div>
  );
}

function CircleIcon({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ scale: 0.7, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 280, damping: 18 }}
      className="flex justify-center mb-4"
    >
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center border border-accent/35 bg-primary/10 text-primary">
        {children}
      </div>
    </motion.div>
  );
}

function Dots({ total, current }: { total: number; current: number }) {
  return (
    <div className="flex items-center justify-center gap-1.5 mb-5">
      {Array.from({ length: total }).map((_, i) => (
        <motion.div
          key={i}
          className={`h-1.5 rounded-full ${i <= current ? "bg-gradient-to-r from-primary to-accent" : "bg-border"}`}
          animate={{ width: i === current ? 22 : 6, opacity: i <= current ? 1 : 0.45 }}
          transition={{ duration: 0.3 }}
        />
      ))}
    </div>
  );
}

function OtpBoxes({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || "");
  return (
    <div className="relative" onClick={() => inputRef.current?.focus()}>
      <input
        ref={inputRef}
        required
        autoFocus
        type="number"
        value={value}
        onChange={(e) => { if (e.target.value.length <= 6) onChange(e.target.value); }}
        className="absolute inset-0 opacity-0 w-full cursor-text z-10"
      />
      <div className="flex gap-2 justify-center" dir="ltr">
        {digits.map((d, i) => (
          <div
            key={i}
            className={`flex-1 h-12 max-w-[48px] rounded-xl flex items-center justify-center text-xl font-black text-foreground border-2 relative select-none transition-colors ${
              d
                ? "border-primary bg-primary/10"
                : value.length === i
                  ? "border-accent bg-secondary/50"
                  : "border-border bg-background"
            }`}
          >
            {d || <span className="text-muted-foreground/40 text-base font-light">·</span>}
            {value.length === i && (
              <motion.div
                animate={{ opacity: [1, 0, 1] }}
                transition={{ duration: 0.85, repeat: Infinity }}
                className="absolute bottom-2 left-1/2 -translate-x-1/2 w-0.5 h-4 rounded-full bg-primary"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function FancyInput({ icon, type, value, onChange, placeholder, dir = "rtl", showEye = false, showPassword, setShowPassword }: any) {
  const [focused, setFocused] = React.useState(false);
  return (
    <div className="relative group">
      <div className={`absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10 transition-colors duration-200 ${focused ? "text-primary" : "text-muted-foreground"}`}>
        <div className="[&>svg]:w-4 [&>svg]:h-4">{icon}</div>
      </div>
      <input
        required
        type={showEye ? (showPassword ? "text" : "password") : type}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        dir={dir}
        className="w-full py-3.5 pr-10 pl-10 text-sm sanctuary-input placeholder:text-muted-foreground/70 [direction:inherit]"
      />
      {showEye && (
        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          className="absolute left-3 top-1/2 -translate-y-1/2 z-10 text-muted-foreground hover:text-foreground transition-colors"
        >
          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      )}
    </div>
  );
}

function GoldBtn({ type, onClick, loading, label }: { type: "submit" | "button"; onClick?: () => void; loading: boolean; label: string }) {
  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={loading}
      whileHover={{ scale: loading ? 1 : 1.015 }}
      whileTap={{ scale: loading ? 1 : 0.97 }}
      className="w-full py-3.5 rounded-xl font-black text-[13px] sanctuary-btn-primary flex items-center justify-center gap-2 disabled:opacity-50"
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : label}
    </motion.button>
  );
}

function SubBtn({ onClick, label = "العودة" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors font-bold"
    >
      {label}
    </button>
  );
}

function ErrorBox({ text }: { text: string }) {
  if (!text) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: -6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className="flex items-start gap-2.5 rounded-xl p-3 border border-red-500/30 bg-red-500/10"
    >
      <span className="mt-0.5 w-4 h-4 rounded-full bg-red-500/20 flex items-center justify-center flex-shrink-0">
        <span className="text-red-600 dark:text-red-400 text-[10px] font-black leading-none">!</span>
      </span>
      <p className="text-red-600 dark:text-red-400 text-xs font-bold leading-relaxed">{text}</p>
    </motion.div>
  );
}

function StrengthBar({ pw }: { pw: string }) {
  const checks = [
    { ok: /[A-Z]/.test(pw), label: "A-Z" },
    { ok: /[a-z]/.test(pw), label: "a-z" },
    { ok: /[0-9]/.test(pw), label: "123" },
    { ok: /[!@#$%^&*(),.?":{}|<>]/.test(pw), label: "!@#" },
  ];
  const score = checks.filter((c) => c.ok).length;
  const barClasses = ["", "bg-red-500", "bg-amber-500", "bg-accent", "bg-primary"];
  return (
    <div className="space-y-1.5">
      <div className="flex gap-1">
        {[1, 2, 3, 4].map((s) => (
          <div
            key={s}
            className={`flex-1 h-1 rounded-full transition-colors duration-300 ${score >= s ? barClasses[score] : "bg-secondary"}`}
          />
        ))}
      </div>
      <div className="flex justify-between px-0.5">
        {checks.map(({ ok, label }) => (
          <span
            key={label}
            className={`text-[10px] flex items-center gap-0.5 font-mono transition-colors ${ok ? "text-primary font-bold" : "text-muted-foreground/50"}`}
          >
            {ok && <Check className="w-2.5 h-2.5" />}{label}
          </span>
        ))}
      </div>
    </div>
  );
}

function CountryPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const selected = ARAB_COUNTRIES.find((c) => c.name === value) || ARAB_COUNTRIES[0];
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`w-full flex items-center justify-between py-3.5 px-3.5 sanctuary-input text-sm ${open ? "border-primary" : ""}`}
      >
        <span className="flex items-center gap-2 font-bold text-foreground">
          <span className="text-lg">{selected.flag}</span>{selected.name}
        </span>
        <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180 text-primary" : ""}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="absolute top-full left-0 right-0 mt-1.5 rounded-xl overflow-hidden border border-border bg-card shadow-xl z-[999] max-h-44 overflow-y-auto no-scrollbar"
          >
            {ARAB_COUNTRIES.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => { onChange(c.name); setOpen(false); }}
                className={`w-full flex items-center justify-between px-4 py-2.5 text-sm transition-colors ${
                  value === c.name
                    ? "bg-primary/10 text-primary font-black"
                    : "text-foreground hover:bg-secondary/70 font-medium"
                }`}
              >
                <span>{c.name}</span>
                <span className="text-base">{c.flag}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
