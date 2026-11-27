"use client";

import React from "react";
import { X, Settings, Sun, Moon, Wind } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";

interface AppSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AppSettingsModal({ isOpen, onClose }: AppSettingsModalProps) {
  const { theme, setTheme, bakhoorEnabled, toggleBakhoor } = useTheme();
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[1200] flex items-end sm:items-center justify-center font-arabic" dir="rtl">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/55 backdrop-blur-md"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="sanctuary-modal relative w-full max-w-lg rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl overflow-hidden animate-in slide-in-from-bottom sm:zoom-in-95 duration-300 flex flex-col">
        <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />
        <div className="sanctuary-canopy-glow" />

        {/* Header */}
        <div className="relative z-10 p-6 flex items-center justify-between border-b border-border bg-secondary/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
              <Settings className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-black text-foreground">إعدادات المظهر والأجواء</h2>
              <p className="text-[11px] text-accent font-bold">خصص تجربة يقين الروحانية</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="relative z-10 p-6 space-y-5">
          {/* Theme Switch */}
          <div className="sanctuary-surface rounded-2xl p-4 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-black text-foreground">الوضع اللوني</h3>
              <p className="text-xs text-muted-foreground font-medium">بدّل بين النهاري الهادئ والليلي المريح للعين</p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-secondary border border-border shrink-0">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                  theme === "light" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>نهاري</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                  theme === "dark" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>ليلي</span>
              </button>
            </div>
          </div>

          {/* Bakhoor Atmosphere Toggle */}
          <div className="sanctuary-surface rounded-2xl p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent/12 border border-accent/25 flex items-center justify-center text-accent shrink-0">
                <Wind className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-foreground">أجواء البخور والسكينة</h3>
                <p className="text-xs text-muted-foreground font-medium">حركة أثيرية هادئة تمنح الخلفية طابعاً روحانياً</p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleBakhoor}
              className={`px-4 py-2 rounded-xl text-xs font-black border transition-all shrink-0 ${
                bakhoorEnabled
                  ? "bg-primary/15 border-primary/35 text-primary"
                  : "bg-secondary border-border text-muted-foreground"
              }`}
            >
              {bakhoorEnabled ? "مُفعّل" : "متوقف"}
            </button>
          </div>

          {/* Contact */}
          <div className="pt-2 flex flex-col items-center text-center gap-2">
            <p className="text-xs text-muted-foreground font-medium">لديك اقتراح لميزة جديدة في الإعدادات؟</p>
            <a
              href="https://www.instagram.com/youssef_osama04"
              target="_blank"
              rel="noopener noreferrer"
              className="sanctuary-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-black text-primary hover:border-primary/40 transition-all"
            >
              تواصل معنا على إنستقرام
            </a>
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 p-5 pt-2 border-t border-border/50">
          <button
            onClick={onClose}
            className="sanctuary-btn-primary w-full py-3.5 rounded-2xl font-black text-sm"
          >
            حفظ وإغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
