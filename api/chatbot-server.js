import express from 'express';
import cors from 'cors';
import { GoogleGenAI } from '@google/genai';

const app = express();

// Strict CORS allowlist
const CANONICAL_APP_ORIGIN = (process.env.NEXT_PUBLIC_APP_URL || 'https://yaqeenalquran.online').replace(/\/+$/, '');
const EXACT_ALLOWED_ORIGINS = new Set([
  CANONICAL_APP_ORIGIN,
  'https://yaqeenalquran.online',
  'http://localhost:3000',
  'https://localhost',
  'capacitor://localhost',
]);

function isAllowedCorsOrigin(origin) {
  if (!origin) return true; // allow non-browser/server-to-server requests
  const normalized = origin.trim().replace(/\/+$/, '');
  if (EXACT_ALLOWED_ORIGINS.has(normalized)) return true;
  try {
    const parsed = new URL(normalized);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'yaqeenalquran.online' || parsed.hostname.endsWith('.yaqeenalquran.online'))
    );
  } catch {
    return false;
  }
}

app.use(
  cors({
    origin(origin, callback) {
      if (isAllowedCorsOrigin(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));

// ===== CONFIG =====
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = 'gemini-2.5-flash';
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

const SYSTEM_PROMPT = `
أنت "مُساعِد القرآن" - مساعد ذكي متخصص في القرآن الكريم والعلوم الإسلامية.
أسلوبك: ودود، عميق، مستند للدليل، بالعربية الفصحى المبسطة.

قواعدك:
1. استند دائماً للقرآن الكريم والسنة الصحيحة
2. اذكر المصدر (سورة/آية، حديث/راوي) عند الإجابة
3. إذا لم تعرف، قل "الله أعلم" ولا تخمن
4. كن مختصراً لكن مفيداً
5. راعِ آداب الحديث عن الدين

بياناتك المتاحة:
- القرآن الكريم كامل (نص، ترجمة، تفسير)
- الأحاديث الصحيحة (البخاري، مسلم، السنن)
- تفسير ابن كثير، السعدي، الجلالين
- مواقيت الصلاة، القبلة، الأذكار
`;

// ===== QURAN DATA HELPER =====
const SURAH_NAMES = [
  "الفاتحة", "البقرة", "آل عمران", "النساء", "المائدة", "الأنعام", "الأعراف",
  "الأنفال", "التوبة", "يونس", "هود", "يوسف", "الرعد", "إبراهيم", "الحجر",
  "النحل", "الإسراء", "الكهف", "مريم", "طه", "الأنبياء", "الحج", "المؤمنون",
  "النور", "الفرقان", "الشعراء", "النمل", "القصص", "العنكبوت", "الروم",
  "لقمان", "السجدة", "الأحزاب", "سبأ", "فاطر", "يس", "الصافات", "ص", "الزمر",
  "غافر", "فصلت", "الشورى", "الزخرف", "الدخان", "الجاثية", "الأحقاف", "محمد",
  "الفتح", "الحجرات", "ق", "الذاريات", "الطور", "النجم", "القمر", "الرحمن",
  "الواقعة", "الحديد", "المجادلة", "الحشر", "الممتحنة", "الصف", "الجمعة",
  "المنافقون", "التغابن", "الطلاق", "التحريم", "الملك", "القلم", "الحاقة",
  "المعارج", "نوح", "الجن", "المزمل", "المدثر", "القيامة", "الإنسان", "المرسلات",
  "النبأ", "النازعات", "عبس", "التكوير", "الإنفطار", "المطففين", "الإنشقاق",
  "البروج", "الطارق", "الأعلى", "الغاشية", "الفجر", "البلد", "الشمس", "الليل",
  "الضحى", "الشرح", "التين", "العلق", "القدر", "البينة", "الزلزلة", "العاديات",
  "القارعة", "التكاثر", "العصر", "الهمزة", "الفيل", "قريش", "الماعون", "الكوثر",
  "الكافرون", "النصر", "المسد", "الإخلاص", "الفلق", "الناس"
];

function buildQuranContext() {
  return `
مرجع سريع:
- السور: ${SURAH_NAMES.length} سورة
- للآيات: اذكر رقم السورة والآية (مثال: 2:255 لآية الكرسي)
- للتفسير: اذكر اسم المفسر (ابن كثير، السعدي، الجلالين)
- للأحاديث: اذكر المصدر (البخاري، مسلم، الترمذي، إلخ)
`;
}

// ===== CHAT ENDPOINT =====
app.post('/api/chat', async (req, res) => {
  try {
    const msgText = req.body.message || req.body.prompt || '';
    const { history = [] } = req.body;

    if (!msgText || typeof msgText !== 'string') {
      return res.status(400).json({ error: 'الرسالة مطلوبة' });
    }

    // Build conversation history (SYSTEM_PROMPT is passed solely via config.systemInstruction)
    const contents = [];
    const recentHistory = Array.isArray(history) ? history.slice(-10) : [];
    for (const msg of recentHistory) {
      const text = msg?.content || msg?.prompt || msg?.text;
      if (typeof text === 'string' && text.trim()) {
        contents.push({
          role: msg.role === 'user' ? 'user' : 'model',
          parts: [{ text: text.trim().slice(0, 2000) }],
        });
      }
    }

    const enrichedMessage = `${msgText.trim().slice(0, 2000)}\n\n---\nسياق القرآن:\n${buildQuranContext()}`;
    contents.push({ role: 'user', parts: [{ text: enrichedMessage }] });

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents,
      config: {
        temperature: 0.7,
        topP: 0.9,
        maxOutputTokens: 1500,
        systemInstruction: SYSTEM_PROMPT,
      },
    });

    const reply = response.text || '';

    const ayahMatches = reply.match(/(\d+:\d+)/g);
    const surahMatches = reply.match(/سورة\s+([\u0600-\u06FF]+)/g);

    res.json({
      success: true,
      text: reply,
      reply,
      meta: {
        quranRefs: ayahMatches || [],
        surahRefs: surahMatches || [],
        timestamp: Date.now(),
      },
    });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({
      error: 'حدث خطأ في المعالجة',
      text: null,
    });
  }
});

// ===== QURAN SEARCH ENDPOINT =====
app.get('/api/quran/search', async (req, res) => {
  try {
    const { q } = req.query;

    if (!q || typeof q !== 'string') {
      return res.status(400).json({ error: 'معامل البحث مطلوب' });
    }

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `ابحث في القرآن عن: "${q.trim().slice(0, 200)}".
أرجع النتائج بصيغة JSON:
{
  "results": [
    {"surah": رقم السورة, "ayah": رقم الآية, "text": "نص الآية", "surahName": "اسم السورة"}
  ]
}
ابحث في النص العربي والترجمة والمعنى.`,
            },
          ],
        },
      ],
      config: {
        temperature: 0.3,
        maxOutputTokens: 2000,
        responseMimeType: 'application/json',
      },
    });

    let results = [];
    try {
      results = JSON.parse(response.text || '{}').results || [];
    } catch {
      results = [];
    }

    res.json({ success: true, query: q, results });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: 'خطأ في البحث' });
  }
});

// ===== TAFSIR ENDPOINT =====
app.get('/api/quran/tafsir', async (req, res) => {
  try {
    const { surah, ayah, tafsir = 'saadi' } = req.query;

    if (!surah || !ayah) {
      return res.status(400).json({ error: 'رقم السورة والآية مطلوبان' });
    }

    const surahNum = parseInt(String(surah), 10);
    const ayahNum = parseInt(String(ayah), 10);
    if (!Number.isInteger(surahNum) || surahNum < 1 || surahNum > 114 || !Number.isInteger(ayahNum) || ayahNum < 1 || ayahNum > 286) {
      return res.status(400).json({ error: 'رقم السورة أو الآية غير صالح' });
    }

    const tafsirNames = {
      saadi: 'تفسير السعدي',
      kathir: 'تفسير ابن كثير',
      jalalayn: 'تفسير الجلالين',
      tabari: 'تفسير الطبري',
    };

    const chosenTafsir = tafsirNames[String(tafsir)] || tafsirNames.saadi;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `اكتب تفسير الآية ${surahNum}:${ayahNum} بـ ${chosenTafsir}.
اجعل التفسير واضحاً، مختصراً، ومفيداً للمسلم العادي.
اذكر الفوائد والعبر إن وجدت.`,
            },
          ],
        },
      ],
      config: { temperature: 0.5, maxOutputTokens: 1500 },
    });

    res.json({
      success: true,
      surah: surahNum,
      ayah: ayahNum,
      tafsir: chosenTafsir,
      text: response.text,
    });
  } catch (error) {
    console.error('Tafsir error:', error);
    res.status(500).json({ error: 'خطأ في جلب التفسير' });
  }
});

// ===== HEALTH CHECK =====
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Quran Chatbot API',
    timestamp: Date.now(),
    gemini: !!GEMINI_API_KEY,
  });
});

// ===== START SERVER =====
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Quran Chatbot API running on port ${PORT}`);
  console.log(`📡 Health: http://localhost:${PORT}/health`);
});

export default app;
