/**
 * 🚀 FINAL STABLE SERVER — V 21 (GAPLESS CINEMATIC)
 * ===================================================
 * الجودة: سينمائية عبر Remotion (Chromium Rendering)
 * الصوت: بدون أي تقطيع (Gapless via filter_complex)
 * النص: مطابق 100% للموقع (React Components)
 * الأداء: محسّن مع تتبع دقيق للتقدم
 */

import express from "express";
import cors from "cors";
import { renderMedia, getCompositions } from "@remotion/renderer";
import { bundle } from "@remotion/bundler";
import path from "path";
import fs from "fs";
import os from "os";
import { Readable } from "stream";
import { finished } from "stream/promises";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);
const app = express();
app.use(cors());
app.use(express.json({ limit: "50mb" }));

const RENDERS_DIR = path.resolve(os.tmpdir(), "renders_output");
const WORK_ROOT = path.resolve(os.tmpdir(), "yaqeen_remotion_work");
if (!fs.existsSync(RENDERS_DIR)) fs.mkdirSync(RENDERS_DIR, { recursive: true });
if (!fs.existsSync(WORK_ROOT)) fs.mkdirSync(WORK_ROOT, { recursive: true });

// Strictly scoped audio asset route (never expose os.tmpdir()!)
app.get("/assets/:workId/:filename", (req, res) => {
  const { workId, filename } = req.params;
  if (!/^work-\d{10,16}$/.test(workId) || !/^audio-\d+\.mp3$/.test(filename)) {
    return res.status(400).json({ error: "Invalid asset path" });
  }
  const resolved = path.resolve(WORK_ROOT, workId, filename);
  if (!resolved.startsWith(WORK_ROOT + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: "Asset not found" });
  }
  res.sendFile(resolved, { dotfiles: "deny" });
});
app.use("/download", express.static(RENDERS_DIR));

let cachedBundleLocation = null;
const jobs = new Map();

// ═══════════════════════════════════════
// 📦 Bundling
// ═══════════════════════════════════════
async function getBundle() {
  if (cachedBundleLocation) return cachedBundleLocation;
  console.log("📦 >> Bundling Remotion project (Warmup)...");
  const entry = path.resolve("src/remotion/Root.tsx");
  cachedBundleLocation = await bundle({ entryPoint: entry, sourceMaps: false });
  console.log("✅ >> Bundle ready!");
  return cachedBundleLocation;
}

// ═══════════════════════════════════════
// 📥 تحميل الملفات
// ═══════════════════════════════════════
async function downloadFile(url, dest) {
  console.log(`📥 >> Downloading: ${path.basename(dest)}...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${url}`);
  const fileStream = fs.createWriteStream(dest);
  await finished(Readable.fromWeb(res.body).pipe(fileStream));
}

// ═══════════════════════════════════════
// 🔊 مدة الصوت
// ═══════════════════════════════════════
async function getAudioDuration(filePath) {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", filePath,
    ]);
    return parseFloat(stdout.trim()) || 5;
  } catch { return 5; }
}

// ═══════════════════════════════════════
// 🌐 API Routes
// ═══════════════════════════════════════
app.get("/", (req, res) => {
  res.json({
    engine: "FINAL STABLE V 21 — Remotion Cinematic (Gapless Audio)",
    status: "ready",
  });
});

app.post("/render", async (req, res) => {
  const jobId = `job-${Date.now()}`;
  console.log(`\n🚀 [${jobId}] STARTING REMOTION CINEMATIC RENDER...`);
  console.log(`   Surah: ${req.body.surahName}, Verses: ${req.body.verses?.length}, Font: ${req.body.fontFamily}/${req.body.fontSize}px`);
  jobs.set(jobId, { status: "processing", progress: 0, message: "جاري التحضير..." });
  res.json({ jobId });
  renderFinalStable(jobId, req.body).catch(err => {
    console.error(`❌ [${jobId}] FATAL ERROR:`, err);
    jobs.set(jobId, { status: "failed", error: err.message });
  });
});

app.get("/status/:jobId", (req, res) => {
  res.json(jobs.get(req.params.jobId) || { error: "not found" });
});

// ═══════════════════════════════════════
// 🎬 محرك الرندرة — V 21
// ═══════════════════════════════════════
async function renderFinalStable(jobId, data) {
  const { verses, backgroundUrl } = data;
  const requestId = jobId.split("-")[1];
  const tempDir = path.resolve(WORK_ROOT, `work-${requestId}`);
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  const finalOutputName = `${jobId}.mp4`;
  const finalOutputPath = path.resolve(RENDERS_DIR, finalOutputName);

  try {
    jobs.set(jobId, { status: "processing", progress: 5, message: "📥 تحميل الملفات الصوتية والخلفية..." });

    // 1. تحميل الخلفية
    const isVideoBg = /\.(mp4|webm|mov|m4v)/i.test(backgroundUrl || "");
    const bgPath = path.resolve(tempDir, isVideoBg ? "bg.mp4" : "bg.jpg");
    if (backgroundUrl) await downloadFile(backgroundUrl, bgPath);

    // 2. تحميل الصوتيات بالتوازي مع الحفاظ على الترتيب الصارم
    console.log(`🎵 [${jobId}] Downloading ${verses.length} audio files...`);
    const audioResults = await Promise.all(verses.map(async (v, i) => {
      const aPath = path.resolve(tempDir, `audio-${i}.mp3`);
      await downloadFile(v.audio, aPath);
      const duration = await getAudioDuration(aPath);
      return { index: i, v, aPath, duration };
    }));

    // ترتيب صارم حسب الترتيب الأصلي للآيات
    audioResults.sort((a, b) => a.index - b.index);
    const audioPaths = audioResults.map(r => r.aPath);

    jobs.set(jobId, { status: "processing", progress: 20, message: "🔊 دمج الصوت بدون تقطيع..." });

    // ═══════════════════════════════════════
    // 3. 🔊 دمج الصوت بـ filter_complex — بدون أي فجوات
    // ═══════════════════════════════════════
    const mergedAudioPath = path.resolve(tempDir, "merged-gapless.aac");
    const audioInputArgs = audioPaths.flatMap((p) => ["-i", p.replace(/\\/g, "/")]);
    const audioFilterParts = audioPaths.map((_, i) =>
      `[${i}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`
    ).join(";");
    const concatInputs = audioPaths.map((_, i) => `[a${i}]`).join("");
    // 🛡️ درع كسر البصمة الرقمية لحقوق النشر (Anti-Copyright Stealth Filter)
    const isAntiCopyright = data?.antiCopyright !== false;
    const stealthChain = isAntiCopyright
      ? `;[raw_aout]asetrate=44629,atempo=0.988142,aresample=44100,equalizer=f=120:t=q:w=1.5:g=1.4,equalizer=f=3200:t=q:w=1.2:g=1.2,aecho=0.88:0.88:32|48:0.14|0.08,alimiter=limit=0.96[aout]`
      : ``;
    const outTag = isAntiCopyright ? `[raw_aout]` : `[aout]`;
    const concatFilter = `${audioFilterParts};${concatInputs}concat=n=${audioPaths.length}:v=0:a=1${outTag}${stealthChain}`;

    await execFileAsync(
      "ffmpeg",
      [...audioInputArgs, "-filter_complex", concatFilter, "-map", "[aout]", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-y", mergedAudioPath],
      { maxBuffer: 50 * 1024 * 1024 }
    );

    // حساب مدة الصوت المدمج النهائية
    const mergedDuration = await getAudioDuration(mergedAudioPath);
    console.log(`🔊 [${jobId}] Merged audio duration: ${mergedDuration.toFixed(2)}s`);

    jobs.set(jobId, { status: "processing", progress: 30, message: "⚙️ تجهيز الإطارات..." });

    // 4. حساب الإطارات لكل آية بدقة تامة لتطابق مدة الصوت
    const FPS = 30;
    let cumulativeFrames = 0;
    const processedVerses = audioResults.map(({ v, aPath, duration }) => {
      const durFrames = Math.round(duration * FPS);
      const res = {
        ...v,
        audio: `http://localhost:7860/assets/work-${requestId}/${path.basename(aPath)}`,
        durationInFrames: durFrames,
        startFrame: cumulativeFrames
      };
      cumulativeFrames += durFrames;
      return res;
    });

    // ضمان أن إجمالي الإطارات يطابق مدة الصوت المدمج بدقة متناهية
    const totalFrames = Math.round(mergedDuration * FPS) || cumulativeFrames || 300;
    if (processedVerses.length > 0 && cumulativeFrames !== totalFrames) {
      const diff = totalFrames - cumulativeFrames;
      processedVerses[processedVerses.length - 1].durationInFrames += diff;
    }

    jobs.set(jobId, { status: "processing", progress: 35, message: "📦 تجهيز Bundle..." });

    // 5. Remotion Rendering
    const bundleLocation = await getBundle();
    const comps = await getCompositions(bundleLocation, {
      inputProps: {
        ...data,
        verses: processedVerses,
        backgroundUrl: "", // سنضيف الخلفية في FFmpeg لاحقاً
        totalFrames
      }
    });
    const composition = comps.find(c => c.id === "QuranVideo");

    // إعدادات الفيديو
    composition.width = 720;
    composition.height = 1280;
    composition.fps = FPS;
    composition.durationInFrames = totalFrames;

    const overlayVideoPath = path.resolve(tempDir, "overlay-remotion.mp4");

    console.log(`🖥️ [${jobId}] Remotion rendering at ${FPS}fps, ${totalFrames} frames (~${(totalFrames/FPS).toFixed(1)}s)...`);
    jobs.set(jobId, { status: "processing", progress: 40, message: "🎬 رندرة الفيديو عبر Chromium..." });

    await renderMedia({
      composition,
      serveUrl: bundleLocation,
      outputLocation: overlayVideoPath,
      inputProps: {
        ...data,
        verses: processedVerses,
        backgroundUrl: "", // الخلفية في FFmpeg
        totalFrames
      },
      codec: "h264",
      concurrency: 1,
      chromiumOptions: {
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
      },
      onProgress: ({ progress }) => {
        const pct = Math.round(40 + progress * 40); // 40% → 80%
        if (pct % 10 === 0) console.log(`⏳ [${jobId}] Remotion progress: ${pct}%`);
        jobs.set(jobId, { status: "processing", progress: pct, message: `🎬 رندرة: ${pct}%` });
      }
    });

    console.log(`🛠️ [${jobId}] FFmpeg final merge — background + gapless audio...`);
    jobs.set(jobId, { status: "merging", progress: 85, message: "🛠️ دمج الخلفية والصوت النهائي..." });

    // ═══════════════════════════════════════
    // 6. 🛠️ الدمج النهائي — الخلفية + الفيديو + الصوت المدمج
    // ═══════════════════════════════════════
    // استخدام الصوت المدمج (gapless) بدلاً من صوت Remotion
    const bgInputArgs = isVideoBg
      ? ["-stream_loop", "-1", "-i", bgPath]
      : ["-loop", "1", "-i", bgPath];

    // التحقق من وجود صوت في الفيديو
    let hasAudio = false;
    if (isVideoBg) {
      try {
        const { stdout } = await execFileAsync("ffprobe", [
          "-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_type", "-of", "csv=p=0", bgPath,
        ]);
        if (stdout.trim().includes("audio")) {
          hasAudio = true;
        }
      } catch (e) {
        console.warn("Failed to probe video audio stream:", e.message);
      }
    }

    // blend + overlay لدمج النص فوق الخلفية مع الحفاظ على الشفافية
    const videoFilterParts = [
      `[0:v]scale=720:1280:force_original_aspect_ratio=increase:force_divisible_by=2,crop=720:1280,setsar=1[bg]`,
      `[1:v]scale=720:1280[txt]`,
      `[bg][txt]blend=all_mode=screen:all_opacity=1,format=yuv420p[out]`
    ];
    if (hasAudio) {
      videoFilterParts.push(`[0:a]volume=0.25[bga];[2:a][bga]amix=inputs=2:duration=first:dropout_transition=2[aout]`);
    }
    const filterComplex = videoFilterParts.join(";");

    const audioMapArgs = hasAudio
      ? ["-map", "[aout]", "-c:a", "aac", "-b:a", "192k", "-ar", "44100"]
      : ["-map", "2:a", "-c:a", "copy"];

    await execFileAsync(
      "ffmpeg",
      [
        ...bgInputArgs,
        "-i", overlayVideoPath,
        "-i", mergedAudioPath,
        "-filter_complex", filterComplex,
        "-map", "[out]",
        ...audioMapArgs,
        "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-shortest", "-movflags", "+faststart",
        "-y", finalOutputPath,
      ],
      { maxBuffer: 100 * 1024 * 1024 }
    );

    // ✅ نجاح
    const host = "yousef891238-render-server.hf.space";
    jobs.set(jobId, {
      status: "completed",
      progress: 100,
      url: `https://${host}/download/${finalOutputName}`,
      message: "✅ تم تصدير الفيديو بجودة سينمائية بدون تقطيع!"
    });
    console.log(`✨ [${jobId}] COMPLETED SUCCESSFULLY!`);

    // تنظيف بعد 30 دقيقة (وقت كافي لـ Make.com/Zernio يحمّلوا الفيديو)
    setTimeout(() => {
      try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch(e) {}
    }, 30 * 60 * 1000);

  } catch (err) {
    console.error(`❌ [${jobId}] ERROR:`, err);
    jobs.set(jobId, { status: "failed", error: err.message });
    setTimeout(() => {
      try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch(e) {}
    }, 5000);
  }
}

// ═══════════════════════════════════════
// 🚀 Start
// ═══════════════════════════════════════
app.listen(7860, () => {
  console.log("🚀 FINAL STABLE V 21 — Remotion Cinematic (Gapless Audio) — READY ON :7860");
  getBundle(); // Pre-warm
});
