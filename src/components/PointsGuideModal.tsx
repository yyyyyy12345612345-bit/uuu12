"use client";

import React from "react";
import {
  X, BookOpen, Headphones, Calendar,
  Fingerprint, Target, Trophy,
  Map as MapIcon, ChevronLeft, Award, Zap, Heart, Image, ExternalLink
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface PointsGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PointsGuideModal({ isOpen, onClose }: PointsGuideModalProps) {
  const pointsMap = [
    {
      category: "قراءة القرآن",
      icon: BookOpen,
      color: "text-accent",
      bg: "bg-accent/15 border border-accent/30",
      items: [
        { label: "قراءة صفحة (المصحف الرقمي)", points: "+3 إلى +6 نقاط", detail: "3 نقاط للقراءة لمدة 10 ثوانٍ، و6 نقاط مع الاستماع (بحد يومي 100 نقطة)" },
        { label: "قراءة آية واحدة", points: "+0.1 إلى +0.2 نقطة", detail: "بشرط التوقف لمدة ثانيتين (0.2 مع الاستماع)" },
        { label: "تسجيل صفحة بالورد اليومي", points: "+2 نقطة", detail: "من لوحة يومياتي (بحد 20 صفحة للمكافأة يومياً)" },
        { label: "إتمام يوم في خطة الورد المخصصة", points: "+15 نقطة", detail: "مكافأة إنجاز الورد اليومي المخطط" }
      ]
    },
    {
      category: "الاستماع للقرآن",
      icon: Headphones,
      color: "text-primary",
      bg: "bg-primary/12 border border-primary/25",
      items: [
        { label: "الاستماع (كل 30 ثانية)", points: "+1 نقطة", detail: "مكافأة دورية مستمرة (بحد يومي 200 نقطة)" },
        { label: "إكمال سورة كاملة", points: "+10 نقاط", detail: "مكافأة ختم السورة (مرة واحدة لكل سورة)" }
      ]
    },
    {
      category: "الأذكار واليوميات",
      icon: Calendar,
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-500/12 border border-emerald-500/25",
      items: [
        { label: "قراءة ذكر (يومياتي)", points: "+1 نقطة", detail: "أذكار الصباح، المساء، والنوم (بحد يومي 200 نقطة للأذكار)" },
        { label: "قراءة ذكر (المكتبة)", points: "+0.5 نقطة", detail: "كنوز الأذكار النبوية" }
      ]
    },
    {
      category: "السبحة والذكر اليومي",
      icon: Fingerprint,
      color: "text-accent",
      bg: "bg-accent/15 border border-accent/30",
      items: [
        { label: "السبحة الإلكترونية (كل 99 تسبيحة)", points: "+3 نقاط", detail: "دورة كاملة من التسبيح والتحميد والتكبير" },
        { label: "الاستغفار والصلاة على النبي ﷺ", points: "+1 نقطة", detail: "لكل ذكر في عداد الاستغفار أو الصلاة على النبي (بحد 1,000 يومياً لكل منهما)" }
      ]
    },
    {
      category: "التحديات والمسابقات (Quests)",
      icon: Target,
      color: "text-rose-600 dark:text-rose-400",
      bg: "bg-rose-500/12 border border-rose-500/25",
      items: [
        { label: "التحدي المعرفي اليومي", points: "حتى +100 نقطة", detail: "20 سؤالاً يومياً (+5 نقاط لكل إجابة صحيحة)" },
        { label: "المهام اليومية وتحدي المجلس", points: "نقاط متغيرة", detail: "تظهر في يومياتي ولوحة الشرف (+50 نقطة لمشاركة المجلس اليومية)" }
      ]
    }
  ];

  const credits = [
    {
      title: "بوابة القرآن والتفسير (Quran.com)",
      desc: "مصدر النص القرآني الموثق، مع التفاسير المتنوعة والترجمات لتسهيل الفهم والتدبر.",
      icon: BookOpen,
      color: "text-accent",
      bg: "bg-accent/15 border border-accent/30",
      url: "https://quran.com"
    },
    {
      title: "المكتبة الصوتية (EveryAyah)",
      desc: "مصدر التلاوات الصوتية العطرة للآيات بأصوات مشاهير القراء بجودة عالية.",
      icon: Headphones,
      color: "text-primary",
      bg: "bg-primary/12 border border-primary/25",
      url: "https://everyayah.com"
    },
    {
      title: "أوقات الصلاة والقبلة (AlAdhan)",
      desc: "الخدمة الذكية لحساب مواقيت الصلاة بدقة وتحديد اتجاه القبلة حسب موقعك الجغرافي.",
      icon: MapIcon,
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-500/12 border border-emerald-500/25",
      url: "https://aladhan.com"
    },
    {
      title: "مكتبة الخلفيات المرئية (Pexels)",
      desc: "مصدر الصور والفيديوهات الطبيعية والجمالية فائقة الدقة لتصميم خلفيات المقاطع.",
      icon: Image,
      color: "text-accent",
      bg: "bg-accent/15 border border-accent/30",
      url: "https://pexels.com"
    },
    {
      title: "محرك المونتاج (Remotion Engine)",
      desc: "التقنية المستخدمة لدمج الصوت مع النص وتوليد مقاطع الفيديو الإسلامية الاحترافية.",
      icon: Zap,
      color: "text-primary",
      bg: "bg-primary/12 border border-primary/25",
      url: "https://remotion.dev"
    }
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4 md:p-8 font-arabic">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 dark:bg-black/75 backdrop-blur-md"
          />

          {/* Modal Content */}
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 18 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 18 }}
            transition={{ duration: 0.25 }}
            className="sanctuary-modal relative w-full max-w-2xl overflow-hidden flex flex-col h-[85vh] md:h-auto md:max-h-[90vh]"
          >
            {/* Subtle Pattern */}
            <div className="absolute inset-0 islamic-pattern opacity-[0.04] pointer-events-none" />

            {/* Header */}
            <div className="relative z-10 px-6 py-5 md:px-8 md:py-6 border-b border-border bg-card/90 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-accent/35 flex items-center justify-center text-primary">
                  <MapIcon className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl md:text-2xl font-black text-foreground">دليل النقاط</h2>
                  <p className="text-[11px] font-bold text-accent tracking-wide">
                    خارطة الطريق لجمع الحسنات والجوائز
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="w-10 h-10 rounded-xl bg-secondary border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-accent/50 transition-all"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content List */}
            <div className="relative z-10 flex-1 overflow-y-auto no-scrollbar p-6 md:p-8 space-y-7">
              {pointsMap.map((group, idx) => (
                <div key={idx} className="space-y-3.5">
                  <div className="flex items-center gap-3 px-1">
                    <div className={`w-8 h-8 rounded-xl ${group.bg} ${group.color} flex items-center justify-center`}>
                      <group.icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-base md:text-lg font-black text-foreground">{group.category}</h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {group.items.map((item, i) => (
                      <div
                        key={i}
                        className="sanctuary-panel rounded-2xl p-5 hover:border-accent/45 transition-all group bg-secondary/35"
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-sm font-black text-foreground group-hover:text-primary transition-colors">
                            {item.label}
                          </span>
                          <div className="flex items-center gap-1 px-2.5 py-1 bg-primary/12 border border-primary/25 text-primary rounded-full shrink-0">
                            <Zap className="w-3 h-3 fill-current" />
                            <span className="text-[10px] font-black">{item.points}</span>
                          </div>
                        </div>
                        <p className="text-[11px] font-semibold text-muted-foreground leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Reward Tiers Info */}
              <div className="sanctuary-panel bg-primary/8 border-primary/25 rounded-3xl p-7 text-center relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-6 opacity-[0.07] group-hover:scale-110 transition-transform pointer-events-none">
                  <Award className="w-24 h-24 text-primary" />
                </div>
                <div className="relative z-10">
                  <Trophy className="w-8 h-8 text-accent mx-auto mb-3" />
                  <h4 className="text-lg md:text-xl font-black text-foreground mb-2">لماذا نجمع النقاط؟</h4>
                  <p className="text-xs md:text-sm text-muted-foreground font-semibold leading-relaxed max-w-md mx-auto">
                    النقاط هي وسيلة تحفيزية لتشجيعك على وردك اليومي. يتم استخدامها في ترتيب المتصدرين (Leaderboard) لإضفاء روح المنافسة الشريفة.
                  </p>
                </div>
              </div>

              <div className="sanctuary-gold-hairline" />

              {/* Acknowledgments & Credits */}
              <div className="space-y-5">
                <div className="flex items-center gap-3 px-1">
                  <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/25 text-primary flex items-center justify-center">
                    <Heart className="w-4 h-4 fill-current" />
                  </div>
                  <h3 className="text-base md:text-lg font-black text-foreground">
                    مصادر البيانات والشكر والتقدير
                  </h3>
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed font-semibold px-1">
                  نود أن نتقدم بخالص الشكر والتقدير للخدمات والمنصات العالمية المفتوحة التي ساهمت في توفير مصادر البيانات الإسلامية والتقنية لتشغيل هذا التطبيق المبارك:
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {credits.map((service, index) => (
                    <a
                      key={index}
                      href={service.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="sanctuary-panel rounded-2xl p-5 bg-secondary/35 hover:border-accent/50 transition-all group flex flex-col justify-between no-underline"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-xl ${service.bg} ${service.color} flex items-center justify-center shrink-0`}>
                              <service.icon className="w-4 h-4" />
                            </div>
                            <h4 className="text-xs font-black text-foreground group-hover:text-primary transition-colors">
                              {service.title}
                            </h4>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                        </div>
                        <p className="text-[11px] font-medium text-muted-foreground leading-relaxed">
                          {service.desc}
                        </p>
                        <div className="mt-3.5 flex items-center gap-1 text-[10px] font-black text-primary opacity-80 group-hover:opacity-100 transition-opacity">
                          <span>زيارة الموقع الرسمي</span>
                          <ChevronLeft className="w-3 h-3" />
                        </div>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="relative z-10 px-6 py-4 border-t border-border bg-secondary/40 text-center">
              <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em]">
                نظام النقاط العالمي V 22 - يقين القرآن
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
