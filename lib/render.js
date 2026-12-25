import fs from "fs";
import os from "os";
import path from "path";
import { RENDERS_DIR, WIDTH, HEIGHT, getSheikhAsset, FRAME_BATCH, X264_PRESET, X264_CRF, OUTPUT_FPS } from "../config.js";
import { downloadFile } from "./security.js";
import { ensureFont, refreshFontCache, normalizeFontFamily } from "./fonts.js";
import { getDurationCached, getResizedBackground, prepareBackgroundRaw, downscaleToBase64 } from "./cache.js";
import { generateVerseFrame, canUseLayerFastPath, renderStaticLayer, renderTextLayer, composeLayerFrame } from "./frame.js";
import { wrapText } from "./svgUtils.js";
import { setProgress, setFailed } from "./jobs.js";
import { logger } from "./logger.js";
import { mergeAudio } from "./audioMerge.js";
import { publishResult } from "./finalize.js";
import { startBackgroundOnlyRender } from "./renderBgOnly.js";
import { generateThumbnailIntro, writeIntroOverlayFrames } from "./thumbnailIntro.js";
import { RENDER_PHASES, RenderError } from "./errors.js";
import { ffmpeg, ffprobe, threadArgs } from "./ffmpeg.js";

if (!fs.existsSync(RENDERS_DIR)) fs.mkdirSync(RENDERS_DIR, { recursive: true });

const stripTashkeel = (s) => (s || "").replace(/[\u064B-\u065F\u0670]/g, "");
const sl = (s) => s.replace(/\\/g, "/");

// Strictly lock video overlay & frame concat to constant 25fps so audio & verses stay within ±20ms
const SYNC_FPS = OUTPUT_FPS > 0 ? OUTPUT_FPS : 25;
const fpsArgs = () => ["-vsync", "cfr", "-r", String(SYNC_FPS)];

/**
 * Reads exact sample-accurate duration (in seconds) directly from a 44.1kHz stereo 16-bit PCM WAV
 * RIFF 'data' chunk — immune to VBR MP3 header estimation drift & LAME encoder padding.
 */
function readExactWavDurationSec(wavPath) {
  const buf = fs.readFileSync(wavPath);
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    return null;
  }
  let offset = 12;
  let byteRate = 44100 * 2 * 2;
  let dataBytes = 0;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === "fmt " && offset + 20 <= buf.length) {
      const br = buf.readUInt32LE(offset + 16);
      if (br > 0) byteRate = br;
    } else if (id === "data") {
      dataBytes = size;
      break;
    }
    offset += 8 + size + (size % 2);
  }
  if (dataBytes <= 0 || byteRate <= 0) return null;
  return dataBytes / byteRate;
}

export async function startRender(jobId, data) {
  // وضع "خلفية فقط": فيديو + صوت بدون أي نص (أسرع بكتير). شوف renderBgOnly.js
  if (data.backgroundOnly === true) return startBackgroundOnlyRender(jobId, data);

  const {
    verses, backgroundUrl, backgroundFit = "cover", surahName, reciterName = "Sheikh Muhammad Siddiq Al-Minshawi",
    textColor = "#ffffff", fontSize = 50, fontWeight = 700,
    filter = "none", overlay = "none", animation = "fade", textPosition = "center",
    textVerticalOffset = 0, userPlan = "free", instaHandle = "", tiktokHandle = "",
    ayahDecoration = "bracket1", videoTemplate = "default",
  } = data;
  // اسم الخط لازم يكون من القايمة المعروفة وإلا Amiri
  const fontFamily = normalizeFontFamily(data.fontFamily || "Amiri");

  const isWide = data.orientation === "landscape" || data.aspectRatio === "16:9";
  const frameW = isWide ? 1920 : WIDTH;
  const frameH = isWide ? 1080 : HEIGHT;

  const tempDir = path.resolve(os.tmpdir(), jobId);
  fs.mkdirSync(tempDir, { recursive: true });
  const progress = (pct, msg, phase = null) => setProgress(jobId, pct, msg, phase);
  let succeeded = false;

  try {
    progress(5, "تحميل الخطوط والموارد...", RENDER_PHASES.FONTS);
    let mainFont, amiriFont;
    try {
      mainFont = await ensureFont(fontFamily);
      amiriFont = await ensureFont("Amiri");
    } catch (fontErr) {
      throw new RenderError(
        RENDER_PHASES.FONTS,
        `فشل تحميل الخط المطلوب (${fontFamily})`,
        { fontFamily, error: fontErr.message },
        fontErr
      );
    }

    const isMinshawiPlayer = videoTemplate === "minshawi_player";
    const isDossaryPlayer = videoTemplate === "dossary_player";
    const isBasitPlayer = videoTemplate === "basit_player";
    const isDetox = videoTemplate === "brainrot_detox";
    const isPlayerTemplate = videoTemplate && (videoTemplate.endsWith("_player") || isMinshawiPlayer || isDossaryPlayer || isBasitPlayer);

    let naskhFont = null;
    let rubikFont = null;
    let montserratFont = null;

    try {
      if (isDossaryPlayer || isBasitPlayer) naskhFont = await ensureFont("Noto Naskh Arabic");
      if (isDetox) {
        rubikFont = await ensureFont("Rubik");
        montserratFont = await ensureFont("Montserrat-Black");
      }
      await refreshFontCache();
    } catch (fontErr2) {
      logger.warn("extra_fonts_failed", { error: fontErr2.message });
    }

    // قوالب المشغل مبنية بالكامل بتصميم خاص ولا تستخدم أي فيديو خلفية
    const effectiveBgUrl = isPlayerTemplate ? "" : (backgroundUrl || "");
    const multiBgUrls = !isPlayerTemplate && Array.isArray(data.backgroundUrls) && data.backgroundUrls.length > 0
      ? data.backgroundUrls.filter(u => typeof u === "string" && u.trim().length > 0 && !u.startsWith("color:") && !u.startsWith("gradient:"))
      : [];
    const multiBgEntries = multiBgUrls.map((url, i) => ({
      url,
      path: path.resolve(tempDir, `multi_bg_${i}.mp4`),
    }));
    const multiBgPaths = multiBgEntries.map(e => e.path);

    const isSingleVideoBg = !isPlayerTemplate && effectiveBgUrl && (
      /\.(mp4|webm|mov|m4v)(\?.*|#.*)?$/i.test(effectiveBgUrl) ||
      /videos\.pexels\.com/i.test(effectiveBgUrl) ||
      /\/video\//i.test(effectiveBgUrl)
    );
    const isVideoBg = isSingleVideoBg || multiBgPaths.length > 0;
    const bgPath = path.resolve(tempDir, isVideoBg ? "bg.mp4" : "bg.jpg");

    // تحميل الخلفية + صورة الشيخ (لو قالب مشغل) بالتوازي
    progress(15, "تحميل فيديو أو صورة الخلفية...", RENDER_PHASES.BACKGROUND_DOWNLOAD);
    const photoPath = path.resolve(tempDir, "template_photo.jpg");
    const dossaryBgPath = path.resolve(tempDir, "dossary_bg.png");
    const hasNetworkBg = !isPlayerTemplate && effectiveBgUrl &&
      !effectiveBgUrl.startsWith("color:") &&
      !effectiveBgUrl.startsWith("gradient:") &&
      effectiveBgUrl.trim().length > 0;

    const parallelDownloads = [];

    if (multiBgEntries.length > 0) {
      multiBgEntries.forEach((entry, i) => {
        parallelDownloads.push(
          downloadFile(entry.url, entry.path, { timeoutMs: 120000 }).catch(err => {
            logger.warn("multi_bg_download_fail", { error: err.message, url: entry.url, index: i });
          })
        );
      });
    } else if (hasNetworkBg) {
      parallelDownloads.push(
        downloadFile(effectiveBgUrl, bgPath, { timeoutMs: 120000 }).catch(err => {
          logger.warn("bg_download_fallback", { error: err.message, url: effectiveBgUrl });
        })
      );
    }

    if (isPlayerTemplate) {
      const sheikh = getSheikhAsset(data.reciterId);
      parallelDownloads.push(
        downloadFile(sheikh.photoUrl, photoPath).catch(e => logger.warn("sheikh_photo_failed", { error: e.message }))
      );
      if (isDossaryPlayer) {
        parallelDownloads.push(
          downloadFile("https://res.cloudinary.com/dtuyo4gqm/image/upload/v1782871516/12_gahaqi.png", dossaryBgPath)
            .catch(e => logger.warn("dossary_bg_failed", { error: e.message }))
        );
      }
    }
    await Promise.all(parallelDownloads);

    // ⚡ v24: الصور بتتصغّر مرة واحدة قبل ما تدخل في SVG كل فريم (أكبر مكسب في سرعة القوالب)
    let templatePhotoBase64 = "";
    let dossaryBgBase64 = "";
    if (isPlayerTemplate && fs.existsSync(photoPath)) {
      try { templatePhotoBase64 = await downscaleToBase64(photoPath, 640); }
      catch (e) { logger.warn("photo_downscale_failed", { error: e.message }); templatePhotoBase64 = fs.readFileSync(photoPath).toString("base64"); }
    }
    if (isDossaryPlayer && fs.existsSync(dossaryBgPath)) {
      try { dossaryBgBase64 = await downscaleToBase64(dossaryBgPath, isWide ? 1920 : 1200, { png: true }); }
      catch (e) { logger.warn("dossary_bg_downscale_failed", { error: e.message }); dossaryBgBase64 = fs.readFileSync(dossaryBgPath).toString("base64"); }
    }

    // ⚡ v24: خلفية الصورة (القالب الافتراضي) بتتجهّز مرة واحدة raw بمقاس الفريم
    let preparedBg = null;
    if (!isPlayerTemplate && !isVideoBg && multiBgPaths.length === 0 && fs.existsSync(bgPath)) {
      try {
        preparedBg = await prepareBackgroundRaw(bgPath, frameW, frameH, isWide ? "cover" : (backgroundFit || "cover"));
      } catch (e) {
        logger.warn("bg_prepare_failed_fallback_per_frame", { error: e.message });
      }
    }

    progress(25, "تحميل وتحليل الملفات الصوتية للآيات...", RENDER_PHASES.AUDIO_DOWNLOAD);

    // فحص ما إذا كان الصوت هو سورة كاملة موحدة لجميع الآيات
    const isSingleSurahAudio = verses.length > 0 && verses.every(v => v.audio === verses[0].audio);
    let verseDurations = [];
    const audioPaths = verses.map((_, i) => path.resolve(tempDir, `a-${i}.mp3`));
    let mergeAudioPaths = [...audioPaths];

    if (isSingleSurahAudio) {
      const fullSurahPath = path.resolve(tempDir, "full_surah.mp3");
      await downloadFile(verses[0].audio, fullSurahPath, { timeoutMs: 120000 });
      const totalSurahDuration = await getDurationCached(verses[0].audio, fullSurahPath);

      if (verses.length === 1) {
        verseDurations.push(totalSurahDuration);
        fs.copyFileSync(fullSurahPath, audioPaths[0]);
      } else {
        const verseWordCounts = verses.map(v => (v.text || "").trim().split(/\s+/).filter(Boolean).length || 5);
        const totalWords = verseWordCounts.reduce((a, b) => a + b, 0) || 1;
        const targetDur = Math.min(totalSurahDuration, Math.max(15, totalWords * 3.0));

        let cursor = 0;
        for (let i = 0; i < verses.length; i++) {
          const segDur = (verseWordCounts[i] / totalWords) * targetDur;
          verseDurations.push(segDur);
          await ffmpeg(["-ss", cursor.toFixed(3), "-t", segDur.toFixed(3), "-i", sl(fullSurahPath), "-c", "copy", "-y", sl(audioPaths[i])]);
          cursor += segDur;
        }
      }
    } else {
      // تحميل الصوتيات في مجموعات (10 بالتوازي)
      const AUDIO_BATCH = 10;
      for (let b = 0; b < verses.length; b += AUDIO_BATCH) {
        const batch = verses.slice(b, b + AUDIO_BATCH);
        await Promise.all(batch.map(async (v, idx) => {
          const i = b + idx;
          try {
            await downloadFile(v.audio, audioPaths[i], { timeoutMs: 60000 });
          } catch (audioErr) {
            throw new RenderError(
              RENDER_PHASES.AUDIO_DOWNLOAD,
              `فشل تحميل صوت الآية رقم ${i + 1} (${v.id || ""})`,
              { verseIndex: i, verseId: v.id, audioUrl: v.audio, error: audioErr.message },
              audioErr
            );
          }
        }));
      }

      // 🎯 ZERO-DRIFT AUDIO SYNC:
      // Decode each ayah MP3 -> lossless PCM WAV (44.1kHz stereo) so we measure EXACT sample-accurate
      // durations (0.02ms precision, zero VBR header error) AND eliminate MP3 priming/padding drift on concat!
      progress(30, "توحيد الصوت وحساب مدد الآيات بدقة العينة (Zero-Drift)...", RENDER_PHASES.AUDIO_PROBE);
      const useExactWavSync = verses.length <= 80;
      verseDurations = new Array(verses.length);

      if (useExactWavSync) {
        const WAV_BATCH = 8;
        for (let b = 0; b < verses.length; b += WAV_BATCH) {
          const batch = verses.slice(b, b + WAV_BATCH);
          await Promise.all(batch.map(async (v, idx) => {
            const i = b + idx;
            const wavPath = path.resolve(tempDir, `a-${i}.wav`);
            try {
              await ffmpeg(
                ["-i", sl(audioPaths[i]), "-vn", "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le", "-y", sl(wavPath)],
                { timeout: 30000 }
              );
              const exactDur = readExactWavDurationSec(wavPath);
              if (Number.isFinite(exactDur) && exactDur > 0.05) {
                verseDurations[i] = exactDur;
                mergeAudioPaths[i] = wavPath;
                return;
              }
            } catch (wavErr) {
              logger.warn("wav_sync_fallback_probe", { verseIndex: i, error: wavErr.message });
            }
            verseDurations[i] = await getDurationCached(v.audio, audioPaths[i]);
          }));
        }
      } else {
        const PROBE_BATCH = 6;
        for (let b = 0; b < verses.length; b += PROBE_BATCH) {
          const batch = verses.slice(b, b + PROBE_BATCH);
          const batchDurs = await Promise.all(
            batch.map((v, idx) => getDurationCached(v.audio, audioPaths[b + idx]))
          );
          for (let idx = 0; idx < batchDurs.length; idx++) {
            verseDurations[b + idx] = batchDurs[idx];
          }
        }
      }
    }

    const antiCopyrightEnabled = data.antiCopyright !== false;
    // Exact tempo scaling introduced by antiCopyright (asetrate=44629, atempo=0.988142 -> ~1.0000048x)
    const tempoFactor = antiCopyrightEnabled ? ((44100 / 44629) / 0.988142) : 1.0;
    const syncedVerseDurations = verseDurations.map((d) => d * tempoFactor);
    const audioTotal = syncedVerseDurations.reduce((a, b) => a + b, 0);
    let currentElapsed = 0;

    // 🎬 مشهد البداية (صورة مصغّرة احترافية بـ اسم السورة والشيخ) — مفعّل افتراضياً لكل فيديو
    const introEnabled = data.introThumbnail !== false;
    const requestedIntroDur = introEnabled
      ? Math.min(3.5, Math.max(0.6, Number(data.introDurationSec) || (isWide ? 1.8 : 1.0)))
      : 0;
    const ext = isVideoBg ? "png" : "jpg";
    const thumbOutPath = path.resolve(RENDERS_DIR, `${jobId}.jpg`);
    let introFrameEntries = [];
    let effectiveIntroDur = 0;
    let generatedThumbPath = null;

    if (introEnabled) {
      try {
        progress(32, "تجهيز مشهد البداية والصورة المصغّرة...", RENDER_PHASES.FRAME_RENDER);
        const autoRangeLabel = typeof data.verseRangeLabel === "string" && data.verseRangeLabel.trim()
          ? data.verseRangeLabel.trim()
          : (verses.length > 1 && verses[0]?.id && verses[verses.length - 1]?.id
            ? `الآيات ${verses[0].id} - ${verses[verses.length - 1].id}`
            : "");
        const localPhotoFallback = !isPlayerTemplate && !isVideoBg && fs.existsSync(bgPath) ? bgPath : "";
        const videoFallback = isVideoBg && fs.existsSync(bgPath)
          ? bgPath
          : (multiBgPaths.find(p => fs.existsSync(p)) || "");

        const thumbRes = await generateThumbnailIntro({
          tempDir,
          outThumbJpgPath: thumbOutPath,
          surahName,
          reciterName: (typeof data.reciterNameAr === "string" && data.reciterNameAr.trim()) ? data.reciterNameAr.trim() : reciterName,
          reciterId: typeof data.reciterId === "string" ? data.reciterId : "",
          reciterCountry: typeof data.reciterCountry === "string" ? data.reciterCountry : "",
          isWide,
          thumbnailStyle: typeof data.thumbnailStyle === "string" ? data.thumbnailStyle.trim() : "auto",
          thumbnailImageUrl: typeof data.thumbnailImageUrl === "string" ? data.thumbnailImageUrl.trim() : "",
          localPhotoPath: localPhotoFallback,
          fallbackVideoPath: videoFallback,
        });
        generatedThumbPath = thumbRes.thumbJpgPath;
        introFrameEntries = await writeIntroOverlayFrames({
          composedPngBuffer: thumbRes.composedPngBuffer,
          tempDir,
          ext,
          isVideoBg,
          introDurationSec: requestedIntroDur,
        });
        effectiveIntroDur = introFrameEntries.reduce((s, f) => s + f.dur, 0);
      } catch (thumbErr) {
        logger.warn("thumbnail_intro_skipped", { jobId, error: thumbErr.message });
        introFrameEntries = [];
        effectiveIntroDur = 0;
      }
    }

    // ⚡ v24: تجهيز الصوت وفيديو الخلفية بيشتغلوا بالتوازي مع رسم الفريمات (قبل كده كانوا بالتتابع).
    // على سيرفر فيه أكتر من CPU ده بيخفي وقت التجهيز جوه وقت الرسم.
    const mergedAudioPath0 = path.resolve(tempDir, "merged-audio.m4a");
    const startAudioMerge = () => mergeAudio({
      audioPaths: mergeAudioPaths, workDir: tempDir, outPath: mergedAudioPath0, totalSeconds: audioTotal + effectiveIntroDur,
      antiCopyright: antiCopyrightEnabled,
      introSilenceSec: effectiveIntroDur,
    });

    const needsVideoBg = isVideoBg || multiBgEntries.length > 0;
    const synthesizeFallbackVideo = async (targetPath) => {
      logger.warn("bg_video_missing_creating_fallback", { targetPath, isWide });
      const dur = Math.max(1, Math.ceil((audioTotal + effectiveIntroDur) || 60));
      await ffmpeg(["-f", "lavfi", "-i", `color=c=0x0a0a0a:s=${frameW}x${frameH}:r=25:d=${dur}`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-y", sl(targetPath)]);
      return targetPath;
    };

    const startBgPrep = async () => {
      const targetBgDur = audioTotal + effectiveIntroDur;
      if (multiBgEntries.length > 0) {
        const validMultiBgs = multiBgEntries.filter(e => fs.existsSync(e.path) && fs.statSync(e.path).size > 0);
        if (validMultiBgs.length === 0) {
          return synthesizeFallbackVideo(bgPath);
        }

        const resizedMultiPaths = [];
        for (const entry of validMultiBgs) {
          try {
            resizedMultiPaths.push(await getResizedBackground(entry.url, sl(entry.path), backgroundFit, isWide, targetBgDur, { fps: 25 }));
          } catch (clipErr) {
            logger.warn("render_multi_bg_resize_skipped", { url: entry.url, error: clipErr.message });
          }
        }
        if (resizedMultiPaths.length === 0) {
          return synthesizeFallbackVideo(bgPath);
        }

        const multiListFile = path.resolve(tempDir, "multi_bgs.txt");
        let listContent = "";
        const repeatCount = Math.max(1, Math.ceil(targetBgDur / (resizedMultiPaths.length * 5)));
        for (let r = 0; r < repeatCount; r++) {
          resizedMultiPaths.forEach(p => { listContent += `file '${sl(p)}'\n`; });
        }
        fs.writeFileSync(multiListFile, listContent);

        const concatenatedBg = path.resolve(tempDir, "concatenated_bg.mp4");
        await ffmpeg(["-f", "concat", "-safe", "0", "-i", sl(multiListFile), "-c", "copy", "-y", sl(concatenatedBg)]);
        return concatenatedBg;
      }
      // لو فشل تحميل الفيديو ننشئ فيديو بديل داكن بدل ما FFmpeg ينهار
      if (!fs.existsSync(bgPath) || fs.statSync(bgPath).size === 0) {
        return synthesizeFallbackVideo(bgPath);
      }
      return getResizedBackground(backgroundUrl, sl(bgPath), backgroundFit, isWide, targetBgDur);
    };

    const audioMergeP = startAudioMerge();
    const bgPrepP = needsVideoBg ? startBgPrep() : null;
    // نمنع unhandledRejection لو أحدهم فشل قبل ما نوصل لنقطة الانتظار — الخطأ بيتعالج عند await
    audioMergeP.catch(() => {});
    bgPrepP?.catch(() => {});

    progress(35, "توليد إطارات سطر بسطر مع الحركات وتتبع الكلمات...");

    const sf = isWide ? Math.min(Math.max(fontSize * 1.3, 36), 90) : Math.min(Math.max(fontSize * 1.6, 40), 110);
    const tw = Math.floor(frameW * (isWide ? 0.75 : 0.82));
    const frameEntries = [...introFrameEntries];
    const renderTasks = [];
    const fonts = { mainFont, amiriFont, naskhFont, rubikFont, montserratFont };

    // ⚡ المسار السريع (طبقات) لانتقال الـ fade في القالب الافتراضي — شوف frame.js
    // الحركات اللي بتغيّر مكان/حجم النص (slide/zoom/bounce...) بتفضل على المسار الأصلي.
    const MOTION_ANIMS = ["slideUp", "slide", "slideDown", "zoomIn", "zoom", "scale", "bounce", "flip", "blur", "wave"];
    const opacityOnlyAnim = !MOTION_ANIMS.includes(animation);
    let staticLayerP = null;
    const getStaticLayer = (verse0, settings0) => (staticLayerP ??= renderStaticLayer(verse0, settings0, isVideoBg, fonts));

    const processLineWithAnim = async (lineVerse, lineDur, fBaseName) => {
      const settings = {
        fontSize, fontWeight, fontFamily, textColor, textPosition, textVerticalOffset,
        surahName, userPlan, instaHandle, tiktokHandle, filter, overlay, ayahDecoration,
        videoTemplate, reciterName, backgroundFit,
        backgroundUrl: effectiveBgUrl,
        isWide,
        preparedBg,
        showVerseText: data.showVerseText !== false,
        showDetoxTitle: data.showDetoxTitle,
        detoxTitleText: data.detoxTitleText,
        showDetoxTimer: data.showDetoxTimer,
        showDetoxProgressBar: data.showDetoxProgressBar
      };
      const hasTransition = animation && animation !== "none";
      let remainingDur = lineDur;

      const useFast = opacityOnlyAnim && !isDetox && canUseLayerFastPath(settings, isVideoBg);
      const lineCtl = { remaining: 0, text: null };
      const pushFrame = (fPath, animState, frameElapsed) => {
        const slow = () => generateVerseFrame(lineVerse, fPath, settings, bgPath, isVideoBg, fonts, animState, frameElapsed, audioTotal, templatePhotoBase64);
        if (!useFast) { renderTasks.push(slow); return; }
        lineCtl.remaining++;
        renderTasks.push(async () => {
          try {
            lineCtl.text ??= renderTextLayer(lineVerse, settings, isVideoBg, fonts, 0, audioTotal);
            const [st, tx] = await Promise.all([getStaticLayer(lineVerse, settings), lineCtl.text]);
            await composeLayerFrame(fPath, settings, isVideoBg, st, tx, animState.opacity);
          } catch (e) {
            logger.warn("layer_fastpath_fallback", { error: e.message });
            await slow(); // أي مشكلة → نرجع للمسار الأصلي (نفس النتيجة)
          } finally {
            if (--lineCtl.remaining === 0) lineCtl.text = null; // نحرر ذاكرة طبقة السطر
          }
        });
      };

      if (hasTransition && remainingDur >= 0.48) {
        // Exact 25fps step quantization: 5 frames * 0.04s = 0.20s (zero sub-frame concat rounding drift!)
        const transitionFrames = 5;
        const frameDur = 1 / SYNC_FPS;
        for (let f = 0; f < transitionFrames; f++) {
          const p = f / (transitionFrames - 1);
          const animState = { opacity: 1, offsetY: 0, scale: 1, activeWordIndex: -1 };
          if (animation === "fade") {
            animState.opacity = p;
          } else if (animation === "slideUp" || animation === "slide") {
            animState.opacity = p;
            animState.offsetY = 30 * (1 - p);
          } else if (animation === "slideDown") {
            animState.opacity = p;
            animState.offsetY = -30 * (1 - p);
          } else if (animation === "zoomIn" || animation === "zoom" || animation === "scale") {
            animState.opacity = p;
            animState.scale = 0.8 + (0.2 * p);
          } else if (animation === "bounce") {
            animState.opacity = p;
            animState.scale = 0.7 + (0.35 * Math.sin(p * Math.PI));
            animState.offsetY = 20 * (1 - p);
          } else if (animation === "flip") {
            animState.opacity = p;
            animState.scale = p;
            animState.offsetY = -15 * (1 - p);
          } else if (animation === "blur" || animation === "wave") {
            animState.opacity = p * p;
            animState.offsetY = 10 * (1 - p);
          } else {
            animState.opacity = p;
          }

          const fPath = path.resolve(tempDir, `${fBaseName}-anim-${f}.${ext}`);
          const frameElapsed = currentElapsed;
          pushFrame(fPath, animState, frameElapsed);
          frameEntries.push({ fPath, dur: frameDur });
          currentElapsed += frameDur;
          remainingDur -= frameDur;
        }
      }

      const words = (lineVerse.text || "").split(/\s+/).filter(Boolean);
      const wordCount = words.length;
      if (remainingDur > 0 && !isDetox) {
        // ⚡ v24: في القالب الافتراضي activeWordIndex مش بيأثر على الرسم أصلاً، فكل فريمات
        // الكلمات كانت صور متطابقة بالضبط. ونضمن وجود فريم حتى لو verse.text فاضي.
        const animState = { opacity: 1, offsetY: 0, scale: 1, activeWordIndex: -1 };
        const fPath = path.resolve(tempDir, `${fBaseName}-hold.${ext}`);
        const frameElapsed = currentElapsed;
        pushFrame(fPath, animState, frameElapsed);
        frameEntries.push({ fPath, dur: remainingDur });
        currentElapsed += remainingDur;
      } else if (remainingDur > 0) {
        const count = Math.max(1, wordCount);
        const durPerWord = remainingDur / count;
        for (let w = 0; w < count; w++) {
          const animState = { opacity: 1, offsetY: 0, scale: 1, activeWordIndex: wordCount > 0 ? w : -1 };
          const fPath = path.resolve(tempDir, `${fBaseName}-word-${w}.${ext}`);
          const frameElapsed = currentElapsed;
          renderTasks.push(() => generateVerseFrame(lineVerse, fPath, settings, bgPath, isVideoBg, fonts, animState, frameElapsed, audioTotal, templatePhotoBase64));
          frameEntries.push({ fPath, dur: durPerWord });
          currentElapsed += durPerWord;
        }
      }
    };

    const isPlayer = videoTemplate && videoTemplate.endsWith("_player");

    if (isPlayer) {
      progress(35, "توليد إطارات مشغل الشيخ المخصص...");
      const isMinshawi = videoTemplate === "minshawi_player";
      const isDossary = videoTemplate === "dossary_player";
      let elapsed = 0;
      let frameIndex = 0;

      while (elapsed < audioTotal) {
        // أول 1.2 ثانية في تصميم الدوسري بـ 25 فريم/ثانية لنعومة حركة الدخول
        const isIntro = isDossary && (elapsed < 1.2);
        const interval = isIntro ? 0.04 : ((isMinshawi || isDossary) ? 1.0 : 0.5);

        const remaining = audioTotal - elapsed;
        const dur = Math.min(interval, remaining);
        const fPath = path.resolve(tempDir, `frame-${frameIndex}.${ext}`);

        let activeVerseIndex = 0;
        let accum = 0;
        for (let i = 0; i < verses.length; i++) {
          if (elapsed >= accum && elapsed < accum + syncedVerseDurations[i]) { activeVerseIndex = i; break; }
          accum += syncedVerseDurations[i];
          if (i === verses.length - 1) activeVerseIndex = i;
        }
        const activeVerse = verses[activeVerseIndex] || { id: 1, text: "" };

        const ayahStartTime = syncedVerseDurations.slice(0, activeVerseIndex).reduce((a, b) => a + b, 0);
        const ayahDuration = syncedVerseDurations[activeVerseIndex] || 1;
        const ayahElapsed = elapsed - ayahStartTime;
        const ayahProgress = Math.min(1, Math.max(0, ayahElapsed / ayahDuration));

        const startAyah = verses[0]?.id ?? 1;
        const endAyah = verses[verses.length - 1]?.id ?? 1;
        const settings = { fontSize, fontWeight, fontFamily, textColor, textPosition, textVerticalOffset, surahName, userPlan, instaHandle, tiktokHandle, filter, overlay, ayahDecoration, videoTemplate, reciterName, reciterId: data.reciterId, startAyah, endAyah, dossaryBgBase64, ayahProgress, backgroundFit, backgroundUrl: effectiveBgUrl, isWide, showVerseText: data.showVerseText !== false };
        const animState = { opacity: 1, offsetY: 0, scale: 1, activeWordIndex: -1 };

        const frameElapsedNow = elapsed;
        renderTasks.push(() => generateVerseFrame(activeVerse, fPath, settings, bgPath, isVideoBg, fonts, animState, frameElapsedNow, audioTotal, templatePhotoBase64));
        frameEntries.push({ fPath, dur });
        elapsed += dur;
        frameIndex++;
      }
    } else if (isDetox) {
      progress(35, "توليد إطارات العد التنازلي (1fps)...");
      const totalDetoxDur = Math.max(1, audioTotal);
      let elapsed = 0;
      let frameIndex = 0;
      const detoxSettings = {
        fontSize, fontWeight, fontFamily, textColor, textPosition, textVerticalOffset,
        surahName, userPlan, instaHandle, tiktokHandle, filter, overlay, ayahDecoration,
        videoTemplate, reciterName, backgroundFit, backgroundUrl: effectiveBgUrl,
        isWide, preparedBg,
        showVerseText: data.showVerseText !== false,
        showDetoxTitle: data.showDetoxTitle,
        detoxTitleText: data.detoxTitleText,
        showDetoxTimer: data.showDetoxTimer,
        showDetoxProgressBar: data.showDetoxProgressBar,
      };
      const animState = { opacity: 1, offsetY: 0, scale: 1, activeWordIndex: -1 };
      while (elapsed < totalDetoxDur) {
        const dur = Math.min(1.0, totalDetoxDur - elapsed);
        const fPath = path.resolve(tempDir, `detox-${frameIndex}.${ext}`);
        const frameElapsedNow = elapsed;
        renderTasks.push(() => generateVerseFrame({ id: 1, text: "" }, fPath, detoxSettings, bgPath, isVideoBg, fonts, animState, frameElapsedNow, totalDetoxDur, templatePhotoBase64));
        frameEntries.push({ fPath, dur });
        elapsed += dur;
        frameIndex++;
      }
    } else {
      // 🎯 Cumulative error-diffused 25fps timeline allocator:
      // Guarantees every single verse & sub-line switches within ±20ms of the Sheikh's voice,
      // with ZERO cumulative drift even across 50+ ayahs (fixes old +0.1s / *1.05 bloat bugs!).
      let exactTimelineSec = effectiveIntroDur;
      let quantizedFrames = Math.round(effectiveIntroDur * SYNC_FPS);
      const allocateSnappedDur = (targetEndSec) => {
        const targetFrames = Math.max(quantizedFrames + 1, Math.round(targetEndSec * SYNC_FPS));
        const deltaFrames = targetFrames - quantizedFrames;
        quantizedFrames = targetFrames;
        return deltaFrames / SYNC_FPS;
      };

      for (let i = 0; i < verses.length; i++) {
        const v = verses[i];
        const exactVerseDur = Math.max(0.24, syncedVerseDurations[i]);
        const verseStartSec = exactTimelineSec;
        const verseEndSec = verseStartSec + exactVerseDur;
        const lines = wrapText(v.text || "", sf, tw);
        if (lines.length === 0) lines.push("");
        const numLines = lines.length;

        if (numLines === 1) {
          const lineVerse = { ...v, text: lines[0] || "", translation: v.translation || "" };
          const lineDur = allocateSnappedDur(verseEndSec);
          await processLineWithAnim(lineVerse, lineDur, `f-${i}-0`);
        } else {
          const charLengths = lines.map(l => Math.max(stripTashkeel(l).length, 1));
          const totalChars = charLengths.reduce((a, b) => a + b, 0) || 1;
          const minLineSec = Math.min(0.32, exactVerseDur / numLines);
          const flexBudget = Math.max(0, exactVerseDur - minLineSec * numLines);
          let lineCursorSec = verseStartSec;

          for (let j = 0; j < numLines; j++) {
            const lineVerse = { ...v, text: lines[j] || "", translation: (j === numLines - 1) ? (v.translation || "") : "" };
            const rawLineDur = minLineSec + flexBudget * (charLengths[j] / totalChars);
            lineCursorSec = (j === numLines - 1) ? verseEndSec : (lineCursorSec + rawLineDur);
            const lineDur = allocateSnappedDur(lineCursorSec);
            await processLineWithAnim(lineVerse, lineDur, `f-${i}-${j}`);
          }
        }
        exactTimelineSec = verseEndSec;
      }
    }

    // حماية أخيرة ضد frameEntries الفارغة
    if (frameEntries.length === 0) {
      const fallbackPath = path.resolve(tempDir, `fallback-0.${ext}`);
      const fallbackSettings = {
        fontSize, fontWeight, fontFamily, textColor, textPosition, textVerticalOffset,
        surahName, userPlan, instaHandle, tiktokHandle, filter, overlay, ayahDecoration,
        videoTemplate, reciterName, backgroundFit, backgroundUrl: effectiveBgUrl,
        isWide, preparedBg,
        showVerseText: data.showVerseText !== false,
        showDetoxTitle: data.showDetoxTitle,
        detoxTitleText: data.detoxTitleText,
        showDetoxTimer: data.showDetoxTimer,
        showDetoxProgressBar: data.showDetoxProgressBar,
      };
      const animState = { opacity: 1, offsetY: 0, scale: 1, activeWordIndex: -1 };
      renderTasks.push(() => generateVerseFrame(verses[0] || { id: 1, text: "" }, fallbackPath, fallbackSettings, bgPath, isVideoBg, fonts, animState, 0, Math.max(1, audioTotal), templatePhotoBase64));
      frameEntries.push({ fPath: fallbackPath, dur: Math.max(1, audioTotal) });
    }

    progress(45, "جاري رسم إطارات الآيات...", RENDER_PHASES.FRAME_RENDER);
    // ⚡ v24: حجم الدفعة بيتحدد من عدد الـ CPU (FRAME_BATCH) بدل رقم ثابت 4
    for (let b = 0; b < renderTasks.length; b += FRAME_BATCH) {
      const batch = renderTasks.slice(b, b + FRAME_BATCH);
      try {
        await Promise.all(batch.map(fn => fn()));
      } catch (frameErr) {
        throw new RenderError(
          RENDER_PHASES.FRAME_RENDER,
          "فشل رسم وتوليد إطارات الآيات (Canvas)",
          { batchIndex: b, error: frameErr.message },
          frameErr
        );
      }
      // تقدّم أدق + تحديث كل دفعة فقط (مش كل فريم)
      const pct = 45 + Math.round((Math.min(b + FRAME_BATCH, renderTasks.length) / Math.max(1, renderTasks.length)) * 10);
      progress(pct, `معالجة الإطارات (${Math.min(b + FRAME_BATCH, renderTasks.length)}/${renderTasks.length})...`, RENDER_PHASES.FRAME_RENDER);
    }

    // الصوت والخلفية اتبدأوا بالتوازي مع رسم الفريمات (فوق). هنا بس بنستنى نتيجتهم.
    progress(55, "دمج هندسة الصوت بدون تقطيع...", RENDER_PHASES.AUDIO_MERGE);
    await audioMergeP;
    const mergedAudioPath = path.resolve(tempDir, "merged-audio.m4a");

    // قراءة المدة الفعلية للصوت المدمج (.m4a بحاوية دقيقة تمنع تضخم قراءة ADTS مع صمت البداية)
    const expectedTotalDuration = syncedVerseDurations.reduce((a, b) => a + b, 0) + effectiveIntroDur;
    let totalDuration = expectedTotalDuration;
    try {
      const { stdout } = await ffprobe(
        ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", sl(mergedAudioPath)],
        { timeout: 20000 }
      );
      const probed = parseFloat(stdout.trim());
      if (Number.isFinite(probed) && probed > 0 && probed <= expectedTotalDuration * 1.35 + 5) {
        totalDuration = probed;
      }
    } catch (probeErr) {
      logger.warn("merged_audio_probe_fallback", { error: probeErr.message });
    }

    // Only apply proportional scaling if merged audio unexpectedly diverged > 0.35s from exact WAV total;
    // otherwise absorb tiny ~48ms aecho tail strictly on the final hold frame so all interior ayah cuts stay sample-exact!
    const introCount = introFrameEntries.length;
    const verseFrameTotal = frameEntries.slice(introCount).reduce((a, f) => a + f.dur, 0);
    const targetVerseAudioDur = Math.max(0.5, totalDuration - effectiveIntroDur);
    const interiorDrift = targetVerseAudioDur - verseFrameTotal;

    if (Math.abs(interiorDrift) > 0.35 && verseFrameTotal > 1 && Math.abs(interiorDrift / verseFrameTotal) < 0.08) {
      const scale = targetVerseAudioDur / verseFrameTotal;
      logger.info("proportional_sync_rescale", { jobId, verseFrameTotal, targetVerseAudioDur, scale });
      for (let idx = introCount; idx < frameEntries.length; idx++) {
        frameEntries[idx].dur = Math.max(1 / SYNC_FPS, frameEntries[idx].dur * scale);
      }
    }

    const frameTotal = frameEntries.reduce((a, f) => a + f.dur, 0);
    const diff = totalDuration - frameTotal;
    if (Math.abs(diff) > 0.01 && frameEntries.length > 0) {
      frameEntries[frameEntries.length - 1].dur = Math.max(0.24, frameEntries[frameEntries.length - 1].dur + diff);
    }

    progress(70, "جاري دمج المقاطع وإنتاج الفيديو...");
    const frameListPath = path.resolve(tempDir, "frames.txt");
    let frameContent = frameEntries.map(f => `file '${sl(f.fPath)}'\nduration ${f.dur.toFixed(6)}`).join("\n");
    frameContent += `\nfile '${sl(frameEntries[frameEntries.length - 1].fPath)}'`;
    fs.writeFileSync(frameListPath, frameContent);

    const outPath = path.resolve(RENDERS_DIR, `${jobId}.mp4`);
    let ffmpegArgs;

    if (isVideoBg || (multiBgPaths && multiBgPaths.length > 0)) {
      progress(75, "انتظار تجهيز فيديو الخلفية...", RENDER_PHASES.BACKGROUND_PROCESS);
      const bgResizedPath = await bgPrepP;

      progress(85, "دمج الطبقات وإنتاج الفيديو النهائي...", RENDER_PHASES.FFMPEG_RENDER);
      const maxRate = isWide ? "5500k" : "3200k";
      const bufSize = isWide ? "11000k" : "6400k";
      ffmpegArgs = [
        "-stream_loop", "-1", "-i", sl(bgResizedPath),
        "-f", "concat", "-safe", "0", "-i", sl(frameListPath),
        "-i", sl(mergedAudioPath),
        "-filter_complex", `[0:v]fps=${SYNC_FPS},setpts=PTS-STARTPTS[bg];[1:v]fps=${SYNC_FPS},setpts=PTS-STARTPTS[fg];[bg][fg]overlay=0:0:eof_action=pass,format=yuv420p[vout]`,
        "-map", "[vout]", "-map", "2:a",
        "-t", totalDuration.toFixed(4),
        ...threadArgs(),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-maxrate", maxRate, "-bufsize", bufSize, ...fpsArgs(),
        "-c:a", "copy",
        "-movflags", "+faststart",
        "-y", sl(outPath),
      ];
    } else {
      // ⚡ إطارات ثابتة (النص بس هو اللي بيتغير): -tune stillimage بيصغّر الملف جداً بنفس الجودة
      progress(85, "إنتاج الفيديو النهائي...", RENDER_PHASES.FFMPEG_RENDER);
      ffmpegArgs = [
        "-f", "concat", "-safe", "0", "-i", sl(frameListPath),
        "-i", sl(mergedAudioPath),
        ...threadArgs(),
        "-c:v", "libx264", "-preset", X264_PRESET, "-tune", "stillimage", "-crf", X264_CRF,
        "-pix_fmt", "yuv420p", ...fpsArgs(),
        "-c:a", "copy",
        "-t", totalDuration.toFixed(4),
        "-movflags", "+faststart",
        "-y", sl(outPath),
      ];
    }

    const ffmpegTimeout = Math.max(900000, Math.ceil(totalDuration * 3000));
    try {
      await ffmpeg(ffmpegArgs, { timeout: ffmpegTimeout, maxBuffer: 100 * 1024 * 1024 });
    } catch (ffmpegErr) {
      throw new RenderError(
        RENDER_PHASES.FFMPEG_RENDER,
        "فشل إنتاج وتصدير الفيديو النهائي عبر محرك FFmpeg",
        {
          isWide,
          isVideoBg,
          totalDuration,
          stderr: (ffmpegErr.stderr || ffmpegErr.message || "").substring(0, 800),
          exitCode: ffmpegErr.code,
        },
        ffmpegErr
      );
    }

    // الفيديو جاهز. الصور المؤقتة ملهاش لازمة دلوقتي — نمسحها فوراً (v23 كان بيسيبها 30 دقيقة).
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
    succeeded = true;

    progress(95, "جاري رفع نسخة سحابية على تليجرام...");
    await publishResult({ jobId, outPath, thumbnailPath: generatedThumbPath, surahName, reciterName, durationSec: totalDuration });
  } catch (e) {
    setFailed(jobId, e);
  } finally {
    if (!succeeded) {
      // عند الفشل نسيب الملفات 10 دقايق للتشخيص ثم نمسحها
      setTimeout(() => {
        try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
      }, 10 * 60 * 1000).unref();
    }
  }
}
