/**
 * 🎬 CLI Video Renderer (render.mjs)
 * Used by Next.js API route (/api/render) & standalone rendering
 */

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

async function downloadFile(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download ${url}`);
  const fileStream = fs.createWriteStream(dest);
  await finished(Readable.fromWeb(res.body).pipe(fileStream));
}

async function getAudioDuration(filePath) {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", filePath,
    ]);
    return parseFloat(stdout.trim()) || 5;
  } catch {
    return 5;
  }
}

async function main() {
  const configFile = process.argv[2];
  const outputDir = process.argv[3] || os.tmpdir();

  if (!configFile || !fs.existsSync(configFile)) {
    console.error("Config file not provided or not found");
    process.exit(1);
  }

  const rawConfig = fs.readFileSync(configFile, "utf-8");
  const config = JSON.parse(rawConfig);
  const outputName = config.outputName || `render-${Date.now()}.mp4`;
  const finalOutputPath = path.join(outputDir, outputName);

  const tempWorkDir = path.join(outputDir, `work-render-${Date.now()}`);
  if (!fs.existsSync(tempWorkDir)) fs.mkdirSync(tempWorkDir, { recursive: true });

  try {
    console.log(`🎬 Starting render job for: ${config.surahName || "Quran Video"}`);

    // 1. Download or copy Background
    const bgUrl = config.backgroundUrl || "";
    const isVideoBg = /\.(mp4|webm|mov|ogg|m4v|3gp|flv|avi)(\?.*|#.*)?$/i.test(bgUrl) || 
                      bgUrl.includes("video") || 
                      bgUrl.includes("pexels.com/video") || 
                      bgUrl.includes("videos.pexels.com");
    const bgPath = path.join(tempWorkDir, isVideoBg ? "bg.mp4" : "bg.jpg");

    if (bgUrl) {
      if (bgUrl.startsWith("http://") || bgUrl.startsWith("https://")) {
        try {
          await downloadFile(bgUrl, bgPath);
        } catch (err) {
          console.warn(`[render.mjs] Warning: Failed to download background: ${err.message}`);
        }
      } else {
        const localPath = path.join(process.cwd(), "public", bgUrl.replace(/^\//, ""));
        if (fs.existsSync(localPath)) {
          fs.copyFileSync(localPath, bgPath);
        }
      }
    }

    // 2. Download Verse Audios with strict index ordering
    const verses = config.verses || [];
    const audioResults = await Promise.all(verses.map(async (v, i) => {
      const aPath = path.join(tempWorkDir, `audio-${i}.mp3`);
      if (v.audio && (v.audio.startsWith("http://") || v.audio.startsWith("https://"))) {
        await downloadFile(v.audio, aPath);
        const duration = await getAudioDuration(aPath);
        return { index: i, v, aPath, duration };
      }
      return { index: i, v, aPath: "", duration: 4 };
    }));

    // Ensure strict sequential order matching verses array
    audioResults.sort((a, b) => a.index - b.index);
    const validAudioPaths = audioResults.map(r => r.aPath).filter(p => p && fs.existsSync(p));
    let mergedAudioPath = "";
    let mergedDuration = 5;

    if (validAudioPaths.length > 0) {
      mergedAudioPath = path.join(tempWorkDir, "merged-audio.aac");
      const audioInputArgs = validAudioPaths.flatMap(p => ["-i", p.replace(/\\/g, "/")]);
      const filterParts = validAudioPaths.map((_, i) =>
        `[${i}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`
      ).join(";");
      const concatInputs = validAudioPaths.map((_, i) => `[a${i}]`).join("");
      // 🛡️ درع كسر البصمة الرقمية لحقوق النشر (Anti-Copyright Stealth Filter)
      const stealthChain = `;[raw_aout]asetrate=44629,atempo=0.988142,aresample=44100,equalizer=f=120:t=q:w=1.5:g=1.4,equalizer=f=3200:t=q:w=1.2:g=1.2,aecho=0.88:0.88:32|48:0.14|0.08,alimiter=limit=0.96[aout]`;
      const concatFilter = `${filterParts};${concatInputs}concat=n=${validAudioPaths.length}:v=0:a=1[raw_aout]${stealthChain}`;

      await execFileAsync(
        "ffmpeg",
        [...audioInputArgs, "-filter_complex", concatFilter, "-map", "[aout]", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-y", mergedAudioPath],
        { maxBuffer: 50 * 1024 * 1024 }
      );
      mergedDuration = await getAudioDuration(mergedAudioPath);
    }

    // 4. Calculate frames
    const FPS = 30;
    let cumulativeFrames = 0;
    const processedVerses = audioResults.map(({ v, aPath, duration }) => {
      const durFrames = Math.round((duration || 4) * FPS);
      const res = {
        ...v,
        audio: aPath ? `file://${aPath}` : v.audio,
        durationInFrames: durFrames,
        startFrame: cumulativeFrames
      };
      cumulativeFrames += durFrames;
      return res;
    });

    const totalFrames = Math.round(mergedDuration * FPS) || cumulativeFrames || 300;
    if (processedVerses.length > 0 && cumulativeFrames !== totalFrames) {
      const diff = totalFrames - cumulativeFrames;
      processedVerses[processedVerses.length - 1].durationInFrames += diff;
    }

    // 5. Bundle & Render Remotion
    console.log("📦 Bundling Remotion Root...");
    const entry = path.resolve("src/remotion/Root.tsx");
    const bundleLocation = await bundle({ entryPoint: entry, sourceMaps: false });

    const comps = await getCompositions(bundleLocation, {
      inputProps: {
        ...config,
        verses: processedVerses,
        backgroundUrl: "",
        totalFrames
      }
    });

    const composition = comps.find(c => c.id === "QuranVideo") || comps[0];
    composition.width = 720;
    composition.height = 1280;
    composition.fps = FPS;
    composition.durationInFrames = totalFrames;

    const overlayVideoPath = path.join(tempWorkDir, "overlay.mp4");

    console.log(`🖥️ Rendering frames (total: ${totalFrames})...`);
    await renderMedia({
      composition,
      serveUrl: bundleLocation,
      outputLocation: overlayVideoPath,
      inputProps: {
        ...config,
        verses: processedVerses,
        backgroundUrl: "",
        totalFrames
      },
      codec: "h264",
      concurrency: 1,
      chromiumOptions: {
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
      }
    });

    // 6. FFmpeg Final Composition
    if (fs.existsSync(bgPath) && fs.existsSync(mergedAudioPath)) {
      const bgInputArgs = isVideoBg
        ? ["-stream_loop", "-1", "-i", bgPath]
        : ["-loop", "1", "-i", bgPath];

      const videoFilterParts = [
        `[0:v]scale=720:1280:force_original_aspect_ratio=increase:force_divisible_by=2,crop=720:1280,setsar=1[bg]`,
        `[1:v]scale=720:1280[txt]`,
        `[bg][txt]blend=all_mode=screen:all_opacity=1,format=yuv420p[out]`
      ];
      const filterComplex = videoFilterParts.join(";");

      await execFileAsync(
        "ffmpeg",
        [
          ...bgInputArgs,
          "-i", overlayVideoPath,
          "-i", mergedAudioPath,
          "-filter_complex", filterComplex,
          "-map", "[out]", "-map", "2:a",
          "-c:v", "libx264", "-preset", "medium", "-crf", "20",
          "-c:a", "copy",
          "-shortest", "-movflags", "+faststart",
          "-y", finalOutputPath,
        ],
        { maxBuffer: 50 * 1024 * 1024 }
      );
    } else if (fs.existsSync(mergedAudioPath)) {
      await execFileAsync("ffmpeg", [
        "-i", overlayVideoPath, "-i", mergedAudioPath,
        "-c:v", "copy", "-c:a", "copy", "-shortest", "-y", finalOutputPath,
      ]);
    } else {
      fs.copyFileSync(overlayVideoPath, finalOutputPath);
    }

    console.log(`✅ Render completed successfully: ${finalOutputPath}`);
  } finally {
    try { fs.rmSync(tempWorkDir, { recursive: true, force: true }); } catch (e) {}
  }
}

main().catch(err => {
  console.error("Render CLI Error:", err);
  process.exit(1);
});
