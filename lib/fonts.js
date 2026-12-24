import fs from "fs";
import path from "path";
import os from "os";
import { execFile } from "child_process";
import { promisify } from "util";
import { Readable } from "stream";
import { finished } from "stream/promises";
import { FONTS_DIR, FONT_MAP, FONT_ALIASES } from "../config.js";
import { safePath } from "./security.js";
import { logger } from "./logger.js";

const execFileAsync = promisify(execFile);

if (!fs.existsSync(FONTS_DIR)) fs.mkdirSync(FONTS_DIR, { recursive: true });

// fontconfig: librsvg (اللي sharp بيرسم بيها الـ SVG) بتدوّر على الخطوط بالاسم.
// بنكتب fonts.conf مخصص فيه مجلد الخطوط + قواعد alias (Impact -> Anton ... إلخ)
// عشان القوالب تفضل شغالة زي ما هي من غير ما نضمّن الخط base64 في كل فريم.
function setupFontconfigFile() {
  const aliasRules = Object.entries(FONT_ALIASES)
    .map(([from, to]) => `
  <match target="pattern">
    <test qual="any" name="family"><string>${from}</string></test>
    <edit name="family" mode="assign" binding="same"><string>${to}</string></edit>
  </match>`)
    .join("");
  const confPath = path.resolve(os.tmpdir(), "hyper_render_fonts.conf");
  const conf = `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${FONTS_DIR}</dir>
  <dir>/usr/share/fonts</dir>
  <dir>/usr/local/share/fonts</dir>
  <cachedir>${path.resolve(os.tmpdir(), "fontconfig_cache")}</cachedir>${aliasRules}
</fontconfig>`;
  fs.writeFileSync(confPath, conf);
  process.env.FONTCONFIG_FILE = confPath;
  return confPath;
}
setupFontconfigFile();

async function downloadFontFile(url, dest) {
  // روابط الخطوط ثابتة من FONT_MAP (مش مدخلات مستخدم). بنحمّل لملف .part ثم rename
  // عشان ملف ناقص ما يتحسبش خط سليم لو العملية اتقطعت.
  const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`Font download failed (${res.status}): ${url}`);
  const tmp = `${dest}.${process.pid}.${Date.now()}.part`;
  try {
    await finished(Readable.fromWeb(res.body).pipe(fs.createWriteStream(tmp)));
    fs.renameSync(tmp, dest);
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch {}
    throw e;
  }
}

// مسارات الخطوط المثبتة مسبقاً على النظام (Debian / Docker) كـ fallback لو فشل التحميل من GitHub
const SYSTEM_FONT_CANDIDATES = {
  "Amiri": [
    "/usr/share/fonts/truetype/hosny-amiri/amiri-regular.ttf",
    "/usr/share/fonts/truetype/hosny-amiri/Amiri-Regular.ttf",
    "/usr/share/fonts/opentype/hosny-amiri/amiri-regular.otf",
  ],
  "Amiri-Bold": [
    "/usr/share/fonts/truetype/hosny-amiri/amiri-bold.ttf",
    "/usr/share/fonts/truetype/hosny-amiri/Amiri-Bold.ttf",
  ],
  "Noto Naskh Arabic": [
    "/usr/share/fonts/truetype/noto/NotoNaskhArabic-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf",
  ],
};

function findSystemFont(key) {
  const candidates = SYSTEM_FONT_CANDIDATES[key] || [];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c) && fs.statSync(c).size > 1024) return c;
    } catch {}
  }
  return null;
}

let fontconfigAvailable = null;
async function checkFontconfig() {
  if (fontconfigAvailable !== null) return fontconfigAvailable;
  try {
    await execFileAsync("fc-cache", ["--version"]);
    fontconfigAvailable = true;
  } catch {
    fontconfigAvailable = false;
    logger.warn("fontconfig_unavailable_fallback_to_base64_embedding");
  }
  return fontconfigAvailable;
}

const safeName = (k) => k.replace(/[^a-zA-Z0-9-]/g, "_");
const fontPathFor = (key) => safePath(FONTS_DIR, `${safeName(key)}.ttf`);

/** أي اسم خط مش موجود في FONT_MAP بيتحوّل لـ Amiri */
export function normalizeFontFamily(name) {
  return name && Object.prototype.hasOwnProperty.call(FONT_MAP, name) ? name : "Amiri";
}

// تحميل كل الخطوط مرة واحدة وقت الإقلاع + fc-cache مرة واحدة.
async function initFonts() {
  const keys = Object.keys(FONT_MAP);
  const results = await Promise.allSettled(
    keys.map(async (key) => {
      const p = fontPathFor(key);
      if (fs.existsSync(p) && fs.statSync(p).size > 1024) return;
      await downloadFontFile(FONT_MAP[key], p);
    })
  );
  const failed = results.map((r, i) => (r.status === "rejected" ? keys[i] : null)).filter(Boolean);
  if (failed.length) logger.warn("fonts_prewarm_partial", { failed });

  if (await checkFontconfig()) {
    try {
      await execFileAsync("fc-cache", ["-f", FONTS_DIR]);
      logger.info("fontconfig_cache_refreshed", { dir: FONTS_DIR, fonts: keys.length - failed.length });
    } catch (e) {
      logger.warn("fontconfig_refresh_failed", { error: e.message });
    }
  }
}

export const fontsReady = initFonts().catch((e) => {
  logger.error("fonts_init_failed", { error: e.message });
});

const fontDataCache = new Map();
const inflightFontDownloads = new Map();

async function tryDownloadMissingFont(key, dest) {
  if (inflightFontDownloads.has(key)) return inflightFontDownloads.get(key);
  const p = (async () => {
    try {
      await downloadFontFile(FONT_MAP[key], dest);
      if (await checkFontconfig()) {
        try { await execFileAsync("fc-cache", ["-f", FONTS_DIR]); } catch {}
      }
      return true;
    } catch (e) {
      logger.warn("font_retry_download_failed", { key, error: e.message });
      return false;
    }
  })().finally(() => inflightFontDownloads.delete(key));
  inflightFontDownloads.set(key, p);
  return p;
}

/**
 * بيرجّع { path, family, base64 }.
 * base64 = null لما fontconfig شغال (الأسرع)، وبيتملى بس كـ fallback لو fontconfig مش موجود.
 * لا يُخزّن محاولات التحميل الفاشلة بشكل دائم — يعيد المحاولة في الطلب التالي ويفحص خطوط النظام (Debian).
 */
export async function ensureFont(fontFamily) {
  await fontsReady;
  const key = normalizeFontFamily(fontFamily);
  if (fontDataCache.has(key)) return fontDataCache.get(key);

  let p = fontPathFor(key);
  let exists = fs.existsSync(p) && fs.statSync(p).size > 1024;

  if (!exists) {
    // إعادة محاولة التحميل في الطلب الحالي بدون كاش دائم للفشل
    await tryDownloadMissingFont(key, p);
    exists = fs.existsSync(p) && fs.statSync(p).size > 1024;
  }

  let usedSystemFallback = false;
  if (!exists) {
    const sysPath = findSystemFont(key);
    if (sysPath) {
      p = sysPath;
      exists = true;
      usedSystemFallback = true;
      logger.info("font_using_system_fallback", { key, path: sysPath });
    }
  }

  if (!exists) {
    if (key === "Amiri") throw new Error("Amiri font is unavailable");
    logger.warn("font_missing_fallback_amiri", { key });
    // لا نخزّن الـ fallback في fontDataCache تحت key حتى يُعاد تحميله في الـ job التالية
    return ensureFont("Amiri");
  }

  const hasFc = await checkFontconfig();
  const result = { path: p, family: key, base64: hasFc ? null : fs.readFileSync(p).toString("base64") };
  if (!usedSystemFallback) {
    fontDataCache.set(key, result);
  }
  return result;
}

// متحفوظة للتوافق مع الكود القديم — الـ cache بقى بيتعمل مرة واحدة في initFonts
export async function refreshFontCache() { await fontsReady; }
export async function isUsingSystemFonts() { return checkFontconfig(); }
