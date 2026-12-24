"use client";

import React, { useState, useEffect, useRef } from "react";
import { X, Send, Loader2, MessageCircle, User } from "lucide-react";
import { auth, db } from "@/lib/firebase";
import {
  doc, getDoc, setDoc, updateDoc, collection, addDoc,
  serverTimestamp, onSnapshot, query, orderBy, limit, increment
} from "firebase/firestore";

interface DirectChatModalProps {
  partnerId: string;
  onClose: () => void;
}

interface Message {
  id: string;
  senderId: string;
  text: string;
  createdAt: any;
}

export function DirectChatModal({ partnerId, onClose }: DirectChatModalProps) {
  const [partner, setPartner] = useState<any>(null);
  const [loadingPartner, setLoadingPartner] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);

  const myUid = auth?.currentUser?.uid;
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Helper to generate friendship/chat ID
  const getChatId = (uid1: string, uid2: string) => {
    return uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`;
  };

  const chatId = myUid && partnerId ? getChatId(myUid, partnerId) : "";

  // Scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Load partner user data via safe public profile API
  useEffect(() => {
    if (!partnerId) return;
    let cancelled = false;
    setLoadingPartner(true);

    const fetchPartner = async () => {
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        const token = await auth?.currentUser?.getIdToken().catch(() => null);
        if (token) headers["Authorization"] = `Bearer ${token}`;

        const res = await fetch("/api/users/public", {
          method: "POST",
          headers,
          body: JSON.stringify({ action: "get", uids: [partnerId] }),
        });
        if (res.ok) {
          const data = await res.json();
          const partnerData = data?.users?.[partnerId] || data?.list?.[0] || null;
          if (!cancelled && partnerData) {
            setPartner(partnerData);
          }
        }
      } catch (err) {
        console.warn("[DirectChat] partner fetch error:", err);
      } finally {
        if (!cancelled) setLoadingPartner(false);
      }
    };

    fetchPartner();
    return () => {
      cancelled = true;
    };
  }, [partnerId]);

  // Load messages in real time & clear unread count for current user
  useEffect(() => {
    if (!chatId || !myUid || !db) return;

    setLoadingMessages(true);

    // Query messages
    const q = query(
      collection(db, "chats", chatId, "messages"),
      orderBy("createdAt", "asc"),
      limit(100)
    );

    const unsub = onSnapshot(q, (snap) => {
      const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() } as Message));
      setMessages(msgs);
      setLoadingMessages(false);

      // Clear unread count for me
      const chatRef = doc(db, "chats", chatId);
      getDoc(chatRef).then(chatSnap => {
        if (chatSnap.exists()) {
          const data = chatSnap.data();
          if (data.unreadCount?.[myUid] > 0) {
            updateDoc(chatRef, {
              [`unreadCount.${myUid}`]: 0
            });
          }
        }
      }).catch((e) => console.warn(e));
    }, (err) => {
      console.warn("[DirectChat] messages snapshot error:", err.message);
      setLoadingMessages(false);
    });

    return () => unsub();
  }, [chatId, myUid]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || !myUid || !chatId || !db || sending) return;

    const messageText = inputText.trim();
    setInputText("");
    setSending(true);

    try {
      const chatRef = doc(db, "chats", chatId);

      // 1. Ensure parent chat doc exists BEFORE writing message so firestore.rules participants check succeeds
      await setDoc(
        chatRef,
        {
          participants: [myUid, partnerId],
          lastMessage: messageText,
          lastMessageAt: serverTimestamp(),
          unreadCount: {
            [myUid]: 0,
            [partnerId]: increment(1),
          },
        },
        { merge: true }
      );

      // 2. Add message doc
      await addDoc(collection(db, "chats", chatId, "messages"), {
        senderId: myUid,
        text: messageText,
        createdAt: serverTimestamp(),
      });

      scrollToBottom();
    } catch (err) {
      console.error("Error sending message:", err);
    } finally {
      setSending(false);
    }
  };

  const formatMessageTime = (date: any) => {
    if (!date) return "";
    const d = date?.toDate ? date.toDate() : new Date(date);
    return d.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
  };

  return (
    <div className="fixed inset-0 z-[1200] bg-black/60 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4 font-['Tajawal'] select-none">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="sanctuary-modal relative w-full max-w-lg h-[80vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-300">
        <div className="absolute inset-0 islamic-pattern opacity-[0.03] pointer-events-none" />

        {/* Chat Header */}
        <header className="sanctuary-header-bar px-6 py-4 flex items-center justify-between shrink-0 relative z-10">
          <div className="flex items-center gap-3 text-right">
            {partner?.photoURL ? (
              <img
                src={partner.photoURL}
                alt=""
                className="w-10 h-10 rounded-full border border-accent/35 object-cover"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center border border-border text-muted-foreground">
                <User className="w-5 h-5" />
              </div>
            )}
            <div>
              <h3 className="text-sm font-black text-foreground">
                {loadingPartner ? "جاري التحميل..." : partner?.displayName}
              </h3>
              <p className="text-[11px] text-primary font-bold">
                {loadingPartner ? "" : `@${partner?.username}`}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-secondary border border-border text-muted-foreground hover:text-foreground hover:border-accent/50 flex items-center justify-center transition-all"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Messages Body */}
        <main className="flex-1 overflow-y-auto no-scrollbar p-5 md:p-6 space-y-3.5 bg-background/40 relative z-10">
          {loadingMessages ? (
            <div className="h-full w-full flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
              <p className="text-xs text-muted-foreground font-bold">تحميل المحادثة...</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full w-full flex flex-col items-center justify-center text-center gap-4 text-muted-foreground">
              <div className="w-14 h-14 rounded-2xl bg-secondary border border-border flex items-center justify-center text-primary">
                <MessageCircle className="w-7 h-7" />
              </div>
              <div>
                <p className="text-sm font-black text-foreground">لا توجد رسائل بينكما بعد</p>
                <p className="text-xs font-semibold text-muted-foreground mt-1">
                  ابدأوا الآن بالسلام والكلمة الطيبة
                </p>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = msg.senderId === myUid;
              return (
                <div key={msg.id} className={`flex w-full ${isMe ? "justify-start" : "justify-end"}`}>
                  <div
                    className={`max-w-[78%] rounded-2xl px-4 py-3 shadow-sm relative group text-right ${
                      isMe
                        ? "bg-primary text-primary-foreground rounded-tr-sm"
                        : "bg-card border border-border text-foreground rounded-tl-sm"
                    }`}
                  >
                    <p className="text-sm leading-relaxed font-bold break-words whitespace-pre-wrap select-text">
                      {msg.text}
                    </p>
                    <span
                      className={`block text-[9px] mt-1 font-mono ${
                        isMe ? "text-primary-foreground/75" : "text-muted-foreground"
                      }`}
                    >
                      {formatMessageTime(msg.createdAt)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </main>

        {/* Input Footer */}
        <footer className="p-4 border-t border-border bg-card/90 shrink-0 relative z-10">
          <form onSubmit={handleSendMessage} className="flex gap-2.5 items-center">
            <input
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              placeholder="اكتب رسالتك..."
              className="sanctuary-input flex-1 py-3 px-4 text-sm font-bold text-right placeholder:text-muted-foreground/70"
              maxLength={400}
            />
            <button
              type="submit"
              disabled={!inputText.trim() || sending}
              className="sanctuary-btn-primary w-12 h-12 rounded-xl transition-all flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
              aria-label="إرسال"
            >
              {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5 rotate-180" />}
            </button>
          </form>
        </footer>
      </div>
    </div>
  );
}
