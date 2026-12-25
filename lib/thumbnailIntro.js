import fs from "fs";
import path from "path";
import sharp from "sharp";
import { WIDTH, HEIGHT } from "../config.js";
import { downloadFile } from "./security.js";
import { escapeXml } from "./svgUtils.js";
import { ensureFont } from "./fonts.js";
import { ffmpeg, threadArgs } from "./ffmpeg.js";
import { logger } from "./logger.js";

const sl = (s) => s.replace(/\\/g, "/");

/**
 * Curated HTTP-verified high-resolution scenic & Islamic photographs (Pexels)
 * used for the opening thumbnail scene when backgroundUrl is a video or unset.
 */
export const THUMBNAIL_SCENIC_PHOTOS = [
  "https://images.pexels.com/photos/1537086/pexels-photo-1537086.jpeg?auto=compress&cs=tinysrgb&w=1920", // Makkah / Kaaba
  "https://images.pexels.com/photos/2826415/pexels-photo-2826415.jpeg?auto=compress&cs=tinysrgb&w=1920", // Mosque Minaret
  "https://images.pexels.com/photos/3214995/pexels-photo-3214995.jpeg?auto=compress&cs=tinysrgb&w=1920", // Islamic Architecture
  "https://images.pexels.com/photos/1252869/pexels-photo-1252869.jpeg?auto=compress&cs=tinysrgb&w=1920", // Mosque Serene Light
  "https://images.pexels.com/photos/1624496/pexels-photo-1624496.jpeg?auto=compress&cs=tinysrgb&w=1920", // Night Mountain Sky
  "https://images.pexels.com/photos/1624438/pexels-photo-1624438.jpeg?auto=compress&cs=tinysrgb&w=1920", // Moon over Peak
  "https://images.pexels.com/photos/2088205/pexels-photo-2088205.jpeg?auto=compress&cs=tinysrgb&w=1920", // Deep Starry Sky
  "https://images.pexels.com/photos/2832034/pexels-photo-2832034.jpeg?auto=compress&cs=tinysrgb&w=1920", // Starry Horizon
  "https://images.pexels.com/photos/414612/pexels-photo-414612.jpeg?auto=compress&cs=tinysrgb&w=1920",  // Tranquil Lake Sunset
  "https://images.pexels.com/photos/358457/pexels-photo-358457.jpeg?auto=compress&cs=tinysrgb&w=1920",  // Mountain Lake Reflection
  "https://images.pexels.com/photos/3680219/pexels-photo-3680219.jpeg?auto=compress&cs=tinysrgb&w=1920", // Misty Forest Sunrays
  "https://images.pexels.com/photos/147411/italy-mountains-dawn-daybreak-147411.jpeg?auto=compress&cs=tinysrgb&w=1920", // Dawn Horizon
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

export function pickScenicThumbnailPhoto(seed = "") {
  const idx = hashSeed(seed) % THUMBNAIL_SCENIC_PHOTOS.length;
  return THUMBNAIL_SCENIC_PHOTOS[idx];
}

function normalizeSurahTitle(raw) {
  const clean = String(raw || "القرآن الكريم").trim();
  if (!clean) return "القرآن الكريم";
  if (clean.startsWith("سورة") || clean.startsWith("تلاوة") || clean.includes("القرآن")) {
    return clean;
  }
  return `سورة ${clean}`;
}

function normalizeReciterLabel(raw) {
  const clean = String(raw || "").trim();
  if (!clean) return "تلاوة خاشعة";
  if (clean.startsWith("الشيخ") || clean.startsWith("القارئ") || clean.startsWith("بصوت")) {
    return clean;
  }
  return `القارئ ${clean}`;
}

function wrapShortLines(text, maxCharsPerLine) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines = [];
  let current = "";
  for (const w of words) {
    const cand = current ? `${current} ${w}` : w;
    if (cand.length > maxCharsPerLine && current) {
      lines.push(current);
      current = w;
    } else {
      current = cand;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 2);
}

function buildFontFaceCss(fonts) {
  let css = "<style>";
  if (fonts?.amiriBold?.base64) {
    css += `@font-face{font-family:'Amiri';font-weight:700;src:url(data:font/truetype;charset=utf-8;base64,${fonts.amiriBold.base64}) format('truetype');}`;
  }
  if (fonts?.amiri?.base64) {
    css += `@font-face{font-family:'Amiri';font-weight:400;src:url(data:font/truetype;charset=utf-8;base64,${fonts.amiri.base64}) format('truetype');}`;
  }
  if (fonts?.cairo?.base64) {
    css += `@font-face{font-family:'Cairo';src:url(data:font/truetype;charset=utf-8;base64,${fonts.cairo.base64}) format('truetype');}`;
  }
  css += "</style>";
  return css;
}

/**
 * Builds an editorial Islamic luxury SVG overlay for the Thumbnail / Opening Scene.
 * Designed for crisp WCAG AAA contrast at both full HD and tiny YouTube mobile grid sizes.
 */
export function buildThumbnailOverlaySvg({
  surahName,
  reciterName,
  verseRangeLabel = "",
  badgeLabel = "",
  isWide = false,
  width = null,
  height = null,
  fonts = {},
}) {
  const w = width || (isWide ? 1920 : WIDTH);
  const h = height || (isWide ? 1080 : HEIGHT);
  const cx = w / 2;

  const title = normalizeSurahTitle(surahName);
  const reciter = normalizeReciterLabel(reciterName);
  const topBadge = (badgeLabel || (isWide ? "تلاوة خاشعة كاملة" : "تلاوة قرآنية خاشعة")).trim();
  const rawSub = String(verseRangeLabel || "").trim();
  const subLabel = rawSub && rawSub !== topBadge ? rawSub : "";

  const fontCss = buildFontFaceCss(fonts);

  if (isWide) {
    // ── Landscape 16:9 (1920x1080) High-CTR YouTube Thumbnail ───────────
    const titleLen = title.length;
    const titleSize = titleLen > 20 ? 126 : titleLen > 14 ? 150 : 182;
    const reciterLines = wrapShortLines(reciter, 32);
    const reciterSize = reciterLines.length > 1 ? 48 : reciter.length > 26 ? 54 : 62;
    const plateH = reciterLines.length > 1 ? 152 : 114;
    const plateW = Math.min(1440, Math.max(820, Math.max(...reciterLines.map(l => l.length)) * (reciterSize * 0.62) + 190));
    const plateX = cx - plateW / 2;
    const plateY = 638;

    const reciterTspans = reciterLines.length === 1
      ? `<text x="${cx}" y="${plateY + 74}" font-family="'Cairo', 'Amiri', serif" font-size="${reciterSize}" font-weight="700" fill="#FAF0CF" text-anchor="middle" direction="rtl">${escapeXml(reciterLines[0])}</text>`
      : `<text x="${cx}" y="${plateY + 62}" font-family="'Cairo', 'Amiri', serif" font-size="${reciterSize}" font-weight="700" fill="#FAF0CF" text-anchor="middle" direction="rtl">${escapeXml(reciterLines[0])}</text>
         <text x="${cx}" y="${plateY + 122}" font-family="'Cairo', 'Amiri', serif" font-size="${reciterSize}" font-weight="700" fill="#FAF0CF" text-anchor="middle" direction="rtl">${escapeXml(reciterLines[1])}</text>`;

    const badgeW = Math.min(620, Math.max(360, topBadge.length * 22 + 120));
    const badgeX = cx - badgeW / 2;

    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    ${fontCss}
    <linearGradient id="bgScrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#040B0D" stop-opacity="0.50"/>
      <stop offset="45%" stop-color="#051113" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#03080A" stop-opacity="0.82"/>
    </linearGradient>
    <radialGradient id="centerGlow" cx="50%" cy="46%" r="55%">
      <stop offset="0%" stop-color="#E2BE68" stop-opacity="0.14"/>
      <stop offset="68%" stop-color="#040B0D" stop-opacity="0.10"/>
      <stop offset="100%" stop-color="#020608" stop-opacity="0.60"/>
    </radialGradient>
    <linearGradient id="goldBar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#D4AF37" stop-opacity="0"/>
      <stop offset="25%" stop-color="#E8C97A" stop-opacity="0.95"/>
      <stop offset="50%" stop-color="#FFF0C2" stop-opacity="1"/>
      <stop offset="75%" stop-color="#E8C97A" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="#D4AF37" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="frameGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F1D68A" stop-opacity="0.68"/>
      <stop offset="50%" stop-color="#C69B3D" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#F1D68A" stop-opacity="0.68"/>
    </linearGradient>
    <filter id="titleShadow" x="-15%" y="-20%" width="130%" height="150%">
      <feDropShadow dx="0" dy="8" stdDeviation="14" flood-color="#000000" flood-opacity="0.88"/>
    </filter>
  </defs>

  <!-- Scrim & Atmospheric Vignette -->
  <rect width="${w}" height="${h}" fill="url(#bgScrim)"/>
  <rect width="${w}" height="${h}" fill="url(#centerGlow)"/>

  <!-- Editorial Islamic Double Frame -->
  <rect x="48" y="44" width="${w - 96}" height="${h - 88}" rx="20" fill="none" stroke="url(#frameGold)" stroke-width="2.5"/>
  <rect x="64" y="60" width="${w - 128}" height="${h - 120}" rx="12" fill="none" stroke="rgba(232,201,122,0.22)" stroke-width="1.2"/>

  <!-- Geometric Corner Accents -->
  <path d="M 48 118 L 48 64 Q 48 44 68 44 L 122 44" fill="none" stroke="#E8C97A" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M ${w - 122} 44 L ${w - 68} 44 Q ${w - 48} 44 ${w - 48} 64 L ${w - 48} 118" fill="none" stroke="#E8C97A" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M 48 ${h - 118} L 48 ${h - 64} Q 48 ${h - 44} 68 ${h - 44} L 122 ${h - 44}" fill="none" stroke="#E8C97A" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M ${w - 122} ${h - 44} L ${w - 68} ${h - 44} Q ${w - 48} ${h - 44} ${w - 48} ${h - 64} L ${w - 48} ${h - 118}" fill="none" stroke="#E8C97A" stroke-width="4.5" stroke-linecap="round"/>

  <!-- Top Eyebrow Pill -->
  <rect x="${badgeX}" y="164" width="${badgeW}" height="68" rx="34" fill="rgba(7,22,20,0.84)" stroke="rgba(232,201,122,0.72)" stroke-width="2"/>
  <text x="${cx}" y="210" font-family="'Cairo', 'Amiri', serif" font-size="34" font-weight="700" fill="#EED082" text-anchor="middle" direction="rtl">${escapeXml(topBadge)}</text>

  <!-- Hero Surah Title -->
  <text x="${cx}" y="472" font-family="'Amiri', serif" font-size="${titleSize}" font-weight="700" fill="#FFFDF6" text-anchor="middle" direction="rtl" filter="url(#titleShadow)">${escapeXml(title)}</text>

  <!-- Ornamental Gold Divider with Octagonal Center -->
  <rect x="${cx - 320}" y="556" width="286" height="3.5" rx="2" fill="url(#goldBar)"/>
  <rect x="${cx + 34}" y="556" width="286" height="3.5" rx="2" fill="url(#goldBar)"/>
  <polygon points="${cx},540 ${cx + 16},557.5 ${cx},575 ${cx - 16},557.5" fill="#EED082"/>
  <polygon points="${cx},547 ${cx + 9},557.5 ${cx},568 ${cx - 9},557.5" fill="#071614"/>

  <!-- Reciter Name Plate -->
  <rect x="${plateX}" y="${plateY}" width="${plateW}" height="${plateH}" rx="26" fill="rgba(7,20,18,0.86)" stroke="rgba(232,201,122,0.78)" stroke-width="2.2"/>
  ${reciterTspans}

  ${subLabel ? `<text x="${cx}" y="${plateY + plateH + 62}" font-family="'Cairo', 'Amiri', serif" font-size="36" font-weight="600" fill="rgba(241,214,138,0.92)" text-anchor="middle" direction="rtl">${escapeXml(subLabel)}</text>` : ""}

  <!-- Minimal Brand Footer -->
  <text x="${cx}" y="${h - 86}" font-family="'Cairo', 'Amiri', serif" font-size="30" font-weight="600" fill="rgba(255,253,246,0.78)" text-anchor="middle" direction="rtl">يقين للقرآن الكريم</text>
</svg>`;
  }

  // ── Portrait 9:16 (720x1280) YouTube Shorts Safe-Zone Thumbnail ─────────
  const titleLen = title.length;
  const titleSize = titleLen > 18 ? 86 : titleLen > 13 ? 100 : 122;
  const reciterLines = wrapShortLines(reciter, 22);
  const reciterSize = reciterLines.length > 1 ? 36 : reciter.length > 18 ? 38 : 44;
  const plateH = reciterLines.length > 1 ? 128 : 96;
  const plateW = Math.min(636, Math.max(460, Math.max(...reciterLines.map(l => l.length)) * (reciterSize * 0.62) + 115));
  const plateX = cx - plateW / 2;
  const plateY = 668;

  const reciterTspans = reciterLines.length === 1
    ? `<text x="${cx}" y="${plateY + 61}" font-family="'Cairo', 'Amiri', serif" font-size="${reciterSize}" font-weight="700" fill="#FAF0CF" text-anchor="middle" direction="rtl">${escapeXml(reciterLines[0])}</text>`
    : `<text x="${cx}" y="${plateY + 52}" font-family="'Cairo', 'Amiri', serif" font-size="${reciterSize}" font-weight="700" fill="#FAF0CF" text-anchor="middle" direction="rtl">${escapeXml(reciterLines[0])}</text>
       <text x="${cx}" y="${plateY + 102}" font-family="'Cairo', 'Amiri', serif" font-size="${reciterSize}" font-weight="700" fill="#FAF0CF" text-anchor="middle" direction="rtl">${escapeXml(reciterLines[1])}</text>`;

  const badgeW = Math.min(460, Math.max(290, topBadge.length * 16 + 90));
  const badgeX = cx - badgeW / 2;

  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    ${fontCss}
    <linearGradient id="bgScrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#040B0D" stop-opacity="0.52"/>
      <stop offset="45%" stop-color="#051113" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#03080A" stop-opacity="0.82"/>
    </linearGradient>
    <radialGradient id="centerGlow" cx="50%" cy="46%" r="56%">
      <stop offset="0%" stop-color="#E2BE68" stop-opacity="0.16"/>
      <stop offset="68%" stop-color="#040B0D" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#020608" stop-opacity="0.60"/>
    </radialGradient>
    <linearGradient id="goldBar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#D4AF37" stop-opacity="0"/>
      <stop offset="25%" stop-color="#E8C97A" stop-opacity="0.95"/>
      <stop offset="50%" stop-color="#FFF0C2" stop-opacity="1"/>
      <stop offset="75%" stop-color="#E8C97A" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="#D4AF37" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="frameGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F1D68A" stop-opacity="0.65"/>
      <stop offset="50%" stop-color="#C69B3D" stop-opacity="0.30"/>
      <stop offset="100%" stop-color="#F1D68A" stop-opacity="0.65"/>
    </linearGradient>
    <filter id="titleShadow" x="-15%" y="-20%" width="130%" height="150%">
      <feDropShadow dx="0" dy="6" stdDeviation="11" flood-color="#000000" flood-opacity="0.88"/>
    </filter>
  </defs>

  <!-- Scrim & Vignette -->
  <rect width="${w}" height="${h}" fill="url(#bgScrim)"/>
  <rect width="${w}" height="${h}" fill="url(#centerGlow)"/>

  <!-- Editorial Islamic Double Frame (Safe inside Shorts margins) -->
  <rect x="28" y="88" width="${w - 56}" height="${h - 176}" rx="20" fill="none" stroke="url(#frameGold)" stroke-width="2"/>
  <rect x="40" y="100" width="${w - 80}" height="${h - 200}" rx="12" fill="none" stroke="rgba(232,201,122,0.22)" stroke-width="1"/>

  <!-- Geometric Corner Accents -->
  <path d="M 28 144 L 28 106 Q 28 88 46 88 L 84 88" fill="none" stroke="#E8C97A" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M ${w - 84} 88 L ${w - 46} 88 Q ${w - 28} 88 ${w - 28} 106 L ${w - 28} 144" fill="none" stroke="#E8C97A" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M 28 ${h - 144} L 28 ${h - 106} Q 28 ${h - 88} 46 ${h - 88} L 84 ${h - 88}" fill="none" stroke="#E8C97A" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M ${w - 84} ${h - 88} L ${w - 46} ${h - 88} Q ${w - 28} ${h - 88} ${w - 28} ${h - 106} L ${w - 28} ${h - 144}" fill="none" stroke="#E8C97A" stroke-width="3.5" stroke-linecap="round"/>

  <!-- Top Pill Badge -->
  <rect x="${badgeX}" y="302" width="${badgeW}" height="56" rx="28" fill="rgba(7,22,20,0.84)" stroke="rgba(232,201,122,0.72)" stroke-width="1.8"/>
  <text x="${cx}" y="340" font-family="'Cairo', 'Amiri', serif" font-size="26" font-weight="700" fill="#EED082" text-anchor="middle" direction="rtl">${escapeXml(topBadge)}</text>

  <!-- Hero Surah Title -->
  <text x="${cx}" y="534" font-family="'Amiri', serif" font-size="${titleSize}" font-weight="700" fill="#FFFDF6" text-anchor="middle" direction="rtl" filter="url(#titleShadow)">${escapeXml(title)}</text>

  <!-- Ornamental Gold Divider -->
  <rect x="${cx - 210}" y="604" width="184" height="3" rx="1.5" fill="url(#goldBar)"/>
  <rect x="${cx + 26}" y="604" width="184" height="3" rx="1.5" fill="url(#goldBar)"/>
  <polygon points="${cx},591 ${cx + 13},605.5 ${cx},620 ${cx - 13},605.5" fill="#EED082"/>
  <polygon points="${cx},597 ${cx + 7},605.5 ${cx},614 ${cx - 7},605.5" fill="#071614"/>

  <!-- Reciter Name Plate -->
  <rect x="${plateX}" y="${plateY}" width="${plateW}" height="${plateH}" rx="22" fill="rgba(7,20,18,0.88)" stroke="rgba(232,201,122,0.78)" stroke-width="2"/>
  ${reciterTspans}

  ${subLabel ? `<text x="${cx}" y="${plateY + plateH + 54}" font-family="'Cairo', 'Amiri', serif" font-size="28" font-weight="600" fill="rgba(241,214,138,0.92)" text-anchor="middle" direction="rtl">${escapeXml(subLabel)}</text>` : ""}

  <!-- Brand Signature (Safely above YouTube Shorts bottom UI chrome) -->
  <text x="${cx}" y="972" font-family="'Cairo', 'Amiri', serif" font-size="25" font-weight="600" fill="rgba(255,253,246,0.76)" text-anchor="middle" direction="rtl">يقين للقرآن الكريم</text>
</svg>`;
}

/**
 * Generates:
 *  1) A high-resolution standalone Thumbnail JPEG (`outThumbJpgPath`) for YouTube/Zernio
 *  2) Optional opening scene frames (`outIntroFramePath` + smooth dissolve fade frames for video overlays)
 */
export async function generateThumbnailIntro({
  tempDir,
  outThumbJpgPath,
  surahName,
  reciterName,
  verseRangeLabel = "",
  badgeLabel = "",
  isWide = false,
  thumbnailImageUrl = "",
  localPhotoPath = "",
  fallbackVideoPath = "",
}) {
  const frameW = isWide ? 1920 : WIDTH;
  const frameH = isWide ? 1080 : HEIGHT;

  // Load Amiri Bold + Amiri + Cairo fonts (safe fallback if fontconfig unavailable)
  const [amiriBold, amiri, cairo] = await Promise.all([
    ensureFont("Amiri-Bold").catch(() => ensureFont("Amiri").catch(() => null)),
    ensureFont("Amiri").catch(() => null),
    ensureFont("Cairo").catch(() => null),
  ]);

  // Resolve background photograph: explicit URL -> local image -> curated scenic photo -> video frame -> dark gradient
  let photoFile = "";
  const candidatePhotoUrl = (thumbnailImageUrl || "").trim() ||
    pickScenicThumbnailPhoto(`${surahName}|${reciterName}|${isWide ? "16:9" : "9:16"}`);

  if (localPhotoPath && fs.existsSync(localPhotoPath) && fs.statSync(localPhotoPath).size > 1024) {
    photoFile = localPhotoPath;
  } else {
    const dlPath = path.resolve(tempDir, "thumb_bg_photo.jpg");
    try {
      await downloadFile(candidatePhotoUrl, dlPath, { timeoutMs: 20000 });
      if (fs.existsSync(dlPath) && fs.statSync(dlPath).size > 1024) {
        photoFile = dlPath;
      }
    } catch (e) {
      logger.warn("thumb_photo_download_failed", { url: candidatePhotoUrl, error: e.message });
    }
  }

  // Fallback: extract crisp frame from background video if photo download failed
  if (!photoFile && fallbackVideoPath && fs.existsSync(fallbackVideoPath)) {
    const extracted = path.resolve(tempDir, "thumb_video_frame.jpg");
    try {
      await ffmpeg(["-ss", "0.5", "-i", sl(fallbackVideoPath), "-vframes", "1", "-q:v", "2", "-y", sl(extracted)], { timeout: 20000 });
      if (fs.existsSync(extracted) && fs.statSync(extracted).size > 1024) {
        photoFile = extracted;
      }
    } catch {}
  }

  const overlaySvg = buildThumbnailOverlaySvg({
    surahName,
    reciterName,
    verseRangeLabel,
    badgeLabel,
    isWide,
    width: frameW,
    height: frameH,
    fonts: { amiriBold, amiri, cairo },
  });
  const overlayPng = await sharp(Buffer.from(overlaySvg)).png().toBuffer();

  let basePipeline;
  if (photoFile) {
    basePipeline = sharp(photoFile)
      .resize(frameW, frameH, { fit: "cover", position: "center" })
      .modulate({ brightness: 0.90, saturation: 1.22 });
  } else {
    // Rich deep emerald-night fallback canvas if completely offline
    const fallbackSvg = `<svg width="${frameW}" height="${frameH}" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="g" cx="50%" cy="40%" r="75%"><stop offset="0%" stop-color="#0D2A24"/><stop offset="60%" stop-color="#071715"/><stop offset="100%" stop-color="#03090A"/></radialGradient></defs><rect width="${frameW}" height="${frameH}" fill="url(#g)"/></svg>`;
    basePipeline = sharp(Buffer.from(fallbackSvg));
  }

  const composedPngBuffer = await basePipeline
    .composite([{ input: overlayPng, top: 0, left: 0 }])
    .png({ compressionLevel: 4 })
    .toBuffer();

  // Save crisp JPEG thumbnail for Zernio / YouTube custom thumbnail endpoint
  await sharp(composedPngBuffer)
    .jpeg({ quality: 92, mozjpeg: true })
    .toFile(outThumbJpgPath);

  return {
    thumbJpgPath: outThumbJpgPath,
    composedPngBuffer,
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

    // Generate translucent dissolve frames cleanly via sharp ensureAlpha + linear alpha scale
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
 * Encodes a short H.264 25fps yuv420p MP4 intro clip from the thumbnail JPEG (for renderBgOnly fastpath).
 */
export async function buildIntroVideoClip({
  thumbJpgPath,
  outMp4Path,
  durationSec,
  fps = 25,
}) {
  const dur = Math.max(0.6, Number(durationSec) || 1.4);
  await ffmpeg(
    [
      "-loop", "1",
      "-framerate", String(fps),
      "-i", sl(thumbJpgPath),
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
