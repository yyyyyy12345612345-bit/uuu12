"use client";

import React from "react";
import { X, MessageSquare, AtSign } from "lucide-react";

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function FeedbackModal({ isOpen, onClose }: FeedbackModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4 font-arabic">
      <div
        className="absolute inset-0 bg-black/60 dark:bg-black/75 backdrop-blur-md animate-in fade-in duration-300"
        onClick={onClose}
      />

      <div className="sanctuary-modal relative w-full max-w-sm p-8 animate-in zoom-in-95 duration-300 overflow-hidden">
        <div className="absolute inset-0 islamic-pattern opacity-[0.04] pointer-events-none" />

        <button
          onClick={onClose}
          className="absolute top-5 left-5 w-9 h-9 rounded-xl bg-secondary border border-border text-muted-foreground hover:text-foreground hover:border-accent/50 flex items-center justify-center transition-all z-10"
          aria-label="إغلاق"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center mb-7 text-center relative z-10 mt-3">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-accent/35 flex items-center justify-center mb-5 text-primary shadow-sm">
            <MessageSquare className="w-8 h-8" />
          </div>
          <h3 className="text-2xl font-black text-foreground mb-2">تواصل معنا</h3>
          <p className="text-muted-foreground text-sm font-semibold leading-relaxed px-3">
            يسعدنا تواصلكم الدائم معنا لأي استفسار أو مساعدة.
          </p>
        </div>

        <div className="sanctuary-gold-hairline mb-6 relative z-10" />

        <div className="flex flex-col gap-3.5 relative z-10">
          <a
            href="https://www.instagram.com/youssef_osama04"
            target="_blank"
            rel="noreferrer"
            className="sanctuary-btn-primary w-full py-3.5 px-5 rounded-2xl font-black text-sm flex flex-row-reverse items-center justify-center gap-2.5 transition-all no-underline"
          >
            <AtSign className="w-5 h-5" />
            <span>إنستجرام @youssef_osama04</span>
          </a>
        </div>
      </div>
    </div>
  );
}
