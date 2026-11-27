"use client";

import React from "react";
import { motion } from "framer-motion";
import { ChevronLeft, BookOpen, Layers, FileText } from "lucide-react";
import { navigateInstantly } from "@/lib/navigation";

interface ChoiceMode {
  href: string;
  title: string;
  badge: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MODES: ChoiceMode[] = [
  {
    href: "/mushaf-full",
    title: "المصحف الكامل",
    badge: "مصحف المدينة · 604 صفحة",
    desc: "قراءة هادئة بخط عثماني واضح وصفحات كاملة بتقليب سلس مريح للعين.",
    icon: Layers,
  },
  {
    href: "/mushaf-tafseer",
    title: "التفسير والتدبر",
    badge: "تأمل معاني الآيات",
    desc: "صفحة المصحف وبجانبها تفسير الآيات ومعاني الكلمات للتدبر والفهم العميق.",
    icon: FileText,
  },
  {
    href: "/mushaf",
    title: "آية بآية",
    badge: "تركيز روحي عميق",
    desc: "استمع لكل آية على حدة مع تظليل النص والوصول الفوري للتفسير بأصوات أكثر من 190 قارئاً.",
    icon: BookOpen,
  },
];

export function MushafChoice() {
  return (
    <div className="relative w-full h-full overflow-y-auto no-scrollbar flex flex-col items-center justify-start px-4 md:px-8 py-6 md:py-10">
      <div className="relative z-10 w-full max-w-5xl flex flex-col items-center gap-8 md:gap-10 text-center my-auto">
        {/* ── Spiritual Mihrab Arch Hero (Faithful to Sanctuary Concept) ── */}
        <div className="relative flex flex-col items-center justify-center pt-6 pb-4 px-4 max-w-2xl w-full">
          {/* Minimalist Architectural Oud-Gold Mihrab Arch Line-Art */}
          <svg
            aria-hidden="true"
            viewBox="0 0 260 220"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[210px] md:w-[250px] h-auto text-accent/35 dark:text-accent/30"
          >
            <path
              d="M52 135 V96 C52 60, 88 32, 130 12 C172 32, 208 60, 208 96 V135"
              stroke="currentColor"
              strokeWidth="1.25"
            />
            <path
              d="M64 135 V99 C64 68, 94 44, 130 26 C166 44, 196 68, 196 99 V135"
              stroke="currentColor"
              strokeWidth="0.75"
              strokeOpacity="0.65"
            />
            <path
              d="M52 184 V206 H208 V184"
              stroke="currentColor"
              strokeWidth="1"
              strokeOpacity="0.55"
            />
          </svg>

          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="relative z-10 inline-flex items-center gap-2 px-4 py-1 rounded-full bg-card/85 dark:bg-card/80 border border-accent/35 text-accent font-arabic text-xs font-bold mb-4 shadow-2xs"
          >
            <span>بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="relative z-10 text-3xl md:text-5xl font-black font-arabic tracking-tight text-foreground leading-snug"
          >
            المصحف الشريف — يقين القرآن
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.14 }}
            className="relative z-10 mt-3 text-muted-foreground text-sm md:text-base font-arabic font-medium max-w-lg"
          >
            تلاوة، تدبر، وإبداع مرئي في مساحة هادئة مريحة للقلب والعين
          </motion.p>
        </div>

        {/* ── Three Sanctuary Mode Cards ── */}
        <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6">
          {MODES.map((mode, idx) => {
            const Icon = mode.icon;

            return (
              <motion.button
                key={mode.href}
                type="button"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.1 + idx * 0.08 }}
                whileHover={{ y: -4 }}
                onClick={() => navigateInstantly(mode.href)}
                className="sanctuary-card relative rounded-2xl overflow-hidden p-6 md:p-7 flex flex-col justify-between text-right cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {/* Top Section: Icon & Subtle Badge */}
                <div className="flex items-center justify-between mb-6 w-full">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 dark:bg-primary/15 border border-primary/20 flex items-center justify-center group-hover:scale-105 group-hover:bg-primary/15 transition-all duration-300">
                    <Icon className="w-6 h-6 text-primary" />
                  </div>
                  <span className="text-[11px] font-bold font-arabic px-3 py-1 rounded-full bg-secondary/90 dark:bg-secondary text-muted-foreground border border-border/80">
                    {mode.badge}
                  </span>
                </div>

                {/* Middle Section: Title & Description */}
                <div className="space-y-2 mb-6 w-full">
                  <h2 className="text-xl font-black font-arabic text-foreground group-hover:text-primary transition-colors">
                    {mode.title}
                  </h2>
                  <p className="text-xs md:text-[13px] text-muted-foreground font-arabic leading-relaxed">
                    {mode.desc}
                  </p>
                </div>

                {/* Bottom Action */}
                <div className="pt-4 border-t border-border/70 flex items-center justify-between w-full">
                  <span className="text-xs font-bold font-arabic text-foreground/85 group-hover:text-primary transition-colors">
                    ابدأ القراءة الآن
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-secondary group-hover:bg-primary group-hover:text-primary-foreground text-foreground flex items-center justify-center transition-colors">
                    <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* ── Tranquil Quranic Verse Footer ── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.35 }}
          className="w-full max-w-2xl bg-card/80 dark:bg-card/65 backdrop-blur-md border border-border/85 rounded-2xl px-6 py-4 shadow-2xs flex flex-col items-center justify-center gap-1.5 text-center mx-auto"
        >
          <div className="flex items-center justify-center gap-3">
            <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
            <p className="text-sm md:text-base font-arabic font-bold text-foreground text-center leading-relaxed">
              «كِتَابٌ أَنزَلْنَاهُ إِلَيْكَ مُبَارَكٌ لِّيَدَّبَّرُوا آيَاتِهِ وَلِيَتَذَكَّرَ أُولُو الْأَلْبَابِ»
            </p>
            <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
          </div>
          <span className="text-[11px] text-accent font-bold font-arabic">
            سورة ص · آية ٢٩
          </span>
        </motion.div>
      </div>
    </div>
  );
}
