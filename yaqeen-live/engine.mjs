// engine.mjs - Multi-platform live streaming orchestrator (FFmpeg tee muxer)
import { spawn, spawnSync, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getSurahAudioUrl, BACKGROUNDS, SURAHS } from "./playlist.mjs";
import { getThemeById } from "./themes.mjs";
import { AudioFeeder, FEEDER_INPUT_ARGS } from "./audio-feeder.mjs";
import { sendAlert } from "./alerts.mjs";
import { VideoFeeder } from "./video-feeder.mjs";
import { TickerRotator, TICKER_CHUNK_W, TICKER_CYCLE_SEC } from "./ticker.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class EngineError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const RTMP_URL_RE = /^rtmps?:\/\/[A-Za-z0-9.\-_:/]+$/;
const KEY_RE = /^[A-Za-z0-9_\-.?=&%~+]+$/; // no | [ ] ' \ or spaces -> blocks tee-muxer injection
const PRIVATE_HOST_RE =
  /^(localhost|.*\.local|.*\.internal|127\..*|10\..*|192\.168\..*|169\.254\..*|0\..*|172\.(1[6-9]|2\d|3[01])\..*|\[.*\])$/i;
const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v)(\?.*)?$/i;
const MAX_BG_BYTES = 120 * 1024 * 1024;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

const DEFAULT_BG =
  process.env.DEFAULT_BACKGROUND_URL ||
  "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881189/5920292944983629707_g77wkb.mp4";

// في الأوضاع المتعددة السور اسم السورة والشيخ دايماً من ملف الصوت الجاري (مفيش عنوان مثبّت)
const MULTI_MODES = new Set(["tv_channel", "sequence", "playlist"]);

const STATE_FILE = process.env.STATE_FILE || path.join(__dirname, "live-state.json");

const QUALITY = {
  "720": { landscape: [1280, 720], portrait: [720, 1280], bitrate: 2800, preset: "ultrafast" },
  "1080": { landscape: [1920, 1080], portrait: [1080, 1920], bitrate: 4500, preset: "superfast" }
};

// Only http(s), no private hosts, no characters that could break the concat list
function safeHttpUrl(value, label) {
  let u;
  try {
    u = new URL(String(value).trim());
  } catch {
    throw new EngineError(`${label}: رابط غير صالح`);
  }
  if (!/^https?:$/.test(u.protocol)) throw new EngineError(`${label}: مسموح http/https فقط`);
  if (PRIVATE_HOST_RE.test(u.hostname)) throw new EngineError(`${label}: رابط داخلي غير مسموح`);
  if (/['\\\s]/.test(u.href)) throw new EngineError(`${label}: الرابط فيه رموز غير مسموحة`);
  return u.href;
}

function buildTarget(label, rawUrl, rawKey, defaultUrl, portraitOnly = false) {
  let key = String(rawKey || "").trim();
  let url = String(rawUrl || defaultUrl || "").trim().replace(/\/+$/, "");

  // Strip invisible unicode, spaces, or linebreaks that may sneak in during copying
  key = key.replace(/[\u200B-\u200D\uFEFF\r\n\t ]/g, "");

  // User pasted the full "rtmp://.../key" into the key field
  if (/^rtmps?:\/\//i.test(key)) {
    const i = key.lastIndexOf("/");
    url = key.slice(0, i).replace(/\/+$/, "");
    key = key.slice(i + 1);
  }

  // Kick / Amazon IVS requirement: stream path must include /app application name
  if (label === "Kick" || url.includes("live-video.net") || url.includes("kick.com")) {
    if (!url.endsWith("/app")) {
      url = `${url}/app`;
    }
  }

  // YouTube requirement: Prefer RTMPS over port 443 (firewall-proof across cloud hosting)
  if (label === "YouTube") {
    if (url === "rtmp://a.rtmp.youtube.com/live2" || !rawUrl) {
      url = "rtmps://a.rtmps.youtube.com/live2";
    }
  }

  if (!RTMP_URL_RE.test(url)) throw new EngineError(`${label}: رابط السيرفر (RTMP URL) غير صالح`);
  if (!key || !KEY_RE.test(key)) throw new EngineError(`${label}: مفتاح البث (Stream Key) غير صالح`);
  return { label, url: `${url}/${key}`, secret: key, portraitOnly };
}

class LiveEngine {
  constructor() {
    this.process = null;
    this.status = "idle"; // idle | starting | live | reconnecting | error
    this.startTime = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.stopRequested = false;
    this.plan = null;
    this.currentConfig = null;
    this.reconnectTimer = null;
    this.watchdog = null;
    this.stableTimer = null;
    this.lastProgressAt = 0;
    this.stats = { fps: 0, bitrate: "0 kb/s", time: "00:00:00", speed: "0x", droppedFrames: 0 };
    this.logs = [];
    this.listeners = new Set();
    this.secrets = [];
    this.feeder = null;
    this.videoFeeder = null; // only when seamless background switching is active (Linux)
    this.lastConfig = null; // full start config (what we persist for auto-resume)
    this.bgTimer = null;
    this.stateTimer = null;
    this.lastBgRotate = 0;
    this.trackChanges = 0;
    this._lastTrackIdx = null;
    this.ticker = null;
    this.tickerTimer = null;
    this._tickerSwaps = 0;
    this._tickerBusy = false;
    this._opLock = Promise.resolve();
  }

  _withOpLock(fn) {
    const run = this._opLock.then(fn, fn);
    this._opLock = run.catch(() => {});
    return run;
  }

  _targetDims(cfg = this.rawConfig) {
    const q = QUALITY[cfg?.quality || "720"] || QUALITY["720"];
    return cfg?.layout === "9:16" ? q.portrait : q.landscape;
  }

  resolveFfmpeg() {
    if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) return process.env.FFMPEG_PATH;
    const candidates = [
      "/usr/bin/ffmpeg",
      "/usr/local/bin/ffmpeg",
      "C:\\ffmpeg\\bin\\ffmpeg.exe",
      "C:\\ProgramData\\chocolatey\\bin\\ffmpeg.exe",
      path.resolve(__dirname, "../node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe")
    ];
    for (const p of candidates) if (fs.existsSync(p)) return p;
    return "ffmpeg";
  }

  // ---- logging (stream keys are always redacted) ----
  redact(text) {
    let out = String(text);
    for (const s of this.secrets) if (s.length >= 6) out = out.split(s).join("***");
    return out;
  }

  addLog(line) {
    const entry = `[${new Date().toLocaleTimeString("ar-EG")}] ${this.redact(line)}`;
    this.logs.push(entry);
    if (this.logs.length > 250) this.logs.shift();
    this.notifyListeners({ type: "log", data: entry });
  }

  subscribe(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  notifyListeners(event) {
    for (const l of this.listeners) {
      try {
        l(event);
      } catch {
        /* ignore subscriber errors */
      }
    }
  }

  _setStatus(s) {
    const prevStatus = this.status;
    this.status = s;
    this._handleAlerts(s, prevStatus);
    if (s === "idle") this._clearState();
    this.notifyListeners({ type: "status", data: this.getStatus() });
  }

  getStatus() {
    const uptimeSeconds = this.startTime ? Math.floor((Date.now() - this.startTime) / 1000) : 0;
    const now = this.feeder ? this.feeder.getNow() : null;
    if (now && now.track && this.currentConfig) {
      if (now.track.title) this.currentConfig.surah = now.track.title;
      if (now.track.reciterName) this.currentConfig.reciter = now.track.reciterName;
      if (now.track.surahId) this.currentConfig.surahId = now.track.surahId;
      this.currentConfig.elapsedSec = Math.floor(now.elapsedSec || 0);
      this.currentConfig.durationSec = Math.floor(now.durationSec || 0);
      this.currentConfig.progressPercent = Math.round(now.percent || 0);
      this.currentConfig.upNext = now.next
        ? (now.next.reciterName ? `${now.next.title} (${now.next.reciterName})` : now.next.title)
        : "";
    }
    return {
      status: this.status,
      uptimeSeconds,
      reconnectAttempts: this.reconnectAttempts,
      stats: this.stats,
      config: this.currentConfig,
      recentLogs: this.logs.slice(-30)
    };
  }

  // ---- preparation: validate everything BEFORE touching state ----
  async _cacheBackground(url, isImage, targetDims = [1920, 1080]) {
    const hash = crypto.createHash("sha1").update(url + targetDims.join("x")).digest("hex").slice(0, 12);
    const file = path.join(os.tmpdir(), `yaqeen_bg_${hash}.${isImage ? "jpg" : "mp4"}`);
    try {
      if (fs.existsSync(file) && fs.statSync(file).size > 0) {
        this.addLog("✅ الخلفية المحسنة موجودة في الكاش السريع");
        return file;
      }
      this.addLog("📥 جاري تحميل وتجهيز الخلفية بأبعاد البث المباشر...");
      const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (Number(res.headers.get("content-length") || 0) > MAX_BG_BYTES) throw new Error("الملف كبير جداً");
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > MAX_BG_BYTES) throw new Error("الملف كبير جداً");

      if (isImage) {
        try {
          const sharpModule = await import("sharp");
          const sharp = sharpModule.default || sharpModule;
          await sharp(buf)
            .resize(targetDims[0], targetDims[1], { fit: "cover", position: "center" })
            .jpeg({ quality: 85 })
            .toFile(file);
          this.addLog(`⚡ تم تحجيم صورة الخلفية مسبقاً إلى ${targetDims.join("x")} (توفير 80% من استهلاك المعالج)`);
          return file;
        } catch {
          await fs.promises.writeFile(file, buf);
        }
      } else {
        await fs.promises.writeFile(file, buf);
      }

      this.addLog("✅ تم حفظ الخلفية محلياً بنجاح");
      return file;
    } catch (err) {
      this.addLog(`⚠️ تعذر تحميل الخلفية (${err.message})، هيتم استخدام الرابط مباشرة`);
      return url;
    }
  }


  async _generateTickerStrip() {
    try {
      if (!this.ticker) this.ticker = new TickerRotator({ log: (l) => this.addLog(l) });
      const tickerPath = await this.ticker.render();
      if (this.videoFeeder && this.ticker.lastRgba) {
        this.videoFeeder.setTickerRgba(this.ticker.lastRgba, this.ticker.lastWidth, this.ticker.lastHeight, TICKER_CHUNK_W);
      }
      return {
        tickerPath,
        chunkWidth: TICKER_CHUNK_W,
        rgba: this.ticker.lastRgba,
        width: this.ticker.lastWidth,
        height: this.ticker.lastHeight
      };
    } catch (e) {
      this.addLog(`⚠️ تعذر توليد شريط النفحات: ${e.message}`);
      return null;
    }
  }

  // الشريط ثابت العرض: كل دورة كاملة نبدّل الدفعة (أحاديث جديدة) في الفراغ بين الدورتين فلا تظهر قفزة
  _startTickerRotation() {
    clearInterval(this.tickerTimer);
    this.tickerTimer = null;
    this._tickerSwaps = 0;
    if (!this.ticker || !this.plan?.hasTicker) return;
    const SWAP_AT_SEC = 68;
    this.tickerTimer = setInterval(async () => {
      if (this._tickerBusy || !this.ticker) return;
      const sec = this._parseOutTimeSeconds(String(this.stats.time || ""));
      if (sec <= 0) return;
      const k = Math.floor((sec - SWAP_AT_SEC) / TICKER_CYCLE_SEC);
      if (k > this._tickerSwaps) {
        this._tickerSwaps = k;
        this._tickerBusy = true;
        try {
          await this.ticker.render();
          if (this.videoFeeder && this.ticker.lastRgba) {
            this.videoFeeder.setTickerRgba(this.ticker.lastRgba, this.ticker.lastWidth, this.ticker.lastHeight, TICKER_CHUNK_W);
          }
        } catch { /* keep old strip */ }
        this._tickerBusy = false;
      }
    }, 4000);
  }

  _getMeccaTimeString() {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Riyadh",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).format(new Date());
    } catch {
      const d = new Date(Date.now() + 3 * 3600 * 1000);
      return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
    }
  }

  _getEgyptTimeString() {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Cairo",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).format(new Date());
    } catch {
      const now = new Date();
      const egypt = new Date(now.getTime() + 2 * 3600 * 1000);
      const h = String(egypt.getUTCHours()).padStart(2, "0");
      const m = String(egypt.getUTCMinutes()).padStart(2, "0");
      return `${h}:${m}`;
    }
  }

  async _getLogoBuffers(sharp) {
    if (this._logoBadgeBuf && this._logoMedallionBuf) {
      return { badge: this._logoBadgeBuf, medallion: this._logoMedallionBuf };
    }
    try {
      const logoPath = path.join(__dirname, "public", "logo.png");
      if (!fs.existsSync(logoPath)) return { badge: null, medallion: null };
      const circleMask34 = Buffer.from(
        `<svg width="34" height="34"><rect x="0" y="0" width="34" height="34" rx="10" fill="#fff"/></svg>`
      );
      const circleMask28 = Buffer.from(
        `<svg width="28" height="28"><circle cx="14" cy="14" r="14" fill="#fff"/></svg>`
      );
      this._logoBadgeBuf = await sharp(logoPath)
        .resize(34, 34, { fit: "cover", position: "center" })
        .composite([{ input: circleMask34, blend: "dest-in" }])
        .png()
        .toBuffer();
      this._logoMedallionBuf = await sharp(logoPath)
        .resize(28, 28, { fit: "cover", position: "center" })
        .composite([{ input: circleMask28, blend: "dest-in" }])
        .png()
        .toBuffer();
      return { badge: this._logoBadgeBuf, medallion: this._logoMedallionBuf };
    } catch {
      return { badge: null, medallion: null };
    }
  }

  async _generateOverlay(captionTitle = "سورة الفاتحة", captionSub = "بصوت القارئ الشيخ محمد صديق المنشاوي", width = 1280, height = 720, style = "yaqeen_signature", extraMeta = {}) {
    const bannerW = Math.min(width - 60, 920);
    const bannerH = 148;
    const cleanTitle = String(captionTitle || "القرآن الكريم").replace(/[<>&]/g, "");
    const cleanSub = String(captionSub || "تلاوة خاشعة").replace(/[<>&]/g, "");
    const cleanUpNext = String(extraMeta.upNextText || "").replace(/[<>&]/g, "");
    const showBrand = extraMeta.showBrand !== false;
    const showTicker = extraMeta.showTicker !== false;
    const showCaption = extraMeta.showCaption !== false;
    const progressPercent = Math.min(100, Math.max(6, Number(extraMeta.progressPercent) || 25));
    const meccaTime = extraMeta.meccaTime || this._getMeccaTimeString();
    const egyptTime = extraMeta.egyptTime || this._getEgyptTimeString();

    const pal = getThemeById(style);
    const rx = pal.radius || 24;
    const innerRx = Math.max(6, rx - 6);
    const progTrackW = Math.round(bannerW * 0.72);
    const progTrackX = Math.round((bannerW - progTrackW) / 2);
    const progFillW = Math.max(12, Math.round((progTrackW * progressPercent) / 100));

    let cornerDecor = "";
    const fType = pal.frame || "islamic_corner";
    if (fType === "yaqeen_box") {
      // Exact signature corner circles + triple dots from the Yaqeen Al-Quran official logo
      cornerDecor = `
        <g stroke="url(#goldGrad)" stroke-width="2.2" fill="none">
          <circle cx="20" cy="28" r="5.5" stroke="${pal.p1}"/>
          <circle cx="${bannerW - 20}" cy="28" r="5.5" stroke="${pal.p1}"/>
          <circle cx="20" cy="${bannerH - 14}" r="5.5" stroke="${pal.p1}"/>
          <circle cx="${bannerW - 20}" cy="${bannerH - 14}" r="5.5" stroke="${pal.p1}"/>
        </g>
        <g fill="${pal.p3}">
          <circle cx="34" cy="28" r="1.8"/><circle cx="41" cy="28" r="1.8"/><circle cx="48" cy="28" r="1.8"/>
          <circle cx="${bannerW - 34}" cy="28" r="1.8"/><circle cx="${bannerW - 41}" cy="28" r="1.8"/><circle cx="${bannerW - 48}" cy="28" r="1.8"/>
          <circle cx="34" cy="${bannerH - 14}" r="1.8"/><circle cx="41" cy="${bannerH - 14}" r="1.8"/><circle cx="48" cy="${bannerH - 14}" r="1.8"/>
          <circle cx="${bannerW - 34}" cy="${bannerH - 14}" r="1.8"/><circle cx="${bannerW - 41}" cy="${bannerH - 14}" r="1.8"/><circle cx="${bannerW - 48}" cy="${bannerH - 14}" r="1.8"/>
          <circle cx="20" cy="40" r="1.8"/><circle cx="20" cy="47" r="1.8"/><circle cx="20" cy="54" r="1.8"/>
          <circle cx="${bannerW - 20}" cy="40" r="1.8"/><circle cx="${bannerW - 20}" cy="47" r="1.8"/><circle cx="${bannerW - 20}" cy="54" r="1.8"/>
          <circle cx="20" cy="${bannerH - 26}" r="1.8"/><circle cx="20" cy="${bannerH - 33}" r="1.8"/><circle cx="20" cy="${bannerH - 40}" r="1.8"/>
          <circle cx="${bannerW - 20}" cy="${bannerH - 26}" r="1.8"/><circle cx="${bannerW - 20}" cy="${bannerH - 33}" r="1.8"/><circle cx="${bannerW - 20}" cy="${bannerH - 40}" r="1.8"/>
        </g>
      `;
    } else if (fType === "rosette") {
      cornerDecor = `
        <g transform="translate(36, ${bannerH / 2 + 6})">
          <circle cx="0" cy="0" r="22" fill="url(#bgGrad)" stroke="url(#goldGrad)" stroke-width="2"/>
          <circle cx="0" cy="0" r="15" fill="none" stroke="url(#goldGrad)" stroke-width="1" stroke-dasharray="3,2"/>
          <circle cx="0" cy="0" r="5" fill="url(#goldGrad)"/>
        </g>
        <g transform="translate(${bannerW - 36}, ${bannerH / 2 + 6})">
          <circle cx="0" cy="0" r="22" fill="url(#bgGrad)" stroke="url(#goldGrad)" stroke-width="2"/>
          <circle cx="0" cy="0" r="15" fill="none" stroke="url(#goldGrad)" stroke-width="1" stroke-dasharray="3,2"/>
          <circle cx="0" cy="0" r="5" fill="url(#goldGrad)"/>
        </g>
      `;
    } else if (fType === "octagram") {
      const star = `<g><rect x="-14" y="-14" width="28" height="28" fill="url(#bgGrad)" stroke="url(#goldGrad)" stroke-width="1.6"/><rect x="-14" y="-14" width="28" height="28" transform="rotate(45)" fill="url(#bgGrad)" stroke="url(#goldGrad)" stroke-width="1.6"/><circle cx="0" cy="0" r="4" fill="url(#goldGrad)"/></g>`;
      cornerDecor = `
        <g transform="translate(38, ${bannerH / 2 + 6})">${star}</g>
        <g transform="translate(${bannerW - 38}, ${bannerH / 2 + 6})">${star}</g>
      `;
    } else if (fType === "arch") {
      cornerDecor = `
        <path d="M 28,22 C 28,55 18,65 18,${bannerH / 2 + 6} C 18,${bannerH - 42} 28,${bannerH - 32} 28,${bannerH - 10}" fill="none" stroke="url(#goldGrad)" stroke-width="2" opacity="0.8"/>
        <path d="M ${bannerW - 28},22 C ${bannerW - 28},55 ${bannerW - 18},65 ${bannerW - 18},${bannerH / 2 + 6} C ${bannerW - 18},${bannerH - 42} ${bannerW - 28},${bannerH - 32} ${bannerW - 28},${bannerH - 10}" fill="none" stroke="url(#goldGrad)" stroke-width="2" opacity="0.8"/>
      `;
    } else if (fType === "pillars") {
      cornerDecor = `
        <g fill="url(#goldGrad)" opacity="0.85">
          <rect x="20" y="24" width="6" height="${bannerH - 36}" rx="3"/>
          <rect x="30" y="30" width="2" height="${bannerH - 48}" opacity="0.6"/>
          <rect x="${bannerW - 26}" y="24" width="6" height="${bannerH - 36}" rx="3"/>
          <rect x="${bannerW - 32}" y="30" width="2" height="${bannerH - 48}" opacity="0.6"/>
        </g>
      `;
    } else if (fType === "diamond") {
      cornerDecor = `
        <g transform="translate(36, ${bannerH / 2 + 6})"><polygon points="0,-20 20,0 0,20 -20,0" fill="url(#bgGrad)" stroke="url(#goldGrad)" stroke-width="2"/><polygon points="0,-10 10,0 0,10 -10,0" fill="url(#goldGrad)"/></g>
        <g transform="translate(${bannerW - 36}, ${bannerH / 2 + 6})"><polygon points="0,-20 20,0 0,20 -20,0" fill="url(#bgGrad)" stroke="url(#goldGrad)" stroke-width="2"/><polygon points="0,-10 10,0 0,10 -10,0" fill="url(#goldGrad)"/></g>
      `;
    } else if (fType === "kufic") {
      cornerDecor = `
        <g stroke="url(#goldGrad)" stroke-width="2" fill="none" opacity="0.85">
          <path d="M 16,42 L 16,22 L 38,22 L 38,32 L 26,32 L 26,42 Z"/>
          <path d="M ${bannerW - 16},42 L ${bannerW - 16},22 L ${bannerW - 38},22 L ${bannerW - 38},32 L ${bannerW - 26},32 L ${bannerW - 26},42 Z"/>
          <path d="M 16,${bannerH - 28} L 16,${bannerH - 8} L 38,${bannerH - 8} L 38,${bannerH - 18} L 26,${bannerH - 18} L 26,${bannerH - 28} Z"/>
          <path d="M ${bannerW - 16},${bannerH - 28} L ${bannerW - 16},${bannerH - 8} L ${bannerW - 38},${bannerH - 8} L ${bannerW - 38},${bannerH - 18} L ${bannerW - 26},${bannerH - 18} L ${bannerW - 26},${bannerH - 28} Z"/>
        </g>
      `;
    } else if (fType === "double_gold") {
      cornerDecor = `
        <rect x="8" y="16" width="${bannerW - 16}" height="${bannerH - 24}" rx="${Math.max(8, rx - 3)}" fill="none" stroke="url(#goldGrad)" stroke-width="1.4" opacity="0.75"/>
        <circle cx="24" cy="30" r="3.5" fill="url(#goldGrad)"/>
        <circle cx="${bannerW - 24}" cy="30" r="3.5" fill="url(#goldGrad)"/>
        <circle cx="24" cy="${bannerH - 18}" r="3.5" fill="url(#goldGrad)"/>
        <circle cx="${bannerW - 24}" cy="${bannerH - 18}" r="3.5" fill="url(#goldGrad)"/>
      `;
    } else if (fType === "modern") {
      cornerDecor = `
        <path d="M 16,32 A 10 10 0 0 1 26,22" fill="none" stroke="url(#goldGrad)" stroke-width="2.5"/>
        <path d="M ${bannerW - 16},32 A 10 10 0 0 0 ${bannerW - 26},22" fill="none" stroke="url(#goldGrad)" stroke-width="2.5"/>
        <path d="M 16,${bannerH - 18} A 10 10 0 0 0 26,${bannerH - 8}" fill="none" stroke="url(#goldGrad)" stroke-width="2.5"/>
        <path d="M ${bannerW - 16},${bannerH - 18} A 10 10 0 0 1 ${bannerW - 26},${bannerH - 8}" fill="none" stroke="url(#goldGrad)" stroke-width="2.5"/>
      `;
    } else {
      cornerDecor = `
        <defs>
          <g id="islamicCorner">
            <path d="M 0,0 C 18,3 32,14 36,36 C 22,32 14,18 0,0 Z" fill="url(#goldGrad)" opacity="0.32"/>
            <path d="M 4,4 C 15,7 24,15 28,28 C 18,25 12,15 4,4 Z" fill="none" stroke="url(#goldGrad)" stroke-width="1.3"/>
            <circle cx="12" cy="12" r="2.6" fill="url(#goldGrad)"/>
          </g>
        </defs>
        <use href="#islamicCorner" transform="translate(6, 14)"/>
        <use href="#islamicCorner" transform="translate(${bannerW - 6}, 14) scale(-1, 1)"/>
        <use href="#islamicCorner" transform="translate(6, ${bannerH - 6}) scale(1, -1)"/>
        <use href="#islamicCorner" transform="translate(${bannerW - 6}, ${bannerH - 6}) scale(-1, -1)"/>
      `;
    }

    // Top Center Medallion Emblem
    let medallionInner = `<path d="M -4,-5 A 6.5 6.5 0 1 0 5 4 A 5 5 0 1 1 -4 -5 Z" fill="${pal.p2}"/>`;
    if (pal.medallion === "rub_el_hizb") {
      medallionInner = `<rect x="-6" y="-6" width="12" height="12" fill="none" stroke="${pal.p2}" stroke-width="1.5"/><rect x="-6" y="-6" width="12" height="12" transform="rotate(45)" fill="none" stroke="${pal.p2}" stroke-width="1.5"/><circle cx="0" cy="0" r="2.2" fill="${pal.p1}"/>`;
    } else if (pal.medallion === "mosque") {
      medallionInner = `<path d="M -7,5 L 7,5 L 7,0 C 7,-4 0,-8 0,-8 C 0,-8 -7,-4 -7,0 Z" fill="${pal.p2}"/>`;
    } else if (pal.medallion === "diamond" || pal.medallion === "crown") {
      medallionInner = `<polygon points="0,-7 7,0 0,7 -7,0" fill="${pal.p2}"/>`;
    } else if (pal.medallion === "lamp") {
      medallionInner = `<path d="M -4,-6 L 4,-6 L 6,2 L -6,2 Z M -2,2 L 2,2 L 3,6 L -3,6 Z" fill="${pal.p2}"/>`;
    }

    // Center Divider Motif
    let dividerMotif = `<path d="M 0,-5 L 5,0 L 0,5 L -5,0 Z" fill="url(#goldGrad)"/>`;
    if (pal.divider === "dots") {
      dividerMotif = `<circle cx="-8" cy="0" r="2.5" fill="${pal.p3}"/><circle cx="0" cy="0" r="3.5" fill="${pal.p1}"/><circle cx="8" cy="0" r="2.5" fill="${pal.p3}"/>`;
    } else if (pal.divider === "rub_el_hizb" || pal.divider === "rosette") {
      dividerMotif = `<rect x="-4.5" y="-4.5" width="9" height="9" fill="url(#goldGrad)"/><rect x="-4.5" y="-4.5" width="9" height="9" transform="rotate(45)" fill="url(#goldGrad)"/>`;
    } else if (pal.divider === "crescent") {
      dividerMotif = `<circle cx="0" cy="0" r="4" fill="${pal.p2}"/>`;
    }

    const svgInner = `
      <defs>
        <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${pal.bg1}" stop-opacity="0.95"/>
          <stop offset="50%" stop-color="${pal.bg2}" stop-opacity="0.97"/>
          <stop offset="100%" stop-color="${pal.bg3}" stop-opacity="0.99"/>
        </linearGradient>
        <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${pal.p1}"/>
          <stop offset="50%" stop-color="${pal.p2}"/>
          <stop offset="100%" stop-color="${pal.p3}"/>
        </linearGradient>
        <linearGradient id="fadeLineL" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${pal.p1}" stop-opacity="0"/>
          <stop offset="100%" stop-color="${pal.p2}" stop-opacity="0.95"/>
        </linearGradient>
        <linearGradient id="fadeLineR" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${pal.p2}" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="${pal.p1}" stop-opacity="0"/>
        </linearGradient>
      </defs>

      <!-- Main Banner Card Body -->
      <rect x="4" y="12" width="${bannerW - 8}" height="${bannerH - 16}" rx="${rx}" fill="url(#bgGrad)" stroke="url(#goldGrad)" stroke-width="2.2"/>
      <rect x="12" y="20" width="${bannerW - 24}" height="${bannerH - 32}" rx="${innerRx}" fill="none" stroke="url(#goldGrad)" stroke-width="1" stroke-dasharray="${fType === "yaqeen_box" ? "0" : "6,4"}" opacity="${fType === "yaqeen_box" ? "0.35" : "0.55"}"/>

      ${cornerDecor}

      <!-- Top Center Medallion -->
      <g transform="translate(${bannerW / 2}, 12)">
        <circle cx="0" cy="0" r="16" fill="${pal.bg1}" stroke="url(#goldGrad)" stroke-width="2"/>
        ${medallionInner}
      </g>

      <!-- Surah Title -->
      <text x="${bannerW / 2}" y="60" font-family="Cairo, Amiri, Arial, sans-serif" font-size="31" font-weight="900" fill="#ffffff" text-anchor="middle" direction="rtl">${cleanTitle}</text>

      <!-- Center Ornamental Divider -->
      <g transform="translate(${bannerW / 2}, 78)">
        <line x1="-170" y1="0" x2="-18" y2="0" stroke="url(#fadeLineL)" stroke-width="1.5"/>
        ${dividerMotif}
        <line x1="18" y1="0" x2="170" y2="0" stroke="url(#fadeLineR)" stroke-width="1.5"/>
      </g>

      <!-- Reciter Subtitle -->
      <text x="${bannerW / 2}" y="112" font-family="Cairo, Amiri, Arial, sans-serif" font-size="20" font-weight="700" fill="url(#goldGrad)" text-anchor="middle" direction="rtl">${cleanSub}</text>

      <!-- Bottom Surah Progress Track & Fill -->
      <rect x="${progTrackX}" y="${bannerH - 18}" width="${progTrackW}" height="3.5" rx="2" fill="rgba(255,255,255,0.15)"/>
      <rect x="${progTrackX + progTrackW - progFillW}" y="${bannerH - 18}" width="${progFillW}" height="3.5" rx="2" fill="url(#goldGrad)"/>
    `;

    const bannerX = Math.round((width - bannerW) / 2);
    const bannerY = Math.max(20, height - bannerH - (showTicker ? 54 : 18));
    const brandX = Math.max(12, width - 304);

    const brandHeaderSvg = showBrand
      ? `
        <!-- 1. Top Right: Official Yaqeen Station Brand Badge -->
        <g transform="translate(${brandX}, 20)">
          <rect x="0" y="0" width="280" height="48" rx="24" fill="${pal.bg1}" fill-opacity="0.94" stroke="${pal.p1}" stroke-opacity="0.8" stroke-width="1.6"/>
          <!-- Red LIVE Pill on Left Side of Badge -->
          <rect x="12" y="12" width="64" height="24" rx="12" fill="#ef4444"/>
          <circle cx="64" cy="24" r="3.5" fill="#ffffff"/>
          <text x="36" y="28" font-family="Cairo, Arial, sans-serif" font-size="11" font-weight="900" fill="#ffffff" text-anchor="middle">مباشر</text>
          <!-- Station Title & Domain -->
          <text x="230" y="22" font-family="Cairo, Amiri, Arial, sans-serif" font-size="14" font-weight="900" fill="#ffffff" text-anchor="end">يقين القرآن</text>
          <text x="230" y="38" font-family="Cairo, Arial, sans-serif" font-size="10.5" font-weight="700" fill="${pal.p2}" text-anchor="end">yaqeenalquran.online</text>
          <!-- Official Logo Frame Slot on Right -->
          <rect x="237" y="6" width="36" height="36" rx="11" fill="#271f1e" stroke="${pal.p1}" stroke-width="1.3"/>
        </g>

        ${
          cleanUpNext
            ? `
        <!-- 1.b Up Next Green Pill Below Brand Badge -->
        <g transform="translate(${Math.max(12, width - 334)}, 76)">
          <rect x="0" y="0" width="310" height="34" rx="11" fill="rgba(15, 23, 42, 0.92)" stroke="#10b981" stroke-width="1.2"/>
          <rect x="256" y="6" width="44" height="22" rx="6" fill="rgba(16, 185, 129, 0.22)"/>
          <text x="278" y="21" font-family="Cairo, Arial, sans-serif" font-size="11" font-weight="800" fill="#34d399" text-anchor="middle">التالي</text>
          <text x="128" y="22" font-family="Cairo, Amiri, Arial, sans-serif" font-size="11.5" font-weight="700" fill="#ffffff" text-anchor="middle">${cleanUpNext.slice(0, 44)}</text>
        </g>`
            : ""
        }

        <!-- 2. Top Left: Live Mecca Clock Badge -->
        <g transform="translate(24, 20)">
          <rect x="0" y="0" width="168" height="42" rx="21" fill="${pal.bg1}" fill-opacity="0.92" stroke="${pal.p1}" stroke-opacity="0.7" stroke-width="1.5"/>
          <text x="84" y="26" font-family="Cairo, Arial, sans-serif" font-size="13" font-weight="800" fill="#ffffff" text-anchor="middle">توقيت مكة: ${meccaTime}</text>
        </g>
      `
      : "";

    const tickerFooterSvg = showTicker
      ? `
        <!-- 5. Bottom Right: Live Egypt Time Badge (Opaque so ticker text scrolls underneath it) -->
        <g transform="translate(${Math.max(0, width - 168)}, ${height - 42})">
          <rect x="0" y="0" width="168" height="42" fill="url(#badgeGoldGrad)"/>
          <line x1="0" y1="0" x2="168" y2="0" stroke="${pal.p2}" stroke-width="1.5"/>
          <circle cx="152" cy="21" r="4" fill="#22c55e"/>
          <text x="76" y="27" font-family="Cairo, Arial, sans-serif" font-size="13" font-weight="900" fill="#ffffff" text-anchor="middle">توقيت مصر: ${egyptTime}</text>
        </g>
      `
      : "";

    const svg = `
      <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="badgeGoldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="${pal.bg1}"/>
            <stop offset="100%" stop-color="${pal.p1}"/>
          </linearGradient>
        </defs>

        ${brandHeaderSvg}

        ${
          showCaption
            ? `<g transform="translate(${bannerX}, ${bannerY})">${svgInner}</g>`
            : ""
        }

        ${tickerFooterSvg}
      </svg>
    `;

    const targetPath = extraMeta.targetPath || path.join(os.tmpdir(), `yaqeen_live_active_overlay.png`);
    try {
      const sharpModule = await import("sharp");
      const sharp = sharpModule.default || sharpModule;
      const logos = await this._getLogoBuffers(sharp);
      const composites = [];
      if (showBrand && logos.badge) {
        composites.push({ input: logos.badge, left: brandX + 238, top: 20 + 7 });
      }
      if (showCaption && pal.medallion === "logo" && logos.medallion) {
        composites.push({
          input: logos.medallion,
          left: Math.round(bannerX + bannerW / 2 - 14),
          top: Math.round(bannerY + 12 - 14)
        });
      }
      let pipeline = sharp(Buffer.from(svg)).ensureAlpha();
      if (composites.length > 0) {
        pipeline = pipeline.composite(composites);
      }
      // 1) Update in-memory VideoFeeder compositor immediately (<0.3ms on next frame, zero FFmpeg image2 delay!)
      const rawObj = await pipeline.clone().raw().toBuffer({ resolveWithObject: true });
      this._lastOverlayRgba = rawObj.data;
      this._lastOverlayW = rawObj.info.width;
      this._lastOverlayH = rawObj.info.height;
      if (this.videoFeeder) {
        this.videoFeeder.setOverlayRgba(rawObj.data, rawObj.info.width, rawObj.info.height);
      }
      // 2) Write PNG atomically for fallback
      const pngBuf = await pipeline.png().toBuffer();
      const tmpPath = `${targetPath}.tmp.png`;
      fs.writeFileSync(tmpPath, pngBuf);
      try {
        fs.renameSync(tmpPath, targetPath);
      } catch {
        fs.writeFileSync(targetPath, pngBuf);
        try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
      }
      if (!extraMeta.silent) {
        this.addLog(`✨ تم تحديث الهوية التلفزيونية الكاملة للبث بنمط (${pal.name})`);
      }
      return targetPath;
    } catch (e) {
      this.addLog(`⚠️ تعذر توليد الهوية البصرية: ${e.message}`);
      return null;
    }
  }

  _parseOutTimeSeconds(timeStr) {
    if (!timeStr || typeof timeStr !== "string") return 0;
    const parts = timeStr.split(":").map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return 0;
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }

  _buildTracks(config, audio) {
    const reciterName = config.reciterName || "";
    const surahIdFromUrl = (url) => {
      const m = String(url).match(/\/(\d{3})\.mp3(?:\?|$)/i);
      const n = m ? parseInt(m[1], 10) : 0;
      return n >= 1 && n <= 114 ? n : 0;
    };
    const surahTitle = (n) => (SURAHS[n - 1] ? `سورة ${SURAHS[n - 1].name}` : "");
    if (Array.isArray(config.tvSchedule) && config.tvSchedule.length > 0) {
      const uniqueBgs = new Set(config.tvSchedule.map((it) => it.backgroundUrl).filter(Boolean));
      const forceRotateBgs = uniqueBgs.size <= 1 && config.bgRotate !== "off";
      return config.tvSchedule.map((item, i) => {
        const url = safeHttpUrl(item.audioUrl || getSurahAudioUrl(item.reciterId, item.surahId), "الصوت");
        const sid = parseInt(item.surahId, 10) || surahIdFromUrl(url);
        const bgUrl = (!forceRotateBgs && item.backgroundUrl)
          ? item.backgroundUrl
          : BACKGROUNDS[(sid ? sid - 1 + i : i) % BACKGROUNDS.length].url;
        return {
          url,
          surahId: sid,
          title: item.title || surahTitle(sid) || `سورة ${item.surahId}`,
          reciterName: item.reciterName || reciterName || "",
          sub: `بصوت القارئ ${item.reciterName || reciterName || ""}`,
          backgroundUrl: bgUrl
        };
      });
    }
    const startBgIdx = Math.max(0, BACKGROUNDS.findIndex((b) => b.url === config.backgroundUrl));
    return audio.map((url, i) => {
      const sid = surahIdFromUrl(url);
      // التسمية دايماً من ملف الصوت الفعلي اللي بيتبث (مش من ترتيب متخيّل)
      const title = (audio.length > 1 && sid) ? surahTitle(sid) : (surahTitle(sid) || config.surahName || "القرآن الكريم");
      const bgUrl = BACKGROUNDS[(startBgIdx + i) % BACKGROUNDS.length].url;
      return {
        url,
        surahId: sid,
        title,
        reciterName,
        sub: reciterName ? `بصوت القارئ ${reciterName}` : "تلاوة خاشعة",
        backgroundUrl: bgUrl
      };
    });
  }

  _shouldRotateOnSurah() {
    if (!this.rawConfig) return false;
    if (this.rawConfig.bgRotate === "surah") return true;
    if (this.rawConfig.bgRotate === "hourly") return false;
    // في وضع التسلسل المتصل أو القناة التلفزيونية 24/7، نُبدّل الخلفية تلقائياً مع كل سورة ما لم يطلب المستخدم الإيقاف الصريح
    return MULTI_MODES.has(this.rawConfig.mode) && this.rawConfig.bgRotate !== "off";
  }

  async _precacheNextBackground() {
    try {
      if (!this.feeder || !this.rawConfig) return;
      const now = this.feeder.getNow();
      const nextBg = now?.next?.backgroundUrl;
      if (!nextBg) return;
      const [bw, bh] = this._targetDims(this.rawConfig);
      const isImg = !VIDEO_EXT_RE.test(new URL(nextBg).pathname);
      await this._cacheBackground(nextBg, isImg, [bw, bh]);
    } catch { /* ignore pre-cache errors */ }
  }

  _onTrackChange(t, idx) {
    if (!t) return;
    if (this.currentConfig) {
      this.currentConfig.surah = t.title;
      this.currentConfig.surahId = t.surahId || 0;
      if (t.reciterName) this.currentConfig.reciter = t.reciterName;
    }
    this.trackChanges++;
    const prevIdx = this._lastTrackIdx;
    this._lastTrackIdx = idx;
    // تدوير الخلفية فوراً عند الانتقال الفعلي للسورة التالية
    if (prevIdx !== null && (prevIdx !== idx || this.trackChanges > 1) && this._shouldRotateOnSurah()) {
      this._rotateBackground(t.surahId, t.backgroundUrl).catch((e) => this.addLog(`⚠️ تعذر تدوير الخلفية: ${e.message}`));
    }
    this.addLog(`📖 يتم الآن بث: ${t.title}${t.reciterName ? " - " + t.reciterName : ""}`);
    // تحديث شاشة البث المباشر وبيانات المتصفح فوراً في نفس اللحظة
    this._refreshOverlay()
      .then(() => this.notifyListeners({ type: "status", data: this.getStatus() }))
      .catch(() => {});
    this._precacheNextBackground();
  }

  async _refreshOverlay() {
    const cfg = this.rawConfig;
    if (!cfg) return;
    const [w, h] = this._targetDims(cfg);
    const style = cfg.captionStyle || cfg.bannerStyle || "royal_mushaf";

    let title = cfg.captionTitle || cfg.surahName || "القرآن الكريم";
    let sub = cfg.captionSub || (cfg.reciterName ? `بصوت القارئ ${cfg.reciterName}` : "تلاوة خاشعة");
    let upNextText = "";
    let progressPercent = 18;

    const now = this.feeder ? this.feeder.getNow() : null;
    if (now && now.track) {
      const custom = cfg.customCaption && !MULTI_MODES.has(cfg.mode);
      if (!custom) {
        title = now.track.title || title;
        sub = now.track.sub || sub;
      }
      if (this.currentConfig) {
        this.currentConfig.surah = title;
        if (now.track.reciterName) this.currentConfig.reciter = now.track.reciterName;
      }
      if (now.next && cfg.mode !== "loop") {
        upNextText = now.next.reciterName ? `${now.next.title} (${now.next.reciterName})` : now.next.title;
      }
      if (now.percent > 0) progressPercent = now.percent;
    }

    await this._generateOverlay(title, sub, w, h, style, {
      showBrand: cfg.showBrand !== false,
      showTicker: cfg.showTicker !== false,
      showCaption: cfg.showCaption !== false,
      upNextText,
      progressPercent,
      silent: true
    });
  }

  _startLiveOverlayLoop() {
    clearInterval(this.overlayUpdateTimer);
    this.overlayUpdateTimer = setInterval(() => {
      if ((this.status !== "live" && this.status !== "starting") || !this.rawConfig) return;
      this._refreshOverlay()
        .then(() => this.notifyListeners({ type: "status", data: this.getStatus() }))
        .catch(() => {});
    }, 2000);
  }

  async _prepare(config, opts = {}) {
    const { layout = "16:9", quality = "720", loop = false } = config;
    const q = QUALITY[quality] || QUALITY["720"];
    this.rawConfig = { ...config };

    const rawAudio = config.audioUrls || (config.audioUrl ? [config.audioUrl] : []);
    if (!Array.isArray(rawAudio) || rawAudio.length === 0) {
      throw new EngineError("لا يوجد ملف صوتي");
    }
    const audio = rawAudio.map((u) => safeHttpUrl(u, "الصوت"));
    const tracks = this._buildTracks(config, audio);
    const cycle = loop || config.mode === "sequence" || config.mode === "tv_channel";
    if (!opts.reuseFeeder) this._lastTrackIdx = null;
    const feeder = opts.reuseFeeder || new AudioFeeder({
      ffmpeg: this.resolveFfmpeg(),
      tracks,
      cycle,
      startIndex: opts.index || 0,
      startOffset: opts.offsetSec || 0,
      log: (l) => this.addLog(l),
      onTrack: (t, i) => this._onTrackChange(t, i)
    });

    // targets
    const targets = [];
    if (config.youtubeKey)
      targets.push(buildTarget("YouTube", config.youtubeUrl, config.youtubeKey, "rtmp://a.rtmp.youtube.com/live2"));
    if (config.kickKey)
      targets.push(buildTarget("Kick", config.kickUrl, config.kickKey, "rtmps://live.kick.com/app"));
    if (config.tiktokKey) {
      if (!config.tiktokUrl) throw new EngineError("TikTok: لازم تكتب Server URL (من LIVE Studio / Producer)");
      targets.push(buildTarget("TikTok", config.tiktokUrl, config.tiktokKey, "", false));
    }
    if (targets.length === 0) throw new EngineError("لم يتم تحديد أي مفتاح بث (Stream Key)");

    // background & overlay caption
    const allPortrait = layout === "9:16";
    const targetDims = allPortrait ? q.portrait : q.landscape;
    const firstTrack = tracks[opts.index || 0] || tracks[0] || {};
    const bgUrl = safeHttpUrl(config.backgroundUrl || firstTrack.backgroundUrl || DEFAULT_BG, "الخلفية");
    this.rawConfig.backgroundUrl = bgUrl;
    let isImage = !VIDEO_EXT_RE.test(new URL(bgUrl).pathname);
    let bgLocal = await this._cacheBackground(bgUrl, isImage, targetDims);

    const showCaption = config.showCaption !== false;
    const showBrand = config.showBrand !== false;
    const showTicker = config.showTicker !== false;
    const anyGraphics = showCaption || showBrand || showTicker;

    let overlayFile = null;
    let tickerData = null;
    const activeOverlayPath = path.join(os.tmpdir(), `yaqeen_live_active_overlay.png`);

    if (anyGraphics) {
      const useTrackMeta = !(config.customCaption && !MULTI_MODES.has(config.mode));
      const capTitle = (useTrackMeta && firstTrack.title) || config.captionTitle || config.surahName || "القرآن الكريم";
      const capSub = (useTrackMeta && firstTrack.sub) || config.captionSub || (config.reciterName ? `بصوت القارئ ${config.reciterName}` : "تلاوة خاشعة تريح القلوب");
      const capStyle = config.captionStyle || config.bannerStyle || "royal_mushaf";
      const secondTrack = tracks.length > 1 ? tracks[((opts.index || 0) + 1) % tracks.length] : null;
      const initialUpNext = (secondTrack && config.mode !== "loop")
        ? (secondTrack.reciterName ? `${secondTrack.title} (${secondTrack.reciterName})` : secondTrack.title)
        : "";
      overlayFile = await this._generateOverlay(capTitle, capSub, targetDims[0], targetDims[1], capStyle, {
        showBrand,
        showTicker,
        showCaption,
        upNextText: initialUpNext,
        progressPercent: 2,
        targetPath: activeOverlayPath
      });
      if (showTicker) {
        tickerData = await this._generateTickerStrip();
      }
    }

    // group targets by orientation: one x264 encode per group (TikTok = portrait)
    const landscape = allPortrait ? [] : targets.filter((t) => !t.portraitOnly);
    const portrait = allPortrait ? targets : targets.filter((t) => t.portraitOnly);
    const groups = [];
    if (landscape.length) groups.push({ dims: q.landscape, targets: landscape });
    if (portrait.length) groups.push({ dims: q.portrait, targets: portrait });

    const scaleCrop = ([w, h]) =>
      `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`;
    let filter;
    const hasOverlay = !!overlayFile;
    const hasTicker = !!tickerData && showTicker;

    // Seamless in-memory compositor + background switcher (active whenever FFmpeg supports rawvideo format, e.g. Linux / full FFmpeg)
    if (this._rawVideoSupported === undefined) {
      try {
        const fmts = execFileSync(this.resolveFfmpeg(), ["-hide_banner", "-formats"], { timeout: 4000 }).toString();
        this._rawVideoSupported = /\brawvideo\b/.test(fmts);
      } catch {
        this._rawVideoSupported = process.platform !== "win32";
      }
    }
    const seamless = !opts.noSeamless && this._rawVideoSupported;
    let videoFeeder = null;
    let videoIn;
    let audioIn;
    let overlayIn = [];
    let tickerIn = [];

    if (seamless) {
      const [vw, vh] = targetDims;
      videoFeeder = new VideoFeeder({ ffmpeg: this.resolveFfmpeg(), width: vw, height: vh, log: (l) => this.addLog(l) });
      if (this._lastOverlayRgba) {
        videoFeeder.setOverlayRgba(this._lastOverlayRgba, this._lastOverlayW, this._lastOverlayH);
      }
      if (tickerData && tickerData.rgba) {
        videoFeeder.setTickerRgba(tickerData.rgba, tickerData.width, tickerData.height, tickerData.chunkWidth);
      }
      videoFeeder.setSource(bgLocal, isImage);

      if (process.platform !== "win32") {
        videoIn = [
          "-f", "rawvideo", "-pix_fmt", "yuv420p", "-video_size", `${vw}x${vh}`, "-framerate", "25",
          "-thread_queue_size", "64", "-i", "pipe:3"
        ];
      } else {
        const tcpUrl = await videoFeeder.listenTcp();
        videoIn = [
          "-f", "rawvideo", "-pix_fmt", "yuv420p", "-video_size", `${vw}x${vh}`, "-framerate", "25",
          "-thread_queue_size", "64", "-i", tcpUrl
        ];
      }

      if (groups.length === 1) {
        const [gw, gh] = groups[0].dims;
        filter = (gw === vw && gh === vh)
          ? `[0:v]format=yuv420p[v0]`
          : `[0:v]${scaleCrop(groups[0].dims)},format=yuv420p[v0]`;
      } else {
        filter =
          `[0:v]split=${groups.length}` +
          groups.map((_, i) => `[s${i}]`).join("") +
          ";" +
          groups.map((g, i) => `[s${i}]${scaleCrop(g.dims)},format=yuv420p[v${i}]`).join(";");
      }
      this.addLog("🎞️ محرك الدمج اللحظي وتبديل الخلفيات السلس مفعّل (تحديث السورة والخلفية في 40ms)");
    } else {
      if (hasOverlay && hasTicker) {
        const chunkW = tickerData.chunkWidth;
        if (groups.length === 1) {
          filter = `[0:v]format=yuv420p,fps=25,${scaleCrop(groups[0].dims)}[bg];[bg][2:v]overlay=x='-${chunkW}+mod(t*28\\,${chunkW})':y=H-42[with_ticker];[with_ticker][3:v]overlay=0:0,format=yuv420p[v0]`;
        } else {
          filter =
            `[0:v]format=yuv420p,fps=25,split=${groups.length}` +
            groups.map((_, i) => `[s${i}]`).join("") +
            ";" +
            groups.map((g, i) => `[s${i}]${scaleCrop(g.dims)}[bg${i}];[bg${i}][2:v]overlay=x='-${chunkW}+mod(t*28\\,${chunkW})':y=H-42[tk${i}];[tk${i}][3:v]overlay=0:0,format=yuv420p[v${i}]`).join(";");
        }
      } else if (hasOverlay) {
        if (groups.length === 1) {
          filter = `[0:v]format=yuv420p,fps=25,${scaleCrop(groups[0].dims)}[bg];[bg][2:v]overlay=0:0,format=yuv420p[v0]`;
        } else {
          filter =
            `[0:v]format=yuv420p,fps=25,split=${groups.length}` +
            groups.map((_, i) => `[s${i}]`).join("") +
            ";" +
            groups.map((g, i) => `[s${i}]${scaleCrop(g.dims)}[bg${i}];[bg${i}][2:v]overlay=0:0,format=yuv420p[v${i}]`).join(";");
        }
      } else {
        if (groups.length === 1) {
          filter = `[0:v]format=yuv420p,fps=25,${scaleCrop(groups[0].dims)},format=yuv420p[v0]`;
        } else {
          filter =
            `[0:v]format=yuv420p,fps=25,split=${groups.length}` +
            groups.map((_, i) => `[s${i}]`).join("") +
            ";" +
            groups.map((g, i) => `[s${i}]${scaleCrop(g.dims)}[v${i}]`).join(";");
        }
      }
      videoIn = isImage
        ? ["-loop", "1", "-framerate", "25", "-re", "-i", bgLocal]
        : ["-stream_loop", "-1", "-re", "-i", bgLocal];
      tickerIn = (hasOverlay && hasTicker)
        ? ["-re", "-f", "image2", "-loop", "1", "-framerate", "1", "-i", tickerData.tickerPath]
        : [];
      overlayIn = overlayFile
        ? ["-re", "-f", "image2", "-loop", "1", "-framerate", "2", "-i", overlayFile]
        : [];
    }

    // Audio is fed through stdin by the AudioFeeder (real-time paced at 1.0x wall-clock speed)
    audioIn = [...FEEDER_INPUT_ARGS, "-i", "pipe:0"];

    const args = [
      "-hide_banner", "-loglevel", "warning", "-nostats",
      "-progress", "pipe:1", "-stats_period", "2",
      ...videoIn, ...audioIn, ...tickerIn, ...overlayIn,
      "-filter_complex", filter
    ];

    const br = `${q.bitrate}k`;
    groups.forEach((g, i) => {
      args.push(
        "-map", `[v${i}]`, "-map", "1:a:0",
        "-r", "25",
        "-c:v", "libx264", "-preset", q.preset,
        "-tune", "zerolatency",
        "-b:v", br, "-minrate", br, "-maxrate", br, "-bufsize", `${q.bitrate * 2}k`,
        "-x264-params", "nal-hrd=cbr:force-cfr=1:keyint=50:min-keyint=50:scenecut=0",
        "-pix_fmt", "yuv420p", "-g", "50", "-keyint_min", "50", "-sc_threshold", "0",
        "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
        "-flags", "+global_header",
        "-f", "tee",
        g.targets.map((t) => `[f=flv:onfail=ignore]${t.url}`).join("|")
      );
    });

    return {
      feeder,
      videoFeeder,
      ffmpeg: this.resolveFfmpeg(),
      args,
      secrets: targets.map((t) => t.secret),
      targets: targets.map((t) => t.label),
      hasTicker: hasOverlay && hasTicker,
      encodes: groups.length,
      size: groups.map((g) => g.dims.join("x")).join(" + "),
      bitrate: br
    };
  }

  // ---- public API ----
  start(config, resume = {}) {
    return this._withOpLock(() => this._startLocked(config, resume));
  }

  async _startLocked(config, resume = {}) {
    if (this.status !== "idle" && this.status !== "error") {
      throw new EngineError("البث شغال بالفعل!", 409);
    }
    this.addLog("🚀 بدء تشغيل محرك البث Yaqeen Live Engine...");
    const plan = await this._prepare(config, resume);

    this.plan = plan;
    if (this.feeder) this.feeder.stop();
    if (this.videoFeeder) this.videoFeeder.stop();
    this.feeder = plan.feeder;
    this.videoFeeder = plan.videoFeeder;
    this.secrets = plan.secrets;
    this.stopRequested = false;
    this.reconnectAttempts = 0;
    this.currentConfig = {
      reciter: config.reciterName,
      surah: config.surahName,
      layout: config.layout || "16:9",
      mode: config.mode || "single",
      captionStyle: config.captionStyle || "royal_mushaf",
      backgroundUrl: this.rawConfig.backgroundUrl || config.backgroundUrl || DEFAULT_BG,
      targets: {
        youtube: plan.targets.includes("YouTube"),
        kick: plan.targets.includes("Kick"),
        tiktok: plan.targets.includes("TikTok")
      }
    };
    plan.targets.forEach((t) => this.addLog(`📡 تم تجهيز وجهة: ${t}`));
    this.addLog(`⚙️ FFmpeg: ${plan.encodes} encode (${plan.size}) @ ${plan.bitrate}`);

    this.lastConfig = config;
    this._startBgRotation();
    this._spawn();
    this._startLiveOverlayLoop();
    this._startStateSaver();
    this._saveState();
    this._precacheNextBackground();
    return { success: true, message: "تم إطلاق البث" };
  }

  update(config) {
    return this._withOpLock(() => this._updateLocked(config));
  }

  async _updateLocked(config) {
    if (this.status !== "live" && this.status !== "starting") {
      return this._startLocked(config);
    }

    // Fast path: if only overlay/theme/caption changed (same audio & background & mode & layout & quality), update in-memory RGBA overlay immediately without restarting FFmpeg!
    const prev = this.rawConfig || {};
    const sameAudio =
      prev.mode === config.mode &&
      prev.reciterId === config.reciterId &&
      String(prev.surahId) === String(config.surahId) &&
      (prev.layout || "16:9") === (config.layout || "16:9") &&
      (prev.quality || "720") === (config.quality || "720") &&
      ((prev.bgRotate && prev.bgRotate !== "off" && config.bgRotate === prev.bgRotate) ||
        (prev.backgroundUrl || DEFAULT_BG) === (config.backgroundUrl || DEFAULT_BG)) &&
      config.mode !== "tv_channel";

    if (sameAudio && this.status === "live") {
      this.rawConfig = { ...prev, ...config, backgroundUrl: prev.backgroundUrl };
      this.lastConfig = { ...(this.lastConfig || {}), ...config, backgroundUrl: prev.backgroundUrl };
      this._saveState();
      await this._refreshOverlay();
      this.currentConfig = {
        ...this.currentConfig,
        reciter: config.reciterName || this.currentConfig.reciter,
        surah: config.surahName || this.currentConfig.surah,
        captionStyle: config.captionStyle || config.bannerStyle || this.currentConfig.captionStyle
      };
      this.notifyListeners({ type: "status", data: this.getStatus() });
      this.addLog("⚡ تم تحديث الهوية البصرية والنص على الشاشة فوراً بدون إعادة تشغيل البث!");
      return { success: true, message: "تم تحديث الهوية والنص فوراً" };
    }

    this.addLog("⚡ جاري تطبيق التعديلات الجديدة فوراً على البث الحي (Seamless Hot-Swap)...");
    const plan = await this._prepare(config);

    this.plan = plan;
    if (this.feeder) this.feeder.stop();
    if (this.videoFeeder) this.videoFeeder.stop();
    this.feeder = plan.feeder;
    this.videoFeeder = plan.videoFeeder;
    this.secrets = plan.secrets;
    this.stopRequested = false;
    this.reconnectAttempts = 0;
    this.currentConfig = {
      reciter: config.reciterName,
      surah: config.surahName,
      layout: config.layout || "16:9",
      mode: config.mode || "single",
      captionStyle: config.captionStyle || "royal_mushaf",
      backgroundUrl: this.rawConfig.backgroundUrl || config.backgroundUrl || DEFAULT_BG,
      targets: {
        youtube: plan.targets.includes("YouTube"),
        kick: plan.targets.includes("Kick"),
        tiktok: plan.targets.includes("TikTok")
      }
    };

    const oldProc = this.process;
    this.process = null;
    this._clearTimers();
    if (oldProc) {
      try {
        oldProc.kill("SIGKILL");
      } catch {
        /* ignore */
      }
    }

    this.lastConfig = config;
    this._startBgRotation();
    this._spawn();
    this._startLiveOverlayLoop();
    this._startStateSaver();
    this._saveState();
    this._precacheNextBackground();
    this.addLog("✅ تم تحديث القارئ والسورة والخلفية والهوية فوراً دون إنهاء البث المباشر!");
    return { success: true, message: "تم تحديث البث المباشر بنجاح" };
  }

  _spawn() {
    const usePipe3 = !!(this.videoFeeder && !this.videoFeeder.tcpServer);
    const proc = spawn(this.plan.ffmpeg, this.plan.args, {
      stdio: usePipe3 ? ["pipe", "pipe", "pipe", "pipe"] : ["pipe", "pipe", "pipe"]
    });
    this.process = proc;
    this.startTime = null;
    this.lastProgressAt = Date.now();
    this._setStatus("starting");
    proc.stdin.on("error", () => {});
    if (this.feeder) this.feeder.attach(proc.stdin);
    if (usePipe3 && proc.stdio[3]) this.videoFeeder.attach(proc.stdio[3]);
    this.stats.time = "00:00:00";
    this._startTickerRotation();
    this._startLiveOverlayLoop();

    // progress parser (stdout, key=value blocks)
    let outBuf = "";
    const cur = {};
    proc.stdout.on("data", (chunk) => {
      outBuf += chunk.toString();
      let i;
      while ((i = outBuf.indexOf("\n")) >= 0) {
        const line = outBuf.slice(0, i).trim();
        outBuf = outBuf.slice(i + 1);
        const eq = line.indexOf("=");
        if (eq < 0) continue;
        const k = line.slice(0, eq);
        const v = line.slice(eq + 1);
        cur[k] = v;
        if (k === "progress") {
          this.lastProgressAt = Date.now();
          if (cur.out_time && !cur.out_time.startsWith("-")) this.stats.time = cur.out_time.slice(0, 8);
          if (cur.fps) this.stats.fps = parseFloat(cur.fps) || 0;
          if (cur.bitrate && cur.bitrate !== "N/A") this.stats.bitrate = cur.bitrate.replace("kbits/s", " kb/s");
          if (cur.speed && cur.speed !== "N/A") this.stats.speed = cur.speed.trim();
          if (cur.drop_frames) this.stats.droppedFrames = parseInt(cur.drop_frames, 10) || 0;

          if (this.status === "starting" && this.process === proc) {
            this.startTime = Date.now();
            this._setStatus("live");
            clearTimeout(this.stableTimer);
            // stable for 60s -> reset the reconnect counter
            this.stableTimer = setTimeout(() => {
              if (this.process === proc) this.reconnectAttempts = 0;
            }, 60000);
          }
          this.notifyListeners({ type: "stats", data: this.stats });
        }
      }
    });

    // stderr -> logs (filters out repetitive swscaler pixel format notices)
    proc.stderr.on("data", (data) => {
      for (const l of data.toString().split(/\r?\n/)) {
        const t = l.trim();
        if (t && !t.includes("deprecated pixel format") && !t.includes("swscaler")) {
          this.addLog(`[FFmpeg] ${t}`);
        }
      }
    });

    // watchdog: kill if FFmpeg stalls (alive but no progress)
    clearInterval(this.watchdog);
    this.watchdog = setInterval(() => {
      if (this.process !== proc) return;
      const limit = this.status === "starting" ? 60000 : 30000;
      if (Date.now() - this.lastProgressAt > limit) {
        this.addLog("🐕 Watchdog: البث متجمد، جاري إعادة التشغيل...");
        proc.kill("SIGKILL");
      }
    }, 5000);

    proc.on("error", (err) => {
      if (this.process !== proc) return;
      this.process = null;
      if (this.feeder) this.feeder.detach();
      if (this.videoFeeder) this.videoFeeder.detach();
      this._clearTimers();
      this.addLog(`❌ تعذر تشغيل FFmpeg: ${err.message}`);
      this._setStatus("error");
      this.notifyListeners({ type: "error", message: err.message });
    });

    proc.on("close", (code, signal) => {
      if (this.process !== proc) return; // stale process (already stopped/replaced)
      this.process = null;
      if (this.feeder) this.feeder.detach();
      if (this.videoFeeder) this.videoFeeder.detach(); // keeps the current track/second so playback resumes there
      this._clearTimers();
      this.addLog(`⚠️ انتهت عملية FFmpeg (code=${code}, signal=${signal || "-"})`);

      if (this.stopRequested) {
        this.startTime = null;
        this._setStatus("idle");
        return;
      }

      // If continuous mode (loop / sequence / tv_channel), auto-reconnect immediately to maintain 24/7 broadcast
      const isContinuous = this.currentConfig?.mode === "loop" || this.currentConfig?.mode === "sequence" || this.currentConfig?.mode === "tv_channel";
      if (code === 0 && !isContinuous) {
        this.addLog("✅ اكتملت تلاوة السورة بنجاح وانتهى البث.");
        this.startTime = null;
        this._setStatus("idle");
        return;
      }

      // 24/7 modes never give up (back-off capped at 60s); single-surah mode keeps the safety limit
      const limit = isContinuous ? Infinity : this.maxReconnectAttempts;
      if (this.reconnectAttempts < limit) {
        const delay = Math.min(60000, 3000 * (this.reconnectAttempts + 1));
        this.reconnectAttempts++;
        this.addLog(
          `🔄 استئناف البث التلقائي (محاولة ${this.reconnectAttempts}) بعد ${delay / 1000} ثواني للحفاظ على استمرار البث...`
        );
        this._setStatus("reconnecting");
        this.reconnectTimer = setTimeout(() => {
          this.reconnectTimer = null;
          if (this.status === "reconnecting" && !this.stopRequested) this._spawn();
        }, delay);
      } else {
        this.addLog("❌ تم الوصول للحد الأقصى من محاولات إعادة الاتصال");
        this.startTime = null;
        this._setStatus("error");
      }
    });
  }

  // ---- Telegram alerts: down > 60s, fatal error, recovery ----
  _handleAlerts(s, prev) {
    if (s === "reconnecting" || s === "starting") {
      if (!this.alertTimer) {
        this.alertTimer = setTimeout(() => {
          this.alertTimer = null;
          if (this.status === "reconnecting" || this.status === "starting") {
            this.alertSent = true;
            sendAlert("⚠️ يقين لايف: البث متوقف منذ أكثر من دقيقة ويحاول الاتصال من جديد.");
          }
        }, 60000);
      }
    } else if (s === "live") {
      clearTimeout(this.alertTimer);
      this.alertTimer = null;
      if (this.alertSent) {
        this.alertSent = false;
        sendAlert("✅ يقين لايف: عاد البث للعمل.");
      }
    } else if (s === "error") {
      clearTimeout(this.alertTimer);
      this.alertTimer = null;
      this.alertSent = true;
      sendAlert("❌ يقين لايف: توقف البث بخطأ ولن يعيد المحاولة تلقائيًا. افتح لوحة التحكم.");
    } else if (s === "idle") {
      clearTimeout(this.alertTimer);
      this.alertTimer = null;
      this.alertSent = false;
    }
  }

  // ---- background rotation (hourly / per surah) ----
  _startBgRotation() {
    clearInterval(this.bgTimer);
    this.bgTimer = null;
    if (this.rawConfig?.bgRotate === "hourly") {
      this.bgTimer = setInterval(() => this._rotateBackground().catch(() => {}), 60 * 60 * 1000);
    }
  }

  async _rotateBackground(surahId = 0, preferredUrl = "") {
    if ((this.status !== "live" && this.status !== "starting") || !this.rawConfig || !this.feeder) return;
    if (Date.now() - this.lastBgRotate < 2000) return; // 2s anti-flap so short Surahs in Juz Amma always rotate
    const pool = BACKGROUNDS.map((b) => b.url); // كل الخلفيات (فيديو + صور) كلها متحقق منها
    if (pool.length < 2) {
      this.addLog("⚠️ تدوير الخلفية: لازم خلفيتين على الأقل");
      return;
    }
    this.lastBgRotate = Date.now();
    const curUrl = this.rawConfig.backgroundUrl;
    const cur = pool.indexOf(curUrl);

    let url = "";
    if (preferredUrl && preferredUrl !== curUrl) {
      url = preferredUrl;
    } else {
      let pick = surahId ? (surahId - 1) % pool.length : (cur >= 0 ? (cur + 1) % pool.length : 0);
      if (pick === cur) pick = (pick + 1) % pool.length;
      url = pool[pick];
    }

    const bgInfo = BACKGROUNDS.find((b) => b.url === url);
    this.addLog(`🎞️ تبديل الخلفية تلقائياً إلى: ${bgInfo ? bgInfo.name : "الخلفية التالية"}...`);

    if (this.videoFeeder) {
      // seamless: swap only the background decoder, the broadcast keeps running without interruption
      const [bw, bh] = this._targetDims(this.rawConfig);
      const isImg = !VIDEO_EXT_RE.test(new URL(url).pathname);
      const local = await this._cacheBackground(url, isImg, [bw, bh]);
      if (!this.videoFeeder) return;
      this.videoFeeder.setSource(local, isImg);
      this.rawConfig.backgroundUrl = url;
      if (this.currentConfig) this.currentConfig.backgroundUrl = url;
      if (this.lastConfig) this.lastConfig = { ...this.lastConfig, backgroundUrl: url };
      this._saveState();
      this.notifyListeners({ type: "status", data: this.getStatus() });
      this.addLog(`✅ تم تغيير الخلفية فوراً على البث المباشر (${bgInfo ? bgInfo.name : "جديدة"})`);
      return;
    }

    let plan;
    try {
      plan = await this._prepare({ ...this.rawConfig, backgroundUrl: url }, { reuseFeeder: this.feeder, noSeamless: true });
    } catch (e) {
      this.addLog(`⚠️ تعذر تدوير الخلفية: ${e.message}`);
      return;
    }
    const old = this.process;
    this.process = null;
    this._clearTimers();
    this.feeder.detach(); // remembers current surah + second
    if (old) { try { old.kill("SIGKILL"); } catch { /* ignore */ } }
    this.plan = plan;
    this.secrets = plan.secrets;
    if (this.currentConfig) this.currentConfig.backgroundUrl = url;
    if (this.lastConfig) this.lastConfig = { ...this.lastConfig, backgroundUrl: url };
    this._spawn();
    this._startLiveOverlayLoop();
    this._saveState();
    this.notifyListeners({ type: "status", data: this.getStatus() });
  }

  // ---- persisted state: resume the same surah + second after a server restart ----
  _saveState() {
    try {
      if (!this.lastConfig || !this.feeder || this.stopRequested) return;
      const now = this.feeder.getNow();
      const data = {
        savedAt: new Date().toISOString(),
        index: now.index,
        offsetSec: Math.floor(now.elapsedSec),
        config: { ...this.lastConfig, backgroundUrl: this.rawConfig?.backgroundUrl || this.lastConfig.backgroundUrl }
      };
      fs.writeFileSync(STATE_FILE, JSON.stringify(data), { mode: 0o600 });
      try { fs.chmodSync(STATE_FILE, 0o600); } catch { /* ignore on Windows */ }
    } catch { /* ignore */ }
  }

  _clearState() {
    try { fs.unlinkSync(STATE_FILE); } catch { /* ignore */ }
  }

  _startStateSaver() {
    if (this.stateTimer) return;
    this.stateTimer = setInterval(() => {
      if (this.status === "live" || this.status === "reconnecting" || this.status === "starting") this._saveState();
    }, 10000);
  }

  async resumeFromState() {
    let st;
    try { st = JSON.parse(fs.readFileSync(STATE_FILE, "utf8")); } catch { return false; }
    if (!st || !st.config) return false;
    this.addLog(`♻️ تم العثور على بث سابق - استئناف من الفقرة ${(st.index || 0) + 1} عند الثانية ${st.offsetSec || 0}`);
    try {
      await this.start(st.config, { index: st.index || 0, offsetSec: st.offsetSec || 0 });
      return true;
    } catch (e) {
      this.addLog(`⚠️ تعذر استئناف البث السابق: ${e.message}`);
      return false;
    }
  }

  _clearTimers() {
    clearInterval(this.watchdog);
    clearInterval(this.overlayUpdateTimer);
    clearInterval(this.tickerTimer);
    clearTimeout(this.stableTimer);
    this.tickerTimer = null;
    this.watchdog = null;
    this.overlayUpdateTimer = null;
    this.stableTimer = null;
  }

  stop() {
    this.stopRequested = true;
    clearInterval(this.bgTimer);
    clearInterval(this.stateTimer);
    this.bgTimer = this.stateTimer = null;
    if (this.feeder) { this.feeder.stop(); this.feeder = null; }
    if (this.videoFeeder) { this.videoFeeder.stop(); this.videoFeeder = null; }
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this._clearTimers();

    const proc = this.process;
    if (!proc) {
      this.startTime = null;
      this._setStatus("idle");
      return { success: true, message: "البث متوقف بالفعل" };
    }

    this.addLog("🛑 جاري إيقاف البث...");
    this.process = null; // makes the close handler ignore this process
    try {
      if (process.platform === "win32") {
        spawn("taskkill", ["/pid", String(proc.pid), "/f", "/t"]);
      } else {
        proc.kill("SIGTERM");
        setTimeout(() => {
          if (proc.exitCode === null && proc.signalCode === null) proc.kill("SIGKILL");
        }, 5000).unref();
      }
    } catch (e) {
      this.addLog(`⚠️ خطأ أثناء إغلاق العملية: ${e.message}`);
    }
    this.startTime = null;
    this._setStatus("idle");
    return { success: true, message: "تم إيقاف البث" };
  }
}

export const liveEngine = new LiveEngine();
