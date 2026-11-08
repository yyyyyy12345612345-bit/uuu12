// server.mjs - Standalone Zero-Dependency HTTP & SSE Server for Yaqeen Live Studio
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import { liveEngine } from "./engine.mjs";
import { getTickerPreviewItems } from "./ticker.mjs";
import { RECITERS, SURAHS, BACKGROUNDS, IDENTITY_THEMES, THEME_CATEGORIES, getSurahAudioUrl, getPlaylistUrls } from "./playlist.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 4000;
const PUBLIC_DIR = path.join(__dirname, "public");

// SSE Connected Clients
const sseClients = new Set();

// Admin protection: set LIVE_ADMIN_TOKEN to require a token on control endpoints
const ADMIN_TOKEN = process.env.LIVE_ADMIN_TOKEN || "";
function isAuthorized(req, url) {
  if (!ADMIN_TOKEN) return true;
  const bearer = (req.headers["authorization"] || "").replace(/^Bearer\s+/i, "");
  const given = String(req.headers["x-admin-token"] || bearer || url.searchParams.get("token") || "");
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(ADMIN_TOKEN).digest();
  return crypto.timingSafeEqual(a, b);
}
const BOOT_TIME = Date.now();

liveEngine.subscribe((event) => {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch (e) {
      sseClients.delete(res);
    }
  }
});

function serveStatic(res, filePath, contentType) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("404 Not Found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-cache"
    });
    res.end(data);
  });
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString();
      if (body.length > 1e6) { // 1MB limit
        req.destroy();
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
  });
}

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

const server = http.createServer(async (req, res) => {
  // Enable CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Admin-Token, Authorization");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  // Health check (public, no secrets) - for uptime monitors
  if (pathname === "/health") {
    const st = liveEngine.getStatus();
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({
      ok: true,
      stream: st.status,
      uptimeSeconds: st.uptimeSeconds,
      reconnectAttempts: st.reconnectAttempts,
      serverUptimeSeconds: Math.floor((Date.now() - BOOT_TIME) / 1000)
    }));
    return;
  }

  // Protect every live-control endpoint (data/static stay public)
  if (pathname.startsWith("/api/live/") && pathname !== "/api/live/data" && pathname !== "/api/live/ticker" && !isAuthorized(req, url)) {
    res.writeHead(401, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ success: false, error: "Unauthorized" }));
    return;
  }

  // 1. Static Files
  if (pathname === "/" || pathname === "/index.html") {
    serveStatic(res, path.join(PUBLIC_DIR, "index.html"), "text/html; charset=utf-8");
    return;
  }
  if (pathname === "/display" || pathname === "/display.html" || pathname === "/live/display") {
    serveStatic(res, path.join(PUBLIC_DIR, "display.html"), "text/html; charset=utf-8");
    return;
  }
  if (pathname === "/style.css") {
    serveStatic(res, path.join(PUBLIC_DIR, "style.css"), "text/css; charset=utf-8");
    return;
  }
  if (pathname === "/app.js") {
    serveStatic(res, path.join(PUBLIC_DIR, "app.js"), "application/javascript; charset=utf-8");
    return;
  }
  if (pathname === "/logo.png" || pathname === "/live/logo.png") {
    serveStatic(res, path.join(PUBLIC_DIR, "logo.png"), "image/png");
    return;
  }

  // 2. Data APIs
  if ((pathname === "/api/data" || pathname === "/api/live/data") && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ reciters: RECITERS, surahs: SURAHS, backgrounds: BACKGROUNDS, themes: IDENTITY_THEMES, themeCategories: THEME_CATEGORIES }));
    return;
  }

  // 2.1 Ticker preview items (hadith from hadith-data.json - sourced from hadeethenc.com)
  if (pathname === "/api/live/ticker" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ items: getTickerPreviewItems(40) }));
    return;
  }

  // 3. Live Status API
  if (pathname === "/api/live/status" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(liveEngine.getStatus()));
    return;
  }

  // 4. Live Start API
  if (pathname === "/api/live/start" && req.method === "POST") {
    try {
      const data = await parseJsonBody(req);
      const mode = data.mode || "single";
      let reciterId = RECITER_ALIASES[data.reciterId] || data.reciterId || "hassan_saleh";
      let surahId = parseInt(data.surahId, 10) || 1;

      let audioUrls = data.audioUrls;
      if (mode === "tv_channel" && Array.isArray(data.tvSchedule) && data.tvSchedule.length > 0) {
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
      const audioUrl = data.audioUrl || getSurahAudioUrl(reciterId, surahId);

      // STRICT AUDIO-BANNER SYNC:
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
        audioUrl,
        audioUrls,
        loop: mode === "loop"
      };

      const result = await liveEngine.start(config);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(result));
    } catch (err) {
      res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ success: false, error: err.message }));
    }
    return;
  }

  // 4.1 Live Update (Hot-Swap) API
  if (pathname === "/api/live/update" && req.method === "POST") {
    try {
      const data = await parseJsonBody(req);
      const mode = data.mode || "single";
      let reciterId = RECITER_ALIASES[data.reciterId] || data.reciterId || "hassan_saleh";
      let surahId = parseInt(data.surahId, 10) || 1;

      let audioUrls = data.audioUrls;
      if (mode === "tv_channel" && Array.isArray(data.tvSchedule) && data.tvSchedule.length > 0) {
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
      const audioUrl = data.audioUrl || getSurahAudioUrl(reciterId, surahId);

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
        audioUrl,
        audioUrls,
        loop: mode === "loop"
      };

      const result = await liveEngine.update(config);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(result));
    } catch (err) {
      res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ success: false, error: err.message }));
    }
    return;
  }

  // 5. Live Stop API
  if (pathname === "/api/live/stop" && req.method === "POST") {
    const result = liveEngine.stop();
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(result));
    return;
  }

  // 6. Real-time Server-Sent Events (SSE)
  if (pathname === "/api/live/events" && req.method === "GET") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive"
    });
    res.write(`data: ${JSON.stringify({ type: "init", data: liveEngine.getStatus() })}\n\n`);
    sseClients.add(res);

    req.on("close", () => {
      sseClients.delete(res);
    });
    return;
  }

  // 404 Fallback
  res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({ error: "Endpoint not found" }));
});

server.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`🕌 Yaqeen Live Studio is running on: http://localhost:${PORT}`);
  console.log(`📡 Multi-Platform Quran Streaming Engine ready`);
  if (!ADMIN_TOKEN) console.warn("⚠️  LIVE_ADMIN_TOKEN غير مضبوط - لوحة التحكم مفتوحة لأي شخص!");
  console.log(`======================================================\n`);
  if (process.env.AUTO_RESUME !== "0") liveEngine.resumeFromState().catch(() => {});
});

