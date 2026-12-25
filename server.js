/**
 * ⚡ HYPER RENDER v24
 * ==================================================
 * التحسينات عن v23 (أهمها):
 * 🔒 إزالة توكن تليجرام المكتوب في الكود (لازم يتغيّر من BotFather لأنه كان ظاهر في ريبو عام)
 * 🔒 مسارات /debug/* مقفولة افتراضياً (ENABLE_DEBUG=1 + API key)
 * 🔒 حماية path traversal في /download، وتحقق من fileId في /telegram-proxy
 * 🔒 تحقق من redirects وسقف حجم التحميل (SSRF / امتلاء الديسك)
 * ⚡ الصور (صورة الشيخ/الخلفية) بتتصغّر مرة واحدة بدل كل فريم — القوالب أسرع ~2.5x
 * ⚡ FFmpeg بدون shell (execFile) + preset/crf قابلين للضبط + -tune stillimage + 30fps ثابت
 * 🐛 إصلاح: رابط /download كان يرجّع 404 بعد النجاح لأن الملف كان بيتمسح بعد رفعه لتليجرام
 * 🧹 مسح الملفات المؤقتة فوراً بعد النجاح، وطابور له حد أقصى (503 بدل التراكم)
 */

import express from "express";
import cors from "cors";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Readable } from "stream";
import rateLimit from "express-rate-limit";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

import {
  PORT, RENDERS_DIR, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS,
  MAX_QUEUE_SIZE, ENABLE_DEBUG, EXTRA_CORS_ORIGINS,
} from "./config.js";
import { logger } from "./lib/logger.js";
import { requireApiKey } from "./lib/auth.js";
import { validateRenderRequest } from "./lib/validation.js";
import { renderQueue, createJob, getJob, jobs } from "./lib/jobs.js";
import { startRender } from "./lib/render.js";
import { startOutputCleanup } from "./lib/cleanup.js";
import { fontsReady } from "./lib/fonts.js";

// Yaqeen Live Studio Engine & Playlist
import { liveEngine } from "./yaqeen-live/engine.mjs";
import { getTickerPreviewItems } from "./yaqeen-live/ticker.mjs";
import { RECITERS, SURAHS, BACKGROUNDS, IDENTITY_THEMES, THEME_CATEGORIES, getPlaylistUrls, availableSurahIds, surahUrl, getSurahAudioUrl } from "./yaqeen-live/playlist.mjs";

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");

const ALLOWED_ORIGINS = new Set([
  "https://yaqeenalquran.online",
  "https://www.yaqeenalquran.online",
  "https://yaqeen-app.vercel.app",
  "capacitor://localhost",
  "http://localhost",
  "http://localhost:3000",
  ...EXTRA_CORS_ORIGINS,
]);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const u = new URL(origin);
    if (u.protocol === "https:" && (u.hostname === "yaqeenalquran.online" || u.hostname.endsWith(".yaqeenalquran.online"))) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

app.use(cors({
  origin: (origin, callback) => {
    callback(null, isAllowedOrigin(origin));
  },
  credentials: true,
}));

// Hugging Face Space probe & root endpoints
app.all(["/", "/api/predict"], (req, res) => {
  res.json({ status: "ok", service: "hyper-render-v24" });
});

app.use(express.json({ limit: "5mb" }));

const renderLimiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW_MS,
  max: RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "طلبات كتير أوي، حاول تاني بعد شوية" },
});

// اسم الملف لازم يكون job-<رقم>-<6 hex>.mp4 أو .jpg بالظبط — أي حاجة تانية مرفوضة (path traversal)
const FILENAME_RE = /^job-\d{10,16}-[a-f0-9]{6}\.mp4$/;
const THUMB_FILENAME_RE = /^job-\d{10,16}-[a-f0-9]{6}\.jpg$/;

// تحميل/عرض الصورة المصغرة (Thumbnail JPEG) المولّدة لكل فيديو (لليوتيوب وZernio)
app.get("/thumbnail/:filename", (req, res) => {
  const { filename } = req.params;
  if (!THUMB_FILENAME_RE.test(filename)) return res.status(400).json({ error: "اسم صورة غير صالح" });

  const filePath = path.resolve(RENDERS_DIR, filename);
  if (!fs.existsSync(filePath)) {
    const job = getJob(filename.replace(/\.jpg$/, ""));
    if (job?.thumbnailUrl && !job.thumbnailUrl.endsWith(`/thumbnail/${filename}`)) {
      return res.redirect(302, job.thumbnailUrl);
    }
    return res.status(404).json({ error: "الصورة المصغرة غير موجودة أو انتهت صلاحيتها" });
  }

  res.setHeader("Content-Type", "image/jpeg");
  res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  res.sendFile(filePath, { maxAge: "1d", immutable: true, dotfiles: "deny" }, (err) => {
    if (err && !res.headersSent) res.status(err.status || 500).end();
  });
});

// تحميل/بث الفيديو. res.sendFile بيتولى Range / HEAD / ETag / If-Modified-Since صح
// (تيك توك وإنستجرام وZernio بيعتمدوا على Range + HEAD).
app.get("/download/:filename", (req, res) => {
  const { filename } = req.params;
  if (!FILENAME_RE.test(filename)) return res.status(400).json({ error: "اسم ملف غير صالح" });

  const filePath = path.resolve(RENDERS_DIR, filename);
  if (!fs.existsSync(filePath)) {
    // لو الملف المحلي اتمسح (TTL) لكن عندنا نسخة على تليجرام، نحوّل لها
    const job = getJob(filename.replace(/\.mp4$/, ""));
    if (job?.telegramUrl) return res.redirect(302, job.telegramUrl);
    return res.status(404).json({ error: "الفيديو غير موجود أو انتهت صلاحيته" });
  }

  const isAttachment = req.query.download === "true" || req.query.dl === "1";
  res.setHeader("Content-Type", "video/mp4");
  res.setHeader("Content-Disposition", `${isAttachment ? "attachment" : "inline"}; filename="${filename}"`);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  res.sendFile(filePath, { acceptRanges: true, maxAge: "1d", immutable: true, dotfiles: "deny" }, (err) => {
    if (err && !res.headersSent) res.status(err.status || 500).end();
  });
});

// بث فيديو أو صورة تليجرام بدون كشف التوكن للعميل
const TG_FILE_ID_RE = /^[A-Za-z0-9_-]{10,250}$/;
app.get("/telegram-proxy/:fileId", async (req, res) => {
  const rawParam = req.params.fileId || "";
  const isJpg = /\.(jpe?g)$/i.test(rawParam);
  const isPng = /\.png$/i.test(rawParam);
  const fallbackMime = isJpg ? "image/jpeg" : isPng ? "image/png" : "video/mp4";
  const fileId = rawParam.replace(/\.(mp4|jpe?g|png)$/i, "");
  if (!TG_FILE_ID_RE.test(fileId)) return res.status(400).json({ error: "fileId غير صالح" });

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return res.status(503).json({ error: "TELEGRAM_BOT_TOKEN not configured" });

  try {
    const getFileRes = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`, {
      signal: AbortSignal.timeout(15000),
    });
    const getFileData = await getFileRes.json();
    if (!getFileRes.ok || !getFileData.ok || !getFileData.result?.file_path) {
      return res.status(404).json({ error: "Telegram video not found" });
    }

    const tgDirectUrl = `https://api.telegram.org/file/bot${token}/${getFileData.result.file_path}`;
    const isHead = req.method === "HEAD";
    const headers = {};
    if (req.headers.range && !isHead) headers["Range"] = req.headers.range;

    const videoRes = await fetch(tgDirectUrl, {
      method: isHead ? "HEAD" : "GET",
      headers,
      signal: AbortSignal.timeout(30000),
    });

    if (isHead && (videoRes.status === 405 || videoRes.status === 501)) {
      res.status(200);
      res.setHeader("Content-Type", fallbackMime);
      res.setHeader("Accept-Ranges", "bytes");
      if (getFileData.result.file_size) {
        res.setHeader("Content-Length", String(getFileData.result.file_size));
      }
      res.setHeader("Cache-Control", "public, max-age=86400, immutable");
      res.setHeader("Access-Control-Allow-Origin", "*");
      return res.end();
    }

    res.status(videoRes.status);
    for (const [key, value] of videoRes.headers.entries()) {
      if (["content-type", "content-length", "content-range", "accept-ranges"].includes(key.toLowerCase())) {
        if (key.toLowerCase() === "content-type" && (isJpg || isPng)) {
          res.setHeader("Content-Type", fallbackMime);
        } else {
          res.setHeader(key, value);
        }
      }
    }
    res.setHeader("Cache-Control", "public, max-age=86400, immutable");
    res.setHeader("Access-Control-Allow-Origin", "*");

    if (isHead || !videoRes.body) {
      try { await videoRes.body?.cancel(); } catch {}
      return res.end();
    }
    const stream = Readable.fromWeb(videoRes.body);
    stream.on("error", (e) => logger.error("stream_pipe_error", { error: e.message }));
    res.on("close", () => stream.destroy()); // العميل قفل الاتصال → وقّف التحميل
    stream.pipe(res);
  } catch (error) {
    logger.error("telegram_proxy_error", { fileId, error: error.message });
    if (!res.headersSent) res.status(500).json({ error: "Failed to stream telegram video" });
  }
});

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    queue: { pending: renderQueue.pending, size: renderQueue.size, max: MAX_QUEUE_SIZE },
    jobsTracked: jobs.size,
    uptimeSec: Math.floor(process.uptime()),
  });
});

app.post("/render", renderLimiter, requireApiKey, (req, res) => {
  const errors = validateRenderRequest(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ error: "طلب غير صالح", details: errors });
  }

  // حد أقصى للطابور: بدل ما الطلبات تتراكم لحد ما السيرفر يقع، نرد 503 والعميل يعيد المحاولة
  if (renderQueue.size >= MAX_QUEUE_SIZE) {
    res.setHeader("Retry-After", "60");
    return res.status(503).json({ error: "السيرفر مشغول حالياً، حاول بعد دقيقة", queueSize: renderQueue.size });
  }

  const jobId = `job-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  createJob(jobId);
  res.json({ jobId, queuePosition: renderQueue.size + renderQueue.pending });

  renderQueue.add(() => startRender(jobId, req.body)).catch(e => {
    logger.error("queue_task_failed", { jobId, error: e.message });
  });
});

app.get("/status/:jobId", requireApiKey, (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: "الطلب غير موجود (ممكن السيرفر اتعمله إعادة تشغيل — ابعت الطلب تاني)" });
  res.json(job);
});

// ─── مسارات التشخيص: مقفولة افتراضياً ───────────────────────────────
if (ENABLE_DEBUG) {
  app.get("/debug/last-errors", requireApiKey, (req, res) => {
    const failedJobs = [];
    for (const [id, job] of jobs.entries()) {
      if (job.status === "failed") failedJobs.push({ jobId: id, ...job });
    }
    failedJobs.sort((a, b) => (b.failedAt || 0) - (a.failedAt || 0));
    res.json({ count: failedJobs.length, errors: failedJobs.slice(0, 15) });
  });

  app.get("/debug/network-test", requireApiKey, async (req, res) => {
    const report = {};
    try {
      const r = await fetch("https://api.telegram.org", { signal: AbortSignal.timeout(6000) });
      report.telegramStatus = r.status;
    } catch (e) {
      report.telegramError = { message: e.message, code: e.cause?.code || e.code };
    }
    res.json(report);
  });
}

// ==================== 🕌 YAQEEN LIVE STUDIO ====================
const LIVE_PUBLIC_DIR = path.join(__dirname, "yaqeen-live/public");
if (fs.existsSync(LIVE_PUBLIC_DIR)) {
  app.use("/live", express.static(LIVE_PUBLIC_DIR, { index: "index.html" }));
  app.get("/live", (req, res) => {
    res.sendFile(path.join(LIVE_PUBLIC_DIR, "index.html"));
  });
  app.get(["/live/display", "/live/display.html"], (req, res) => {
    res.sendFile(path.join(LIVE_PUBLIC_DIR, "display.html"));
  });
  app.get(["/logo.png", "/live/logo.png"], (req, res) => {
    res.sendFile(path.join(LIVE_PUBLIC_DIR, "logo.png"));
  });
}

app.get(["/api/live/data", "/api/data"], (req, res) => {
  res.json({ reciters: RECITERS, surahs: SURAHS, backgrounds: BACKGROUNDS, themes: IDENTITY_THEMES, themeCategories: THEME_CATEGORIES });
});

// حماية لوحة التحكم: لو LIVE_ADMIN_TOKEN مضبوط لازم التوكن في كل أوامر البث (start/update/stop/status/events)
const LIVE_ADMIN_TOKEN = process.env.LIVE_ADMIN_TOKEN || "";
app.use("/api/live", (req, res, next) => {
  if (!LIVE_ADMIN_TOKEN || req.path === "/data" || req.path === "/ticker") return next();
  const bearer = String(req.headers["authorization"] || "").replace(/^Bearer\s+/i, "");
  const given = String(req.headers["x-admin-token"] || bearer || req.query.token || "");
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(LIVE_ADMIN_TOKEN).digest();
  if (crypto.timingSafeEqual(a, b)) return next();
  res.status(401).json({ success: false, error: "Unauthorized" });
});

app.get("/api/live/ticker", (req, res) => {
  res.json({ items: getTickerPreviewItems(40) });
});

app.get("/api/live/status", (req, res) => {
  res.json(liveEngine.getStatus());
});

const RECITER_ALIASES = {
  hussary: "husary",
  el_hussary: "husary",
  al_hussary: "husary",
  abdelbaset: "abdulbasit",
  abdel_baset: "abdulbasit",
  menshawi: "minshawi",
  el_minshawi: "minshawi",
  al_minshawi: "minshawi",
  muaiqly: "maher_muaiqly",
  maher: "maher_muaiqly",
  afasy: "mishary_afasy",
  alafasy: "mishary_afasy",
  dossari: "yasser_dossari",
  aldossari: "yasser_dossari"
};

app.post("/api/live/start", async (req, res) => {
  try {
    const data = req.body || {};
    const mode = data.mode || "single";

    let reciterId = RECITER_ALIASES[data.reciterId] || data.reciterId || "hassan_saleh";
    let surahId = parseInt(data.surahId, 10) || 1;

    // Auto-build tvSchedule for "playlist" mode so every Surah transition updates the live overlay automatically
    if (mode === "playlist" && (!Array.isArray(data.tvSchedule) || data.tvSchedule.length === 0)) {
      const reciterObj = RECITERS.find(r => r.id === reciterId) || RECITERS[0];
      const rName = reciterObj.name.replace(/\s*\([^)]*\)/g, "").trim();
      const orderedSurahs = availableSurahIds(reciterId, surahId).map((id) => SURAHS[id - 1]);
      data.tvSchedule = orderedSurahs.map(s => ({
        reciterId,
        surahId: s.id,
        title: s.name.startsWith("سورة") ? s.name : `سورة ${s.name}`,
        reciterName: rName,
        backgroundUrl: data.backgroundUrl
      }));
    }

    let audioUrls = data.audioUrls;
    if ((mode === "tv_channel" || mode === "playlist") && Array.isArray(data.tvSchedule) && data.tvSchedule.length > 0) {
      audioUrls = data.tvSchedule.map(item => getSurahAudioUrl(RECITER_ALIASES[item.reciterId] || item.reciterId, item.surahId));
      reciterId = RECITER_ALIASES[data.tvSchedule[0].reciterId] || data.tvSchedule[0].reciterId || reciterId;
      surahId = parseInt(data.tvSchedule[0].surahId, 10) || surahId;
    } else if (!audioUrls) {
      audioUrls = getPlaylistUrls(reciterId, surahId, mode);
    }

    const reciter = RECITERS.find(r => r.id === reciterId) || RECITERS.find(r => r.id === RECITER_ALIASES[reciterId]) || RECITERS[0];
    const surah = SURAHS.find(s => s.id === surahId) || SURAHS[0];
    const cleanReciterName = reciter.name.replace(/\s*\([^)]*\)/g, "").trim();
    const cleanSurahName = surah.name.startsWith("سورة") ? surah.name : `سورة ${surah.name}`;

    // STRICT AUDIO-BANNER SYNC:
    // If tv_channel mode, or if caption was not explicitly marked as custom by user,
    // enforce exact match with the actual audio being broadcast!
    let captionTitle = data.captionTitle;
    let captionSub = data.captionSub;
    if (!data.customCaption || mode === "tv_channel" || !captionTitle || !captionSub) {
      captionTitle = cleanSurahName;
      captionSub = `بصوت القارئ ${cleanReciterName}`;
    }

    const config = {
      ...data,
      mode,
      reciterName: cleanReciterName,
      surahName: cleanSurahName,
      captionTitle,
      captionSub,
      audioUrls,
      loop: mode === "loop"
    };

    const result = await liveEngine.start(config);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

app.post("/api/live/update", async (req, res) => {
  try {
    const data = req.body || {};
    const mode = data.mode || "single";

    let reciterId = RECITER_ALIASES[data.reciterId] || data.reciterId || "hassan_saleh";
    let surahId = parseInt(data.surahId, 10) || 1;

    // Auto-build tvSchedule for "playlist" mode so every Surah transition updates the live overlay automatically
    if (mode === "playlist" && (!Array.isArray(data.tvSchedule) || data.tvSchedule.length === 0)) {
      const reciterObj = RECITERS.find(r => r.id === reciterId) || RECITERS[0];
      const rName = reciterObj.name.replace(/\s*\([^)]*\)/g, "").trim();
      const orderedSurahs = availableSurahIds(reciterId, surahId).map((id) => SURAHS[id - 1]);
      data.tvSchedule = orderedSurahs.map(s => ({
        reciterId,
        surahId: s.id,
        title: s.name.startsWith("سورة") ? s.name : `سورة ${s.name}`,
        reciterName: rName,
        backgroundUrl: data.backgroundUrl
      }));
    }

    let audioUrls = data.audioUrls;
    if ((mode === "tv_channel" || mode === "playlist") && Array.isArray(data.tvSchedule) && data.tvSchedule.length > 0) {
      audioUrls = data.tvSchedule.map(item => getSurahAudioUrl(RECITER_ALIASES[item.reciterId] || item.reciterId, item.surahId));
      reciterId = RECITER_ALIASES[data.tvSchedule[0].reciterId] || data.tvSchedule[0].reciterId || reciterId;
      surahId = parseInt(data.tvSchedule[0].surahId, 10) || surahId;
    } else if (!audioUrls) {
      audioUrls = getPlaylistUrls(reciterId, surahId, mode);
    }

    const reciter = RECITERS.find(r => r.id === reciterId) || RECITERS.find(r => r.id === RECITER_ALIASES[reciterId]) || RECITERS[0];
    const surah = SURAHS.find(s => s.id === surahId) || SURAHS[0];
    const cleanReciterName = reciter.name.replace(/\s*\([^)]*\)/g, "").trim();
    const cleanSurahName = surah.name.startsWith("سورة") ? surah.name : `سورة ${surah.name}`;

    let captionTitle = data.captionTitle;
    let captionSub = data.captionSub;
    if (!data.customCaption || mode === "tv_channel" || !captionTitle || !captionSub) {
      captionTitle = cleanSurahName;
      captionSub = `بصوت القارئ ${cleanReciterName}`;
    }

    const config = {
      ...data,
      mode,
      reciterName: cleanReciterName,
      surahName: cleanSurahName,
      captionTitle,
      captionSub,
      audioUrls,
      loop: mode === "loop"
    };

    const result = await liveEngine.update(config);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

app.post("/api/live/stop", (req, res) => {
  const result = liveEngine.stop();
  res.json(result);
});

// SSE Events for Yaqeen Live Studio
const liveSseClients = new Set();
liveEngine.subscribe((event) => {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const client of liveSseClients) {
    try {
      client.write(payload);
    } catch (e) {
      liveSseClients.delete(client);
    }
  }
});

app.get("/api/live/events", (req, res) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive"
  });
  res.write(`data: ${JSON.stringify({ type: "init", data: liveEngine.getStatus() })}\n\n`);
  liveSseClients.add(res);
  req.on("close", () => liveSseClients.delete(res));
});
// ===============================================================

app.use((err, req, res, next) => {
  if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "JSON غير صالح" });
  if (err?.type === "entity.too.large") return res.status(413).json({ error: "الطلب كبير جداً" });
  logger.error("unhandled_error", { error: err.message, stack: err.stack, path: req.path });
  res.status(500).json({ error: "خطأ داخلي في السيرفر" });
});

startOutputCleanup();

const server = app.listen(PORT, "0.0.0.0", () => {
  logger.info("server_started", { port: PORT });
  console.log(`🚀 Hyper Render v24 Online on Port ${PORT}`);
  if (process.env.AUTO_RESUME !== "0") liveEngine.resumeFromState().catch(() => {});
});
fontsReady.then(() => logger.info("fonts_ready"));

function shutdown(signal) {
  logger.info("shutdown_signal", { signal });
  server.close(() => {
    logger.info("server_closed");
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (e) => logger.error("unhandled_rejection", { error: e?.message || String(e) }));
