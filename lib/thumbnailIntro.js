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

/**
 * 8 custom-generated nostalgic viral scenes paired with 4 bold zero-box typography styles
 * (Egyptian Living Room, Open Balcony Shutters, Vintage Cassette Boombox, Painterly Meadow,
 * Rainy Arab Window, Mamluk Mosque Dawn, Vintage Dawn Radio, Twilight Rooftop Fanous).
 */
export const VIRAL_THUMBNAIL_PRESETS = [
  {
    id: "living-room",
    file: "living-room.jpg",
    style: "classic_calligraphy",
    accentColor: "#E8CFA0",
    nameAr: "صالة بيت العيلة (كلاسيك)",
  },
  {
    id: "balcony-sunset",
    file: "balcony-sunset.jpg",
    style: "balcony_mint_bold",
    accentColor: "#B4E293",
    nameAr: "شيش البلكونة والغروب",
  },
  {
    id: "cassette-boombox",
    file: "cassette-boombox.jpg",
    style: "retro_cassette_3d",
    accentColor: "#FFF6B8",
    nameAr: "راديو الكاسيت القديم 3D",
  },
  {
    id: "knight-meadow",
    file: "knight-meadow.jpg",
    style: "painterly_meadow_gold",
    accentColor: "#FFF192",
    nameAr: "مرج الأزهار (سكينة)",
  },
  {
    id: "rainy-window",
    file: "rainy-window.jpg",
    style: "retro_cassette_3d",
    accentColor: "#FFE8A8",
    nameAr: "شباك المطر والفانوس",
  },
  {
    id: "mosque-dawn",
    file: "mosque-dawn.jpg",
    style: "classic_calligraphy",
    accentColor: "#F2D79B",
    nameAr: "فناء المسجد الأثري فجراً",
  },
  {
    id: "dawn-radio",
    file: "dawn-radio.jpg",
    style: "balcony_mint_bold",
    accentColor: "#FFE4B0",
    nameAr: "الراديو القديم والصباح",
  },
  {
    id: "twilight-terrace",
    file: "twilight-terrace.jpg",
    style: "painterly_meadow_gold",
    accentColor: "#FFE89C",
    nameAr: "السطح والهلال ليلاً",
  },
];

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

export function pickViralPreset(seed = "", requestedPresetId = "") {
  const req = String(requestedPresetId || "").trim().toLowerCase();
  if (req && req !== "auto") {
    const exact = VIRAL_THUMBNAIL_PRESETS.find((p) => p.id === req || p.style === req);
    if (exact) return exact;
  }
  const idx = hashSeed(seed) % VIRAL_THUMBNAIL_PRESETS.length;
  return VIRAL_THUMBNAIL_PRESETS[idx];
}

function normalizeSurahTitle(raw) {
  const clean = String(raw || "القرآن الكريم").replace(/\s+/g, " ").trim();
  if (!clean) return "القرآن الكريم";
  if (clean.startsWith("سورة") || clean.startsWith("تلاوة") || clean.includes("القرآن")) {
    return clean;
  }
  return `سورة ${clean}`;
}

/**
 * Extracts a short, punchy, high-CTR Reciter display name for giant YouTube thumbnails:
 * e.g. "الشيخ محمد صديق المنشاوي (مرتل)" -> "المنشاوي"
 *      "الشيخ عبد الرشيد صوفي" -> "عبد الرشيد صوفي"
 *      "القارئ وديع اليمني" -> "وديع اليمني"
 */
export function extractPunchyReciterName(raw) {
  let clean = String(raw || "")
    .replace(/\([^)]*\)/g, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/^(بصوت\s+)?(فضيلة\s+)?(القارئ\s+)?(الشيخ\s+)?(د\.\s*|الدكتور\s+)?/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean) return "تلاوة خاشعة";

  // Famous iconic single-word surnames when recognized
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

  // Otherwise keep cleanly up to 3 words (or 2 words if long) so typography stays huge
  const words = clean.split(" ").filter(Boolean);
  if (words.length <= 2) return clean;
  if (words[0] === "عبد" || words[0] === "أبو" || words[0] === "ابو") {
    return words.slice(0, 3).join(" ");
  }
  return words.slice(0, 2).join(" ");
}

function buildFontFaceCss(fonts) {
  let css = "<style>";
  if (fonts?.amiriBold?.base64) {
    css += `@font-face{font-family:'Amiri';font-weight:700;src:url(data:font/truetype;charset=utf-8;base64,${fonts.amiriBold.base64}) format('truetype');}`;
  }
  if (fonts?.amiri?.base64) {
    css += `@font-face{font-family:'Amiri';font-weight:400;src:url(data:font/truetype;charset=utf-8;base64,${fonts.amiri.base64}) format('truetype');}`;
  }
  if (fonts?.lalezar?.base64) {
    css += `@font-face{font-family:'Lalezar';src:url(data:font/truetype;charset=utf-8;base64,${fonts.lalezar.base64}) format('truetype');}`;
  }
  if (fonts?.arefRuqaa?.base64) {
    css += `@font-face{font-family:'Aref Ruqaa';src:url(data:font/truetype;charset=utf-8;base64,${fonts.arefRuqaa.base64}) format('truetype');}`;
  }
  if (fonts?.cairo?.base64) {
    css += `@font-face{font-family:'Cairo';src:url(data:font/truetype;charset=utf-8;base64,${fonts.cairo.base64}) format('truetype');}`;
  }
  css += "</style>";
  return css;
}

function fitFontSize(text, baseSize, maxWidthPx, charFactor = 0.54) {
  const len = Math.max(4, String(text || "").length);
  const estWidth = len * baseSize * charFactor;
  if (estWidth <= maxWidthPx) return Math.round(baseSize);
  return Math.max(42, Math.round(baseSize * (maxWidthPx / estWidth)));
}

/**
 * Builds monumental, zero-box, high-CTR viral Arabic thumbnail typography floating directly
 * over nostalgic cinematic photography (no borders, no pills, no dark boxes).
 */
export function buildThumbnailOverlaySvg({
  surahName,
  reciterName,
  style = "classic_calligraphy",
  accentColor = "#E8CFA0",
  isWide = false,
  width = null,
  height = null,
  fonts = {},
}) {
  const w = width || (isWide ? 1920 : WIDTH);
  const h = height || (isWide ? 1080 : HEIGHT);
  const cx = w / 2;
  const maxTextW = isWide ? w * 0.84 : w * 0.88;

  const surah = normalizeSurahTitle(surahName);
  const reciter = extractPunchyReciterName(reciterName);
  const fontCss = buildFontFaceCss(fonts);

  // Subtle tiny bottom channel emblem ("يقين") — clean, minimal, no box
  const brandY = isWide ? h - 52 : h - 240;
  const brandSize = isWide ? 42 : 30;
  const brandMark = `
    <g opacity="0.92" filter="url(#softShadow)">
      <text x="${cx}" y="${brandY}" font-family="'Lalezar', 'Cairo', serif" font-size="${brandSize}" fill="#FFFDF6" text-anchor="middle" direction="rtl" stroke="rgba(12,9,6,0.72)" stroke-width="5" stroke-linejoin="round" paint-order="stroke fill">يقين</text>
    </g>`;

  // ── STYLE 1: CLASSIC CALLIGRAPHY (Ref #1: White Amiri + thick dark outline + warm gold reciter below) ──
  if (style === "classic_calligraphy") {
    const surahSize = fitFontSize(surah, isWide ? 228 : 144, maxTextW, 0.50);
    const reciterSize = fitFontSize(reciter, isWide ? 132 : 84, maxTextW * 0.88, 0.50);
    const surahY = isWide ? Math.round(h * 0.50) : Math.round(h * 0.45);
    const reciterY = surahY + Math.round(reciterSize * 1.18 + (isWide ? 36 : 24));
    const sStroke = isWide ? 24 : 15;
    const rStroke = isWide ? 18 : 11;

    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    ${fontCss}
    <radialGradient id="centerCushion" cx="50%" cy="50%" r="55%">
      <stop offset="0%" stop-color="#0E0A06" stop-opacity="0.40"/>
      <stop offset="55%" stop-color="#0C0906" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#060402" stop-opacity="0.34"/>
    </radialGradient>
    <filter id="deepShadow" x="-20%" y="-25%" width="140%" height="160%">
      <feDropShadow dx="0" dy="${isWide ? 14 : 9}" stdDeviation="${isWide ? 16 : 10}" flood-color="#000000" flood-opacity="0.88"/>
    </filter>
    <filter id="softShadow" x="-20%" y="-25%" width="140%" height="160%">
      <feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#000000" flood-opacity="0.82"/>
    </filter>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#centerCushion)"/>

  <!-- Monumental White Calligraphic Surah Title -->
  <text x="${cx}" y="${surahY}" font-family="'Amiri', serif" font-size="${surahSize}" font-weight="700" fill="#FFFDF8" text-anchor="middle" direction="rtl" stroke="#18110A" stroke-width="${sStroke}" stroke-linejoin="round" paint-order="stroke fill" filter="url(#deepShadow)">${escapeXml(surah)}</text>

  <!-- Warm Vintage Gold Reciter Name -->
  <text x="${cx}" y="${reciterY}" font-family="'Amiri', serif" font-size="${reciterSize}" font-weight="700" fill="${escapeXml(accentColor || "#E8CFA0")}" text-anchor="middle" direction="rtl" stroke="#18110A" stroke-width="${rStroke}" stroke-linejoin="round" paint-order="stroke fill" filter="url(#deepShadow)">${escapeXml(reciter)}</text>
  ${brandMark}
</svg>`;
  }

  // ── STYLE 2: RETRO CASSETTE 3D (Ref #3: Monumental 3D extruded butter-cream display lettering) ──
  if (style === "retro_cassette_3d") {
    const heroSize = fitFontSize(reciter, isWide ? 275 : 162, maxTextW, 0.50);
    const subSize = fitFontSize(surah, isWide ? 116 : 74, maxTextW * 0.85, 0.50);
    const heroY = isWide ? Math.round(h * 0.64) : Math.round(h * 0.53);
    const subY = heroY - Math.round(heroSize * 0.72 + (isWide ? 24 : 18));
    const extStep = isWide ? 4 : 2.5;
    const strokeW = isWide ? 14 : 9;

    const extrudeLayers = [5, 4, 3, 2, 1]
      .map(
        (n) =>
          `<text x="${cx + n * extStep * 0.6}" y="${heroY + n * extStep * 1.15}" font-family="'Lalezar', 'Amiri', serif" font-size="${heroSize}" fill="#1E1308" text-anchor="middle" direction="rtl" stroke="#140C05" stroke-width="${strokeW}" stroke-linejoin="round" paint-order="stroke fill">${escapeXml(reciter)}</text>`
      )
      .join("\n  ");

    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    ${fontCss}
    <linearGradient id="cream3d" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFFEE8"/>
      <stop offset="55%" stop-color="${escapeXml(accentColor || "#FFF6B8")}"/>
      <stop offset="100%" stop-color="#E8C96D"/>
    </linearGradient>
    <radialGradient id="warmVignette" cx="50%" cy="54%" r="58%">
      <stop offset="0%" stop-color="#1A1006" stop-opacity="0.34"/>
      <stop offset="65%" stop-color="#120B05" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#080502" stop-opacity="0.46"/>
    </radialGradient>
    <filter id="glow3d" x="-20%" y="-25%" width="140%" height="160%">
      <feDropShadow dx="0" dy="${isWide ? 18 : 11}" stdDeviation="${isWide ? 20 : 12}" flood-color="#000000" flood-opacity="0.92"/>
    </filter>
    <filter id="softShadow" x="-20%" y="-25%" width="140%" height="160%">
      <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000000" flood-opacity="0.86"/>
    </filter>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#warmVignette)"/>

  <!-- Surah Title floating cleanly above -->
  <text x="${cx}" y="${subY}" font-family="'Amiri', serif" font-size="${subSize}" font-weight="700" fill="#FFF8E2" text-anchor="middle" direction="rtl" stroke="#1E1308" stroke-width="${isWide ? 16 : 10}" stroke-linejoin="round" paint-order="stroke fill" filter="url(#softShadow)">${escapeXml(surah)}</text>

  <!-- 3D Stacked Extrusion + Monumental Butter-Cream Reciter Name -->
  <g filter="url(#glow3d)">
    ${extrudeLayers}
    <text x="${cx}" y="${heroY}" font-family="'Lalezar', 'Amiri', serif" font-size="${heroSize}" fill="url(#cream3d)" text-anchor="middle" direction="rtl" stroke="#2B1B0A" stroke-width="${Math.round(strokeW * 0.65)}" stroke-linejoin="round" paint-order="stroke fill">${escapeXml(reciter)}</text>
  </g>
  ${brandMark}
</svg>`;
  }

  // ── STYLE 3: BALCONY MINT / PEACH ULTRA-BOLD (Ref #2 & #6: Massive display Arabic + clean bottom emblem) ──
  if (style === "balcony_mint_bold") {
    const heroSize = fitFontSize(reciter, isWide ? 270 : 158, maxTextW, 0.50);
    const subSize = fitFontSize(surah, isWide ? 114 : 74, maxTextW * 0.86, 0.50);
    const heroY = isWide ? Math.round(h * 0.58) : Math.round(h * 0.50);
    const subY = heroY + Math.round(subSize * 1.15 + (isWide ? 28 : 18));
    const fillHex = accentColor || "#B4E293";

    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    ${fontCss}
    <radialGradient id="balconyVignette" cx="50%" cy="52%" r="58%">
      <stop offset="0%" stop-color="#0B110A" stop-opacity="0.34"/>
      <stop offset="65%" stop-color="#090D08" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="#050705" stop-opacity="0.42"/>
    </radialGradient>
    <filter id="heavyPop" x="-20%" y="-25%" width="140%" height="160%">
      <feDropShadow dx="0" dy="${isWide ? 18 : 11}" stdDeviation="${isWide ? 18 : 11}" flood-color="#000000" flood-opacity="0.92"/>
    </filter>
    <filter id="softShadow" x="-20%" y="-25%" width="140%" height="160%">
      <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000000" flood-opacity="0.86"/>
    </filter>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#balconyVignette)"/>

  <!-- Ultra-Bold Monumental Reciter Name -->
  <text x="${cx}" y="${heroY}" font-family="'Lalezar', 'Cairo', serif" font-size="${heroSize}" fill="${escapeXml(fillHex)}" text-anchor="middle" direction="rtl" stroke="#131910" stroke-width="${isWide ? 12 : 8}" stroke-linejoin="round" paint-order="stroke fill" filter="url(#heavyPop)">${escapeXml(reciter)}</text>

  <!-- Crisp Bold Surah Title underneath -->
  <text x="${cx}" y="${subY}" font-family="'Lalezar', 'Amiri', serif" font-size="${subSize}" fill="#FFFDF4" text-anchor="middle" direction="rtl" stroke="#151811" stroke-width="${isWide ? 12 : 8}" stroke-linejoin="round" paint-order="stroke fill" filter="url(#heavyPop)">${escapeXml(surah)}</text>
  ${brandMark}
</svg>`;
  }

  // ── STYLE 4: PAINTERLY MEADOW GOLD (Ref #4 & #5: Sweeping sunlit yellow-gold script over painterly scene) ──
  const heroSize = fitFontSize(reciter, isWide ? 248 : 150, maxTextW, 0.50);
  const subSize = fitFontSize(surah, isWide ? 110 : 72, maxTextW * 0.86, 0.50);
  const heroY = isWide ? Math.round(h * 0.54) : Math.round(h * 0.48);
  const subY = heroY + Math.round(subSize * 1.2 + (isWide ? 28 : 18));

  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    ${fontCss}
    <linearGradient id="sunGold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFFCD0"/>
      <stop offset="55%" stop-color="${escapeXml(accentColor || "#FFF192")}"/>
      <stop offset="100%" stop-color="#E7C85B"/>
    </linearGradient>
    <radialGradient id="meadowVignette" cx="50%" cy="52%" r="58%">
      <stop offset="0%" stop-color="#10140A" stop-opacity="0.34"/>
      <stop offset="68%" stop-color="#0B0F08" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#060805" stop-opacity="0.40"/>
    </radialGradient>
    <filter id="meadowShadow" x="-20%" y="-25%" width="140%" height="160%">
      <feDropShadow dx="0" dy="${isWide ? 14 : 9}" stdDeviation="${isWide ? 16 : 10}" flood-color="#090C05" flood-opacity="0.92"/>
    </filter>
    <filter id="softShadow" x="-20%" y="-25%" width="140%" height="160%">
      <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#000000" flood-opacity="0.86"/>
    </filter>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#meadowVignette)"/>

  <!-- Sweeping Calligraphic Sunlit Gold Reciter Name -->
  <text x="${cx}" y="${heroY}" font-family="'Aref Ruqaa', 'Amiri', serif" font-size="${heroSize}" font-weight="700" fill="url(#sunGold)" text-anchor="middle" direction="rtl" stroke="#18170B" stroke-width="${isWide ? 14 : 9}" stroke-linejoin="round" paint-order="stroke fill" filter="url(#meadowShadow)">${escapeXml(reciter)}</text>

  <!-- Crisp Warm Cream Surah Subtitle -->
  <text x="${cx}" y="${subY}" font-family="'Amiri', serif" font-size="${subSize}" font-weight="700" fill="#FFFDF0" text-anchor="middle" direction="rtl" stroke="#18170B" stroke-width="${isWide ? 13 : 8}" stroke-linejoin="round" paint-order="stroke fill" filter="url(#meadowShadow)">${escapeXml(surah)}</text>
  ${brandMark}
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
  isWide = false,
  thumbnailStyle = "auto",
  thumbnailImageUrl = "",
  localPhotoPath = "",
  fallbackVideoPath = "",
}) {
  const frameW = isWide ? 1920 : WIDTH;
  const frameH = isWide ? 1080 : HEIGHT;

  const preset = pickViralPreset(
    `${surahName}|${reciterName}|${isWide ? "16:9" : "9:16"}`,
    thumbnailStyle
  );

  // Preload expressive Arabic display + calligraphic fonts cleanly
  const [amiriBold, amiri, lalezar, arefRuqaa, cairo] = await Promise.all([
    ensureFont("Amiri-Bold").catch(() => ensureFont("Amiri").catch(() => null)),
    ensureFont("Amiri").catch(() => null),
    ensureFont("Lalezar").catch(() => null),
    ensureFont("Aref Ruqaa").catch(() => null),
    ensureFont("Cairo").catch(() => null),
  ]);

  // Background resolution priority:
  // 1. Explicit custom thumbnailImageUrl (if caller passed a custom image)
  // 2. Bundled local viral nostalgic scene in lib/thumb-assets/<preset.file> (0ms, zero network!)
  // 3. Local static background image or extracted video frame
  // 4. Online Pexels fallback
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
    // Check local workspace public/thumbnails first, then persistent disk cache, then download once from Vercel/GitHub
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

  const overlaySvg = buildThumbnailOverlaySvg({
    surahName,
    reciterName,
    style: preset.style,
    accentColor: preset.accentColor,
    isWide,
    width: frameW,
    height: frameH,
    fonts: { amiriBold, amiri, lalezar, arefRuqaa, cairo },
  });
  const overlayPng = await sharp(Buffer.from(overlaySvg)).png().toBuffer();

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
 * For video backgrounds (`isVideoBg = true`), adds a 4-frame smooth alpha dissolve into the video.
 */
export async function writeIntroOverlayFrames({
  composedPngBuffer,
  tempDir,
  ext,
  isVideoBg,
  introDurationSec,
}) {
  const holdDur = Math.max(0.5, Number(introDurationSec) || 1.2);
  const entries = [];

  if (isVideoBg && ext === "png") {
    const fadeSteps = [0.78, 0.52, 0.28, 0.10];
    const fadeTotal = 0.24;
    const stepDur = fadeTotal / fadeSteps.length;
    const mainHold = Math.max(0.45, holdDur - fadeTotal);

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
      "-preset", "ultrafast",
      "-crf", "20",
      "-pix_fmt", "yuv420p",
      "-r", String(fps),
      "-video_track_timescale", "12800",
      "-an",
      "-y", sl(outMp4Path),
    ],
    { timeout: 60000 }
  );
  return outMp4Path;
}
