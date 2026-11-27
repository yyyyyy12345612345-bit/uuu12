"use client";

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence, useMotionValue } from "framer-motion";
import { X, Send, Megaphone, Loader2, User, Phone, MessageSquare } from "lucide-react";
import { useInstantPathname } from "@/lib/navigation";
import { auth, db, initFirebase } from "@/lib/firebase";
import { collection, addDoc, serverTimestamp, doc, getDoc } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";

export function FeedbackButton() {
  const pathname = useInstantPathname();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  // Form states
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");

  // Draggable button position
  const buttonX = useMotionValue(0);
  const buttonY = useMotionValue(0);
  const isDragging = useRef(false);

  // Auto-fill details if user is logged in
  useEffect(() => {
    let isMounted = true;
    let unsubscribeAuth: (() => void) | null = null;

    const setupAuth = async () => {
      await initFirebase();
      if (!isMounted || !auth) return;

      unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
        if (user) {
          // Pre-fill display name
          if (user.displayName) {
            setFullName(user.displayName);
          }
          // Fetch additional profile info (like phone number) from Firestore
          try {
            const userDoc = await getDoc(doc(db!, "users", user.uid));
            if (userDoc.exists() && isMounted) {
              const uData = userDoc.data();
              if (uData.displayName || uData.name) {
                setFullName(uData.displayName || uData.name || "");
              }
              if (uData.phoneNumber || uData.phone) {
                setPhone(uData.phoneNumber || uData.phone || "");
              }
            }
          } catch (e) {
            console.error("Error loading user profile for feedback form:", e);
          }
        } else {
          setFullName("");
          setPhone("");
        }
      });
    };
    setupAuth();

    return () => {
      isMounted = false;
      if (unsubscribeAuth) unsubscribeAuth();
    };
  }, []);

  // Determine if we should hide on Mushaf pages
  const isMushafPage = pathname === "/" || pathname.includes("mushaf") || pathname.includes("digital");
  if (isMushafPage) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !message.trim()) {
      alert("يرجى ملء جميع الحقول المطلوبة (الاسم والرسالة)");
      return;
    }

    setLoading(true);
    try {
      await initFirebase();
      if (!db) throw new Error("Firebase not initialized");

      const ticketSubject = message.length > 50 ? message.substring(0, 50) + "..." : message;

      await addDoc(collection(db, "support_tickets"), {
        userId: auth?.currentUser?.uid || "guest",
        userName: fullName.trim(),
        phone: phone.trim() || "غير محدد",
        subject: ticketSubject.trim(),
        message: message.trim(),
        status: "new",
        createdAt: serverTimestamp()
      });

      alert("✅ تم إرسال شكواك/اقتراحك بنجاح! شكراً لك.");
      
      // Reset non-profile fields
      setMessage("");
      setIsOpen(false);
    } catch (error) {
      console.error("Error submitting support ticket:", error);
      alert("❌ حدث خطأ أثناء إرسال الشكوى. يرجى المحاولة مرة أخرى.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Draggable complaints button (Megaphone) */}
      <motion.button
        drag
        dragMomentum={false}
        dragElastic={0}
        style={{ x: buttonX, y: buttonY }}
        onDragStart={() => { isDragging.current = true; }}
        onDragEnd={() => {
          setTimeout(() => { isDragging.current = false; }, 150);
        }}
        initial={{ scale: 0 }}
        animate={{ scale: isOpen ? 0 : 1, opacity: isOpen ? 0 : 1 }}
        whileHover={{ scale: isOpen ? 0 : 1.1 }}
        whileTap={{ scale: isOpen ? 0 : 0.9 }}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
        onClick={() => { if (!isDragging.current) setIsOpen(true); }}
        className={`fixed bottom-36 left-4 sm:left-6 z-[400] w-12 h-12 rounded-full flex items-center justify-center group cursor-grab active:cursor-grabbing ${isOpen ? "pointer-events-none" : ""}`}
        title="صندوق الشكاوى والاقتراحات"
      >
        <div className="relative w-full h-full bg-card/95 backdrop-blur-md border border-accent/45 rounded-full flex items-center justify-center overflow-hidden shadow-lg shadow-accent/15 hover:border-primary hover:scale-105 transition-all">
          <Megaphone className="w-5 h-5 text-accent group-hover:text-primary transition-colors" />
        </div>
      </motion.button>

      {/* Complaints Form Modal */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[1500] flex items-center justify-center p-4 bg-black/55 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
            {/* Backdrop click to close */}
            <div className="fixed inset-0" onClick={() => setIsOpen(false)} />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ duration: 0.2 }}
              className="sanctuary-modal relative w-full max-w-md rounded-[2rem] p-6 lg:p-8 text-right shadow-2xl font-arabic overflow-hidden"
            >
              <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />
              <div className="sanctuary-canopy-glow" />

              {/* Close Button */}
              <button 
                onClick={() => setIsOpen(false)}
                className="absolute top-5 left-5 text-muted-foreground hover:text-foreground transition-colors p-2 rounded-xl bg-secondary/70 border border-border hover:bg-secondary"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Header */}
              <div className="flex items-center gap-3.5 mb-6 relative z-10">
                <div className="w-11 h-11 rounded-2xl bg-accent/12 border border-accent/30 flex items-center justify-center text-accent shadow-sm">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-foreground leading-tight">صندوق الشكاوى والاقتراحات</h3>
                  <p className="text-[11px] text-muted-foreground font-bold mt-0.5">تواصل معنا مباشرة لتحسين تجربتك</p>
                </div>
              </div>

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-4 relative z-10">
                {/* Name Input */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-muted-foreground px-1 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-primary" />
                    <span>الاسم الكامل</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="أدخل اسمك الكريم..."
                    className="sanctuary-input w-full rounded-xl px-4 py-3 text-sm font-bold text-right"
                  />
                </div>

                {/* Phone Input */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-muted-foreground px-1 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-primary" />
                    <span>رقم الهاتف للتواصل (اختياري)</span>
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX..."
                    className="sanctuary-input w-full rounded-xl px-4 py-3 text-sm font-bold text-left"
                    dir="ltr"
                  />
                </div>

                {/* Message Input */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-muted-foreground px-1 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-primary" />
                    <span>تفاصيل الشكوى أو المقترح</span>
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="اكتب تفاصيل رسالتك أو شكواك هنا..."
                    className="sanctuary-input w-full rounded-xl px-4 py-3 text-sm font-bold text-right resize-none"
                  />
                </div>

                {/* Submit Button */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="sanctuary-btn-primary w-full py-3.5 rounded-2xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري الإرسال...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>إرسال الرسالة الآن</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
