import fs from "fs";
import os from "os";
import sharp from "sharp";
import path from "path";
import { RENDERS_DIR, WIDTH, HEIGHT } from "../config.js";
import { downloadFile } from "./security.js";
import { getDurationCached, getResizedBackground, isVideoBackgroundUrl, probeVideo } from "./cache.js";
import { ffmpeg, ffprobe } from "./ffmpeg.js";
import { mergeAudio } from "./audioMerge.js";
import { publishResult } from "./finalize.js";
import { setProgress, setFailed } from "./jobs.js";
import { generateThumbnailIntro, buildIntroVideoClip } from "./thumbnailIntro.js";
import { escapeXml } from "./svgUtils.js";
import { RENDER_PHASES, RenderError } from "./errors.js";
import { logger } from "./logger.js";

const sl = (s) => s.replace(/\\/g, "/");

function parseHexColor(raw) {
  const m6 = /^#?([0-9a-fA-F]{6})$/.exec(raw.trim());
  if (m6) return m6[1];
  const m3 = /^#?([0-9a-fA-F]{3})$/.exec(raw.trim());
  if (m3) return m3[1].split("").map(c => c + c).join("");
  return null;
}

/**
 * ⚡ وضع "خلفية فقط" (backgroundOnly: true)
 * فيديو الخلفية + الصوت بس، بدون أي نص أو تدرج أو علامات. مفيش رسم فريمات ولا خطوط.
 *  - خلفية فيديو: الفيديو بيتنسخ (stream copy) من غير فك ولا تشفير. اللي بيتعالج الصوت بس.
 *  - عدة خلفيات: بتتجهّز بمعدل فريمات موحّد (25fps) وتتوصل بالنسخ بدون فقد تزامن الصوت/الصورة.
 *  - صورة / تدرج / لون: فيديو ثابت بتشفير خفيف جداً (-tune stillimage).
 *  - ملف سورة كاملة موحّد (isSingleSurahAudio): بيُستخدم الملف الكامل مباشرة بدون قص أو اقتطاع.
 */
export async function startBackgroundOnlyRender(jobId, data) {
  const { verses, surahName, reciterName, backgroundFit = "cover" } = data;
  const isWide = data.orientation === "landscape" || data.aspectRatio === "16:9";
  const frameW = isWide ? 1920 : WIDTH;
  const frameH = isWide ? 1080 : HEIGHT;

  const tempDir = path.resolve(os.tmpdir(), jobId);
  fs.mkdirSync(tempDir, { recursive: true });
  const progress = (pct, msg, phase = null) => setProgress(jobId, pct, msg, phase);
  let succeeded = false;

  try {
    // ── 1) نوع الخلفية ───────────────────────────────────────────────
    const isNet = (u) => typeof u === "string" && u.trim() && !u.startsWith("color:") && !u.startsWith("gradient:");
    const multiUrls = Array.isArray(data.backgroundUrls) ? data.backgroundUrls.filter(isNet) : [];
    const bgUrl = (data.backgroundUrl || "").trim();
    const kind = multiUrls.length > 0 ? "multi" : (isNet(bgUrl) ? (isVideoBackgroundUrl(bgUrl) ? "video" : "image") : "color");
    const bgPath = path.resolve(tempDir, kind === "image" ? "bg.jpg" : "bg.mp4");

    // ── 2) تحميل الخلفية والصوت بالتوازي ─────────────────────────────
    progress(8, "تحميل الخلفية والصوت...", RENDER_PHASES.BACKGROUND_DOWNLOAD);
    const isSingleSurahAudio = verses.length > 0 && verses.every(v => v.audio === verses[0].audio);
    const audioUrls = isSingleSurahAudio
      ? [verses[0].audio]
      : verses.map(v => v.audio).filter((u, i, a) => i === 0 || u !== a[i - 1]);
    const audioPaths = isSingleSurahAudio
      ? [path.resolve(tempDir, "full_surah.mp3")]
      : audioUrls.map((_, i) => path.resolve(tempDir, `a-${i}.mp3`));
    const multiEntries = multiUrls.map((url, i) => ({ url, path: path.resolve(tempDir, `multi_bg_${i}.mp4`) }));

    const bgDownloads = [];
    if (kind === "video" || kind === "image") {
      bgDownloads.push(downloadFile(bgUrl, bgPath, { timeoutMs: 180000 }).catch(err => {
        throw new RenderError(RENDER_PHASES.BACKGROUND_DOWNLOAD, "فشل تحميل الخلفية", { url: bgUrl, error: err.message }, err);
      }));
    } else if (kind === "multi") {
      // Download multi-bg videos in controlled batches of 2 so bandwidth isn't saturated
      bgDownloads.push((async () => {
        for (let b = 0; b < multiEntries.length; b += 2) {
          const slice = multiEntries.slice(b, b + 2);
          await Promise.all(slice.map((entry, k) =>
            downloadFile(entry.url, entry.path, { timeoutMs: 180000 }).catch(err => {
              logger.warn("multi_bg_download_failed", { index: b + k + 1, url: entry.url, error: err.message });
              return null;
            })
          ));
        }
      })());
    }

    const audioDownload = (async () => {
      if (isSingleSurahAudio) {
        // استخدام ملف السورة الكامل مباشرة بدون قص أو اقتطاع (إصلاح بتر الـ 15 ثانية)
        try {
          await downloadFile(audioUrls[0], audioPaths[0], { timeoutMs: 180000 });
        } catch (e) {
          throw new RenderError(RENDER_PHASES.AUDIO_DOWNLOAD, "فشل تحميل ملف صوت السورة", { audioUrl: audioUrls[0], error: e.message }, e);
        }
      } else {
        const BATCH = 10;
        for (let b = 0; b < audioUrls.length; b += BATCH) {
          await Promise.all(audioUrls.slice(b, b + BATCH).map(async (u, k) => {
            const i = b + k;
            try {
              await downloadFile(u, audioPaths[i], { timeoutMs: 180000 });
            } catch (e) {
              throw new RenderError(RENDER_PHASES.AUDIO_DOWNLOAD, `فشل تحميل الصوت رقم ${i + 1}`, { audioUrl: u, error: e.message }, e);
            }
          }));
        }
      }
    })();
    await Promise.all([...bgDownloads, audioDownload]);

    // ── 2.5) مشهد البداية (صورة مصغّرة احترافية بـ اسم السورة والشيخ) ──
    const introEnabled = data.introThumbnail !== false;
    const requestedIntroDur = introEnabled
      ? Math.min(3.5, Math.max(0.6, Number(data.introDurationSec) || (isWide ? 1.8 : 1.0)))
      : 0;
    const thumbOutPath = path.resolve(RENDERS_DIR, `${jobId}.jpg`);
    let introMp4Path = null;
    let effectiveIntroDur = 0;
    let generatedThumbPath = null;

    if (introEnabled) {
      try {
        progress(24, "تجهيز مشهد البداية والصورة المصغّرة...", RENDER_PHASES.FRAME_RENDER);
        const autoRangeLabel = typeof data.verseRangeLabel === "string" && data.verseRangeLabel.trim()
          ? data.verseRangeLabel.trim()
          : (verses.length > 1 && verses[0]?.id && verses[verses.length - 1]?.id
            ? `الآيات ${verses[0].id} - ${verses[verses.length - 1].id}`
            : "");
        const localPhotoFallback = kind === "image" && fs.existsSync(bgPath) ? bgPath : "";
        const videoFallback = kind === "video" && fs.existsSync(bgPath)
          ? bgPath
          : (multiEntries.find(e => fs.existsSync(e.path))?.path || "");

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
        const tmpIntroMp4 = path.resolve(tempDir, "intro_scene.mp4");
        await buildIntroVideoClip({
          thumbJpgPath: generatedThumbPath,
          outMp4Path: tmpIntroMp4,
          durationSec: requestedIntroDur,
          fps: 25,
        });
        if (fs.existsSync(tmpIntroMp4) && fs.statSync(tmpIntroMp4).size > 1024) {
          introMp4Path = tmpIntroMp4;
          effectiveIntroDur = requestedIntroDur;
        }
      } catch (thumbErr) {
        logger.warn("bgonly_thumbnail_intro_skipped", { jobId, error: thumbErr.message });
        introMp4Path = null;
        effectiveIntroDur = 0;
      }
    }

    // ── 3) دمج الصوت (نفس فلتر v23 + صمت متزامن لمشهد البداية) ──────
    progress(30, "تجهيز الصوت...", RENDER_PHASES.AUDIO_PROBE);
    const PROBE_BATCH = 6;
    const rawDurations = [];
    for (let b = 0; b < audioPaths.length; b += PROBE_BATCH) {
      const slice = audioPaths.slice(b, b + PROBE_BATCH);
      const batchDurs = await Promise.all(
        slice.map((p, k) => getDurationCached(audioUrls[b + k], p))
      );
      rawDurations.push(...batchDurs);
    }
    const rawTotal = rawDurations.reduce((a, b) => a + b, 0);

    progress(40, "دمج الصوت...", RENDER_PHASES.AUDIO_MERGE);
    // Use .m4a (MP4 container) instead of raw ADTS .aac so ffprobe reads exact mvhd duration
    // (raw ADTS .aac with leading adelay silence caused ffprobe to mis-estimate 15s as 921s!).
    const mergedAudio = path.resolve(tempDir, "merged-audio.m4a");
    const expectedTotal = rawTotal + effectiveIntroDur;
    await mergeAudio({
      audioPaths, workDir: tempDir, outPath: mergedAudio, totalSeconds: expectedTotal,
      antiCopyright: data.antiCopyright !== false,
      introSilenceSec: effectiveIntroDur,
    });
    // مدة الصوت النهائية الفعلية (بعد الفلتر + مشهد البداية) هي اللي بتحدد طول الفيديو
    const probedDur = parseFloat((await ffprobe(["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", sl(mergedAudio)], { timeout: 20000 })).stdout);
    const dur = (Number.isFinite(probedDur) && probedDur > 0 && probedDur <= expectedTotal * 1.35 + 5)
      ? probedDur
      : expectedTotal;

    // ── 4) تجهيز الخلفية + التجميع النهائي ────────────────────────────
    progress(70, "تجهيز الخلفية...", RENDER_PHASES.BACKGROUND_PROCESS);
    const outPath = path.resolve(RENDERS_DIR, `${jobId}.mp4`);
    const common = ["-map", "0:v:0", "-map", "1:a:0", "-t", dur.toFixed(3), "-movflags", "+faststart", "-y", sl(outPath)];
    let args, timeout = 600000;

    if (kind === "video") {
      if (introMp4Path) {
        const clip = await getResizedBackground(bgUrl, sl(bgPath), backgroundFit, isWide, dur, { fps: 25 });
        const info = await probeVideo(clip);
        const clipDur = Math.max(1, info?.duration || 5);
        const listFile = path.resolve(tempDir, "bg_list.txt");
        const lines = [`file '${sl(introMp4Path)}'`];
        let acc = effectiveIntroDur;
        let guard = 0;
        while (acc < dur + 1 && guard++ < 20000) {
          lines.push(`file '${sl(clip)}'`);
          acc += clipDur;
        }
        fs.writeFileSync(listFile, lines.join("\n"));
        args = ["-f", "concat", "-safe", "0", "-i", sl(listFile), "-i", sl(mergedAudio), ...common.slice(0, -2), "-c", "copy", ...common.slice(-2)];
      } else {
        const clip = await getResizedBackground(bgUrl, sl(bgPath), backgroundFit, isWide, dur, { copyIfCompliant: true });
        args = ["-stream_loop", "-1", "-i", sl(clip), "-i", sl(mergedAudio), ...common.slice(0, -2), "-c", "copy", ...common.slice(-2)];
      }
    } else if (kind === "multi") {
      const clips = [];
      const maxPerClipSec = multiEntries.length >= 3 ? Math.max(12, Math.min(28, Math.ceil(dur / multiEntries.length))) : 0;
      for (const entry of multiEntries) {
        if (!fs.existsSync(entry.path) || fs.statSync(entry.path).size < 4096) continue;
        try {
          // توحيد معدل الفريمات (-r 25) والملء الكامل (cover بدون حواف سوداء) لكل المقاطع
          const c = await getResizedBackground(entry.url, sl(entry.path), "cover", isWide, maxPerClipSec || dur, { fps: 25 });
          const info = await probeVideo(c);
          if (info && info.duration > 0.5) {
            clips.push({ file: c, dur: info.duration });
          }
        } catch (clipErr) {
          logger.warn("multi_bg_resize_skipped_corrupt", { url: entry.url, error: clipErr.message });
        }
      }
      // Resilient fallback: if every clip in the batch was corrupt/unavailable, fetch a verified clean 16:9 clip
      if (clips.length === 0) {
        const fallbackUrl = "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881189/5920292944983629707_g77wkb.mp4";
        const fbPath = path.resolve(tempDir, "fallback_cinema.mp4");
        await downloadFile(fallbackUrl, fbPath, { timeoutMs: 120000 });
        const c = await getResizedBackground(fallbackUrl, sl(fbPath), "cover", isWide, Math.min(dur, 45), { fps: 25 });
        const info = await probeVideo(c);
        clips.push({ file: c, dur: info?.duration || 10 });
      }
      const listFile = path.resolve(tempDir, "bg_list.txt");
      let acc = effectiveIntroDur, lines = introMp4Path ? [`file '${sl(introMp4Path)}'`] : [], guard = 0;
      while (acc < dur + 1 && guard++ < 20000) { for (const c of clips) { lines.push(`file '${sl(c.file)}'`); acc += c.dur; if (acc >= dur + 1) break; } }
      fs.writeFileSync(listFile, lines.join("\n"));
      args = ["-f", "concat", "-safe", "0", "-i", sl(listFile), "-i", sl(mergedAudio), ...common.slice(0, -2), "-c", "copy", ...common.slice(-2)];
    } else {
      // صورة أو تدرج أو لون: بنشفّر مقطع ثابت قصير (حوالي 10 ثواني) مرة واحدة، وبعدين نكرره بالنسخ لطول الصوت.
      const clipDur = Math.max(2, Math.min(10, Math.ceil(dur) + 1));
      const stillPath = path.resolve(tempDir, "still.mp4");
      const enc = ["-c:v", "libx264", "-preset", "ultrafast", "-tune", "stillimage", "-crf", "23", "-pix_fmt", "yuv420p",
                   "-g", "250", "-keyint_min", "250", "-sc_threshold", "0", "-r", "25", "-video_track_timescale", "12800", "-an"];
      let inArgs;
      if (kind === "image") {
        // تصغير الصورة مرة واحدة (ffmpeg كان بيصغّرها في كل فريم: 38 ثانية لفيديو 30 ثانية)
        const effectiveFit = isWide ? "cover" : (backgroundFit === "cover" ? "cover" : "contain");
        const scaled = path.resolve(tempDir, "bg_scaled.jpg");
        await sharp(bgPath).resize(frameW, frameH, { fit: effectiveFit, background: { r: 0, g: 0, b: 0 } }).jpeg({ quality: 93 }).toFile(scaled);
        inArgs = ["-loop", "1", "-framerate", "25", "-i", sl(scaled)];
      } else if (bgUrl.startsWith("gradient:")) {
        const gradStr = bgUrl.substring(9);
        const colorMatches = gradStr.match(/#(?:[0-9a-fA-F]{3}){1,2}\b|rgba?\([^)]+\)/g) || [];
        if (colorMatches.length >= 2) {
          const stops = colorMatches.map((color, idx) => {
            const offset = Math.round((idx / (colorMatches.length - 1)) * 100);
            return `<stop offset="${offset}%" stop-color="${escapeXml(color)}"/>`;
          }).join("");
          const gradSvg = `<svg width="${frameW}" height="${frameH}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0%" y1="0%" x2="0%" y2="100%">${stops}</linearGradient></defs><rect width="${frameW}" height="${frameH}" fill="url(#g)"/></svg>`;
          const gradImg = path.resolve(tempDir, "bg_grad.jpg");
          await sharp(Buffer.from(gradSvg)).jpeg({ quality: 95 }).toFile(gradImg);
          inArgs = ["-loop", "1", "-framerate", "25", "-i", sl(gradImg)];
        } else if (colorMatches.length === 1) {
          const hex = parseHexColor(colorMatches[0]);
          if (hex) {
            inArgs = ["-f", "lavfi", "-i", `color=c=0x${hex}:s=${frameW}x${frameH}:r=25`];
          } else {
            const solidSvg = `<svg width="${frameW}" height="${frameH}" xmlns="http://www.w3.org/2000/svg"><rect width="${frameW}" height="${frameH}" fill="${escapeXml(colorMatches[0])}"/></svg>`;
            const solidImg = path.resolve(tempDir, "bg_grad.jpg");
            await sharp(Buffer.from(solidSvg)).jpeg({ quality: 95 }).toFile(solidImg);
            inArgs = ["-loop", "1", "-framerate", "25", "-i", sl(solidImg)];
          }
        } else {
          inArgs = ["-f", "lavfi", "-i", `color=c=0x0a0a0a:s=${frameW}x${frameH}:r=25`];
        }
      } else {
        const rawColor = bgUrl.startsWith("color:") ? bgUrl.substring(6) : bgUrl;
        const hex = parseHexColor(rawColor);
        inArgs = ["-f", "lavfi", "-i", `color=c=0x${hex || "0a0a0a"}:s=${frameW}x${frameH}:r=25`];
      }
      try {
        await ffmpeg([...inArgs, "-t", String(clipDur), ...enc, "-y", sl(stillPath)], { timeout: 120000 });
      } catch (e) {
        throw new RenderError(RENDER_PHASES.BACKGROUND_PROCESS, "فشل تجهيز الخلفية الثابتة",
          { kind, stderr: (e.stderr || e.message || "").substring(0, 500) }, e);
      }
      if (introMp4Path) {
        const listFile = path.resolve(tempDir, "bg_list.txt");
        const lines = [`file '${sl(introMp4Path)}'`];
        let acc = effectiveIntroDur;
        let guard = 0;
        while (acc < dur + 1 && guard++ < 20000) {
          lines.push(`file '${sl(stillPath)}'`);
          acc += clipDur;
        }
        fs.writeFileSync(listFile, lines.join("\n"));
        args = ["-f", "concat", "-safe", "0", "-i", sl(listFile), "-i", sl(mergedAudio), ...common.slice(0, -2), "-c", "copy", ...common.slice(-2)];
      } else {
        args = ["-stream_loop", "-1", "-i", sl(stillPath), "-i", sl(mergedAudio), ...common.slice(0, -2), "-c", "copy", ...common.slice(-2)];
      }
    }

    progress(85, "إنتاج الفيديو النهائي...", RENDER_PHASES.FFMPEG_RENDER);
    try {
      await ffmpeg(args, { timeout, maxBuffer: 100 * 1024 * 1024 });
    } catch (e) {
      throw new RenderError(RENDER_PHASES.FFMPEG_RENDER, "فشل إنتاج الفيديو (وضع خلفية فقط)",
        { kind, isWide, dur, stderr: (e.stderr || e.message || "").substring(0, 800), exitCode: e.code }, e);
    }

    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
    succeeded = true;
    progress(95, "جاري الرفع...");
    await publishResult({ jobId, outPath, thumbnailPath: generatedThumbPath, surahName, reciterName, durationSec: dur });
  } catch (e) {
    setFailed(jobId, e);
  } finally {
    if (!succeeded) {
      setTimeout(() => { try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {} }, 10 * 60 * 1000).unref();
    }
  }
}
