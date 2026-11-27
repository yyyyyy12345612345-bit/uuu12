"use client";

import React, { useState, useEffect } from "react";
import {
  X, Check, CreditCard, Send, Loader2, Crown, Zap, Gift, Smartphone,
  Copy, ArrowLeft, Trophy, User, Hash, FileText, Link2, DollarSign, Wallet
} from "lucide-react";
import { db, auth, initFirebase } from "@/lib/firebase";
import { doc, getDoc, addDoc, collection, serverTimestamp, query, where, getDocs, limit, setDoc } from "firebase/firestore";
import { useUserPlan } from "@/hooks/useUserPlan";
import { motion, AnimatePresence } from "framer-motion";

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPlan?: string;
}

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05
    }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 12, scale: 0.98 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: "spring",
      stiffness: 300,
      damping: 24
    }
  }
};

export function SubscriptionModal({ isOpen, onClose, initialPlan }: SubscriptionModalProps) {
  const [activeTab, setActiveTab] = useState<"plans" | "pay">("plans");
  const [selectedPlan, setSelectedPlan] = useState(initialPlan || "starter");
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pricing, setPricing] = useState({
    priceStarter: 100,
    priceSupporter: 200,
    pricePremium: 250,
    vodafoneCash: "",
    instapay: "",
    fawry: ""
  });

  const { userPlan: currentPlanData } = useUserPlan();
  const [isPending, setIsPending] = useState(false);

  const [payMethod, setPayMethod] = useState<"vodafone" | "instapay" | "fawry">("vodafone");
  const [formData, setFormData] = useState({
    fullName: "",
    senderIdentifier: "",
    transactionRef: "",
    platformLink: "",
    proofLink: "",
    amount: "",
    note: ""
  });

  useEffect(() => {
    if (isOpen) {
      fetchPricing();
      if (initialPlan) setSelectedPlan(initialPlan);
      const user = auth?.currentUser;
      if (user?.displayName) {
        setFormData(prev => ({ ...prev, fullName: prev.fullName || user.displayName || "" }));
      }
    }
  }, [isOpen, initialPlan]);

  useEffect(() => {
    if (selectedPlan && selectedPlan !== "custom") {
      let price = pricing.pricePremium;
      if (selectedPlan === "starter") price = pricing.priceStarter;
      else if (selectedPlan === "supporter") price = pricing.priceSupporter;
      setFormData(prev => ({ ...prev, amount: price.toString() }));
    } else if (selectedPlan === "custom") {
      setFormData(prev => ({ ...prev, amount: "" }));
    }
  }, [selectedPlan, pricing]);

  const fetchPricing = async () => {
    try {
      const s = await getDoc(doc(db, "settings", "pricing"));
      if (s.exists()) {
        const d = s.data();
        setPricing({
          priceStarter: d.priceStarter || 100,
          priceSupporter: d.priceSupporter || 200,
          pricePremium: d.pricePremium || 250,
          vodafoneCash: d.vodafoneCash || "",
          instapay: d.instapay || "",
          fawry: d.fawry || d.fawryPay || ""
        });
      }

      const user = auth?.currentUser;
      if (user) {
        const q = query(
          collection(db, "subscription_requests"),
          where("userId", "==", user.uid),
          where("status", "==", "pending"),
          limit(1)
        );
        const snap = await getDocs(q);
        setIsPending(!snap.empty);
      }
    } catch (e) { console.error(e); }
  };

  const generateOrderNumber = async (): Promise<string> => {
    try {
      const counterRef = doc(db, "settings", "orderCounter");
      const counterSnap = await getDoc(counterRef);
      const nextNum = (counterSnap.exists() ? (counterSnap.data().count || 0) : 0) + 1;
      await setDoc(counterRef, { count: nextNum }, { merge: true });
      return `YQ-${String(nextNum).padStart(4, "0")}`;
    } catch {
      return `YQ-${Date.now().toString().slice(-5)}`;
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth?.currentUser;
    if (!user || !db) return;

    if (!formData.fullName.trim()) {
      alert("يرجى إدخال اسمك الكامل");
      return;
    }
    if (!formData.senderIdentifier.trim()) {
      alert(
        payMethod === "vodafone"
          ? "يرجى إدخال رقم الموبايل المحول منه"
          : payMethod === "instapay"
            ? "يرجى إدخال اسمك على Instapay"
            : "يرجى إدخال رقم الموبايل أو رقم مرجع فوري"
      );
      return;
    }
    if (!formData.amount) {
      alert("يرجى إدخال المبلغ المحول");
      return;
    }
    setLoading(true);
    try {
      await initFirebase();
      let userProfileEmail = user.email || "";
      let userProfilePhone = "";
      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        if (userSnap.exists()) {
          const uData = userSnap.data();
          userProfileEmail = uData.email || user.email || "";
          userProfilePhone = uData.phoneNumber || uData.phone || "";
        }
      } catch (e) {
        console.error("Error fetching user profile:", e);
      }

      const orderNumber = await generateOrderNumber();

      await addDoc(collection(db, "subscription_requests"), {
        orderNumber,
        userId: user.uid,
        userName: user.displayName || "مستخدم",
        userEmail: userProfileEmail,
        userPhone: userProfilePhone,
        fullName: formData.fullName.trim(),
        plan: selectedPlan,
        senderIdentifier: formData.senderIdentifier.trim(),
        transactionRef: formData.transactionRef.trim(),
        platformLink: formData.platformLink.trim(),
        proofLink: formData.proofLink.trim(),
        note: formData.note.trim(),
        amount: Number(formData.amount) || currentSelected?.price || 0,
        paymentMethod: payMethod === "vodafone" ? "Vodafone Cash" : payMethod === "instapay" ? "Instapay" : "Fawry",
        status: "pending",
        createdAt: serverTimestamp()
      });

      alert(`تم إرسال طلبك بنجاح!\nرقم طلبك: ${orderNumber}\nسيتم التفعيل قريباً إن شاء الله.`);
      onClose();
    } catch (e) {
      console.error(e);
      alert("حدث خطأ أثناء إرسال الطلب.");
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (!isOpen) return null;

  const PAYMENT_METHODS = [
    {
      id: "vodafone" as const,
      name: "فودافون كاش",
      icon: Smartphone,
      badgeClass: "bg-red-600 text-white",
      number: pricing.vodafoneCash || "01000000000",
      senderLabel: "رقم الموبايل المحول منه",
      senderPlaceholder: "010XXXXXXXX"
    },
    {
      id: "instapay" as const,
      name: "Instapay",
      icon: CreditCard,
      badgeClass: "bg-primary text-primary-foreground",
      number: pricing.instapay || "id@instapay",
      senderLabel: "اسمك على Instapay",
      senderPlaceholder: "username@instapay"
    },
    {
      id: "fawry" as const,
      name: "فوري (Fawry)",
      icon: Wallet,
      badgeClass: "bg-accent text-accent-foreground",
      number: pricing.fawry || pricing.vodafoneCash || "01000000000",
      senderLabel: "رقم الموبايل أو مرجع فوري",
      senderPlaceholder: "010XXXXXXXX / رقم الإيصال"
    },
  ];

  const PLANS = [
    {
      id: "starter",
      name: "تبرع عادي",
      price: pricing.priceStarter,
      icon: Zap,
      accentType: "emerald" as const
    },
    {
      id: "supporter",
      name: "تبرع ذهبي",
      price: pricing.priceSupporter,
      icon: Gift,
      accentType: "emerald" as const
    },
    {
      id: "premium",
      name: "تبرع بريميوم",
      price: pricing.pricePremium,
      icon: Crown,
      accentType: "gold" as const
    },
    {
      id: "custom",
      name: "تبرع حر (مبلغ مخصص)",
      price: 0,
      icon: DollarSign,
      accentType: "neutral" as const
    },
  ];

  const currentSelected = PLANS.find(p => p.id === selectedPlan);
  const currentPayMethod = PAYMENT_METHODS.find(m => m.id === payMethod);

  const daysRemaining = currentPlanData?.subscriptionExpiry
    ? Math.max(0, Math.ceil(
        (new Date(currentPlanData.subscriptionExpiry?.toDate
          ? currentPlanData.subscriptionExpiry.toDate()
          : currentPlanData.subscriptionExpiry
        ).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      ))
    : null;

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-0 md:p-6 font-['Tajawal'] overflow-y-auto no-scrollbar">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-md"
        onClick={onClose}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", damping: 26, stiffness: 340 }}
        className="relative w-full max-w-6xl sanctuary-modal rounded-b-none md:rounded-[2rem] flex flex-col lg:flex-row h-full lg:h-auto lg:max-h-[90vh] overflow-y-auto lg:overflow-hidden"
      >
        <div className="absolute inset-0 islamic-pattern opacity-[0.03] pointer-events-none" />
        <div className="absolute -top-24 right-0 w-[440px] h-[300px] sanctuary-canopy-glow rounded-full pointer-events-none opacity-80" />

        {/* Close Button Mobile */}
        <button
          onClick={onClose}
          className="absolute top-6 left-6 md:hidden w-10 h-10 rounded-xl bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-foreground z-50"
        >
          <X className="w-5 h-5" />
        </button>

        {/* ============ LEFT SECTION: Membership Tiers ============ */}
        <div className="w-full lg:w-[46%] p-6 lg:p-9 border-b lg:border-b-0 lg:border-r border-border overflow-visible lg:overflow-y-auto lg:no-scrollbar bg-secondary/25 relative z-10 shrink-0">
          <div className="mb-7 text-right">
            <h2 className="text-2xl lg:text-3xl font-black text-foreground">ادعم يقين القرآن</h2>
            <p className="text-[11px] text-accent font-black uppercase tracking-[0.18em] mt-1.5">
              ساهم في استمرار المشروع واحصل على ميزات إضافية
            </p>
            <div className="sanctuary-gold-hairline w-28 mr-0 ml-auto mt-3.5" />

            {currentPlanData?.plan && currentPlanData.plan !== "free" && daysRemaining !== null && (
              <div
                className={`mt-4 p-3 rounded-2xl border flex items-center justify-end gap-2.5 ${
                  daysRemaining > 7
                    ? "bg-primary/10 border-primary/30 text-primary"
                    : daysRemaining > 0
                      ? "bg-accent/15 border-accent/35 text-accent"
                      : "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400"
                }`}
              >
                <p className="text-xs font-black">
                  مستوى دعمك الحالي: <span className="capitalize">{currentPlanData.plan}</span>
                  {daysRemaining > 0 ? ` · باقي ${daysRemaining} يوم` : " · انتهى الدعم"}
                </p>
                <div
                  className={`w-2 h-2 rounded-full ${
                    daysRemaining > 7 ? "bg-primary" : daysRemaining > 0 ? "bg-accent" : "bg-red-500"
                  }`}
                />
              </div>
            )}
          </div>

          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="grid grid-cols-1 gap-3"
          >
            {PLANS.map((p) => {
              const isCurrent = currentPlanData?.plan === p.id;
              const isSelected = selectedPlan === p.id;
              const isGold = p.accentType === "gold";
              const isEmerald = p.accentType === "emerald";

              return (
                <motion.button
                  key={p.id}
                  variants={itemVariants}
                  type="button"
                  onClick={() => { setSelectedPlan(p.id); setActiveTab("plans"); }}
                  className={`w-full p-4 rounded-2xl text-right transition-all duration-300 flex items-center justify-between group relative overflow-hidden sanctuary-card ${
                    isSelected
                      ? isGold
                        ? "!border-accent !border-t-accent bg-accent/10 ring-1 ring-accent/35"
                        : "!border-primary !border-t-primary bg-primary/10 ring-1 ring-primary/25"
                      : isGold
                        ? "!border-t-accent/75"
                        : ""
                  }`}
                >
                  <div className="flex items-center gap-3.5 relative z-10">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-300 ${
                        isSelected
                          ? isGold
                            ? "bg-accent text-accent-foreground shadow-sm"
                            : "bg-primary text-primary-foreground shadow-sm"
                          : isGold
                            ? "bg-accent/15 text-accent"
                            : isEmerald
                              ? "bg-primary/10 text-primary"
                              : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      <p.icon className="w-5 h-5" />
                    </div>
                    <div className="text-right">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-base text-foreground">{p.name}</span>
                        {isCurrent && (
                          <span className="text-[9px] font-black px-2 py-0.5 bg-primary text-primary-foreground rounded-full">
                            المفعّلة
                          </span>
                        )}
                        {isGold && !isCurrent && (
                          <span className="text-[9px] font-black px-2 py-0.5 bg-accent/15 text-accent border border-accent/35 rounded-full">
                            الأميز
                          </span>
                        )}
                      </div>
                      <span className={`text-[11px] font-bold mt-0.5 block ${isGold ? "text-accent" : "text-muted-foreground"}`}>
                        {p.id === "custom" ? "تبرع بأي مبلغ تختاره" : `مساهمة بقيمة ${p.price} ج.م`}
                      </span>
                    </div>
                  </div>
                  {isSelected && (
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center relative z-10 ${
                        isGold ? "bg-accent text-accent-foreground" : "bg-primary text-primary-foreground"
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3px]" />
                    </div>
                  )}
                </motion.button>
              );
            })}
          </motion.div>

          {/* 10,000 Points Auto-Unlock Card */}
          <div className="mt-5 p-5 sanctuary-panel border-accent/35 bg-accent/5 flex flex-col sm:flex-row items-center gap-4 text-right">
            <div className="w-12 h-12 rounded-xl bg-accent/15 border border-accent/35 text-accent flex items-center justify-center shrink-0">
              <Trophy className="w-6 h-6" />
            </div>
            <div className="flex-1 w-full">
              <h5 className="font-black text-sm text-foreground">
                تحدي الهمة: احصل على الميزات مجاناً!
              </h5>
              <p className="text-[11px] text-muted-foreground leading-relaxed mt-1.5">
                اجمع 10,000 نقطة من الأنشطة اليومية (قراءة، أذكار، استماع)، وسيتم فتح جميع الميزات المميزة لك مجاناً بالكامل دون أي تبرع.
              </p>
              {currentPlanData?.totalPoints !== undefined && (
                <div className="mt-3 flex items-center gap-3">
                  <div className="flex-1 h-2 bg-secondary border border-border rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-primary to-accent rounded-full transition-all duration-1000"
                      style={{ width: `${Math.min(100, (currentPlanData.totalPoints / 10000) * 100)}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-black text-primary shrink-0 bg-primary/10 border border-primary/25 px-2.5 py-0.5 rounded-full font-mono tabular-nums">
                    {(currentPlanData.totalPoints || 0).toLocaleString()} / 10,000
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ============ RIGHT SECTION: Checkout ============ */}
        <div className="flex-1 p-6 lg:p-10 flex flex-col justify-center relative z-10 overflow-visible lg:overflow-y-auto lg:no-scrollbar">
          <AnimatePresence mode="wait">
            {activeTab === "plans" ? (
              /* ---- Payment Gateway View ---- */
              <motion.div
                key="plans-tab"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                className="space-y-6"
              >
                <div className="text-right">
                  <h3 className="text-2xl font-black text-foreground mb-2">طريقة التبرع</h3>
                  {selectedPlan === "custom" ? (
                    <div className="space-y-3 mb-2">
                      <p className="text-muted-foreground text-sm leading-relaxed">
                        يرجى إدخال المبلغ الذي ترغب في التبرع به (بالجنيه المصري):
                      </p>
                      <div className="flex justify-end">
                        <input
                          type="number"
                          required
                          value={formData.amount}
                          onChange={(e) => setFormData(prev => ({ ...prev, amount: e.target.value }))}
                          className="w-full max-w-[240px] sanctuary-input py-3 px-5 text-center font-black text-lg"
                          placeholder="المبلغ ج.م"
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-sm leading-relaxed">
                      يرجى تحويل مبلغ <span className="text-primary font-black text-base">{currentSelected?.price} ج.م</span> عبر أحد الوسائل التالية، ثم قم بإرسال إثبات التبرع.
                    </p>
                  )}
                </div>

                {/* Free Subscription Notice */}
                <div className="p-4 rounded-2xl bg-accent/10 border border-accent/35 text-right flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0 mt-0.5">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-black text-xs text-accent mb-1">تنبيه هام (الاشتراك المجاني متاح)</h4>
                    <p className="text-[11px] text-muted-foreground leading-relaxed font-bold">
                      التبرع ليس إجبارياً لاستخدام ميزات صنع الفيديو. يمكنك كتابة أي بيانات عشوائية (Fake Data) في الخطوة التالية وإرسال الطلب، وسيتم تفعيل الاشتراك لك مجاناً بالكامل!
                    </p>
                  </div>
                </div>

                {/* 3-Method Adaptive Payment Selector */}
                <motion.div
                  variants={containerVariants}
                  initial="hidden"
                  animate="show"
                  className="grid grid-cols-1 gap-3"
                >
                  {PAYMENT_METHODS.map((method) => (
                    <motion.div
                      key={method.id}
                      variants={itemVariants}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (selectedPlan === "custom" && (!formData.amount || Number(formData.amount) <= 0)) {
                          alert("يرجى إدخال مبلغ تبرع صحيح أولاً");
                          return;
                        }
                        setPayMethod(method.id);
                        setActiveTab("pay");
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          if (selectedPlan === "custom" && (!formData.amount || Number(formData.amount) <= 0)) {
                            alert("يرجى إدخال مبلغ تبرع صحيح أولاً");
                            return;
                          }
                          setPayMethod(method.id);
                          setActiveTab("pay");
                        }
                      }}
                      className="w-full p-4 rounded-2xl sanctuary-panel hover:border-accent/55 transition-all duration-300 group text-right cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                          <div className={`w-11 h-11 rounded-xl ${method.badgeClass} flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}>
                            <method.icon className="w-5 h-5" />
                          </div>
                          <div className="text-right">
                            <span className="text-[11px] text-muted-foreground font-black block">{method.name}</span>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-base font-black text-foreground tracking-wider font-mono">{method.number}</span>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); copyToClipboard(method.number, `method-${method.id}`); }}
                                className="p-1.5 rounded-lg bg-secondary hover:bg-primary/15 text-muted-foreground hover:text-primary transition-all flex items-center justify-center"
                                title="نسخ الرقم"
                              >
                                {copiedId === `method-${method.id}`
                                  ? <Check className="w-3.5 h-3.5 text-primary" />
                                  : <Copy className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>
                        </div>
                        <ArrowLeft className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-all group-hover:-translate-x-1" />
                      </div>
                    </motion.div>
                  ))}
                </motion.div>

                {isPending ? (
                  <div className="p-8 rounded-2xl bg-primary/10 border border-primary/30 flex flex-col items-center gap-4 text-center">
                    <Loader2 className="w-10 h-10 text-primary animate-spin" />
                    <div>
                      <p className="text-base font-black text-primary">الطلب قيد المراجعة</p>
                      <p className="text-xs text-muted-foreground mt-1">سيتم التفعيل تلقائياً فور التأكد</p>
                    </div>
                  </div>
                ) : (
                  <button
                    disabled={currentPlanData?.plan === selectedPlan && selectedPlan !== "custom"}
                    onClick={() => {
                      if (selectedPlan === "custom" && (!formData.amount || Number(formData.amount) <= 0)) {
                        alert("يرجى إدخال مبلغ تبرع صحيح أولاً");
                        return;
                      }
                      setActiveTab("pay");
                    }}
                    className="w-full py-4 rounded-2xl font-black text-base sanctuary-btn-primary transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {currentPlanData?.plan === selectedPlan && selectedPlan !== "custom"
                      ? "مستوى مفعّل حالياً"
                      : "تأكيد الدعم وإرسال إثبات التحويل"}
                  </button>
                )}
              </motion.div>
            ) : (
              /* ---- Payment Confirmation Form ---- */
              <motion.form
                key="pay-tab"
                onSubmit={handleSubmitRequest}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                className="space-y-4 lg:overflow-y-auto lg:no-scrollbar lg:max-h-[calc(90vh-6rem)] overflow-visible pb-4"
              >
                {/* Header */}
                <div className="flex items-center justify-between mb-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab("plans")}
                    className="text-xs font-black text-primary hover:underline flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>العودة</span>
                  </button>
                  <h3 className="text-xl lg:text-2xl font-black text-foreground">إثبات الدفع</h3>
                </div>

                {/* 3-Method Choice */}
                <div className="space-y-2 text-right">
                  <label className="text-[11px] font-black text-muted-foreground px-1 block">طريقة التحويل</label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {PAYMENT_METHODS.map((method) => (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => { setPayMethod(method.id); setFormData({ ...formData, senderIdentifier: "" }); }}
                        className={`py-3.5 px-2 rounded-2xl border-2 transition-all font-black text-xs flex flex-col items-center gap-1.5 ${
                          payMethod === method.id
                            ? "border-primary bg-primary/10 text-primary shadow-sm"
                            : "border-border bg-secondary/40 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <method.icon className="w-5 h-5" />
                        <span className="text-[10px]">{method.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dynamic Payment Info Card */}
                <div className="p-4 rounded-2xl sanctuary-panel border-accent/35 text-right space-y-2">
                  <span className="text-[10px] text-accent font-black uppercase tracking-[0.2em] block">بيانات التحويل</span>
                  <p className="text-xs font-bold text-muted-foreground">
                    حوّل مبلغ <span className="text-primary font-black text-sm">{selectedPlan === "custom" ? (formData.amount || 0) : currentSelected?.price} ج.م</span> إلى:
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => copyToClipboard(currentPayMethod?.number || "", "paynum")}
                      className="p-2 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary transition-all shrink-0"
                      title="نسخ"
                    >
                      {copiedId === "paynum"
                        ? <Check className="w-4 h-4 text-primary" />
                        : <Copy className="w-4 h-4" />}
                    </button>
                    <p className="text-lg font-black text-foreground tracking-wider font-mono">{currentPayMethod?.number}</p>
                  </div>
                </div>

                {/* Form Fields */}
                <div className="space-y-3.5">
                  <div className="space-y-1.5 text-right">
                    <label className="text-[11px] font-black text-muted-foreground px-1 flex items-center gap-1.5 justify-end">
                      <span>اسمك الكامل</span>
                      <User className="w-3.5 h-3.5 text-primary" />
                    </label>
                    <input
                      required
                      value={formData.fullName}
                      onChange={e => setFormData({ ...formData, fullName: e.target.value })}
                      className="w-full sanctuary-input py-3.5 px-4 text-right font-bold text-sm"
                      placeholder="الاسم الكامل كما هو في بطاقتك"
                    />
                  </div>

                  <div className="space-y-1.5 text-right">
                    <label className="text-[11px] font-black text-muted-foreground px-1 block">
                      {currentPayMethod?.senderLabel}
                    </label>
                    <input
                      required
                      value={formData.senderIdentifier}
                      onChange={e => setFormData({ ...formData, senderIdentifier: e.target.value })}
                      className="w-full sanctuary-input py-3.5 px-4 text-right font-bold text-sm"
                      placeholder={currentPayMethod?.senderPlaceholder}
                    />
                  </div>

                  <div className="space-y-1.5 text-right">
                    <label className="text-[11px] font-black text-muted-foreground px-1 flex items-center gap-1.5 justify-end">
                      <span className="text-muted-foreground/70 font-bold">(اختياري)</span>
                      <span>رقم العملية / Reference</span>
                      <Hash className="w-3.5 h-3.5 text-primary" />
                    </label>
                    <input
                      value={formData.transactionRef}
                      onChange={e => setFormData({ ...formData, transactionRef: e.target.value })}
                      className="w-full sanctuary-input py-3.5 px-4 text-right font-bold text-sm"
                      placeholder="مثال: 1234567890"
                    />
                  </div>

                  <div className="space-y-1.5 text-right">
                    <label className="text-[11px] font-black text-muted-foreground px-1 flex items-center gap-1.5 justify-end">
                      <span className="text-muted-foreground/70 font-bold">(اختياري)</span>
                      <span>رابط حسابك على السوشيال ميديا</span>
                      <Link2 className="w-3.5 h-3.5 text-primary" />
                    </label>
                    <input
                      value={formData.platformLink}
                      onChange={e => setFormData({ ...formData, platformLink: e.target.value })}
                      className="w-full sanctuary-input py-3.5 px-4 text-right font-bold text-sm"
                      placeholder="instagram.com/اسمك أو youtube.com/c/قناتك"
                    />
                  </div>

                  <div className="space-y-1.5 text-right">
                    <label className="text-[11px] font-black text-muted-foreground px-1 flex items-center gap-1.5 justify-end">
                      <span>المبلغ الفعلي المحول</span>
                      <DollarSign className="w-3.5 h-3.5 text-primary" />
                    </label>
                    <input
                      required
                      type="number"
                      value={formData.amount}
                      onChange={e => setFormData({ ...formData, amount: e.target.value })}
                      className="w-full sanctuary-input py-3.5 px-4 text-right font-black text-base"
                      placeholder={currentSelected?.price.toString()}
                    />
                  </div>

                  <div className="space-y-1.5 text-right">
                    <label className="text-[11px] font-black text-muted-foreground px-1 flex items-center gap-1.5 justify-end">
                      <span className="text-muted-foreground/70 font-bold">(اختياري)</span>
                      <span>ملاحظة للإدارة</span>
                      <FileText className="w-3.5 h-3.5 text-primary" />
                    </label>
                    <textarea
                      value={formData.note}
                      onChange={e => setFormData({ ...formData, note: e.target.value })}
                      rows={2}
                      className="w-full sanctuary-input py-3 px-4 text-right font-bold text-sm resize-none"
                      placeholder="مثال: دفعت مرتين، أو أي ملاحظة مهمة..."
                    />
                  </div>
                </div>

                {/* Submit */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-4 sanctuary-btn-primary rounded-2xl font-black text-sm transition-all flex items-center justify-center gap-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading
                    ? <Loader2 className="w-5 h-5 animate-spin" />
                    : (<><Send className="w-4 h-4" /> <span>إرسال طلب التفعيل</span></>)
                  }
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        {/* Desktop Close */}
        <button
          onClick={onClose}
          className="absolute top-6 left-6 p-2.5 bg-secondary hover:bg-secondary/80 border border-border rounded-xl transition-all text-muted-foreground hover:text-foreground hidden md:flex items-center justify-center z-50"
        >
          <X className="w-5 h-5" />
        </button>
      </motion.div>
    </div>
  );
}
