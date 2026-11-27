"use client";

import React from "react";
import { X, Bell, BellOff, Volume2, VolumeX, Music, Check, Play } from "lucide-react";
import { PRAYER_NAMES_AR, type PrayerNotifSetting } from "@/lib/prayerNotifications";

const MUEZZINS = [
  { id: "haram", name: "الحرم المكي — الشيخ علي الملا", file: "/adhan/الحرم المكي.mp3" },
  { id: "naqshandi", name: "الشيخ سيد النقشبندي", file: "/adhan/الشيخ سيد النقشبندى.p3.mp3" },
  { id: "rifat", name: "الشيخ محمد رفعت", file: "/adhan/الشيخ محمد رفعت.mp3" },
];

interface Props {
  prayerId: string;
  draft: PrayerNotifSetting;
  onChange: (d: PrayerNotifSetting) => void;
  onClose: () => void;
  onSave: () => void;
  onTestSound: (file: string) => void;
}

export function PrayerSettingsSheet({ prayerId, draft, onChange, onClose, onSave, onTestSound }: Props) {
  const name = PRAYER_NAMES_AR[prayerId] || prayerId;

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center p-0 sm:p-6 pb-24 sm:pb-0 font-arabic"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 6rem)" }}
    >
      <div
        className="absolute inset-0 bg-black/55 dark:bg-black/75 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        className="sanctuary-modal relative w-full sm:max-w-md rounded-t-[2rem] sm:rounded-[1.75rem] max-h-[calc(100vh-7rem)] overflow-y-auto no-scrollbar animate-in slide-in-from-bottom duration-300"
      >
        <div className="h-1 w-12 bg-border rounded-full mx-auto mt-3 sm:hidden" />

        <div className="relative p-6 pb-7 border-b border-border bg-gradient-to-l from-primary/10 via-accent/5 to-transparent">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-6 left-6 w-10 h-10 rounded-full bg-secondary/80 hover:bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
          <p className="text-[11px] font-black text-accent tracking-[0.18em] text-right mb-1">
            إعدادات التنبيه
          </p>
          <h3 className="text-2xl font-black text-foreground text-right">صلاة {name}</h3>
          <p className="text-xs text-muted-foreground font-bold text-right mt-1">
            مواقيت رسمية دقيقة من التقويم المحفوظ — بدون تأخير يدوي
          </p>
        </div>

        <div className="p-6 space-y-3.5">
          <ToggleRow
            icon={draft.enabled ? Bell : BellOff}
            label="تنبيه الموعد"
            desc="إشعار عند دخول وقت الأذان"
            on={draft.enabled}
            onToggle={() => onChange({ ...draft, enabled: !draft.enabled })}
          />
          <ToggleRow
            icon={draft.soundEnabled ? Volume2 : VolumeX}
            label="صوت الأذان"
            desc="تشغيل صوت المؤذن مع الإشعار"
            on={draft.soundEnabled}
            onToggle={() => onChange({ ...draft, soundEnabled: !draft.soundEnabled })}
          />

          <div className="sanctuary-gold-hairline my-2" />

          <div className="pt-1">
            <p className="text-[11px] font-black text-muted-foreground tracking-widest text-right mb-3 mr-1">
              اختيار المؤذن
            </p>
            <div className="space-y-2.5">
              {MUEZZINS.map((m) => {
                const selected = (draft.muezzinId || "haram") === m.id;
                return (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => onChange({ ...draft, muezzinId: m.id })}
                    className={`w-full flex items-center justify-between gap-3 p-4 rounded-2xl border transition-all ${
                      selected
                        ? "bg-primary text-primary-foreground border-primary shadow-md"
                        : "bg-secondary/50 border-border text-foreground hover:border-accent/50 hover:bg-secondary/80"
                    }`}
                  >
                    <span className="font-bold text-sm text-right flex-1">{m.name}</span>
                    {selected ? (
                      <span className="w-6 h-6 rounded-full bg-primary-foreground/20 flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4" strokeWidth={3} />
                      </span>
                    ) : (
                      <Music className="w-4 h-4 text-accent shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-6 pt-2 flex gap-3">
          <button
            type="button"
            onClick={() => {
              const m = MUEZZINS.find((x) => x.id === (draft.muezzinId || "haram")) || MUEZZINS[0];
              onTestSound(m.file);
            }}
            className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-secondary/80 hover:bg-secondary border border-border text-foreground font-black text-sm transition-colors"
          >
            <Play className="w-4 h-4 text-primary" />
            تجربة
          </button>
          <button
            type="button"
            onClick={onSave}
            className="sanctuary-btn-primary flex-[1.4] py-3.5 rounded-2xl font-black text-sm transition-all"
          >
            حفظ الإعدادات
          </button>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  icon: Icon,
  label,
  desc,
  on,
  onToggle,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  desc: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`w-full flex items-center justify-between gap-4 p-4 rounded-2xl border transition-all text-right ${
        on
          ? "bg-primary/[0.06] border-primary/30"
          : "bg-secondary/45 border-border hover:border-accent/40"
      }`}
    >
      <div
        className={`w-12 h-7 rounded-full relative transition-colors shrink-0 border ${
          on ? "bg-primary border-primary" : "bg-muted border-border"
        }`}
      >
        <div
          className={`absolute top-0.5 w-5 h-5 rounded-full shadow-sm transition-all ${
            on ? "left-0.5 bg-primary-foreground" : "right-0.5 bg-card border border-border"
          }`}
        />
      </div>
      <div className="flex items-center gap-3 flex-1 min-w-0 justify-end">
        <div className="text-right min-w-0">
          <p className="font-black text-foreground text-sm">{label}</p>
          <p className="text-[11px] text-muted-foreground font-bold">{desc}</p>
        </div>
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
            on
              ? "bg-primary/15 text-primary border-primary/25"
              : "bg-secondary text-muted-foreground border-border"
          }`}
        >
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </button>
  );
}

export { MUEZZINS };
