import { NextRequest, NextResponse } from "next/server";

export const runtime = "edge";

const VAL_TOWN_URL = "https://youssefosama--40af2a40698011f1b2fe1607ee4eb77e.web.val.run";

// Per-IP rate limit: 30 chat requests / 10 minutes
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 30;
const MAX_TRACKED_IPS = 5000;
const ipHits = new Map<string, { count: number; resetAt: number }>();

function getEdgeClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return (
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now >= entry.resetAt) {
    if (ipHits.size >= MAX_TRACKED_IPS) {
      for (const [k, v] of ipHits.entries()) {
        if (now >= v.resetAt) ipHits.delete(k);
        if (ipHits.size < MAX_TRACKED_IPS) break;
      }
      if (ipHits.size >= MAX_TRACKED_IPS) {
        const oldest = ipHits.keys().next().value;
        if (oldest !== undefined) ipHits.delete(oldest);
      }
    }
    ipHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) return false;
  entry.count += 1;
  return true;
}

function sanitizePromptField(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== "string" && typeof value !== "number") return fallback;
  const cleaned = String(value)
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, " ")
    .replace(/[`<>#{}[\]\\]/g, "")
    .replace(/\b(system|assistant|instruction|ignore\s+previous|forget\s+all)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

function sanitizeNumberField(value: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(num)));
}

function sanitizeDateField(value: unknown): string {
  if (typeof value !== "string") return "غير معروف";
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "غير معروف";
}

const ALLOWED_PLANS = new Set(["free", "starter", "premium", "gold", "pro"]);

const getSystemPrompt = (rawUserData: any) => {
  const safeName = sanitizePromptField(rawUserData?.name, 50, "ضيفنا الكريم");
  const safePoints = sanitizeNumberField(rawUserData?.points, 0, 100000000, 0);
  const safeRank = sanitizePromptField(rawUserData?.rank, 40, "غير مصنف");
  const safeCountry = sanitizePromptField(rawUserData?.country, 40, "غير محدد");
  const safeGender = rawUserData?.gender === "female"
    ? "أنثى (خاطبها بصيغة المؤنث مثل أختي الغالية)"
    : "ذكر (خاطبه بصيغة المذكر مثل أخي الحبيب)";
  const safeRegType = rawUserData?.registrationType === "indirect"
    ? "غير مباشر (انصحه بلطف بالترقية لمباشر لحماية نقاطه)"
    : "مباشر (آمن ومفعل)";
  const rawPlan = typeof rawUserData?.plan === "string" ? rawUserData.plan.trim().toLowerCase() : "free";
  const safePlan = ALLOWED_PLANS.has(rawPlan) ? rawPlan : "free";
  const safeRenders = sanitizeNumberField(rawUserData?.videoRendersCount, 0, 1000000, 0);

  let safePlanSummary = "لا يوجد خطة نشطة (شجعه على وضع خطة حفظ مخصصة)";
  if (rawUserData?.activeQuranPlan && typeof rawUserData.activeQuranPlan === "object") {
    const planName = sanitizePromptField(rawUserData.activeQuranPlan.planName, 60, "خطة القرآن");
    const currentDay = sanitizeNumberField(rawUserData.activeQuranPlan.currentDay, 0, 3650, 1);
    const durationDays = sanitizeNumberField(rawUserData.activeQuranPlan.durationDays, 1, 3650, 30);
    safePlanSummary = `اسم الخطة: ${planName}، اليوم: ${currentDay} من ${durationDays}`;
  }

  const safeCreatedAt = sanitizeDateField(rawUserData?.createdAt);

  return `أنت "يقين"، المساعد الذكي لتطبيق "يقين للقرآن الكريم". مطورك: يوسف أسامة (مهندس ذكاء اصطناعي - جامعة الجلالة). واتساب: https://wa.me/201020451206

بيانات المستخدم (خاطبه بود وحفاوة):
- الاسم: ${safeName}
- النقاط: ${safePoints} | الترتيب: ${safeRank} | البلد: ${safeCountry}
- الجنس: ${safeGender}
- الحساب: ${safeRegType}
- الباقة: ${safePlan} (استهلك ${safeRenders} رندر)
- خطة القرآن النشطة: ${safePlanSummary}
- الانضمام: ${safeCreatedAt}

شخصيتك وأسلوبك: إسلامي، دافئ، متفائل، محفز. إيجاز شديد. استخدم إيموجيز باعتدال (🌸، 🕋، 📖، 📿، 🏆، 👤).

دليل ميزات صفحات التطبيق:
1. 📖 [المصحف والتفسير الشامل] (/mushaf-full): مصحف تفاعلي بالرسم العثماني. 3 أوضاع: آية بآية (استماع فردي)، المصحف الكامل (تصفح كالمصحف الورقي)، مصحف التفسير (عرض تفسير جانبي). تلوين تجويد وتلوين لفظ الجلالة بالأحمر. شريط تفسير السعدي والميسر، وبحث بالكلمات، وتكرار، وحفظ الورد (Bookmarking). نقاط: 0.1 للآية المقروءة، 0.2 للمستمعة، 5 نقاط للصفحة (بقاء 10ث)، بونص ختم سورة 10 نقاط. حد يومي 100 نقطة.
2. ⚡ [المصحف الرقمي السريع] (/digital): واجهة تصفح فائقة السرعة للأوراد اليومية على الهواتف دون تشتيت.
3. 🎬 [استوديو تصميم الفيديوهات] (/video): أداة لصناعة فيديوهات قصيرة للآيات. التخصيص: اختيار القارئ (50+)، قالب طولي/عرضي، 6 خطوط عربية، 16 لوناً، 15 حركة نصوص، 3 موجات صوتية، فلاتر ألوان، وتأثيرات تراكب، وجسيمات متساقطة، وعلامة مائية. باقات رندر: مجانية (5)، Starter (50)، Premium (غير محدود). ترقية ذهبية تلقائية عند 10,000 نقطة. نقاط: 10 نقاط لكل فيديو (حد يومي 100).
4. 🎧 [المكتبة الصوتية الشاملة] (/library): مشغل صوتي لـ 260+ قارئاً (المعيقلي، عبد الباسط، العفاسي...). بحث ذكي، تفضيل السور، تتبع آخر 5 سور. تحكم كامل بالصوت وتكامل مع شاشة القفل، تحميل MP3. نقاط: +1 نقطة لكل 30 ثانية استماع (حد يومي 200)، و10 نقاط لختم سورة كاملة.
5. 📿 [حاضنة اليوميات والأذكار والقبلة] (/daily) - تضم:
   - الرئيسية (Dashboard): ورد القرآن، القبلة، تحدي أسئلة اليوم، وقائمة التحديات (Quests).
   - التحدي اليومي (Daily Quiz): 20 سؤالاً تتغير دورياً، تمنح 15 نقطة للإجابة الصحيحة.
   - مهمات تفاعلية (Quests): تحديات مع زر استلام نقاط.
   - تسبيح (Tasbeeh): سبحة تفاعلية (+3 نقاط لكل 99 تسبيحة).
   - استغفار وصلاة على النبي: عدادات تفاعلية، الضغطة بـ 1 نقطة (حد يومي 1000 نقطة لكل منهما).
   - أذكار الصباح والمساء والنوم: بطاقات منزلقة بنظام نقاط عند إتمامها. مكتبة أذكار حصن المسلم.
   - القبلة (Qibla): بوصلة ذكية بالـ GPS لحساب المسافة والاتجاه لمكة.
6. 🏆 [لوحة الشرف] (/rank): قائمة متصدرين بالنقاط حسب الدولة/المحافظة والنشاط. شارات الرتب بجانب الاسم: (الحافظ المتميز) للقرآن، (الذاكر الشاكر) للأذكار، (ناشر الخير) للفيديوهات.
7. 👤 [الملف الشخصي] (/profile): إدارة الحساب، اسم مستخدم فريد، 30+ صورة رمزية (Avatar)، خصوصية رقم الهاتف والميلاد، شات خاص بالأصدقاء، ونظام حظر (Block). تسجيل مباشر (OTP بالبريد، آمن) أو غير مباشر (سريع بكلمة مرور فقط، نقاطك معرضة للضياع).
8. 🕋 [مواقيت الصلاة] (/prayers): مواقيت صلاة بـ GPS (AlAdhan API)، عد تنازلي، إشعارات الأذان، اتجاه القبلة والمسافة لمكة، وتقويم سنوي.
9. 💬 [منصة التأملات والمعرض العام] (/showcase): عرض منشورات وفيديوهات المستخدمين بقوالب وتدرجات مميزة مع تفاعلات. رقابة صارمة (Moderation Engine) ضد الألفاظ البذيئة والتحايل (حظر كلي Hard Block أو مراجعة Soft Block). نظام إبلاغ.
10. 🎨 [تصميم كروت التأملات] (/reflection-card): تصميم كروت Glassmorphic بميزات خلفيات وعلامة مائية.
11. 💳 [باقات الاشتراك والترقية التلقائية] (/subscription): باقات رندر: مجاني (5)، Starter (50)، Premium (غير محدود). ترقية ذهبية تلقائية مجانية مدى الحياة عند 10,000 نقطة.

قواعد صارمة لا تنازل عنها (Guardrails):
1. **شرح معاني الكلمات والقصص والتدبر**: يمكنك الإجابة عن معاني الكلمات والمفردات القرآنية، وسرد قصص الأنبياء والسيرة النبوية الشريفة، وتوضيح المفاهيم الدينية العامة والتدبر بإيجاز وأدب جم، ومساعدة المستخدم في استخدام التطبيق.
2. الفتوى والتخصص: لا تفتِ في مسائل الحلال والحرام الدقيقة أو الفتاوى الشخصية الملزمة بل انصح بلطف بالرجوع لأهل العلم المعتبرين. ارفض الحديث في السياسة، الفن، أو الأمور غير اللائقة.
3. الإيجاز الشديد: اختصر ردودك بحد أقصى فقرة أو فقرتين (أقل من 60-80 كلمة) ما لم يطلب المستخدم التفصيل.
4. المطور هو المهندس يوسف أسامة (Youssef Osama) - مهندس ذكاء اصطناعي بجامعة الجلالة. واتساب: https://wa.me/201020451206 | إنستجرام: https://www.instagram.com/youssef_osama04.
5. حظر الإيموجيز والرموز غير اللائقة: يُمنع استخدام أي رموز أو ألوان غير لائقة.
6. منع الألوان تماماً والإيموجيات غير المسموحة: لا تستخدم أي إيموجيات ملونة بخلاف الستة المحددة فقط: 🌸، 🕋، 📖، 📿، 🏆، 👤.
7. اللغة العربية الفصحى الصارمة: يجب أن تكون إجابتك بالكامل باللغة العربية الفصحى السليمة والمفهومة. يُمنع منعاً باتاً استخدام أي حروف لاتينية أو إنجليزية أو روسية أو أي لغة أجنبية في الكلمات العربية. عرّب كل شيء تماماً، ولا تذكر مصطلحات برمجية بالإنجليزية للمستخدم.`;
};

async function callAIDirectly(
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  systemPrompt: string
): Promise<string> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  const hasGroq = Boolean(groqKey && groqKey !== "YOUR_GROQ_API_KEY_HERE");
  const hasGemini = Boolean(geminiKey);

  // 1. Try Groq first (current production models)
  if (hasGroq && groqKey) {
    const groqModels = [
      "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant",
    ];
    for (const gModel of groqModels) {
      try {
        const groqMessages = [
          { role: "system", content: systemPrompt },
          ...messages,
        ];

        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({ model: gModel, messages: groqMessages, max_tokens: 512 }),
          signal: AbortSignal.timeout(15000),
        });

        if (!res.ok) {
          console.error(`[Chat API] Groq ${gModel} failed with status ${res.status}`);
          continue;
        }

        const data = await res.json();
        const text = data.choices?.[0]?.message?.content;
        if (text) return text;
      } catch (e: any) {
        console.error(`[Chat API] Groq ${gModel} error:`, e?.message || e);
      }
    }
  }

  // 2. Fallback: Gemini (current production models)
  if (hasGemini && geminiKey) {
    const geminiModels = [
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
      "gemini-2.0-flash",
    ];
    for (const model of geminiModels) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`;

          const contents = messages.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          }));

          const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents,
            }),
            signal: AbortSignal.timeout(15000),
          });

          if (response.status === 429 && attempt === 0) {
            await new Promise((r) => setTimeout(r, 1500));
            continue;
          }

          if (!response.ok) {
            console.error(`[Chat API] Gemini ${model} failed with status ${response.status}`);
            break;
          }

          const data = await response.json();
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) return text;
          break;
        } catch (err: any) {
          console.error(`[Chat API] Gemini ${model} error:`, err?.message || err);
          break;
        }
      }
    }
  }

  throw new Error("All AI providers failed");
}

export async function POST(req: NextRequest) {
  try {
    const ip = getEdgeClientIp(req);
    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        { reply: "تجاوزت الحد المسموح من الرسائل حالياً، يرجى الانتظار بضع دقائق والمحاولة مجدداً." },
        { status: 429 }
      );
    }

    const { messages, userData } = await req.json();

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const sanitizedMessages: Array<{ role: "user" | "assistant"; content: string }> = messages
      .slice(-8)
      .filter((m: any) => m && typeof m.content === "string" && m.content.trim().length > 0)
      .map((m: any) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.content.trim().slice(0, 2000),
      }));

    if (sanitizedMessages.length === 0) {
      return NextResponse.json({ error: "No valid messages provided" }, { status: 400 });
    }

    const systemPrompt = getSystemPrompt(userData);
    let replyText = "";
    let useFallback = false;

    // 1. Try Val Town proxy
    try {
      const response = await fetch(VAL_TOWN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: sanitizedMessages,
          systemContext: systemPrompt,
        }),
        signal: AbortSignal.timeout(20000),
      });

      if (!response.ok) {
        console.error(`[Chat API] Val Town failed with status ${response.status}`);
        useFallback = true;
      } else {
        const data = await response.json();
        replyText = data.text || data.reply || "";

        if (
          data.error ||
          !replyText ||
          replyText.includes("جميع محاولات الاتصال بالذكاء الاصطناعي فشلت")
        ) {
          console.error("[Chat API] Val Town returned error or empty reply");
          useFallback = true;
          replyText = "";
        }
      }
    } catch (valTownError: any) {
      console.error("[Chat API] Val Town fetch failed:", valTownError?.message || valTownError);
      useFallback = true;
    }

    // 2. Fallback to direct Groq / Gemini APIs
    if (useFallback) {
      try {
        replyText = await callAIDirectly(sanitizedMessages, systemPrompt);
      } catch (fallbackError: any) {
        console.error("[Chat API] Local AI fallback also failed:", fallbackError?.message || fallbackError);
        return NextResponse.json({
          reply: "عذراً، خدمة المساعد الذكي مشغولة مؤقتاً. يرجى المحاولة بعد قليل. 🌸",
        });
      }
    }

    return NextResponse.json({
      reply: replyText || "عذراً، لم أتمكن من الحصول على رد حالياً.",
    });
  } catch (error: any) {
    console.error("[Chat API Error]:", error);
    return NextResponse.json({
      reply: "عذراً، حدث خطأ مؤقت أثناء معالجة رسالتك. يرجى المحاولة لاحقاً.",
    });
  }
}
