import path from "path";
import os from "os";

// ═══════════════════════════════════════════════════════════
// كل الإعدادات القابلة للتغيير عبر متغيرات البيئة في مكان واحد
// ═══════════════════════════════════════════════════════════

export const PORT = parseInt(process.env.PORT || "7860", 10);
export const HOST = process.env.RENDER_HOST || "yousef891238-render-server.hf.space";

// مفتاح API — لو موجود، لازم أي طلب لـ /render أو /status يبعته في هيدر x-api-key
// لو فاضي، السيرفر يفضل مفتوح (مفيد للتطوير المحلي فقط، لازم يتحدد في الإنتاج)
export const API_KEY = process.env.RENDER_API_KEY || "";

// عدد الرندرات اللي تشتغل في نفس الوقت. رندرة الفيديو مكلفة (CPU/RAM)،
// لازم نحدد سقف عشان السيرفر مايقعش تحت ضغط طلبات متزامنة كتير.
export const RENDER_CONCURRENCY = parseInt(process.env.RENDER_CONCURRENCY || "2", 10);

// أقصى عدد طلبات رندرة يقدر نفس الـ IP يبعتها كل 15 دقيقة
export const RATE_LIMIT_MAX = parseInt(process.env.RATE_LIMIT_MAX || "20", 10);
export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

// أقصى عدد طلبات في الانتظار (غير اللي شغالين). أكتر من كده السيرفر يرد 503 بدل ما يتراكم.
export const MAX_QUEUE_SIZE = parseInt(process.env.MAX_QUEUE_SIZE || "20", 10);

// عدد الفريمات اللي بتترسم بالتوازي جوه الرندرة الواحدة (الافتراضي = عدد الـ CPU، بين 2 و 6)
export const FRAME_BATCH = parseInt(
  process.env.FRAME_BATCH || String(Math.min(6, Math.max(2, os.cpus().length))), 10
);

// إعدادات x264. ultrafast = أسرع رندرة (الافتراضي زي v23). veryfast قلّل حجم الملف للنص تقريباً في القياس
// (خصوصاً مع خلفية صورة/فيديو) مقابل ~+25% وقت. القيم تتغير من env بدون تعديل كود.
export const X264_PRESET = process.env.X264_PRESET || "ultrafast";
export const X264_CRF = process.env.X264_CRF || "23";
export const FFMPEG_THREADS = process.env.FFMPEG_THREADS || ""; // فاضي = اختيار FFmpeg التلقائي

// معدل الفريمات في الفيديو الناتج. 0 = سلوك v23 (FFmpeg بيطلّع 25fps). ممكن تحدد 30 لو عايز.
export const OUTPUT_FPS = parseInt(process.env.OUTPUT_FPS || "0", 10);

// مسارات /debug/* مقفولة افتراضياً. فعّلها بـ ENABLE_DEBUG=1 (وتتطلب API key لو متحدد).
// أقصى حجم فيديو بنحاول نرفعه لتليجرام: Bot API getFile بيفشل فوق 20MB (فـ /telegram-proxy بيرجع 404).
export const TELEGRAM_MAX_MB = parseInt(process.env.TELEGRAM_MAX_MB || "19", 10);

export const ENABLE_DEBUG = process.env.ENABLE_DEBUG === "1";

// أقصى حجم تحميل لأي ملف (ميجابايت) — يحمي الديسك من روابط ضخمة
export const MAX_DOWNLOAD_MB = parseInt(process.env.MAX_DOWNLOAD_MB || "400", 10);

// أقصى مساحة لكاش الخلفيات بالبايت (الافتراضي 1.5GB)
export const BG_CACHE_MAX_BYTES = parseInt(
  process.env.BG_CACHE_MAX_BYTES || String(Math.round(1.5 * 1024 * 1024 * 1024)),
  10
);

// نطاقات CORS إضافية مسموحة عبر متغير البيئة (مفصولة بفاصلة)
export const EXTRA_CORS_ORIGINS = (process.env.EXTRA_CORS_ORIGINS || "")
  .split(",").map(s => s.trim()).filter(Boolean);

// نطاقات إضافية مسموحة بدون تعديل الكود (مفصولة بفاصلة) — مفيد للاختبار المحلي
export const EXTRA_ALLOWED_DOMAINS = (process.env.EXTRA_ALLOWED_DOMAINS || "")
  .split(",").map(s => s.trim().toLowerCase()).filter(Boolean);

// يبقي نسخة الفيديو على السيرفر بعد الرفع لتليجرام (لحد ما التنظيف الدوري يمسحها).
// كان v23 بيمسحها فوراً فكان رابط /download يطلع 404 بعد النجاح.
export const KEEP_LOCAL_AFTER_TELEGRAM = process.env.KEEP_LOCAL_AFTER_TELEGRAM !== "0";

export const WIDTH = 720;
export const HEIGHT = 1280;

// إعدادات تليجرام للتخزين السحابي للفيديوهات
export const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "";
export const TELEGRAM_CHANNEL_ID = process.env.TELEGRAM_CHANNEL_ID || "";

export const RENDERS_DIR = path.resolve(os.tmpdir(), "renders_output");
export const FONTS_DIR = path.resolve(os.tmpdir(), "fonts_cache");
export const BG_CACHE_DIR = path.resolve(os.tmpdir(), "bg_cache");

// حدود صحة الطلب — تحمي السيرفر من طلبات ضخمة تعلّقه أو تستهلك الديسك
export const LIMITS = {
  MAX_VERSES: 1000,
  MAX_VERSE_TEXT_LEN: 2000,
  MAX_TRANSLATION_LEN: 2000,
  MAX_HANDLE_LEN: 60,
  MAX_SURAH_NAME_LEN: 120,
  MAX_RECITER_NAME_LEN: 150,
  MAX_DETOX_TITLE_LEN: 200,
  JOB_TTL_MS: 2 * 60 * 60 * 1000, // مدة بقاء الـ job في الذاكرة بعد اكتماله
  OUTPUT_TTL_MS: 2 * 60 * 60 * 1000, // مدة بقاء ملف الفيديو الناتج على الديسك
  BG_CACHE_MAX_FILES: 40, // أقصى عدد فيديوهات خلفية مخزّنة (LRU بسيط)
  BG_CACHE_MAX_BYTES,
  MAX_BACKGROUND_URLS: 30,
};

export const FONT_MAP = {
  "Amiri": "https://raw.githubusercontent.com/google/fonts/main/ofl/amiri/Amiri-Regular.ttf",
  "Amiri-Bold": "https://raw.githubusercontent.com/google/fonts/main/ofl/amiri/Amiri-Bold.ttf",
  "Noto Naskh Arabic": "https://raw.githubusercontent.com/google/fonts/main/ofl/notonaskharabic/NotoNaskhArabic%5Bwght%5D.ttf",
  "Scheherazade New": "https://raw.githubusercontent.com/google/fonts/main/ofl/scheherazadenew/ScheherazadeNew-Regular.ttf",
  "ScheherazadeNew-Bold": "https://raw.githubusercontent.com/google/fonts/main/ofl/scheherazadenew/ScheherazadeNew-Bold.ttf",
  "SurahNameV2": "https://raw.githubusercontent.com/yyyyyy12345612345-bit/uuu12/main/public/fonts/SurahNameV2.ttf",
  "BasmalahVer01": "https://raw.githubusercontent.com/yyyyyy12345612345-bit/uuu12/main/public/fonts/BasmalahVer01.ttf",
  "Lateef": "https://raw.githubusercontent.com/google/fonts/main/ofl/lateef/Lateef-Regular.ttf",
  "Cairo": "https://raw.githubusercontent.com/google/fonts/main/ofl/cairo/Cairo%5Bslnt%2Cwght%5D.ttf",
  "Tajawal": "https://raw.githubusercontent.com/google/fonts/main/ofl/tajawal/Tajawal-Regular.ttf",
  "Tajawal-ExtraBold": "https://raw.githubusercontent.com/google/fonts/main/ofl/tajawal/Tajawal-ExtraBold.ttf",
  "Reem Kufi": "https://raw.githubusercontent.com/google/fonts/main/ofl/reemkufi/ReemKufi%5Bwght%5D.ttf",
  "Lalezar": "https://raw.githubusercontent.com/google/fonts/main/ofl/lalezar/Lalezar-Regular.ttf",
  "Rakkas": "https://raw.githubusercontent.com/google/fonts/main/ofl/rakkas/Rakkas-Regular.ttf",
  "Mirza-Bold": "https://raw.githubusercontent.com/google/fonts/main/ofl/mirza/Mirza-Bold.ttf",
  "El Messiri": "https://raw.githubusercontent.com/google/fonts/main/ofl/elmessiri/ElMessiri%5Bwght%5D.ttf",
  "Almarai": "https://raw.githubusercontent.com/google/fonts/main/ofl/almarai/Almarai-Regular.ttf",
  "Almarai-ExtraBold": "https://raw.githubusercontent.com/google/fonts/main/ofl/almarai/Almarai-ExtraBold.ttf",
  "Aref Ruqaa": "https://raw.githubusercontent.com/google/fonts/main/ofl/arefruqaa/ArefRuqaa-Regular.ttf",
  "ArefRuqaa-Bold": "https://raw.githubusercontent.com/google/fonts/main/ofl/arefruqaa/ArefRuqaa-Bold.ttf",
  "Reem Kufi Fun": "https://raw.githubusercontent.com/google/fonts/main/ofl/reemkufifun/ReemKufiFun%5Bwght%5D.ttf",
  "Alexandria": "https://raw.githubusercontent.com/google/fonts/main/ofl/alexandria/Alexandria%5Bwght%5D.ttf",
  "Badeen Display": "https://raw.githubusercontent.com/google/fonts/main/ofl/badeendisplay/BadeenDisplay-Regular.ttf",
  "Oi": "https://raw.githubusercontent.com/google/fonts/main/ofl/oi/Oi-Regular.ttf",
  "Rubik": "https://raw.githubusercontent.com/google/fonts/main/ofl/rubik/Rubik%5Bwght%5D.ttf",
  "Montserrat": "https://raw.githubusercontent.com/google/fonts/main/ofl/montserrat/Montserrat%5Bwght%5D.ttf",
  "Montserrat-Black": "https://raw.githubusercontent.com/google/fonts/main/ofl/montserrat/Montserrat%5Bwght%5D.ttf",
  "Inter": "https://raw.githubusercontent.com/google/fonts/main/ofl/inter/Inter%5Bopsz%2Cwght%5D.ttf",
  "Anton": "https://raw.githubusercontent.com/google/fonts/main/ofl/anton/Anton-Regular.ttf",
  "Impact": "https://raw.githubusercontent.com/google/fonts/main/ofl/anton/Anton-Regular.ttf",
};

// أسماء بتستخدمها القوالب مش هي نفس الاسم الداخلي للخط — fontconfig بيحوّلها
export const FONT_ALIASES = {
  "Impact": "Anton",
  "Montserrat-Black": "Montserrat",
  "BasmalahVer01": "KFGQPC Basmalah",
  "SurahNameV2": "surah-name-v2",
};

export const ALLOWED_DOMAINS = [
  "everyayah.com", "quran.com", "cdn.islamic.network", "verses.quran.com",
  "quranicaudio.com", "mirrors.quranicaudio.com",
  "raw.githubusercontent.com", "github.com", "mp3quran.net",
  "server8.mp3quran.net", "server7.mp3quran.net", "server6.mp3quran.net",
  "server10.mp3quran.net", "server11.mp3quran.net", "server12.mp3quran.net",
  "ia800601.us.archive.org", "archive.org",
  "images.pexels.com", "videos.pexels.com", "images.unsplash.com",
  "pexels.com", "pixabay.com", "cdn.pixabay.com",
  "player.vimeo.com", "vimeo.com", "res.cloudinary.com", "cloudinary.com",
  "quranfonts.com", "dzcdn.net", "yaqeenalquran.online", "yaqeen-app.vercel.app"
];

export function isDomainAllowed(hostname) {
  const h = hostname.toLowerCase();
  return [...ALLOWED_DOMAINS, ...EXTRA_ALLOWED_DOMAINS].some(d => h === d || h.endsWith(`.${d}`));
}

export const SHEIKH_ASSETS = {
  minsh: {
    id: "minsh",
    nameAr: "الشيخ محمد صديق المنشاوي",
    nameEn: "Mohammad Siddiq Al-Minshawi",
    photoUrl: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782848606/%D9%85%D9%86%D8%B4%D8%A7%D9%88%D9%8A_filgf2.jpg",
    calligraphyUrl: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782885918/%D8%AA%D9%88%D9%82%D9%8A%D8%B9_%D8%A7%D9%84%D9%85%D9%86%D8%B4%D8%A7%D9%88%D9%8A_u3ytsf.png"
  },
  yasser: {
    id: "yasser",
    nameAr: "الشيخ ياسر الدوسري",
    nameEn: "Yasser Al-Dossary",
    photoUrl: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782863138/Sheikh_Yasser_Al_Dosari_qm0gsf.jpg",
    calligraphyUrl: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782887640/%D8%AA%D9%88%D9%82%D9%8A%D8%B9_%D9%8A%D8%A7%D8%B3%D8%B1_%D8%A7%D9%84%D8%AF%D9%88%D8%B3%D8%B1%D9%8A_pt1fbe.png"
  },
  husr: {
    id: "husr",
    nameAr: "الشيخ محمود خليل الحصري",
    nameEn: "Mahmoud Khalil Al-Husary",
    photoUrl: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782885361/%D8%A7%D9%84%D8%B4%D9%8A%D8%AE_%D8%A7%D9%84%D8%AD%D8%B5%D8%B1%D9%8A_vhdgba.jpg",
    calligraphyUrl: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782887638/%D8%AA%D9%88%D9%82%D9%8A%D8%B9_%D8%A7%D9%84%D8%AD%D8%B5%D8%B1%D9%8A_uaymqw.png"
  },
  basit: {
    id: "basit",
    nameAr: "الشيخ عبدالباسط عبدالصمد",
    nameEn: "Abdul Basit Abdul Samad",
    photoUrl: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782885144/%D8%B9%D8%A8%D8%AF_%D8%A7%D9%84%D8%A8%D8%A7%D8%B3%D8%B7_ykv3aw.jpg",
    calligraphyUrl: "https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782885233/%D8%AA%D9%88%D9%82%D9%8A%D8%B9_%D8%B9%D8%A8%D8%AF_%D8%A7%D9%84%D8%A8%D8%A7%D8%B3%D8%B7_m05p8o.png"
  },
  omar_diaa: {
    id: "omar_diaa",
    nameAr: "الشيخ عمر ضياء الدين",
    nameEn: "Omar Bn DiaaAldeen",
    photoUrl: "https://cdn-images.dzcdn.net/images/artist/184f40dccb738a6352d4ddcafeab0c0a/500x500-000000-80-0-0.jpg",
    calligraphyUrl: ""
  }
};

export function getSheikhAsset(reciterId) {
  const cleanId = reciterId || "";
  if (cleanId.includes("minsh")) return SHEIKH_ASSETS.minsh;
  if (cleanId.includes("yasser")) return SHEIKH_ASSETS.yasser;
  if (cleanId.includes("husr")) return SHEIKH_ASSETS.husr;
  if (cleanId.includes("basit")) return SHEIKH_ASSETS.basit;
  if (cleanId.includes("omar")) return SHEIKH_ASSETS.omar_diaa;
  return SHEIKH_ASSETS.minsh;
}
