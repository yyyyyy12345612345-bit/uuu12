import React from "react";
import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import { YaqeenLogo } from "@/components/YaqeenLogo";

export const metadata = {
  title: "شروط الخدمة | يقين القرآن",
  description: "Terms of Service for Yaqeen Quran and Video Studio",
};

export default function TermsPage() {
  return (
    <div className="h-[100dvh] w-full overflow-y-auto bg-background text-foreground font-arabic" dir="rtl">
      <div className="min-h-full flex flex-col items-center py-12 md:py-16 px-4 md:px-6">
        <div className="sanctuary-card relative w-full max-w-3xl p-7 md:p-10 rounded-[2rem] space-y-8 overflow-hidden">
        <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />
        <div className="flex flex-wrap justify-between items-center gap-4 border-b border-border pb-6">
          <div className="flex items-center gap-3">
            <YaqeenLogo size="sm" variant="emblem" />
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-accent">
                <FileText className="w-3.5 h-3.5 text-primary" />
                الشروط والأحكام
              </span>
              <h1 className="text-xl md:text-2xl font-black text-foreground">شروط الخدمة · Terms of Service</h1>
            </div>
          </div>
          <Link href="/" className="sanctuary-pill px-4 py-2 text-xs font-black text-primary hover:border-primary/40 flex items-center gap-1.5">
            <ArrowRight className="w-3.5 h-3.5" /> العودة للرئيسية
          </Link>
        </div>

        <div className="space-y-6 text-right leading-relaxed text-sm text-foreground/85">
          <p className="text-xs text-muted-foreground font-mono">Last Updated: July 2026</p>
          
          <p>
            باستخدامك لمنصة <strong className="font-black text-foreground">يقين للقرآن الكريم وصناعة الفيديو (Yaqeen Studio)</strong>، فإنك توافق على شروط الخدمة والسياسات التالية:
          </p>

          <div className="border-t border-border pt-6 space-y-4">
            <h2 className="text-lg font-black text-foreground">1. طبيعة الخدمات (Services)</h2>
            <p>
              يقدم موقع يقين منصة تتيح للمستخدمين قراءة القرآن، الاستماع للقراء، وتوليد مقاطع فيديو قرآنية ودعوية مخصصة 
              للنشر الفردي أو النشر التلقائي عبر تطبيق تيك توك.
            </p>
          </div>

          <div className="border-t border-border pt-6 space-y-4">
            <h2 className="text-lg font-black text-foreground">2. مسؤولية المستخدم (User Responsibilities)</h2>
            <ul className="list-disc list-inside space-y-2 pr-4">
              <li>المستخدم مسؤول مسؤولية كاملة عن جودة ومحتوى الفيديوهات التي يقوم بنشرها.</li>
              <li>الالتزام التام بشروط وسياسات منصة TikTok وشروط الاستخدام الخاصة بها عند استخدام خاصية النشر التلقائي.</li>
              <li>عدم استخدام الاستوديو لإنشاء محتوى مخالف للشريعة الإسلامية أو القوانين العامة.</li>
            </ul>
          </div>

          <div className="border-t border-border pt-6 space-y-4">
            <h2 className="text-lg font-black text-foreground">3. حدود المسؤولية (Limitation of Liability)</h2>
            <p>
              يتم تقديم الخدمة "كما هي" دون ضمانات من أي نوع. نحن لا نتحمل أي مسؤولية عن أي حظر لحسابك، أو فشل في النشر،
              أو أي تبعات تنتج عن استخدام الفيديوهات المنشورة.
            </p>
          </div>

          <div className="border-t border-border pt-6 space-y-4">
            <h2 className="text-lg font-black text-foreground">4. التواصل والدعم (Contact Us)</h2>
            <p>
              لأي استفسارات بخصوص شروط الاستخدام، يمكنك مراسلتنا على:
              <br />
              <a href="mailto:support@yaqeenalquran.online" className="text-sky-400 font-mono font-bold hover:underline">
                support@yaqeenalquran.online
              </a>
            </p>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
