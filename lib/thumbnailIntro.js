import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import sharp from "sharp";
import { WIDTH, HEIGHT, BG_CACHE_DIR } from "../config.js";
import { downloadFile } from "./security.js";
import { escapeXml } from "./svgUtils.js";
import { ensureFont } from "./fonts.js";
import { ffmpeg, threadArgs } from "./ffmpeg.js";
import { logger } from "./logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_PUBLIC_THUMBS_DIR = path.resolve(__dirname, "../public/thumbnails");
const THUMB_SCENE_CACHE_DIR = path.resolve(BG_CACHE_DIR, "thumb_scenes");
if (!fs.existsSync(THUMB_SCENE_CACHE_DIR)) fs.mkdirSync(THUMB_SCENE_CACHE_DIR, { recursive: true });
const SCENE_BASE_URLS = [
  "https://yaqeenalquran.online/thumbnails",
  "https://raw.githubusercontent.com/yyyyyy12345612345-bit/uuu12/main/public/thumbnails",
];
const sl = (s) => s.replace(/\\/g, "/");

// Optional native Skia + HarfBuzz renderer (@napi-rs/canvas) for razor-sharp authentic Arabic calligraphy
let napiCanvasMod = null;
const registeredCanvasFonts = new Set();

async function getCanvasModule() {
  if (napiCanvasMod !== null) return napiCanvasMod || null;
  try {
    napiCanvasMod = await import("@napi-rs/canvas");
  } catch (err) {
    logger.warn("napi_canvas_unavailable_fallback_svg", { error: err.message });
    napiCanvasMod = false;
  }
  return napiCanvasMod || null;
}

function registerCanvasFontOnce(GlobalFonts, fontObj, aliasName) {
  if (!GlobalFonts || !fontObj?.path || !fs.existsSync(fontObj.path)) return false;
  if (registeredCanvasFonts.has(aliasName)) return true;
  try {
    GlobalFonts.registerFromPath(fontObj.path, aliasName);
    registeredCanvasFonts.add(aliasName);
    return true;
  } catch (err) {
    logger.warn("canvas_font_register_failed", { aliasName, path: fontObj.path, error: err.message });
    return false;
  }
}

/**
 * 12 custom-generated nostalgic & sacred viral scenes paired with 6 authentic Arabic calligraphy styles:
 * Egyptian Living Room, Open Balcony Shutters, Vintage Cassette Boombox, Painterly Meadow,
 * Rainy Arab Window, Mamluk Mosque Dawn, Vintage Dawn Radio, Twilight Rooftop Fanous,
 * Makkah Kaaba Golden Dawn, Madinah Green Dome Twilight, Old Cairo 1970s Mashrabiya, Arabian Desert Stars.
 */
export const VIRAL_THUMBNAIL_PRESETS = [
  {
    id: "living-room",
    file: "living-room.jpg",
    style: "classic_calligraphy",
    accentColor: "#E8CFA0",
    nameAr: "صالة بيت العيلة (كلاسيك)",
    group: "egypt_classic",
  },
  {
    id: "balcony-sunset",
    file: "balcony-sunset.jpg",
    style: "balcony_mint_bold",
    accentColor: "#B4E293",
    nameAr: "شيش البلكونة والغروب",
    group: "egypt_classic",
  },
  {
    id: "cassette-boombox",
    file: "cassette-boombox.jpg",
    style: "retro_cassette_3d",
    accentColor: "#FFF5B8",
    nameAr: "راديو الكاسيت القديم 3D",
    group: "egypt_classic",
  },
  {
    id: "knight-meadow",
    file: "knight-meadow.jpg",
    style: "painterly_meadow_gold",
    accentColor: "#FFF099",
    nameAr: "مرج الأزهار (سكينة)",
    group: "khashia_nature",
  },
  {
    id: "rainy-window",
    file: "rainy-window.jpg",
    style: "retro_cassette_3d",
    accentColor: "#FFEAA8",
    nameAr: "شباك المطر والفانوس",
    group: "khashia_nature",
  },
  {
    id: "mosque-dawn",
    file: "mosque-dawn.jpg",
    style: "classic_calligraphy",
    accentColor: "#F2D79B",
    nameAr: "فناء المسجد الأثري فجراً",
    group: "haramain_mosque",
  },
  {
    id: "dawn-radio",
    file: "dawn-radio.jpg",
    style: "balcony_mint_bold",
    accentColor: "#FFE6B5",
    nameAr: "الراديو القديم والصباح",
    group: "egypt_classic",
  },
  {
    id: "twilight-terrace",
    file: "twilight-terrace.jpg",
    style: "painterly_meadow_gold",
    accentColor: "#FFE99C",
    nameAr: "السطح والهلال ليلاً",
    group: "khashia_nature",
  },
  {
    id: "makkah-golden-dawn",
    file: "makkah-golden-dawn.jpg",
    style: "haram_royal_gold",
    accentColor: "#F8DE97",
    nameAr: "الكعبة والمسجد الحرام فجراً",
    group: "haramain_makkah",
  },
  {
    id: "medina-green-dome",
    file: "medina-green-dome.jpg",
    style: "haram_emerald_glow",
    accentColor: "#A9E8B8",
    nameAr: "المسجد النبوي والقبة الخضراء",
    group: "haramain_madinah",
  },
  {
    id: "old-cairo-window",
    file: "old-cairo-window.jpg",
    style: "retro_cassette_3d",
    accentColor: "#FFEBB0",
    nameAr: "مشربية القاهرة 1970 والمبخرة",
    group: "egypt_classic",
  },
  {
    id: "desert-night-stars",
    file: "desert-night-stars.jpg",
    style: "painterly_meadow_gold",
    accentColor: "#FFE28A",
    nameAr: "ليالي الصحراء والنجوم والفانوس",
    group: "khashia_nature",
  },
];

// Authentic vocalized (Tashkeel) Surah titles for calligraphic styles (like Reference #1: سُورَةُ البَقَرَةِ)
const TASHKEEL_SURAH_MAP = {
  "الفاتحة": "سُورَةُ الفَاتِحَةِ",
  "البقرة": "سُورَةُ البَقَرَةِ",
  "آل عمران": "سُورَةُ آلِ عِمْرَانَ",
  "النساء": "سُورَةُ النِّسَاءِ",
  "المائدة": "سُورَةُ المَائِدَةِ",
  "الأنعام": "سُورَةُ الأَنْعَامِ",
  "الأعراف": "سُورَةُ الأَعْرَافِ",
  "الأنفال": "سُورَةُ الأَنْفَالِ",
  "التوبة": "سُورَةُ التَّوْبَةِ",
  "يونس": "سُورَةُ يُونُسَ",
  "هود": "سُورَةُ هُودٍ",
  "يوسف": "سُورَةُ يُوسُفَ",
  "الرعد": "سُورَةُ الرَّعْدِ",
  "إبراهيم": "سُورَةُ إِبْرَاهِيمَ",
  "ابراهيم": "سُورَةُ إِبْرَاهِيمَ",
  "الحجر": "سُورَةُ الحِجْرِ",
  "النحل": "سُورَةُ النَّحْلِ",
  "الإسراء": "سُورَةُ الإِسْرَاءِ",
  "الكهف": "سُورَةُ الكَهْفِ",
  "مريم": "سُورَةُ مَرْيَمَ",
  "طه": "سُورَةُ طَهَ",
  "الأنبياء": "سُورَةُ الأَنْبِيَاءِ",
  "الحج": "سُورَةُ الحَجِّ",
  "المؤمنون": "سُورَةُ المُؤْمِنُونَ",
  "النور": "سُورَةُ النُّورِ",
  "الفرقان": "سُورَةُ الفُرْقَانِ",
  "الشعراء": "سُورَةُ الشُّعَرَاءِ",
  "النمل": "سُورَةُ النَّمْلِ",
  "القصص": "سُورَةُ القَصَصِ",
  "العنكبوت": "سُورَةُ العَنْكَبُوتِ",
  "الروم": "سُورَةُ الرُّومِ",
  "لقمان": "سُورَةُ لُقْمَانَ",
  "السجدة": "سُورَةُ السَّجْدَةِ",
  "الأحزاب": "سُورَةُ الأَحْزَابِ",
  "سبأ": "سُورَةُ سَبَإٍ",
  "فاطر": "سُورَةُ فَاطِرٍ",
  "يس": "سُورَةُ يَس",
  "الصافات": "سُورَةُ الصَّافَّاتِ",
  "ص": "سُورَةُ ص",
  "الزمر": "سُورَةُ الزُّمَرِ",
  "غافر": "سُورَةُ غَافِرٍ",
  "فصلت": "سُورَةُ فُصِّلَتْ",
  "الشورى": "سُورَةُ الشُّورَى",
  "الزخرف": "سُورَةُ الزُّخْرُفِ",
  "الدخان": "سُورَةُ الدُّخَانِ",
  "الجاثية": "سُورَةُ الجَاثِيَةِ",
  "الأحقاف": "سُورَةُ الأَحْقَافِ",
  "محمد": "سُورَةُ مُحَمَّدٍ",
  "الفتح": "سُورَةُ الفَتْحِ",
  "الحجرات": "سُورَةُ الحُجُرَاتِ",
  "ق": "سُورَةُ ق",
  "الذاريات": "سُورَةُ الذَّارِيَاتِ",
  "الطور": "سُورَةُ الطُّورِ",
  "النجم": "سُورَةُ النَّجْمِ",
  "القمر": "سُورَةُ القَمَرِ",
  "الرحمن": "سُورَةُ الرَّحْمَنِ",
  "الواقعة": "سُورَةُ الوَاقِعَةِ",
  "الحديد": "سُورَةُ الحَدِيدِ",
  "المجادلة": "سُورَةُ المُجَادَلَةِ",
  "الحشر": "سُورَةُ الحَشْرِ",
  "الممتحنة": "سُورَةُ المُمْتَحَنَةِ",
  "الصف": "سُورَةُ الصَّفِّ",
  "الجمعة": "سُورَةُ الجُمُعَةِ",
  "المنافقون": "سُورَةُ المُنَافِقُونَ",
  "التغابن": "سُورَةُ التَّغَابُنِ",
  "الطلاق": "سُورَةُ الطَّلَاقِ",
  "التحريم": "سُورَةُ التَّحْرِيمِ",
  "الملك": "سُورَةُ المُلْكِ",
  "القلم": "سُورَةُ القَلَمِ",
  "الحاقة": "سُورَةُ الحَاقَّةِ",
  "المعارج": "سُورَةُ المَعَارِجِ",
  "نوح": "سُورَةُ نُوحٍ",
  "الجن": "سُورَةُ الجِنِّ",
  "المزمل": "سُورَةُ المُزَّمِّلِ",
  "المدثر": "سُورَةُ المُدَّثِّرِ",
  "القيامة": "سُورَةُ القِيَامَةِ",
  "الإنسان": "سُورَةُ الإِنْسَانِ",
  "المرسلات": "سُورَةُ المُرْسَلَاتِ",
  "النبأ": "سُورَةُ النَّبَإِ",
  "النازعات": "سُورَةُ النَّازِعَاتِ",
  "عبس": "سُورَةُ عَبَسَ",
  "التكوير": "سُورَةُ التَّكْوِيرِ",
  "الانفطار": "سُورَةُ الانْفِطَارِ",
  "المطففين": "سُورَةُ المُطَفِّفِينَ",
  "الانشقاق": "سُورَةُ الانْشِقَاقِ",
  "البروج": "سُورَةُ البُرُوجِ",
  "الطارق": "سُورَةُ الطَّارِقِ",
  "الأعلى": "سُورَةُ الأَعْلَى",
  "الغاشية": "سُورَةُ الغَاشِيَةِ",
  "الفجر": "سُورَةُ الفَجْرِ",
  "البلد": "سُورَةُ البَلَدِ",
  "الشمس": "سُورَةُ الشَّمْسِ",
  "الليل": "سُورَةُ اللَّيْلِ",
  "الضحى": "سُورَةُ الضُّحَى",
  "الشرح": "سُورَةُ الشَّرْحِ",
  "التين": "سُورَةُ التِّينِ",
  "العلق": "سُورَةُ العَلَقِ",
  "القدر": "سُورَةُ القَدْرِ",
  "البينة": "سُورَةُ البَيِّنَةِ",
  "الزلزلة": "سُورَةُ الزَّلْزَلَةِ",
  "العاديات": "سُورَةُ العَادِيَاتِ",
  "القارعة": "سُورَةُ القَارِعَةِ",
  "التكاثر": "سُورَةُ التَّكَاثُرِ",
  "العصر": "سُورَةُ العَصْرِ",
  "الهمزة": "سُورَةُ الهُمَزَةِ",
  "الفيل": "سُورَةُ الفِيلِ",
  "قريش": "سُورَةُ قُرَيْشٍ",
  "الماعون": "سُورَةُ المَاعُونِ",
  "الكوثر": "سُورَةُ الكَوْثَرِ",
  "الكافرون": "سُورَةُ الكَافِرُونَ",
  "النصر": "سُورَةُ النَّصْرِ",
  "المسد": "سُورَةُ المَسَدِ",
  "الإخلاص": "سُورَةُ الإِخْلَاصِ",
  "الفلق": "سُورَةُ الفَلَقِ",
  "الناس": "سُورَةُ النَّاسِ",
};

// Fallback online scenic URLs if local assets folder were ever missing
export const THUMBNAIL_SCENIC_PHOTOS = [
  "https://images.pexels.com/photos/1537086/pexels-photo-1537086.jpeg?auto=compress&cs=tinysrgb&w=1920",
  "https://images.pexels.com/photos/2826415/pexels-photo-2826415.jpeg?auto=compress&cs=tinysrgb&w=1920",
  "https://images.pexels.com/photos/3214995/pexels-photo-3214995.jpeg?auto=compress&cs=tinysrgb&w=1920",
];

function hashSeed(input) {
  let h = 2166136261;
  const s = String(input || "yaqeen");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Smart Sheikh-to-Scene matching: matches each Sheikh's school/identity/country
 * to the most authentic nostalgic or sacred scene pool.
 */
export function pickPresetForReciter({
  reciterName = "",
  reciterId = "",
  reciterCountry = "",
  surahName = "",
  isWide = false,
  requestedPresetId = "",
} = {}) {
  const req = String(requestedPresetId || "").trim().toLowerCase();
  if (req && req !== "auto" && req !== "smart_sheikh") {
    const exact = VIRAL_THUMBNAIL_PRESETS.find((p) => p.id === req || p.style === req);
    if (exact) return exact;
  }

  const hay = `${reciterName} ${reciterId} ${reciterCountry}`.toLowerCase();
  const seed = `${surahName}|${reciterName}|${reciterId}|${isWide ? "16:9" : "9:16"}`;

  const isMadinah = /البدير|budair|القاسم|qasim|الحذيفي|hudhaify|محمد أيوب|ayyoub|القرافي|qarafi|الجهني|juhany/.test(hay);
  const isMakkahSaudi = /السديس|sudais|الدوسري|dossary|المعيقلي|muaiqly|الشريم|shuraim|القطامي|qatami|الغامدي|ghamdi|علي جابر|القحطاني|qahtani|المحيسني|muhaisni|المطرود|matroud|سهل ياسين|الزامل|المهنا|العصيمي|الحارثي|برهجي|الدغريري|الشهري|البدر|الزبيدي|ابن عون|السعودية|saudi/.test(hay);
  const isEgyptClassic = /المنشاوي|minsh|الحصري|husr|عبد\s*الباسط|عبدالباسط|basit|الطبلاوي|tablawi|البنا|banna|مصطفى إسماعيل|العلاقمي|alaqmi|ياسر سلامة|salamah|السويسي|suesy|حسن صالح|hassan_saleh|اللاهوني|lahouni|الواعر|waer|أحمد عامر|amer|مصر|egypt/.test(hay);

  let poolIds;
  if (isMadinah) {
    poolIds = ["medina-green-dome", "makkah-golden-dawn", "mosque-dawn", "twilight-terrace"];
  } else if (isMakkahSaudi) {
    poolIds = ["makkah-golden-dawn", "medina-green-dome", "desert-night-stars", "mosque-dawn"];
  } else if (isEgyptClassic) {
    poolIds = ["living-room", "old-cairo-window", "cassette-boombox", "balcony-sunset", "dawn-radio", "mosque-dawn"];
  } else {
    poolIds = ["desert-night-stars", "knight-meadow", "rainy-window", "twilight-terrace", "old-cairo-window", "balcony-sunset"];
  }

  const chosenId = poolIds[hashSeed(seed) % poolIds.length];
  return VIRAL_THUMBNAIL_PRESETS.find((p) => p.id === chosenId) || VIRAL_THUMBNAIL_PRESETS[0];
}

export function pickViralPreset(seed = "", requestedPresetId = "") {
  const req = String(requestedPresetId || "").trim().toLowerCase();
  if (req && req !== "auto" && req !== "smart_sheikh") {
    const exact = VIRAL_THUMBNAIL_PRESETS.find((p) => p.id === req || p.style === req);
    if (exact) return exact;
  }
  const idx = hashSeed(seed) % VIRAL_THUMBNAIL_PRESETS.length;
  return VIRAL_THUMBNAIL_PRESETS[idx];
}

function normalizeSurahTitle(raw, withTashkeel = false) {
  const clean = String(raw || "القرآن الكريم").replace(/\s+/g, " ").trim();
  if (!clean) return withTashkeel ? "القُرْآنُ الكَرِيمُ" : "القرآن الكريم";
  const bare = clean.replace(/^سورة\s+/, "").replace(/[\u064B-\u065F\u0670]/g, "").trim();
  if (withTashkeel && TASHKEEL_SURAH_MAP[bare]) {
    return TASHKEEL_SURAH_MAP[bare];
  }
  if (clean.startsWith("سورة") || clean.startsWith("سُورَةُ") || clean.startsWith("تلاوة") || clean.includes("القرآن")) {
    return clean;
  }
  return `سورة ${clean}`;
}

export function extractPunchyReciterName(raw) {
  let clean = String(raw || "")
    .replace(/\([^)]*\)/g, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/^(بصوت\s+)?(فضيلة\s+)?(القارئ\s+)?(الشيخ\s+)?(د\.\s*|الدكتور\s+)?/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) return "تلاوة خاشعة";

  const iconicMap = [
    [/المنشاوي/i, "المنشاوي"],
    [/الحصري/i, "الحصري"],
    [/عبد\s*الباسط|عبدالباسط/i, "عبد الباسط"],
    [/الطبلاوي/i, "الطبلاوي"],
    [/مصطفى\s*إسماعيل|مصطفي\s*اسماعيل/i, "مصطفى إسماعيل"],
    [/البنا/i, "محمود علي البنا"],
    [/العفاسي/i, "العفاسي"],
    [/الدوسري/i, "ياسر الدوسري"],
    [/السديس/i, "السديس"],
    [/المعيقلي/i, "ماهر المعيقلي"],
    [/القطامي/i, "ناصر القطامي"],
  ];
  for (const [re, label] of iconicMap) {
    if (re.test(clean)) return label;
  }

  const words = clean.split(" ").filter(Boolean);
  if (words.length <= 2) return clean;
  if (words[0] === "عبد" || words[0] === "أبو" || words[0] === "ابو") {
    return words.slice(0, 3).join(" ");
  }
  return words.slice(0, 2).join(" ");
}

/**
 * Dynamically fits Arabic font size using real Skia/HarfBuzz `ctx.measureText` so huge calligraphy
 * fills 78-84% of frame width cleanly without ever overflowing or looking tiny.
 */
function measureFitCanvasFont(ctx, text, fontFamily, startSize, maxWidthPx, minSize = 48) {
  let size = Math.round(startSize);
  while (size > minSize) {
    ctx.font = `${size}px "${fontFamily}"`;
    const m = ctx.measureText(text);
    if (m.width <= maxWidthPx) return size;
    size = Math.max(minSize, Math.floor(size * Math.min(0.92, maxWidthPx / Math.max(1, m.width))));
    if (size === minSize) break;
  }
  return minSize;
}

/**
 * Renders master-grade authentic Arabic calligraphy directly via Skia (@napi-rs/canvas)
 * with HarfBuzz shaping, true registered calligraphy TTFs (ArefRuqaaBold, Rakkas, AmiriBold,
 * AlmaraiExtraBold, MirzaBold, Lalezar), atmospheric radial contrast cushions, zero ugly boxes,
 * and refined calligraphic strokes matching the 10M-view YouTube aesthetic.
 */
async function renderCalligraphyOverlayCanvas({
  surahName,
  reciterName,
  style = "classic_calligraphy",
  accentColor = "#E8CFA0",
  isWide = false,
  width,
  height,
  fonts = {},
}) {
  const mod = await getCanvasModule();
  if (!mod) return null;

  const { createCanvas, GlobalFonts } = mod;

  // Register every downloaded authentic Arabic calligraphy font directly with Skia
  const fAmiriBold = registerCanvasFontOnce(GlobalFonts, fonts.amiriBold, "YaqeenAmiriBold") ? "YaqeenAmiriBold" : "serif";
  const fArefBold = registerCanvasFontOnce(GlobalFonts, fonts.arefRuqaaBold, "YaqeenArefBold") ? "YaqeenArefBold" : fAmiriBold;
  const fRakkas = registerCanvasFontOnce(GlobalFonts, fonts.rakkas, "YaqeenRakkas") ? "YaqeenRakkas" : fArefBold;
  const fAlmarai = registerCanvasFontOnce(GlobalFonts, fonts.almaraiExtraBold, "YaqeenAlmarai") ? "YaqeenAlmarai" : fAmiriBold;
  const fMirza = registerCanvasFontOnce(GlobalFonts, fonts.mirzaBold, "YaqeenMirza") ? "YaqeenMirza" : fAmiriBold;
  const fLalezar = registerCanvasFontOnce(GlobalFonts, fonts.lalezar, "YaqeenLalezar") ? "YaqeenLalezar" : fRakkas;

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;

  const cx = width / 2;
  const maxW = isWide ? width * 0.80 : width * 0.86;
  const surahPlain = normalizeSurahTitle(surahName, false);
  const surahTashkeel = normalizeSurahTitle(surahName, true);
  const reciter = extractPunchyReciterName(reciterName);
  // Ruqaa/Rakkas cascade diagonally on long multi-word names; keep them for short iconic names (<=10 chars)
  // and use horizontal-baseline calligraphy (MirzaBold / Lalezar / AmiriBold) for longer 2-word names!
  const isShortReciter = reciter.length <= 10 && !reciter.includes(" ");
  const reciterCalligFont = isShortReciter ? fArefBold : fMirza;
  const reciter3dFont = isShortReciter ? fRakkas : fLalezar;
  const reciterHaramFont = isShortReciter ? fRakkas : fMirza;

  const drawRadialCushion = (cy, innerColor, innerAlpha, outerAlpha = 0.36) => {
    const grad = ctx.createRadialGradient(cx, cy, width * 0.04, cx, cy, Math.max(width, height) * 0.62);
    grad.addColorStop(0, `rgba(${innerColor},${innerAlpha})`);
    grad.addColorStop(0.55, `rgba(${innerColor},${(innerAlpha * 0.42).toFixed(3)})`);
    grad.addColorStop(1, `rgba(4,3,2,${outerAlpha})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  };

  const drawMinimalBrandMark = () => {
    ctx.save();
    const bSize = isWide ? 44 : 32;
    const bY = isWide ? height - 56 : height - 220;
    ctx.font = `${bSize}px "${fArefBold}"`;
    ctx.shadowColor = "rgba(0,0,0,0.88)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = "rgba(255,252,240,0.92)";
    ctx.fillText("يقين", cx, bY);
    ctx.restore();
  };

  // ── STYLE 1: CLASSIC CALLIGRAPHY (Ref #1: Vocalized AmiriBold + delicate dark ink edge + warm gold ArefRuqaa reciter) ──
  if (style === "classic_calligraphy") {
    const surahY = isWide ? height * 0.44 : height * 0.41;
    drawRadialCushion(height * 0.50, "10,7,4", 0.42, 0.34);

    const sSize = measureFitCanvasFont(ctx, surahTashkeel, fAmiriBold, isWide ? 245 : 152, maxW, 64);
    const rSize = measureFitCanvasFont(ctx, reciter, reciterCalligFont, isWide ? 168 : 108, maxW * 0.85, 52);
    const reciterY = surahY + Math.round(sSize * 0.78 + (isWide ? 56 : 36));

    // Delicate dark calligraphic contour + soft natural shadow (Ref #1 look — crisp, NOT fat cartoon bubble!)
    ctx.save();
    ctx.font = `${sSize}px "${fAmiriBold}"`;
    ctx.shadowColor = "rgba(0,0,0,0.86)";
    ctx.shadowBlur = isWide ? 24 : 15;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = isWide ? 10 : 6;
    ctx.lineWidth = isWide ? 10 : 6;
    ctx.strokeStyle = "rgba(18,12,7,0.94)";
    ctx.strokeText(surahTashkeel, cx, surahY);
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#FFFDF6";
    ctx.fillText(surahTashkeel, cx, surahY);
    ctx.restore();

    // Warm antique vintage brass-gold Reciter calligraphy
    ctx.save();
    ctx.font = `${rSize}px "${reciterCalligFont}"`;
    ctx.shadowColor = "rgba(0,0,0,0.90)";
    ctx.shadowBlur = isWide ? 22 : 14;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = isWide ? 10 : 6;
    ctx.lineWidth = isWide ? 8 : 5;
    ctx.strokeStyle = "rgba(20,13,6,0.92)";
    ctx.strokeText(reciter, cx, reciterY);
    ctx.shadowColor = "transparent";
    const goldGrad = ctx.createLinearGradient(0, reciterY - rSize * 0.5, 0, reciterY + rSize * 0.5);
    goldGrad.addColorStop(0, "#FFF3CD");
    goldGrad.addColorStop(0.55, accentColor || "#E8CFA0");
    goldGrad.addColorStop(1, "#C59D56");
    ctx.fillStyle = goldGrad;
    ctx.fillText(reciter, cx, reciterY);
    ctx.restore();

    drawMinimalBrandMark();
    return canvas.toBuffer("image/png");
  }

  // ── STYLE 2: RETRO CASSETTE 3D (Ref #3: Monumental 3D brush/poster calligraphy — ZERO fat outline!) ──
  if (style === "retro_cassette_3d") {
    const heroY = isWide ? height * 0.62 : height * 0.56;
    drawRadialCushion(height * 0.53, "20,12,5", 0.38, 0.44);

    const hSize = measureFitCanvasFont(ctx, reciter, reciter3dFont, isWide ? 305 : 176, maxW, 70);
    const sSize = measureFitCanvasFont(ctx, surahTashkeel, fAmiriBold, isWide ? 118 : 74, maxW * 0.84, 46);
    const surahY = heroY - Math.round(hSize * 0.74 + (isWide ? 72 : 56));

    // Vocalized Surah floating delicately above
    ctx.save();
    ctx.font = `${sSize}px "${fAmiriBold}"`;
    ctx.shadowColor = "rgba(0,0,0,0.88)";
    ctx.shadowBlur = isWide ? 18 : 12;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = isWide ? 7 : 4;
    ctx.lineWidth = isWide ? 6 : 4;
    ctx.strokeStyle = "rgba(24,15,6,0.88)";
    ctx.strokeText(surahTashkeel, cx, surahY);
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#FFF9E6";
    ctx.fillText(surahTashkeel, cx, surahY);
    ctx.restore();

    // True 3D directional extrusion depth
    ctx.save();
    ctx.font = `${hSize}px "${reciter3dFont}"`;
    const depth = isWide ? 14 : 9;
    // Ambient drop shadow behind the 3D block
    ctx.shadowColor = "rgba(0,0,0,0.92)";
    ctx.shadowBlur = isWide ? 34 : 20;
    ctx.shadowOffsetX = isWide ? 6 : 4;
    ctx.shadowOffsetY = isWide ? 20 : 12;
    ctx.fillStyle = "#180F06";
    ctx.fillText(reciter, cx + depth * 0.45, heroY + depth);

    // Crisp solid 3D bevel steps (no shadow blur)
    ctx.shadowColor = "transparent";
    for (let d = depth; d >= 1; d--) {
      ctx.fillStyle = d > depth * 0.5 ? "#1F1408" : "#3A2611";
      ctx.fillText(reciter, cx + d * 0.45, heroY + d);
    }

    // Luminous butter-cream front calligraphic face
    const creamGrad = ctx.createLinearGradient(0, heroY - hSize * 0.55, 0, heroY + hSize * 0.45);
    creamGrad.addColorStop(0, "#FFFFF0");
    creamGrad.addColorStop(0.55, accentColor || "#FFF5B8");
    creamGrad.addColorStop(1, "#E7C568");
    ctx.fillStyle = creamGrad;
    ctx.fillText(reciter, cx, heroY);
    ctx.restore();

    drawMinimalBrandMark();
    return canvas.toBuffer("image/png");
  }

  // ── STYLE 3: BALCONY MINT / PEACH POSTER BOLD (Ref #2 & #6: Almarai ExtraBold — ZERO black border, pure clean pop!) ──
  if (style === "balcony_mint_bold") {
    const heroY = isWide ? height * 0.48 : height * 0.44;
    drawRadialCushion(height * 0.50, "8,12,7", 0.36, 0.40);

    const hSize = measureFitCanvasFont(ctx, reciter, fAlmarai, isWide ? 275 : 164, maxW, 68);
    const sSize = measureFitCanvasFont(ctx, surahPlain, fAlmarai, isWide ? 116 : 74, maxW * 0.84, 46);
    const surahY = heroY + Math.round(hSize * 0.64 + (isWide ? 36 : 24));

    // Massive ultra-clean modern Arabic poster lettering with ZERO cartoon outline — pure lush shadow!
    ctx.save();
    ctx.font = `${hSize}px "${fAlmarai}"`;
    ctx.shadowColor = "rgba(0,0,0,0.88)";
    ctx.shadowBlur = isWide ? 32 : 20;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = isWide ? 14 : 9;
    ctx.fillStyle = accentColor || "#B4E293";
    ctx.fillText(reciter, cx, heroY);
    // Second crisp micro-shadow pass for mobile thumbnail readability
    ctx.shadowBlur = isWide ? 8 : 5;
    ctx.shadowOffsetY = isWide ? 5 : 3;
    ctx.fillText(reciter, cx, heroY);
    ctx.restore();

    ctx.save();
    ctx.font = `${sSize}px "${fAlmarai}"`;
    ctx.shadowColor = "rgba(0,0,0,0.90)";
    ctx.shadowBlur = isWide ? 24 : 15;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = isWide ? 10 : 6;
    ctx.fillStyle = "#FFFDF4";
    ctx.fillText(surahPlain, cx, surahY);
    ctx.restore();

    drawMinimalBrandMark();
    return canvas.toBuffer("image/png");
  }

  // ── STYLE 5: HARAM ROYAL GOLD (Makkah Kaaba Dawn: Vocalized AmiriBold + Rakkas Royal Kaaba Gold, ultra-refined!) ──
  if (style === "haram_royal_gold") {
    const surahY = isWide ? height * 0.34 : height * 0.36;
    drawRadialCushion(height * 0.42, "18,12,5", 0.44, 0.32);

    const sSize = measureFitCanvasFont(ctx, surahTashkeel, fAmiriBold, isWide ? 228 : 140, maxW, 62);
    const rSize = measureFitCanvasFont(ctx, reciter, reciterHaramFont, isWide ? 176 : 108, maxW * 0.85, 52);
    const reciterY = surahY + Math.round(sSize * 0.84 + (isWide ? 76 : 54));

    ctx.save();
    ctx.font = `${sSize}px "${fAmiriBold}"`;
    ctx.shadowColor = "rgba(0,0,0,0.90)";
    ctx.shadowBlur = isWide ? 28 : 18;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = isWide ? 12 : 7;
    ctx.lineWidth = isWide ? 7 : 4.5;
    ctx.strokeStyle = "rgba(22,14,5,0.88)";
    ctx.strokeText(surahTashkeel, cx, surahY);
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#FFFDF7";
    ctx.fillText(surahTashkeel, cx, surahY);
    ctx.restore();

    ctx.save();
    ctx.font = `${rSize}px "${reciterHaramFont}"`;
    ctx.shadowColor = "rgba(0,0,0,0.92)";
    ctx.shadowBlur = isWide ? 28 : 18;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = isWide ? 12 : 7;
    const kaabaGrad = ctx.createLinearGradient(0, reciterY - rSize * 0.5, 0, reciterY + rSize * 0.5);
    kaabaGrad.addColorStop(0, "#FFFBE3");
    kaabaGrad.addColorStop(0.50, accentColor || "#F8DE97");
    kaabaGrad.addColorStop(1, "#D69E3B");
    ctx.fillStyle = kaabaGrad;
    ctx.fillText(reciter, cx, reciterY);
    ctx.restore();

    drawMinimalBrandMark();
    return canvas.toBuffer("image/png");
  }

  // ── STYLE 6: HARAM EMERALD GLOW (Madinah Green Dome: Vocalized MirzaBold + ArefRuqaaBold Emerald Silk!) ──
  if (style === "haram_emerald_glow") {
    const surahY = isWide ? height * 0.42 : height * 0.40;
    drawRadialCushion(height * 0.47, "8,18,13", 0.44, 0.34);

    const sSize = measureFitCanvasFont(ctx, surahTashkeel, fMirza, isWide ? 235 : 144, maxW, 62);
    const rSize = measureFitCanvasFont(ctx, reciter, reciterCalligFont, isWide ? 175 : 108, maxW * 0.85, 52);
    const reciterY = surahY + Math.round(sSize * 0.72 + (isWide ? 52 : 36));

    ctx.save();
    ctx.font = `${sSize}px "${fMirza}"`;
    ctx.shadowColor = "rgba(0,0,0,0.90)";
    ctx.shadowBlur = isWide ? 28 : 18;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = isWide ? 11 : 7;
    ctx.fillStyle = "#FFFDF8";
    ctx.fillText(surahTashkeel, cx, surahY);
    ctx.shadowBlur = isWide ? 8 : 5;
    ctx.shadowOffsetY = isWide ? 4 : 3;
    ctx.fillText(surahTashkeel, cx, surahY);
    ctx.restore();

    ctx.save();
    ctx.font = `${rSize}px "${reciterCalligFont}"`;
    ctx.shadowColor = "rgba(0,0,0,0.92)";
    ctx.shadowBlur = isWide ? 26 : 16;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = isWide ? 11 : 7;
    const emGrad = ctx.createLinearGradient(0, reciterY - rSize * 0.5, 0, reciterY + rSize * 0.5);
    emGrad.addColorStop(0, "#E9FFEF");
    emGrad.addColorStop(0.55, accentColor || "#A9E8B8");
    emGrad.addColorStop(1, "#69C988");
    ctx.fillStyle = emGrad;
    ctx.fillText(reciter, cx, reciterY);
    ctx.restore();

    drawMinimalBrandMark();
    return canvas.toBuffer("image/png");
  }

  // ── STYLE 4: PAINTERLY MEADOW / DESERT GOLD (Ref #4 & #5: Sweeping sunlit calligraphy — ZERO outline!) ──
  const heroY = isWide ? height * 0.43 : height * 0.42;
  drawRadialCushion(height * 0.50, "10,13,6", 0.34, 0.38);

  const hSize = measureFitCanvasFont(ctx, reciter, reciterCalligFont, isWide ? 280 : 158, maxW, 64);
  const sSize = measureFitCanvasFont(ctx, surahTashkeel, fAmiriBold, isWide ? 116 : 74, maxW * 0.84, 46);
  const surahY = heroY + Math.round(hSize * 0.78 + (isWide ? 68 : 48));

  ctx.save();
  ctx.font = `${hSize}px "${reciterCalligFont}"`;
  ctx.shadowColor = "rgba(6,8,3,0.94)";
  ctx.shadowBlur = isWide ? 30 : 18;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = isWide ? 14 : 9;
  const sunGrad = ctx.createLinearGradient(0, heroY - hSize * 0.5, 0, heroY + hSize * 0.5);
  sunGrad.addColorStop(0, "#FFFED6");
  sunGrad.addColorStop(0.52, accentColor || "#FFF099");
  sunGrad.addColorStop(1, "#E5BF52");
  ctx.fillStyle = sunGrad;
  ctx.fillText(reciter, cx, heroY);
  // Crisp natural contact shadow underneath the strokes
  ctx.shadowBlur = isWide ? 8 : 5;
  ctx.shadowOffsetY = isWide ? 4 : 3;
  ctx.fillText(reciter, cx, heroY);
  ctx.restore();

  ctx.save();
  ctx.font = `${sSize}px "${fAmiriBold}"`;
  ctx.shadowColor = "rgba(0,0,0,0.92)";
  ctx.shadowBlur = isWide ? 22 : 14;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = isWide ? 9 : 5;
  ctx.fillStyle = "#FFFDF2";
  ctx.fillText(surahTashkeel, cx, surahY);
  ctx.restore();

  drawMinimalBrandMark();
  return canvas.toBuffer("image/png");
}

function fitFontSize(text, baseSize, maxWidthPx, charFactor = 0.54) {
  const len = Math.max(4, String(text || "").length);
  const estWidth = len * baseSize * charFactor;
  if (estWidth <= maxWidthPx) return Math.round(baseSize);
  return Math.max(42, Math.round(baseSize * (maxWidthPx / estWidth)));
}

/**
 * SVG fallback (used ONLY if @napi-rs/canvas were unavailable).
 */
export function buildThumbnailOverlaySvg({
  surahName,
  reciterName,
  style = "classic_calligraphy",
  accentColor = "#E8CFA0",
  isWide = false,
  width = null,
  height = null,
}) {
  const w = width || (isWide ? 1920 : WIDTH);
  const h = height || (isWide ? 1080 : HEIGHT);
  const cx = w / 2;
  const maxTextW = isWide ? w * 0.82 : w * 0.88;
  const surah = normalizeSurahTitle(surahName, true);
  const reciter = extractPunchyReciterName(reciterName);
  const surahSize = fitFontSize(surah, isWide ? 220 : 140, maxTextW, 0.50);
  const reciterSize = fitFontSize(reciter, isWide ? 150 : 96, maxTextW * 0.86, 0.50);
  const surahY = isWide ? Math.round(h * 0.46) : Math.round(h * 0.44);
  const reciterY = surahY + Math.round(reciterSize * 1.15 + (isWide ? 36 : 24));

  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="c" cx="50%" cy="50%" r="58%">
      <stop offset="0%" stop-color="#0C0905" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="#050402" stop-opacity="0.34"/>
    </radialGradient>
    <filter id="s" x="-20%" y="-25%" width="140%" height="160%">
      <feDropShadow dx="0" dy="12" stdDeviation="16" flood-color="#000000" flood-opacity="0.90"/>
    </filter>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#c)"/>
  <text x="${cx}" y="${surahY}" font-family="'Amiri', serif" font-size="${surahSize}" font-weight="700" fill="#FFFDF8" text-anchor="middle" direction="rtl" filter="url(#s)">${escapeXml(surah)}</text>
  <text x="${cx}" y="${reciterY}" font-family="'Aref Ruqaa', 'Amiri', serif" font-size="${reciterSize}" font-weight="700" fill="${escapeXml(accentColor || "#E8CFA0")}" text-anchor="middle" direction="rtl" filter="url(#s)">${escapeXml(reciter)}</text>
</svg>`;
}

/**
 * Generates:
 *  1) A viral high-CTR standalone Thumbnail JPEG (`outThumbJpgPath`) for YouTube/Zernio
 *  2) A full-bleed PNG buffer (`composedPngBuffer`) for Scene 1 (Frame 0) of the MP4 video
 */
export async function generateThumbnailIntro({
  tempDir,
  outThumbJpgPath,
  surahName,
  reciterName,
  reciterId = "",
  reciterCountry = "",
  isWide = false,
  thumbnailStyle = "auto",
  thumbnailImageUrl = "",
  localPhotoPath = "",
  fallbackVideoPath = "",
}) {
  const frameW = isWide ? 1920 : WIDTH;
  const frameH = isWide ? 1080 : HEIGHT;

  const preset = pickPresetForReciter({
    reciterName,
    reciterId,
    reciterCountry,
    surahName,
    isWide,
    requestedPresetId: thumbnailStyle,
  });

  // Preload authentic static Arabic calligraphy fonts (cached on disk after first download)
  const [amiriBold, arefRuqaaBold, rakkas, almaraiExtraBold, mirzaBold, lalezar] = await Promise.all([
    ensureFont("Amiri-Bold").catch(() => ensureFont("Amiri").catch(() => null)),
    ensureFont("ArefRuqaa-Bold").catch(() => ensureFont("Aref Ruqaa").catch(() => null)),
    ensureFont("Rakkas").catch(() => null),
    ensureFont("Almarai-ExtraBold").catch(() => ensureFont("Tajawal-ExtraBold").catch(() => null)),
    ensureFont("Mirza-Bold").catch(() => ensureFont("Amiri-Bold").catch(() => null)),
    ensureFont("Lalezar").catch(() => null),
  ]);

  let photoFile = "";
  const explicitUrl = (thumbnailImageUrl || "").trim();
  if (explicitUrl) {
    const dlPath = path.resolve(tempDir, "thumb_custom_bg.jpg");
    try {
      await downloadFile(explicitUrl, dlPath, { timeoutMs: 20000 });
      if (fs.existsSync(dlPath) && fs.statSync(dlPath).size > 1024) {
        photoFile = dlPath;
      }
    } catch (e) {
      logger.warn("thumb_custom_photo_download_failed", { url: explicitUrl, error: e.message });
    }
  }

  if (!photoFile) {
    const localPubPath = path.resolve(LOCAL_PUBLIC_THUMBS_DIR, preset.file);
    const cachedScenePath = path.resolve(THUMB_SCENE_CACHE_DIR, preset.file);
    if (fs.existsSync(localPubPath) && fs.statSync(localPubPath).size > 1024) {
      photoFile = localPubPath;
    } else if (fs.existsSync(cachedScenePath) && fs.statSync(cachedScenePath).size > 1024) {
      photoFile = cachedScenePath;
    } else {
      for (const baseUrl of SCENE_BASE_URLS) {
        try {
          await downloadFile(`${baseUrl}/${preset.file}`, cachedScenePath, { timeoutMs: 25000 });
          if (fs.existsSync(cachedScenePath) && fs.statSync(cachedScenePath).size > 1024) {
            photoFile = cachedScenePath;
            break;
          }
        } catch (dlErr) {
          logger.warn("thumb_scene_cdn_fallback", { url: `${baseUrl}/${preset.file}`, error: dlErr.message });
        }
      }
    }
  }

  if (!photoFile && localPhotoPath && fs.existsSync(localPhotoPath) && fs.statSync(localPhotoPath).size > 1024) {
    photoFile = localPhotoPath;
  }

  if (!photoFile && fallbackVideoPath && fs.existsSync(fallbackVideoPath)) {
    const extracted = path.resolve(tempDir, "thumb_video_frame.jpg");
    try {
      await ffmpeg(["-ss", "0.5", "-i", sl(fallbackVideoPath), "-vframes", "1", "-q:v", "2", "-y", sl(extracted)], { timeout: 20000 });
      if (fs.existsSync(extracted) && fs.statSync(extracted).size > 1024) {
        photoFile = extracted;
      }
    } catch {}
  }

  if (!photoFile) {
    const fallbackUrl = THUMBNAIL_SCENIC_PHOTOS[hashSeed(surahName) % THUMBNAIL_SCENIC_PHOTOS.length];
    const dlPath = path.resolve(tempDir, "thumb_fallback_bg.jpg");
    try {
      await downloadFile(fallbackUrl, dlPath, { timeoutMs: 20000 });
      if (fs.existsSync(dlPath) && fs.statSync(dlPath).size > 1024) photoFile = dlPath;
    } catch {}
  }

  // Primary engine: Skia @napi-rs/canvas with true HarfBuzz Arabic calligraphy fonts!
  let overlayPng = await renderCalligraphyOverlayCanvas({
    surahName,
    reciterName,
    style: preset.style,
    accentColor: preset.accentColor,
    isWide,
    width: frameW,
    height: frameH,
    fonts: { amiriBold, arefRuqaaBold, rakkas, almaraiExtraBold, mirzaBold, lalezar },
  });

  if (!overlayPng) {
    const overlaySvg = buildThumbnailOverlaySvg({
      surahName,
      reciterName,
      style: preset.style,
      accentColor: preset.accentColor,
      isWide,
      width: frameW,
      height: frameH,
    });
    overlayPng = await sharp(Buffer.from(overlaySvg)).png().toBuffer();
  }

  let basePipeline;
  if (photoFile) {
    basePipeline = sharp(photoFile)
      .resize(frameW, frameH, { fit: "cover", position: "center" })
      .modulate({ brightness: 0.96, saturation: 1.08 });
  } else {
    const fallbackSvg = `<svg width="${frameW}" height="${frameH}" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="g" cx="50%" cy="45%" r="75%"><stop offset="0%" stop-color="#231B12"/><stop offset="100%" stop-color="#0B0805"/></radialGradient></defs><rect width="${frameW}" height="${frameH}" fill="url(#g)"/></svg>`;
    basePipeline = sharp(Buffer.from(fallbackSvg));
  }

  const composedPngBuffer = await basePipeline
    .composite([{ input: overlayPng, top: 0, left: 0 }])
    .png({ compressionLevel: 4 })
    .toBuffer();

  await sharp(composedPngBuffer)
    .jpeg({ quality: 92, mozjpeg: true })
    .toFile(outThumbJpgPath);

  return {
    thumbJpgPath: outThumbJpgPath,
    composedPngBuffer,
    presetId: preset.id,
    style: preset.style,
    width: frameW,
    height: frameH,
  };
}

/**
 * Writes intro opening scene frame(s) into tempDir so Frame 0 of the video IS the Thumbnail Card.
 * Snapped strictly to 25fps (0.04s) multiples so intro timing locks 1:1 with audio adelay.
 */
export async function writeIntroOverlayFrames({
  composedPngBuffer,
  tempDir,
  ext,
  isVideoBg,
  introDurationSec,
}) {
  const rawHold = Math.max(0.52, Number(introDurationSec) || 1.2);
  const totalIntroFrames = Math.max(13, Math.round(rawHold * 25));
  const holdDur = totalIntroFrames / 25;
  const entries = [];

  if (isVideoBg && ext === "png") {
    const fadeSteps = [0.78, 0.52, 0.28, 0.10];
    const stepDur = 0.04;
    const fadeFrames = fadeSteps.length;
    const mainFrames = Math.max(10, totalIntroFrames - fadeFrames);
    const mainHold = mainFrames / 25;

    const holdPath = path.resolve(tempDir, "intro-0-hold.png");
    fs.writeFileSync(holdPath, composedPngBuffer);
    entries.push({ fPath: holdPath, dur: mainHold });

    const { data, info } = await sharp(composedPngBuffer)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    for (let i = 0; i < fadeSteps.length; i++) {
      const alphaMul = fadeSteps[i];
      const faded = Buffer.from(data);
      for (let p = 3; p < faded.length; p += 4) {
        faded[p] = Math.round(faded[p] * alphaMul);
      }
      const fPath = path.resolve(tempDir, `intro-fade-${i}.png`);
      await sharp(faded, {
        raw: { width: info.width, height: info.height, channels: 4 },
      })
        .png({ compressionLevel: 6 })
        .toFile(fPath);
      entries.push({ fPath, dur: stepDur });
    }
  } else {
    const holdPath = path.resolve(tempDir, `intro-0-hold.${ext}`);
    if (ext === "png") {
      fs.writeFileSync(holdPath, composedPngBuffer);
    } else {
      await sharp(composedPngBuffer).jpeg({ quality: 92 }).toFile(holdPath);
    }
    entries.push({ fPath: holdPath, dur: holdDur });
  }

  return entries;
}

/**
 * Encodes a short H.264 25fps yuv420p MP4 intro clip from the thumbnail JPEG (for renderBgOnly fastpath)
 * with a gentle cinema fade-out at the end into the main widescreen footage.
 */
export async function buildIntroVideoClip({
  thumbJpgPath,
  outMp4Path,
  durationSec,
  fps = 25,
}) {
  const dur = Math.max(0.8, Number(durationSec) || 1.6);
  const fadeOutDur = Math.min(0.35, dur * 0.25);
  const fadeOutStart = Math.max(0.2, dur - fadeOutDur);
  await ffmpeg(
    [
      "-loop", "1",
      "-framerate", String(fps),
      "-i", sl(thumbJpgPath),
      "-vf", `fade=t=out:st=${fadeOutStart.toFixed(3)}:d=${fadeOutDur.toFixed(3)}`,
      "-t", dur.toFixed(3),
      ...threadArgs(),
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-profile:v", "high",
      "-level", "4.1",
      "-crf", "22",
      "-pix_fmt", "yuv420p",
      "-r", String(fps),
      "-g", String(fps * 2),
      "-video_track_timescale", "12800",
      "-an",
      "-y", sl(outMp4Path),
    ],
    { timeout: 60000 }
  );
  return outMp4Path;
}
