import { escapeXml } from "../svgUtils.js";
import { getSheikhAsset, WIDTH, HEIGHT } from "../../config.js";

function formatTime(secs) {
  if (isNaN(secs)) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function renderMinshawiPlayer({
  surahName, reciterName, opacity, elapsed, total, templatePhotoBase64, fontFamily = "Amiri",
  width = WIDTH, height = HEIGHT,
}) {
  const progressPct = Math.min(1, Math.max(0, elapsed / (total || 1)));
  const isLandscape = width > height;
  const cx = width / 2;
  const cy = height / 2;
  const s = isLandscape ? Math.min(width / 960, height / 760) : Math.min(width / 720, height / 1280);
  return `
    <g opacity="${opacity}" transform="translate(${cx.toFixed(2)}, ${cy.toFixed(2)}) scale(${s.toFixed(4)}) translate(-360, -640)">
      <rect x="80" y="450" width="560" height="380" rx="95" fill="#000000" stroke="rgba(255, 255, 255, 0.05)" stroke-width="2" />
      <clipPath id="photoClip">
        <rect x="190" y="475" width="340" height="200" rx="45" />
      </clipPath>
      <image href="data:image/jpeg;base64,${templatePhotoBase64}" x="190" y="475" width="340" height="200" preserveAspectRatio="xMidYMid slice" clip-path="url(#photoClip)" />
      <text x="190" y="707" font-family="'${escapeXml(fontFamily)}', 'Noto Naskh Arabic', serif" font-size="24" font-weight="bold" fill="#ffffff" text-anchor="start">${escapeXml(surahName || "سورة")}</text>
      <text x="190" y="733" font-family="'Cairo', sans-serif" font-size="15" fill="rgba(255, 255, 255, 0.5)" text-anchor="start">${escapeXml(reciterName)}</text>
      <rect x="190" y="760" width="340" height="4" rx="2" fill="rgba(255, 255, 255, 0.2)" />
      <rect x="190" y="760" width="${340 * progressPct}" height="4" rx="2" fill="#ffffff" />
      <circle cx="${190 + 340 * progressPct}" cy="762" r="6" fill="#ffffff" />
      <text x="190" y="787" font-family="monospace" font-size="14" fill="rgba(255, 255, 255, 0.5)" text-anchor="start">${formatTime(elapsed)}</text>
      <text x="530" y="787" font-family="monospace" font-size="14" fill="rgba(255, 255, 255, 0.5)" text-anchor="end">${formatTime(total)}</text>
      <g transform="translate(190, 793) scale(0.95)">
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" stroke="#ffffff" stroke-width="2" fill="none" opacity="0.6"/>
      </g>
      <g transform="translate(270, 793) scale(0.95)">
        <path d="M19 20L9 12l10-8v16z" fill="#ffffff" />
        <rect x="5" y="4" width="2" height="16" rx="0.5" fill="#ffffff" />
      </g>
      <circle cx="360" cy="805" r="22" fill="#ffffff" />
      <g transform="translate(352, 797) scale(0.8)">
        <rect x="3" y="4" width="4" height="12" rx="1" fill="#000000" />
        <rect x="11" y="4" width="4" height="12" rx="1" fill="#000000" />
      </g>
      <g transform="translate(426, 793) scale(0.95)">
        <path d="M5 4l10 8-10 8V4z" fill="#ffffff" />
        <rect x="17" y="4" width="2" height="16" rx="0.5" fill="#ffffff" />
      </g>
      <g transform="translate(506, 793) scale(0.95)">
        <circle cx="12" cy="12" r="10" stroke="#ffffff" stroke-width="2" fill="none" opacity="0.6" />
        <line x1="7" y1="12" x2="17" y2="12" stroke="#ffffff" stroke-width="2" opacity="0.6" />
      </g>
    </g>
  `;
}

export function renderBasitPlayer({
  surahName, reciterName, opacity, elapsed, total, templatePhotoBase64, fontFamily = "Amiri",
  width = WIDTH, height = HEIGHT,
}) {
  const progressPct = Math.min(1, Math.max(0, elapsed / (total || 1)));
  const isLandscape = width > height;
  const cx = width / 2;
  const s = isLandscape ? Math.min(width / 1100, height / 780) : Math.min(width / 720, height / 1280);
  const midCenterY = isLandscape ? Math.round(height * 0.49) : Math.round(height * (630 / 1280));
  const reciterY = isLandscape ? Math.round(height * 0.855) : Math.round(height * (825 / 1280));
  const surahY = isLandscape ? Math.round(height * 0.935) : Math.round(height * (1090 / 1280));
  const reciterFontSize = isLandscape ? Math.round(22 * s * 0.9) : 22;
  const surahFontSize = isLandscape ? Math.round(34 * s * 0.9) : 34;

  const ovalW = 360, ovalH = 260, ovalX = 360, ovalY = 525;
  const barX = 180, barY = 690, barW = 360, ctrlY = 740;
  return `
    <g opacity="${opacity}">
      <g transform="translate(${cx.toFixed(2)}, ${midCenterY.toFixed(2)}) scale(${s.toFixed(4)}) translate(-360, -630)">
        <clipPath id="basitOvalClip">
          <ellipse cx="${ovalX}" cy="${ovalY}" rx="${ovalW / 2}" ry="${ovalH / 2}" />
        </clipPath>
        <image href="data:image/jpeg;base64,${templatePhotoBase64}" x="${ovalX - ovalW / 2}" y="${ovalY - ovalH / 2}" width="${ovalW}" height="${ovalH}" preserveAspectRatio="xMidYMid slice" clip-path="url(#basitOvalClip)" />
        <ellipse cx="${ovalX}" cy="${ovalY}" rx="${ovalW / 2}" ry="${ovalH / 2}" fill="none" stroke="rgba(0, 0, 0, 0.08)" stroke-width="2" />
        <rect x="${barX}" y="${barY}" width="${barW}" height="2.5" rx="1.25" fill="rgba(0, 0, 0, 0.18)" />
        <rect x="${barX}" y="${barY}" width="${barW * progressPct}" height="2.5" rx="1.25" fill="#000000" />
        <circle cx="${barX + barW * progressPct}" cy="${barY + 1.25}" r="6" fill="#000000" />
        <g transform="translate(220, ${ctrlY - 10}) scale(0.95)" stroke="#000000" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <polyline points="16 3 21 3 21 8"/>
          <line x1="4" y1="20" x2="21" y2="3"/>
          <polyline points="21 16 21 21 16 21"/>
          <line x1="15" y1="15" x2="21" y2="21"/>
          <line x1="4" y1="4" x2="9" y2="9"/>
        </g>
        <g transform="translate(280, ${ctrlY - 10}) scale(0.95)" fill="#000000">
          <path d="M19 20L9 12l10-8v16z" />
          <rect x="5" y="4" width="2.5" height="16" rx="0.5" />
        </g>
        <circle cx="360" cy="${ctrlY}" r="20" fill="#000000" />
        <g transform="translate(352, ${ctrlY - 10}) scale(0.95)">
          <rect x="1" y="3" width="4" height="14" rx="1" fill="#ffffff" />
          <rect x="11" y="3" width="4" height="14" rx="1" fill="#ffffff" />
        </g>
        <g transform="translate(420, ${ctrlY - 10}) scale(0.95)" fill="#000000">
          <path d="M5 4l10 8-10 8V4z" />
          <rect x="14" y="4" width="2.5" height="16" rx="0.5" />
        </g>
        <g transform="translate(480, ${ctrlY - 10}) scale(0.95)" stroke="#000000" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <polyline points="17 1 21 5 17 9"/>
          <path d="M3 11V9a4 4 0 0 1 4-4h14"/>
          <polyline points="7 23 3 19 7 15"/>
          <path d="M21 13v2a4 4 0 0 1-4 4H3"/>
        </g>
      </g>
      <text x="${cx}" y="${reciterY}" font-family="'Times New Roman', Georgia, serif" font-size="${reciterFontSize}" font-weight="bold" fill="#ffffff" text-anchor="middle">${escapeXml(reciterName)}</text>
      <text x="${cx}" y="${surahY}" font-family="'${escapeXml(fontFamily)}', 'Noto Naskh Arabic', 'Amiri', sans-serif" font-size="${surahFontSize}" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${escapeXml(surahName || "سورة")}</text>
    </g>
  `;
}

export function renderDossaryPlayer({
  verse, opacity, elapsed, total, templatePhotoBase64, startAyah, endAyah, reciterId, ayahProgress,
  fontFamily = "Amiri", showVerseText = true, width = WIDTH, height = HEIGHT,
}) {
  const progressPct = Math.min(1, Math.max(0, elapsed / (total || 1)));
  const isLandscape = width > height;
  const cx = width / 2;
  const cy = height / 2;
  const s = isLandscape ? Math.min(width / 1000, height / 780) : Math.min(width / 720, height / 1280);
  const nameY = isLandscape ? Math.round(height - 90) : Math.round(height * (1140 / 1280));
  const ayahY = isLandscape ? Math.round(height - 50) : Math.round(height * (1175 / 1280));
  const nameFontSize = isLandscape ? Math.round(22 * s * 0.9) : 22;
  const ayahFontSize = isLandscape ? Math.round(18 * s * 0.9) : 18;

  const rightAreaCenterX = 510;
  const scaledNaskhSize = 32;

  const verseWords = (verse?.text || "").split(/\s+/).filter(Boolean);
  const wordsPerLine = 4;
  const verseLines = [];
  for (let i = 0; i < verseWords.length; i += wordsPerLine) {
    verseLines.push(verseWords.slice(i, i + wordsPerLine).join(" "));
  }
  if (verseLines.length === 0 && verse?.text) verseLines.push(verse.text);

  const ayahProg = ayahProgress || 0;
  const activeLineIdx = Math.min(Math.max(0, verseLines.length - 1), Math.floor(ayahProg * verseLines.length));
  const activeLineText = verseLines[activeLineIdx] || verse?.text || "";
  const naskhStartY = 480 + 150 / 2 + 10;

  const introDuration = 1.2;
  const t = elapsed < introDuration ? (elapsed / introDuration) : 1;
  const ease = 1 - (1 - t) * (1 - t); // easeOutQuad
  const translateX = -390 * (1 - ease);

  return `
    <g opacity="${opacity}">
      <g transform="translate(${cx.toFixed(2)}, ${cy.toFixed(2)}) scale(${s.toFixed(4)}) translate(-360, -640)">
        ${showVerseText !== false && activeLineText ? `
        <text x="${rightAreaCenterX}" y="${naskhStartY}" font-family="'${escapeXml(fontFamily)}', 'Noto Naskh Arabic', serif" font-size="${scaledNaskhSize}" fill="#ffffff" text-anchor="middle" direction="rtl" filter="url(#textGlow)">
          ${escapeXml(activeLineText)}
        </text>
        ` : ""}
        <g transform="translate(${translateX.toFixed(2)}, 0)">
          <clipPath id="photoClip">
            <rect x="70" y="480" width="240" height="320" rx="35" />
          </clipPath>
          <rect x="70" y="480" width="240" height="320" rx="35" fill="none" stroke="#ffffff" stroke-width="4" filter="url(#whiteGlow)" />
          <image href="data:image/jpeg;base64,${templatePhotoBase64}" x="70" y="480" width="240" height="320" preserveAspectRatio="xMidYMid slice" clip-path="url(#photoClip)" />
        </g>
        <rect x="360" y="660" width="300" height="4" rx="2" fill="rgba(255, 255, 255, 0.2)" />
        <rect x="360" y="660" width="${300 * progressPct}" height="4" rx="2" fill="#ffffff" />
        <circle cx="${360 + 300 * progressPct}" cy="662" r="5" fill="#ffffff" />
        <text x="360" y="684" font-family="monospace" font-size="12" fill="rgba(255, 255, 255, 0.5)" text-anchor="start">${formatTime(elapsed)}</text>
        <text x="660" y="684" font-family="monospace" font-size="12" fill="rgba(255, 255, 255, 0.5)" text-anchor="end">${formatTime(total)}</text>
        <g transform="translate(360, 715) scale(0.9)">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" stroke="#ffffff" stroke-width="2" fill="none" opacity="0.6"/>
        </g>
        <g transform="translate(430, 715) scale(0.9)">
          <path d="M19 20L9 12l10-8v16z" fill="#ffffff" />
          <rect x="5" y="4" width="2" height="16" rx="0.5" fill="#ffffff" />
        </g>
        <circle cx="510" cy="726" r="20" fill="#ffffff" />
        <g transform="translate(501, 715) scale(0.8)">
          <rect x="3" y="4" width="5" height="16" rx="1" fill="#000000" />
          <rect x="12" y="4" width="5" height="16" rx="1" fill="#000000" />
        </g>
        <g transform="translate(590, 715) scale(0.9)">
          <path d="M5 4l10 8-10 8V4z" fill="#ffffff" />
          <rect x="17" y="4" width="2" height="16" rx="0.5" fill="#ffffff" />
        </g>
        <g transform="translate(660, 715) scale(0.9)">
          <circle cx="12" cy="12" r="10" stroke="#ffffff" stroke-width="2" fill="none" opacity="0.6" />
          <line x1="7" y1="12" x2="17" y2="12" stroke="#ffffff" stroke-width="2" opacity="0.6" />
        </g>
      </g>
      <text x="${cx}" y="${nameY}" font-family="'Inter', sans-serif" font-size="${nameFontSize}" font-weight="500" fill="rgba(255, 255, 255, 0.6)" text-anchor="middle">
        ${escapeXml(getSheikhAsset(reciterId).nameEn)}
      </text>
      <text x="${cx}" y="${ayahY}" font-family="monospace" font-size="${ayahFontSize}" font-weight="bold" fill="rgba(255, 255, 255, 0.4)" text-anchor="middle">
        ${startAyah === endAyah ? `AYAH ${startAyah}` : `AYAH ${startAyah} - ${endAyah}`}
      </text>
    </g>
  `;
}

export function renderBrainrotDetox({
  opacity = 1, elapsed = 0, total = 300, showTitle = true, titleText = "علاج التعفن الدماغي",
  showTimer = true, showProgressBar = true, width = WIDTH, height = HEIGHT,
}) {
  const remaining = Math.max(0, Math.ceil(total - elapsed));
  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  const timeStr = `${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
  const progressRatio = Math.min(1, Math.max(0, elapsed / (total || 1)));

  const isLandscape = width > height;
  const cx = width / 2;
  const cy = height / 2;
  const scale = isLandscape ? Math.min(width / 1280, height / 720) : Math.min(width / 720, height / 1280);
  const titleY = Math.round(cy - 80 * scale);
  const timerY = Math.round(cy + 60 * scale);
  const barY = Math.round(cy + 95 * scale);
  const barW = Math.round(240 * scale);
  const barH = Math.max(4, Math.round(4 * scale));
  const titleSize = Math.round(32 * scale);
  const timerSize = Math.round(155 * scale);

  return `
    <g opacity="${opacity}">
      ${showTitle ? `
      <!-- Title: علاج التعفن الدماغي -->
      <text x="${cx}" y="${titleY}" font-family="'Rubik', 'Amiri', 'Noto Naskh Arabic', 'Cairo', sans-serif" font-size="${titleSize}" font-weight="800" fill="#ffffff" text-anchor="middle" filter="url(#textGlow)">
        ${escapeXml(titleText || "علاج التعفن الدماغي")}
      </text>
      ` : ""}

      ${showTimer ? `
      <!-- Huge Bold Modern Numbers -->
      <text x="${cx}" y="${timerY}" font-family="'Montserrat-Black', 'Montserrat', 'Impact', 'Arial Black', sans-serif" font-size="${timerSize}" font-weight="900" fill="#ffffff" text-anchor="middle" letter-spacing="-1" filter="url(#textGlow)">
        ${timeStr}
      </text>
      ` : ""}

      ${showProgressBar ? `
      <!-- Sleek Minimalist Progress Bar -->
      <rect x="${(cx - barW / 2).toFixed(1)}" y="${barY}" width="${barW}" height="${barH}" rx="${(barH / 2).toFixed(1)}" fill="rgba(255, 255, 255, 0.25)" />
      <rect x="${(cx - barW / 2).toFixed(1)}" y="${barY}" width="${(barW * progressRatio).toFixed(2)}" height="${barH}" rx="${(barH / 2).toFixed(1)}" fill="#ffffff" filter="url(#whiteGlow)" />
      ` : ""}
    </g>
  `;
}

