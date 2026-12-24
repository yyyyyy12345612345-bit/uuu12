"use client";

import React, { useState, useRef, useEffect } from "react";
import { X, Send, Loader2, MessageCircleMore } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { auth, db } from "../lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { motion } from "framer-motion";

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
    let lineBuffer = "";

    const processLine = (rawLine: string): boolean => {
      const line = rawLine.trim();
      if (!line || line.startsWith(":")) return false;

      if (line.startsWith("data:")) {
        const data = line.slice(5).trim();
        if (!data) return false;
        if (data === "[DONE]") return true;
        try {
          const parsed = JSON.parse(data);
          const content =
            parsed.choices?.[0]?.delta?.content ??
            parsed.candidates?.[0]?.content?.parts?.[0]?.text ??
            parsed.text ??
            "";
          if (content) {
            text += content;
            updateLastMessage(text);
          }
        } catch {
          // Ignore malformed/partial SSE JSON frames; never leak raw `data: {...}` into chat text
        }
        return false;
      }

      if (line.startsWith("{")) {
        try {
          const parsed = JSON.parse(line);
          const content =
            parsed.candidates?.[0]?.content?.parts?.[0]?.text ??
            parsed.choices?.[0]?.delta?.content ??
            parsed.text ??
            "";
          if (content) {
            text += content;
            updateLastMessage(text);
          }
        } catch {
          // Ignore malformed JSON frames; never append raw JSON to visible chat message
        }
      }
      return false;
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      lineBuffer += decoder.decode(value, { stream: true });
      const lines = lineBuffer.split("\n");
      lineBuffer = lines.pop() ?? "";

      let streamDone = false;
      for (const line of lines) {
        if (processLine(line)) {
          streamDone = true;
          break;
        }
      }
      if (streamDone) break;
    }

    lineBuffer += decoder.decode();
    if (lineBuffer.trim()) {
      processLine(lineBuffer);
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
    const currentUser = auth?.currentUser;
    if (!db || !currentUser || !msgText) return;
    try {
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

      const uid = currentUser.uid;
      const name = userData?.name || userData?.displayName || currentUser.displayName || "مستخدم";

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

    if (auth?.currentUser) {
      logChatInteraction(trimmed, "user");
    }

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
        if (auth?.currentUser && fullResponse) {
          logChatInteraction(fullResponse, "bot");
        }
      } else {
        const data = await res.json();
        const replyText = data.reply || data.error || "عذراً، لم أتمكن من الإجابة.";
        updateLastMessage(replyText);
        if (auth?.currentUser) {
          logChatInteraction(replyText, "bot");
        }
      }
    } catch {
      const errorMsg = "حدث خطأ في الاتصال. يرجى المحاولة لاحقاً.";
      updateLastMessage(errorMsg);
      if (auth?.currentUser) {
        logChatInteraction(errorMsg, "bot");
      }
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
          <div className="relative w-12 h-12 md:w-14 md:h-14 rounded-full bg-primary text-primary-foreground border border-accent/45 shadow-[0_10px_28px_-6px_rgba(13,92,75,0.5)] flex items-center justify-center select-none pointer-events-none transition-all duration-300 group-hover:shadow-[0_14px_32px_-6px_rgba(13,92,75,0.65)] group-hover:border-accent/80">
            <MessageCircleMore className="w-6 h-6 md:w-[26px] md:h-[26px]" strokeWidth={1.9} />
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
            <div className="w-10 h-10 rounded-full bg-primary text-primary-foreground border border-accent/45 flex items-center justify-center shadow-sm shrink-0">
              <MessageCircleMore className="w-5 h-5" strokeWidth={1.9} />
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
