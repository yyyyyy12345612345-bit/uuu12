"use client";

import React, { useState, useEffect } from "react";
import {
  X, Settings, Bell, BellOff, Heart, Moon, Sun, User,
  Volume2, Info, LogOut, CheckCircle, RefreshCw,
  ChevronLeft, BookOpen, MessageCircle, MapPin,
  Phone, Save, Loader2, Clock, Wind
} from "lucide-react";
import {
  getNotifSettings,
  saveNotifSettings,
  requestBrowserNotificationPermission,
  restartSmartNotifications,
  NotifSettings,
} from "@/lib/smartNotifications";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { updateProfile, signOut } from "firebase/auth";
import { useTheme } from "@/components/ThemeProvider";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenProfile?: () => void;
  onOpenFeedback?: () => void;
  initialTab?: "profile" | "notifications" | "salawat" | "appearance";
}

type SettingsTab = "profile" | "notifications" | "salawat" | "appearance";

export function SettingsModal({
  isOpen,
  onClose,
  onOpenProfile,
  onOpenFeedback,
  initialTab = "profile",
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const { theme, setTheme, toggleTheme, bakhoorEnabled, toggleBakhoor } = useTheme();

  // Notifications state
  const [settings, setSettings] = useState<NotifSettings>(getNotifSettings());
  const [notifPermission, setNotifPermission] = useState<string>("default");
  const [savedNotifs, setSavedNotifs] = useState(false);
  const [testingSound, setTestingSound] = useState(false);
  const [testingSalawat, setTestingSalawat] = useState(false);

  // Profile edit state
  const [profileData, setProfileData] = useState({
    displayName: "",
    username: "",
    phoneNumber: "",
    country: "مصر",
    gender: "male",
    photoURL: "",
  });
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialTab) setActiveTab(initialTab);
    setSettings(getNotifSettings());
    if (typeof Notification !== "undefined") {
      setNotifPermission(Notification.permission);
    }

    if (auth?.currentUser && db) {
      setLoadingProfile(true);
      const user = auth.currentUser;
      setProfileData((prev) => ({
        ...prev,
        displayName: user.displayName || "",
        photoURL: user.photoURL || "",
      }));

      getDoc(doc(db, "users", user.uid))
        .then((snap) => {
          if (snap.exists()) {
            const data = snap.data();
            setProfileData({
              displayName: data.displayName || data.name || user.displayName || "",
              username: data.username || "",
              phoneNumber: data.phoneNumber || data.phone || "",
              country: data.country || "مصر",
              gender: data.gender || "male",
              photoURL: data.photoURL || user.photoURL || "",
            });
          }
        })
        .catch((err) => console.error("Error loading profile for settings:", err))
        .finally(() => setLoadingProfile(false));
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const handleSaveNotifs = async () => {
    saveNotifSettings(settings);
    setSavedNotifs(true);
    await restartSmartNotifications();
    setTimeout(() => setSavedNotifs(false), 2500);
  };

  const handleRequestPermission = async () => {
    const granted = await requestBrowserNotificationPermission();
    setNotifPermission(granted ? "granted" : "denied");
    if (granted) {
      setSettings((s) => ({ ...s, allowNotifications: true }));
    }
  };

  const testNotificationSound = () => {
    setTestingSound(true);
    const audio = new Audio("/audio/notification.mp3");
    audio.volume = 0.7;
    audio.play().catch(() => {});
    setTimeout(() => setTestingSound(false), 2000);
  };

  const testSalawatSound = () => {
    setTestingSalawat(true);
    const audio = new Audio("/audio/salawat.mp3");
    audio.volume = 0.8;
    audio.play().catch(() => {});
    setTimeout(() => setTestingSalawat(false), 4000);
  };

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!auth?.currentUser || !db) return;

    try {
      setSavingProfile(true);
      const user = auth.currentUser;

      if (profileData.displayName.trim() && profileData.displayName !== user.displayName) {
        await updateProfile(user, {
          displayName: profileData.displayName.trim(),
        });
      }

      const userRef = doc(db, "users", user.uid);
      await updateDoc(userRef, {
        displayName: profileData.displayName.trim(),
        name: profileData.displayName.trim(),
        username: profileData.username.trim(),
        phoneNumber: profileData.phoneNumber.trim(),
        country: profileData.country,
        gender: profileData.gender,
        updatedAt: new Date().toISOString(),
      });

      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 3000);
    } catch (err: any) {
      console.error("Error saving profile in settings:", err);
      alert("حدث خطأ أثناء حفظ التعديلات: " + (err.message || ""));
    } finally {
      setSavingProfile(false);
    }
  };

  const Toggle = ({
    enabled,
    onToggle,
    disabled = false,
  }: {
    enabled: boolean;
    onToggle: () => void;
    disabled?: boolean;
  }) => (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      className={`relative w-12 h-6 rounded-full transition-all duration-300 shrink-0 border ${
        disabled ? "opacity-35 cursor-not-allowed" : "cursor-pointer"
      } ${
        enabled
          ? "bg-primary border-primary shadow-sm"
          : "bg-secondary border-border"
      }`}
    >
      <span
        className={`absolute top-0.5 w-4 h-4 rounded-full shadow transition-all duration-300 ${
          enabled
            ? "left-6.5 bg-primary-foreground"
            : "left-1 bg-muted-foreground/60"
        }`}
      />
    </button>
  );

  const tabsConfig = [
    { id: "profile" as SettingsTab, label: "الملف الشخصي", icon: User },
    { id: "notifications" as SettingsTab, label: "الإشعارات", icon: Bell },
    { id: "salawat" as SettingsTab, label: "صلِّ على النبي", icon: Heart },
    { id: "appearance" as SettingsTab, label: "المظهر والتطبيق", icon: Settings },
  ];

  return (
    <div className="fixed inset-0 z-[2500] flex items-end sm:items-center justify-center font-arabic p-0 sm:p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/55 dark:bg-black/75 backdrop-blur-md"
        onClick={onClose}
      />

      {/* Sanctuary Settings Center Modal */}
      <div className="relative w-full max-w-lg sanctuary-modal rounded-b-none sm:rounded-[1.75rem] overflow-hidden animate-in slide-in-from-bottom sm:zoom-in-95 duration-400 max-h-[92vh] flex flex-col">
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-24 right-0 w-72 h-52 sanctuary-canopy-glow rounded-full opacity-70" />
          <div className="absolute inset-0 islamic-pattern opacity-[0.025]" />
        </div>

        {/* Modal Header */}
        <div className="relative z-10 px-6 py-4 flex items-center justify-between sanctuary-header-bar">
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-all"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <h2 className="text-lg font-black text-foreground">مركز الإعدادات</h2>
              <p className="text-[10px] text-accent font-bold uppercase tracking-[0.2em]">تخصيص تجربتك في يقين</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-accent/30 flex items-center justify-center text-primary">
              <Settings className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="relative z-10 px-6 pt-4 pb-2">
          <div className="flex gap-1 p-1.5 bg-secondary/70 border border-border rounded-2xl overflow-x-auto no-scrollbar">
            {tabsConfig.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-black transition-all duration-300 whitespace-nowrap ${
                  activeTab === tab.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <tab.icon className="w-3.5 h-3.5 shrink-0" />
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Modal Body Content */}
        <div className="relative z-10 flex-1 overflow-y-auto p-6 space-y-4 no-scrollbar">
          {/* ── TAB 1: PROFILE & ACCOUNT ── */}
          {activeTab === "profile" && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="p-4 sanctuary-panel flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile?.();
                  }}
                  className="px-3 py-1.5 bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground border border-primary/25 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shrink-0"
                >
                  <span>الملف الكامل والأوسمة</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <div className="flex items-center gap-3 text-right min-w-0">
                  <div className="min-w-0">
                    <h3 className="font-black text-foreground text-sm truncate">
                      {profileData.displayName || "مستخدم يقين"}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">تعديل بيانات حسابك</p>
                  </div>
                  <div className="w-12 h-12 rounded-xl bg-secondary flex items-center justify-center overflow-hidden border-2 border-accent/40 shrink-0">
                    {profileData.photoURL ? (
                      <img
                        src={profileData.photoURL}
                        alt="Profile"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-5 h-5 text-muted-foreground" />
                    )}
                  </div>
                </div>
              </div>

              {loadingProfile ? (
                <div className="py-10 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 text-primary animate-spin" />
                </div>
              ) : (
                <form onSubmit={handleSaveProfile} className="space-y-3.5">
                  <div className="space-y-1.5 text-right">
                    <label className="text-xs font-bold text-muted-foreground flex items-center justify-end gap-1.5">
                      <span>الاسم المعروض</span>
                      <User className="w-3.5 h-3.5 text-primary" />
                    </label>
                    <input
                      type="text"
                      value={profileData.displayName}
                      onChange={(e) =>
                        setProfileData({ ...profileData, displayName: e.target.value })
                      }
                      placeholder="اكتب اسمك الكامل"
                      className="w-full p-3 sanctuary-input text-sm font-bold text-right"
                      required
                    />
                  </div>

                  <div className="space-y-1.5 text-right">
                    <label className="text-xs font-bold text-muted-foreground flex items-center justify-end gap-1.5">
                      <span>اسم المستخدم (المعرف)</span>
                      <span className="text-primary font-mono text-xs">@</span>
                    </label>
                    <input
                      type="text"
                      value={profileData.username}
                      onChange={(e) =>
                        setProfileData({ ...profileData, username: e.target.value })
                      }
                      placeholder="username"
                      className="w-full p-3 sanctuary-input text-sm font-bold text-right font-mono"
                      dir="ltr"
                    />
                  </div>

                  <div className="space-y-1.5 text-right">
                    <label className="text-xs font-bold text-muted-foreground flex items-center justify-end gap-1.5">
                      <span>رقم الهاتف (اختياري)</span>
                      <Phone className="w-3.5 h-3.5 text-primary" />
                    </label>
                    <input
                      type="tel"
                      value={profileData.phoneNumber}
                      onChange={(e) =>
                        setProfileData({ ...profileData, phoneNumber: e.target.value })
                      }
                      placeholder="010XXXXXXXX"
                      className="w-full p-3 sanctuary-input text-sm font-bold text-right font-mono"
                      dir="ltr"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5 text-right">
                      <label className="text-xs font-bold text-muted-foreground flex items-center justify-end gap-1.5">
                        <span>الدولة</span>
                        <MapPin className="w-3.5 h-3.5 text-primary" />
                      </label>
                      <select
                        value={profileData.country}
                        onChange={(e) =>
                          setProfileData({ ...profileData, country: e.target.value })
                        }
                        className="w-full p-3 sanctuary-input text-sm font-bold text-right"
                      >
                        <option value="مصر">مصر 🇪🇬</option>
                        <option value="السعودية">السعودية 🇸🇦</option>
                        <option value="الإمارات">الإمارات 🇦🇪</option>
                        <option value="الكويت">الكويت 🇰🇼</option>
                        <option value="قطر">قطر 🇶🇦</option>
                        <option value="الجزائر">الجزائر 🇩🇿</option>
                        <option value="المغرب">المغرب 🇲🇦</option>
                        <option value="العراق">العراق 🇮🇶</option>
                        <option value="الأردن">الأردن 🇯🇴</option>
                        <option value="فلسطين">فلسطين 🇵🇸</option>
                        <option value="أخرى">أخرى 🌍</option>
                      </select>
                    </div>

                    <div className="space-y-1.5 text-right">
                      <label className="text-xs font-bold text-muted-foreground">الجنس</label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setProfileData({ ...profileData, gender: "male" })}
                          className={`flex-1 py-3 rounded-xl text-xs font-black border transition-all ${
                            profileData.gender === "male"
                              ? "bg-primary text-primary-foreground border-primary shadow-sm"
                              : "bg-secondary/50 border-border text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          ذكر
                        </button>
                        <button
                          type="button"
                          onClick={() => setProfileData({ ...profileData, gender: "female" })}
                          className={`flex-1 py-3 rounded-xl text-xs font-black border transition-all ${
                            profileData.gender === "female"
                              ? "bg-primary text-primary-foreground border-primary shadow-sm"
                              : "bg-secondary/50 border-border text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          أنثى
                        </button>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="w-full mt-2 py-3.5 rounded-xl font-black text-sm sanctuary-btn-primary transition-all duration-300 flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {savingProfile ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جارٍ حفظ التعديلات...</span>
                      </>
                    ) : profileSuccess ? (
                      <>
                        <CheckCircle className="w-4 h-4" />
                        <span>تم حفظ الملف الشخصي بنجاح!</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        <span>حفظ تعديلات الملف الشخصي</span>
                      </>
                    )}
                  </button>
                </form>
              )}

              {auth?.currentUser && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm("هل أنت متأكد من رغبتك في تسجيل الخروج؟")) {
                        signOut(auth);
                        onClose();
                      }
                    }}
                    className="w-full p-3 rounded-xl bg-secondary/70 border border-border text-muted-foreground hover:text-foreground hover:bg-secondary transition-all font-black text-xs flex items-center justify-center gap-2"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>تسجيل الخروج من الحساب</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ── TAB 2: NOTIFICATIONS ── */}
          {activeTab === "notifications" && (
            <div className="space-y-3.5 animate-in fade-in duration-200">
              {notifPermission !== "granted" && (
                <div className="p-4 bg-accent/10 border border-accent/35 rounded-2xl flex items-start gap-3 text-right">
                  {notifPermission !== "denied" && (
                    <button
                      onClick={handleRequestPermission}
                      className="shrink-0 px-3.5 py-1.5 sanctuary-btn-primary rounded-xl text-[11px] font-black"
                    >
                      سماح
                    </button>
                  )}
                  <div className="flex-1">
                    <p className="text-sm font-black text-foreground">الإشعارات غير مفعّلة</p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {notifPermission === "denied"
                        ? "تم رفض الإشعارات. يرجى السماح من إعدادات المتصفح."
                        : "اضغط للسماح بالإشعارات وتلقي رسائل التشجيع اليومية."}
                    </p>
                  </div>
                </div>
              )}

              <div className="p-4 sanctuary-panel flex items-start gap-3 text-right">
                <p className="text-[11px] text-muted-foreground leading-relaxed flex-1">
                  نظام الإشعارات <strong className="text-foreground font-black">ذكي ومخصص لك</strong> — يتابع وردك ونقاطك اليومية لتشجيعك على الاستمرار في طاعة الله.
                </p>
                <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Info className="w-4 h-4" />
                </div>
              </div>

              <div className="p-4 sanctuary-panel">
                <div className="flex items-center justify-between gap-4">
                  <Toggle
                    enabled={settings.allowNotifications}
                    onToggle={() =>
                      setSettings((s) => ({ ...s, allowNotifications: !s.allowNotifications }))
                    }
                    disabled={notifPermission === "denied"}
                  />
                  <div className="flex items-center gap-3 text-right">
                    <div>
                      <p className="font-black text-foreground text-sm">السماح بالإشعارات</p>
                      <p className="text-xs text-muted-foreground mt-0.5">تفعيل أو إيقاف جميع التنبيهات</p>
                    </div>
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        settings.allowNotifications
                          ? "bg-primary/10 text-primary border border-primary/25"
                          : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {settings.allowNotifications ? (
                        <Bell className="w-4 h-4" />
                      ) : (
                        <BellOff className="w-4 h-4" />
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div
                className={`space-y-3 transition-opacity duration-300 ${
                  settings.allowNotifications ? "opacity-100" : "opacity-35 pointer-events-none"
                }`}
              >
                <div className="p-4 sanctuary-panel">
                  <div className="flex items-center justify-between gap-4">
                    <Toggle
                      enabled={settings.dailyReminder}
                      onToggle={() =>
                        setSettings((s) => ({ ...s, dailyReminder: !s.dailyReminder }))
                      }
                    />
                    <div className="flex items-center gap-3 text-right">
                      <div>
                        <p className="font-black text-foreground text-sm">تذكير الورد القرآني</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">تنبيه ذكي للورد اليومي</p>
                      </div>
                      <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                        <BookOpen className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 sanctuary-panel">
                  <div className="flex items-center justify-between gap-4">
                    <Toggle
                      enabled={settings.fridayKahf}
                      onToggle={() =>
                        setSettings((s) => ({ ...s, fridayKahf: !s.fridayKahf }))
                      }
                    />
                    <div className="flex items-center gap-3 text-right">
                      <div>
                        <p className="font-black text-foreground text-sm">تذكير سورة الكهف</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">كل يوم جمعة مع إشعار خاص</p>
                      </div>
                      <div className="w-8 h-8 rounded-xl bg-accent/15 text-accent flex items-center justify-center">
                        <Heart className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 sanctuary-panel">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSettings((s) => ({
                            ...s,
                            reminderHour: Math.min(23, s.reminderHour + 1),
                          }))
                        }
                        className="w-8 h-8 rounded-lg bg-secondary border border-border flex items-center justify-center text-foreground hover:border-primary/40 transition-all font-black"
                      >
                        +
                      </button>
                      <div className="w-14 text-center">
                        <p className="text-base font-black text-primary font-mono tabular-nums">
                          {String(settings.reminderHour).padStart(2, "0")}:00
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSettings((s) => ({
                            ...s,
                            reminderHour: Math.max(0, s.reminderHour - 1),
                          }))
                        }
                        className="w-8 h-8 rounded-lg bg-secondary border border-border flex items-center justify-center text-foreground hover:border-primary/40 transition-all font-black"
                      >
                        -
                      </button>
                    </div>
                    <div className="flex items-center gap-3 text-right">
                      <div>
                        <p className="font-black text-foreground text-sm">ساعة التذكير اليومي</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">الوقت المفضل لإرسال الإشعار</p>
                      </div>
                      <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                        <Clock className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 sanctuary-panel flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={testNotificationSound}
                    disabled={testingSound}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black border transition-all flex items-center gap-1.5 ${
                      testingSound
                        ? "bg-primary/15 border-primary/30 text-primary"
                        : "bg-secondary border-border text-foreground hover:border-primary/40"
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{testingSound ? "يُشغَّل..." : "اختبار الصوت"}</span>
                  </button>
                  <p className="text-xs font-bold text-foreground text-right">
                    تجربة صوت إشعار يقين
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveNotifs}
                className="w-full py-3.5 rounded-xl font-black text-sm sanctuary-btn-primary transition-all duration-300 flex items-center justify-center gap-2"
              >
                {savedNotifs ? (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    <span>تم حفظ وتفعيل إعدادات الإشعارات</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>حفظ وتفعيل إعدادات الإشعارات</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* ── TAB 3: SALAWAT ON PROPHET ── */}
          {activeTab === "salawat" && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="p-4 rounded-2xl bg-accent/10 border border-accent/35 text-right flex items-center justify-between gap-3">
                <div className="w-10 h-10 rounded-xl bg-accent/20 text-accent flex items-center justify-center shrink-0">
                  <Heart className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-black text-foreground text-sm">اللهم صلِّ وسلِّم على نبينا محمد ﷺ</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">تذكير صوتي دوري بالصلاة على الحبيب</p>
                </div>
              </div>

              <div className="p-4 sanctuary-panel">
                <div className="flex items-center justify-between gap-4">
                  <Toggle
                    enabled={settings.salawatEnabled}
                    onToggle={() =>
                      setSettings((s) => ({ ...s, salawatEnabled: !s.salawatEnabled }))
                    }
                  />
                  <div className="flex items-center gap-3 text-right">
                    <div>
                      <p className="font-black text-foreground text-sm">تفعيل التذكير الصوتي</p>
                      <p className="text-xs text-muted-foreground mt-0.5">صوت عذب يذكرك بالصلاة على النبي</p>
                    </div>
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        settings.salawatEnabled
                          ? "bg-primary/10 text-primary border border-primary/25"
                          : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      <Heart className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              </div>

              <div
                className={`space-y-3 transition-opacity duration-300 ${
                  settings.salawatEnabled ? "opacity-100" : "opacity-35 pointer-events-none"
                }`}
              >
                <p className="text-xs font-black text-muted-foreground text-right px-1">
                  تكرار التذكير
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { label: "كل ١٥ دقيقة", value: 15 },
                    { label: "كل ٣٠ دقيقة", value: 30 },
                    { label: "كل ساعة", value: 60 },
                    { label: "كل ساعتين", value: 120 },
                    { label: "كل ٣ ساعات", value: 180 },
                    { label: "كل ٦ ساعات", value: 360 },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          salawatIntervalMinutes: opt.value,
                        }))
                      }
                      className={`p-3 rounded-xl text-xs font-black transition-all border text-right ${
                        settings.salawatIntervalMinutes === opt.value
                          ? "bg-primary text-primary-foreground border-primary shadow-sm"
                          : "bg-card border-border text-muted-foreground hover:border-accent/45 hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="p-4 sanctuary-panel flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={testSalawatSound}
                    disabled={testingSalawat}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black border transition-all flex items-center gap-1.5 ${
                      testingSalawat
                        ? "bg-primary/15 border-primary/30 text-primary"
                        : "bg-secondary border-border text-foreground hover:border-primary/40"
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{testingSalawat ? "يُشغَّل..." : "تجربة الصوت"}</span>
                  </button>
                  <p className="text-xs font-bold text-foreground text-right">
                    استمع إلى صوت التذكير الآن
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveNotifs}
                className="w-full py-3.5 rounded-xl font-black text-sm sanctuary-btn-primary transition-all duration-300 flex items-center justify-center gap-2"
              >
                {savedNotifs ? (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    <span>تم حفظ إعدادات التذكير</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>حفظ وتفعيل التذكير</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* ── TAB 4: APPEARANCE & SANCTUARY AMBIENCE ── */}
          {activeTab === "appearance" && (
            <div className="space-y-3.5 animate-in fade-in duration-200">
              {/* Theme Mode Selector */}
              <div className="p-4 sanctuary-panel space-y-3.5">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="sanctuary-pill px-3 py-1 text-[11px] font-bold text-primary hover:border-primary/40 transition-colors"
                  >
                    تبديل سريع
                  </button>
                  <div className="text-right">
                    <h4 className="font-black text-foreground text-sm">مظهر المحراب</h4>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      الوضع الحالي: {theme === "dark" ? "ليل الخشوع (داكن)" : "صباح السكينة (فاتح)"}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTheme("light")}
                    className={`p-3.5 rounded-xl border transition-all flex items-center justify-end gap-3 text-right ${
                      theme === "light"
                        ? "bg-primary/10 border-primary text-primary shadow-sm"
                        : "bg-secondary/40 border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <div>
                      <span className="block text-xs font-black">صباح السكينة</span>
                      <span className="block text-[10px] opacity-75">الوضع النهاري</span>
                    </div>
                    <Sun className="w-5 h-5 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setTheme("dark")}
                    className={`p-3.5 rounded-xl border transition-all flex items-center justify-end gap-3 text-right ${
                      theme === "dark"
                        ? "bg-primary/10 border-primary text-primary shadow-sm"
                        : "bg-secondary/40 border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <div>
                      <span className="block text-xs font-black">ليل الخشوع</span>
                      <span className="block text-[10px] opacity-75">الوضع الليلي</span>
                    </div>
                    <Moon className="w-5 h-5 shrink-0" />
                  </button>
                </div>
              </div>

              {/* Bakhoor Ambient Atmosphere Toggle */}
              <div className="p-4 sanctuary-panel flex items-center justify-between gap-4">
                <Toggle
                  enabled={bakhoorEnabled}
                  onToggle={toggleBakhoor}
                />
                <div className="flex items-center gap-3 text-right">
                  <div>
                    <h4 className="font-black text-foreground text-sm">أجواء البخور والعود</h4>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      وهج العود وتأثيرات الخلفية الهادئة أثناء التلاوة
                    </p>
                  </div>
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                      bakhoorEnabled
                        ? "bg-accent/15 text-accent border-accent/35"
                        : "bg-secondary text-muted-foreground border-border"
                    }`}
                  >
                    <Wind className="w-4 h-4" />
                  </div>
                </div>
              </div>

              <div className="sanctuary-gold-hairline my-1" />

              {/* User Onboarding Guide */}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  window.dispatchEvent(new CustomEvent("show_onboarding"));
                }}
                className="w-full p-4 sanctuary-panel hover:border-accent/45 flex items-center justify-between text-right transition-all group"
              >
                <ChevronLeft className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:-translate-x-1 transition-all" />
                <div className="flex items-center gap-3">
                  <div>
                    <h4 className="font-black text-foreground text-sm">دليل استخدام منصة يقين</h4>
                    <p className="text-[11px] text-muted-foreground mt-0.5">جولة تعريفية بجميع ميزات التطبيق</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Info className="w-4 h-4" />
                  </div>
                </div>
              </button>

              {/* Feedback & Complaints */}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onOpenFeedback) onOpenFeedback();
                  else window.dispatchEvent(new CustomEvent("open_feedback_modal"));
                }}
                className="w-full p-4 sanctuary-panel hover:border-accent/45 flex items-center justify-between text-right transition-all group"
              >
                <ChevronLeft className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:-translate-x-1 transition-all" />
                <div className="flex items-center gap-3">
                  <div>
                    <h4 className="font-black text-foreground text-sm">إرسال اقتراح أو ملاحظة</h4>
                    <p className="text-[11px] text-muted-foreground mt-0.5">نرحب بمقترحاتك لتطوير المنصة</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                </div>
              </button>

              {/* Contact Creator on Instagram */}
              <a
                href="https://www.instagram.com/youssef_osama04"
                target="_blank"
                rel="noopener noreferrer"
                className="p-4 sanctuary-panel hover:border-accent/45 flex items-center justify-between text-right transition-all group block"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
                  <span>تواصل معي</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </div>
                <div className="flex items-center gap-3">
                  <div>
                    <h4 className="font-black text-foreground text-sm">مطور المنصة: يوسف أسامة</h4>
                    <p className="text-[11px] text-muted-foreground font-mono mt-0.5">@youssef_osama04</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
                    <Heart className="w-4 h-4" />
                  </div>
                </div>
              </a>

              {/* App Version Info */}
              <div className="p-4 bg-secondary/40 border border-border rounded-2xl text-center space-y-1">
                <p className="text-xs font-black text-foreground">يقين القرآن الكريم · الإصدار 21.0</p>
                <p className="text-[11px] text-muted-foreground">صُنع خالصاً لوجه الله تعالى</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
