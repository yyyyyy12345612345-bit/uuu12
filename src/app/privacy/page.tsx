import React from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { YaqeenLogo } from "@/components/YaqeenLogo";

export const metadata = {
  title: "سياسة الخصوصية | يقين القرآن",
  description: "Privacy Policy for Yaqeen Quran and Video Studio",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center py-12 md:py-16 px-4 md:px-6 font-arabic overflow-y-auto" dir="rtl">
      <div className="sanctuary-card relative w-full max-w-3xl p-7 md:p-10 rounded-[2rem] space-y-8 overflow-hidden">
        <div className="sanctuary-gold-hairline absolute top-0 inset-x-0" />
        <div className="flex flex-wrap justify-between items-center gap-4 border-b border-border pb-6">
          <div className="flex items-center gap-3">
            <YaqeenLogo size="sm" variant="emblem" />
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-accent">
                <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                الخصوصية والأمان
              </span>
              <h1 className="text-xl md:text-2xl font-black text-foreground">سياسة الخصوصية · Privacy Policy</h1>
            </div>
          </div>
          <Link href="/" className="sanctuary-pill px-4 py-2 text-xs font-black text-primary hover:border-primary/40 flex items-center gap-1.5">
            <ArrowRight className="w-3.5 h-3.5" /> العودة للرئيسية
          </Link>
        </div>

        <div className="space-y-6 text-right leading-relaxed text-sm text-foreground/85">
          <p className="text-xs text-muted-foreground font-mono">Last Updated: July 2026</p>
          
          <p>
            مرحباً بك في منصة **يقين للقرآن الكريم وصناعة الفيديو (Yaqeen Studio)**. نحن نلتزم بحماية خصوصية بياناتك
            وتوفير تجربة آمنة وموثوقة.
          </p>

          <div className="border-t border-border pt-6 space-y-4">
            <h2 className="text-lg font-black text-foreground">1. البيانات التي نجمعها (Information We Collect)</h2>
            <ul className="list-disc list-inside space-y-2 pr-4">
              <li>**بيانات الحساب الشخصي:** عند تسجيل الدخول أو إنشاء حساب (الاسم، البريد الإلكتروني، أو رقم الهاتف).</li>
              <li>**رموز تيك توك الموثقة:** بعد ربط حسابك في TikTok لتمكين النشر التلقائي، نقوم بتخزين رموز الصلاحية (Access/Refresh Tokens) بشكل آمن ومشفر.</li>
              <li>**بيانات الفيديوهات المونتاجة:** الملفات والإعدادات التي ترسلها لإنشاء الفيديو القرآني.</li>
            </ul>
          </div>

          <div className="border-t border-border pt-6 space-y-4">
            <h2 className="text-lg font-black text-foreground">2. كيف نستخدم بياناتك (How We Use Your Information)</h2>
            <ul className="list-disc list-inside space-y-2 pr-4">
              <li>توليد ومعالجة مقاطع الفيديو وتطبيق المؤثرات والخطوط المطلوبة.</li>
              <li>نشر الفيديوهات الملتئمة مباشرة على حساب TikTok الخاص بك بناءً على طلبك الصريح.</li>
              <li>تحسين وتطوير خدماتنا وحماية خوادمنا من الاستخدام العشوائي.</li>
              <li>**ملاحظة هامة:** نحن لا نقوم ببيع أو مشاركة بياناتك الشخصية مع أي طرف ثالث خارج إطار تقديم الخدمة.</li>
            </ul>
          </div>

          <div className="border-t border-border pt-6 space-y-4">
            <h2 className="text-lg font-black text-foreground">3. أمن البيانات وحمايتها (Data Security)</h2>
            <p>
              يتم تخزين جميع رموز الوصول والتوكنز بشكل مشفر بالكامل في قواعد بياناتنا، ويتم تقييد الوصول إليها
              إلا للخدمات البرمجية المسؤولة عن النشر التلقائي.
            </p>
          </div>

          <div className="border-t border-border pt-6 space-y-4">
            <h2 className="text-lg font-black text-foreground">4. التواصل والدعم (Contact Us)</h2>
            <p>
              إذا كان لديك أي استفسار أو لطلب حذف بياناتك تماماً من خوادمنا، يرجى التواصل معنا عبر البريد الإلكتروني:
              <br />
              <a href="mailto:support@yaqeenalquran.online" className="text-sky-400 font-mono font-bold hover:underline">
                support@yaqeenalquran.online
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
