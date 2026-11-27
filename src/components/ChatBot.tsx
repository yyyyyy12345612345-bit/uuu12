"use client";

import React, { useState, useRef, useEffect } from "react";
import { X, Send, Loader2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { auth, db } from "../lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { motion } from "framer-motion";

function SanctuaryAssistantEmblem({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle geometric Mihrab dome halo */}
      <path
        d="M20 5.5C14.5 9.2 10.5 13.8 10.5 19.6V25.5C10.5 27.9853 12.5147 30 15 30H22.2L27.2 33.8C27.85 34.3 28.8 33.84 28.8 33.02V29.85C29.25 28.95 29.5 27.9 29.5 26.75V19.6C29.5 13.8 25.5 9.2 20 5.5Z"
        fill="url(#yaqeenChatBg)"
        stroke="#E8C37D"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Open Quran / Knowledge pages inside the speech mihrab */}
      <path
        d="M14.5 19.2C16.2 18.4 18.4 18.6 20 19.8C21.6 18.6 23.8 18.4 25.5 19.2V25.2C23.8 24.4 21.6 24.6 20 25.8C18.4 24.6 16.2 24.4 14.5 25.2V19.2Z"
        stroke="#F8F4EC"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M20 19.8V25.8" stroke="#E8C37D" strokeWidth="1.4" strokeLinecap="round" />
      {/* Subtle crescent finial above the book */}
      <path
        d="M21.9 12.6C21.45 13.65 20.4 14.35 19.2 14.25C17.85 14.12 16.85 12.95 16.98 11.6C17.07 10.65 17.68 9.86 18.52 9.52C18.18 10.42 18.48 11.48 19.28 12.05C20.06 12.6 21.1 12.62 21.9 12.6Z"
        fill="#E8C37D"
      />
      <defs>
        <linearGradient id="yaqeenChatBg" x1="11" y1="6" x2="29" y2="33" gradientUnits="userSpaceOnUse">
          <stop stopColor="#21B07C" stopOpacity="0.28" />
          <stop offset="1" stopColor="#08362B" stopOpacity="0.65" />
        </linearGradient>
      </defs>
    </svg>
  );
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const QUICK_PROMPTS = [
  "تدبر آية من القرآن اليوم",
  "ابدأ مسابقة قرآنية (+15 نقطة)",
  "اشرح لي معنى كلمة الصمد",
  "قصة نبي باختصار وعبرة",
];

export function ChatBot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "initial",
      role: "assistant",
      content:
        "السلام عليكم ورحمة الله وبركاته! أنا رفيقك المعرفي «يقين».\n\nيسعدني الإجابة عن استفساراتك حول التطبيق، ومعاني الكلمات والمفردات القرآنية، وقصص الأنبياء والسيرة، وتدبر الآيات، كما يمكنك بدء مسابقة قرآنية لكسب +15 نقطة.\n\nتنبيه: بصفتي مساعداً ذكياً، أُعينك في الشرح والتدبر والمعلومات العامة، ولا أُصدر أحكاماً فقهية أو فتاوى شرعية ملزمة. كيف أستطيع خدمتك اليوم؟",
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [userData, setUserData] = useState<any>({
    name: "",
    points: 0,
    rank: "",
    country: "",
    gender: "",
    createdAt: "",
    registrationType: "",
    plan: "",
    videoRendersCount: 0,
    activeQuranPlan: null,
  });
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router = useRouter();

  // Load user data
  useEffect(() => {
    if (!auth) return;
    let unsubFirestore: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const pts = localStorage.getItem("cached_total_points") || "0";
        setUserData((prev: any) => ({
          ...prev,
          name: user.displayName || "يا غالي",
          points: parseInt(pts, 10),
          rank: "بطل قرآني",
        }));

        try {
          const { doc, onSnapshot } = await import("firebase/firestore");
          if (db) {
            unsubFirestore = onSnapshot(
              doc(db, "users", user.uid),
              (snap) => {
                if (snap.exists()) {
                  const data = snap.data();
                  setUserData({
                    name: data.displayName || data.username || user.displayName || "يا غالي",
                    points: data.points || data.totalPoints || parseInt(pts, 10),
                    rank: data.rank || "بطل قرآني",
                    country: data.country || "",
                    gender: data.gender || "",
                    createdAt: data.createdAt || "",
                    registrationType: data.registrationType || "direct",
                    plan: data.plan || "free",
                    videoRendersCount: data.videoRendersCount || 0,
                    activeQuranPlan: data.activeQuranPlan || null,
                  });
                }
              },
              (err) => console.error("ChatBot snapshot error:", err)
            );
          }
        } catch (e) {
          console.error("Error loading user data from Firestore in ChatBot:", e);
        }
      }
    });

    return () => {
      if (unsubAuth) unsubAuth();
      if (unsubFirestore) unsubFirestore();
    };
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const parseStream = async (response: Response) => {
    const reader = response.body?.getReader();
    const decoder = new TextDecoder("utf-8");
    if (!reader) return "";

    let text = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });

      const lines = chunk.split("\n").filter((line) => line.trim() !== "");
      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const data = line.slice(6);
          if (data === "[DONE]") break;
          try {
            const parsed = JSON.parse(data);
            const content = parsed.choices?.[0]?.delta?.content || "";
            text += content;
            updateLastMessage(text);
          } catch {}
        } else if (line.startsWith("{")) {
          try {
            const parsed = JSON.parse(line);
            const content = parsed.candidates?.[0]?.content?.parts?.[0]?.text || "";
            text += content;
            updateLastMessage(text);
          } catch {}
        } else {
          try {
            const parsed = JSON.parse(line);
            if (parsed.text) {
              text += parsed.text;
              updateLastMessage(text);
            }
          } catch {
            if (!line.includes('"candidates"')) {
              text += chunk;
              updateLastMessage(text);
              break;
            }
          }
        }
      }
    }
    return text;
  };

  const updateLastMessage = (content: string) => {
    setMessages((prev) => {
      const newMessages = [...prev];
      if (newMessages.length > 0 && newMessages[newMessages.length - 1].role === "assistant") {
        newMessages[newMessages.length - 1].content = content;
      }
      return newMessages;
    });
  };

  const logChatInteraction = async (msgText: string, sender: "user" | "bot") => {
    if (!db) return;
    try {
      let sessionId = typeof window !== "undefined" ? localStorage.getItem("chat_session_id") : null;
      if (!sessionId && typeof window !== "undefined") {
        sessionId = "guest_" + Math.random().toString(36).substring(2, 9);
        localStorage.setItem("chat_session_id", sessionId);
      }

      let isInsult = false;
      let sentiment = "neutral";

      if (sender === "user") {
        const insultRegex = /حمار|غبي|زفت|خرا|كلب|حيوان|قذر|شتم|يلعن|قحبه|شرموط/i;
        const positiveRegex = /شكرا|جزاك|حلو|رائع|ممتاز|بطل|عظيم|بارك|الله|ما شاء|جميل/i;
        if (insultRegex.test(msgText)) {
          isInsult = true;
          sentiment = "negative";
        } else if (positiveRegex.test(msgText)) {
          sentiment = "positive";
        }
      }

      const uid = userData?.uid || auth?.currentUser?.uid || sessionId || "unknown";
      const name = userData?.name || userData?.displayName || auth?.currentUser?.displayName || "زائر";

      await addDoc(collection(db, "chatbot_logs"), {
        userId: uid,
        userName: name,
        text: msgText,
        sender,
        isInsult,
        sentiment,
        timestamp: serverTimestamp(),
      });
    } catch {
      console.warn("Failed to log interaction");
    }
  };

  const sendMessageText = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isLoading) return;

    const userMsg: Message = { id: Date.now().toString(), role: "user", content: trimmed };
    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, { id: (Date.now() + 1).toString(), role: "assistant", content: "" }]);
    setInput("");
    setIsLoading(true);

    logChatInteraction(trimmed, "user");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          userData,
        }),
      });

      if (!res.ok) throw new Error("فشل في الاتصال بالخادم");

      const isStream = res.headers.get("content-type")?.includes("event-stream");

      if (isStream) {
        const fullResponse = await parseStream(res);
        logChatInteraction(fullResponse, "bot");
      } else {
        const data = await res.json();
        const replyText = data.reply || data.error || "عذراً، لم أتمكن من الإجابة.";
        updateLastMessage(replyText);
        logChatInteraction(replyText, "bot");
      }
    } catch {
      const errorMsg = "حدث خطأ في الاتصال. يرجى المحاولة لاحقاً.";
      updateLastMessage(errorMsg);
      logChatInteraction(errorMsg, "bot");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendMessageText(input);
  };

  // Helper to parse markdown links [Text](url) and bold text **text**
  const renderMessageContent = (text: string) => {
    if (!text) return null;

    const regex = /(\[.*?\]\s*\(.*?\))|(\*\*.*?\*\*)/g;
    const parts = text.split(regex);

    return parts.map((part, index) => {
      if (!part) return null;

      const linkMatch = part.match(/^\[(.*?)\]\s*\((.*?)\)$/);
      if (linkMatch) {
        const linkText = linkMatch[1];
        const linkUrl = linkMatch[2];
        const isExternal = linkUrl.startsWith("http://") || linkUrl.startsWith("https://");

        if (isExternal) {
          return (
            <a
              key={index}
              href={linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary font-bold underline decoration-accent/60 hover:text-accent mx-1 transition-colors"
            >
              {linkText}
            </a>
          );
        } else {
          return (
            <button
              key={index}
              type="button"
              onClick={() => {
                setIsOpen(false);
                router.push(linkUrl);
              }}
              className="text-primary font-bold underline decoration-accent/60 hover:text-accent cursor-pointer mx-1 transition-colors bg-transparent border-none p-0 inline"
            >
              {linkText}
            </button>
          );
        }
      }

      const boldMatch = part.match(/^\*\*(.*?)\*\*$/);
      if (boldMatch) {
        return (
          <strong key={index} className="font-extrabold text-primary">
            {boldMatch[1]}
          </strong>
        );
      }

      return <span key={index}>{part}</span>;
    });
  };

  const isFullPage = pathname === "/chat" || pathname === "/chatbot";

  const [isMobile, setIsMobile] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isDraggingRef = useRef(false);
  const dragStartPos = useRef({ x: 0, y: 0 });
  const [modalCoords, setModalCoords] = useState<{
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  }>({ bottom: 32, right: 24 });
  const modalRef = useRef<HTMLDivElement>(null);

  // Dynamic explicit pixel constraints for smooth movement in all directions
  const [dragBounds, setDragBounds] = useState({ left: -10, right: 1000, top: -800, bottom: 50 });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const updateConstraints = () => {
      const mobile = window.innerWidth < 640;
      setIsMobile(mobile);
      const btnSize = mobile ? 52 : 64;
      const padding = 12;
      const startLeft = mobile ? 16 : 24;
      const startBottom = mobile ? 80 : 32;
      const startTop = window.innerHeight - startBottom - btnSize;

      setDragBounds({
        left: -(startLeft - padding),
        right: Math.max(0, window.innerWidth - startLeft - btnSize - padding),
        top: -Math.max(0, startTop - padding),
        bottom: Math.max(0, startBottom - padding),
      });
    };

    updateConstraints();
    window.addEventListener("resize", updateConstraints);
    return () => window.removeEventListener("resize", updateConstraints);
  }, []);

  // Click outside to close chatbot
  useEffect(() => {
    if (!isOpen || isFullPage) return;

    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      if (modalRef.current && !modalRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick, true);
    document.addEventListener("touchstart", handleOutsideClick, true);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick, true);
      document.removeEventListener("touchstart", handleOutsideClick, true);
    };
  }, [isOpen, isFullPage]);

  const handleDragStart = (_e: any, info: any) => {
    isDraggingRef.current = false;
    dragStartPos.current = { x: info.point.x, y: info.point.y };
  };

  const handleDrag = (_e: any, info: any) => {
    const distance = Math.hypot(
      info.point.x - dragStartPos.current.x,
      info.point.y - dragStartPos.current.y
    );
    if (distance > 8) {
      isDraggingRef.current = true;
    }
  };

  const handleDragEnd = () => {
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 150);
  };

  const handleButtonClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDraggingRef.current) {
      e.preventDefault();
      return;
    }

    if (buttonRef.current && !isMobile) {
      const rect = buttonRef.current.getBoundingClientRect();
      const modalW = 400;
      const modalH = 600;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      let left: number | undefined;
      let right: number | undefined;

      if (rect.left + modalW < vw - 24) {
        left = Math.max(16, rect.left);
      } else {
        right = Math.max(16, vw - rect.right);
      }

      let top: number | undefined;
      let bottom: number | undefined;

      if (rect.top - modalH > 24) {
        bottom = vh - rect.top + 10;
      } else if (rect.bottom + modalH < vh - 24) {
        top = rect.bottom + 10;
      } else {
        top = Math.max(16, Math.min(vh - modalH - 16, rect.top - 200));
      }

      setModalCoords({ left, right, top, bottom });
    }

    setIsOpen(true);
  };

  if (pathname === "/video") return null;

  return (
    <>
      {/* Refined Emerald & Oud-Gold Draggable Sanctuary Assistant FAB */}
      {!isFullPage && (
        <motion.button
          ref={buttonRef}
          drag={true}
          dragConstraints={dragBounds}
          dragMomentum={false}
          dragElastic={0.08}
          onDragStart={handleDragStart}
          onDrag={handleDrag}
          onDragEnd={handleDragEnd}
          onClick={handleButtonClick}
          whileDrag={{ scale: 1.1, cursor: "grabbing" }}
          whileHover={{ scale: 1.07 }}
          whileTap={{ scale: 0.94 }}
          aria-label="افتح المساعد المعرفي يقين"
          className={`fixed bottom-20 sm:bottom-24 md:bottom-8 left-4 md:left-6 z-50 p-0 bg-transparent border-0 shadow-none outline-none group select-none ${
            isOpen
              ? "scale-0 opacity-0 pointer-events-none"
              : "scale-100 opacity-100 cursor-grab active:cursor-grabbing"
          }`}
          title="اسحبني لأي مكان أو انقر للتحدث مع رفيق يقين المعرفي"
          style={{ touchAction: "none", userSelect: "none" }}
        >
          <div className="relative w-14 h-14 md:w-[60px] md:h-[60px] rounded-full select-none pointer-events-none flex items-center justify-center">
            {/* Soft Sanctuary Bakhoor & Oud breathing aura */}
            <div className="absolute -inset-1 rounded-full bg-gradient-to-tr from-primary/40 via-accent/30 to-primary/25 blur-md opacity-80 group-hover:opacity-100 transition-opacity duration-300" />
            {/* Main circular emerald & oud-gold orb */}
            <div className="relative w-full h-full rounded-full bg-gradient-to-br from-[#0F6E59] via-[#0B5041] to-[#062C23] border-[1.5px] border-accent/75 shadow-[0_14px_30px_-8px_rgba(13,92,75,0.55)] flex items-center justify-center overflow-hidden transition-all duration-300 group-hover:border-accent">
              {/* Top specular highlight */}
              <div className="absolute inset-x-2 top-0.5 h-5 rounded-full bg-gradient-to-b from-white/25 to-transparent pointer-events-none" />
              {/* Inner gold hairline ring */}
              <div className="absolute inset-1 rounded-full border border-accent/25 pointer-events-none" />
              <SanctuaryAssistantEmblem className="relative z-10 w-8 h-8 md:w-9 md:h-9 drop-shadow-sm" />
            </div>
            {/* Live status indicator */}
            <span className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-background shadow-sm" />
          </div>
        </motion.button>
      )}

      {/* Sanctuary Scholar Chat Window */}
      <motion.div
        ref={modalRef}
        dir="rtl"
        style={
          isFullPage
            ? {}
            : isMobile
              ? {}
              : {
                  position: "fixed",
                  top: modalCoords.top !== undefined ? `${modalCoords.top}px` : undefined,
                  bottom: modalCoords.bottom !== undefined ? `${modalCoords.bottom}px` : undefined,
                  left: modalCoords.left !== undefined ? `${modalCoords.left}px` : undefined,
                  right: modalCoords.right !== undefined ? `${modalCoords.right}px` : undefined,
                }
        }
        className={
          isFullPage
            ? "relative w-full h-full flex flex-col bg-card border border-border rounded-none shadow-none font-arabic"
            : isMobile
              ? `sanctuary-modal fixed bottom-0 left-0 right-0 z-[1100] w-full h-[84vh] flex flex-col !rounded-b-none !rounded-t-[2rem] overflow-hidden transition-all duration-300 origin-bottom font-arabic ${
                  isOpen
                    ? "translate-y-0 opacity-100 pointer-events-auto"
                    : "translate-y-full opacity-0 pointer-events-none"
                }`
              : `sanctuary-modal z-[1100] w-[400px] max-h-[600px] h-[600px] flex flex-col overflow-hidden transition-all duration-300 font-arabic ${
                  isOpen
                    ? "scale-100 opacity-100 pointer-events-auto"
                    : "scale-0 opacity-0 pointer-events-none"
                }`
        }
      >
        {/* Header */}
        <div className="sanctuary-header-bar flex items-center justify-between px-4 py-3.5 shrink-0 select-none">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#0F6E59] via-[#0B5041] to-[#062C23] border border-accent/65 flex items-center justify-center shadow-sm overflow-hidden shrink-0">
              <SanctuaryAssistantEmblem className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-foreground text-sm truncate">
                رفيق يقين المعرفي
              </h3>
              <p className="text-[11px] text-muted-foreground font-bold flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse inline-block shrink-0" />
                <span className="truncate">متصل • تدبر وتفسير ومسابقات قرآنية</span>
              </p>
            </div>
          </div>

          {!isFullPage && (
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="إغلاق المحادثة"
              className="w-9 h-9 rounded-xl bg-secondary/80 border border-border text-muted-foreground hover:text-foreground hover:border-accent/40 flex items-center justify-center transition-colors shrink-0"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <div className="sanctuary-gold-hairline shrink-0" />

        {/* Messages Stream */}
        <div
          className={`flex-1 overflow-y-auto p-4 space-y-3.5 min-h-[260px] bg-background/40 custom-scrollbar ${
            isFullPage ? "max-h-none" : ""
          }`}
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"} animate-in fade-in slide-in-from-bottom-2 duration-200`}
            >
              <div
                className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 shadow-sm ${
                  msg.role === "user"
                    ? "bg-primary text-primary-foreground rounded-br-sm font-medium"
                    : "bg-secondary border border-border text-foreground rounded-bl-sm"
                }`}
              >
                <p className="text-sm leading-relaxed whitespace-pre-wrap">
                  {msg.role === "assistant" ? renderMessageContent(msg.content) : msg.content}
                </p>
                {msg.content === "" && msg.role === "assistant" && (
                  <div className="flex gap-1.5 items-center h-5 px-1">
                    <span className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" />
                    <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce delay-100" />
                    <span className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce delay-200" />
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Crisp Quick-Prompt Pills */}
        <div className="px-3.5 py-2 border-t border-border/70 bg-card/90 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isLoading}
              onClick={() => sendMessageText(prompt)}
              className="sanctuary-pill px-3 py-1.5 text-[11px] font-bold shrink-0 hover:border-accent/55 hover:text-primary transition-colors disabled:opacity-40"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Clean Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="p-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))] border-t border-border bg-card shrink-0"
        >
          <div className="relative flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="اسأل عن آية، معنى كلمة، أو ابدأ مسابقة..."
              className="sanctuary-input flex-1 py-2.5 pr-4 pl-12 text-sm font-medium placeholder:text-muted-foreground"
              dir="rtl"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="إرسال"
              className="sanctuary-btn-primary absolute left-1.5 w-9 h-9 flex items-center justify-center rounded-xl transition-all disabled:opacity-35 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <Send size={16} className="rtl:rotate-180" />
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </>
  );
}
