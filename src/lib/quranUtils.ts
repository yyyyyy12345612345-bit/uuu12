import { RECITERS } from "@/data/reciters";

export const getAudioUrl = (surahId: number, ayahId: number, reciterId: string, globalVerseId?: number) => {
  const reciter = RECITERS.find(r => r.id === reciterId);
  const pad = (n: number) => n.toString().padStart(3, '0');
  
  // EveryAyah Format: SSSAAA.mp3 (e.g. 001001.mp3)
  const ayahSlug = `${pad(surahId)}${pad(ayahId)}`;
  
  // Primary: Try EveryAyah if available
  if (reciter?.everyAyahFolder) {
    const encodedFolder = reciter.everyAyahFolder
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    return `https://everyayah.com/data/${encodedFolder}/${ayahSlug}.mp3`;
  }

  // Support Direct Server / Archive.org / MP3Quran surah audio
  if (reciter?.audioDirectUrl) {
    return reciter.audioDirectUrl;
  }

  if (reciter?.mp3quranServer) {
    const srv = reciter.mp3quranServer
      .replace(/^https?:\/\//, "")
      .replace(/\/+/g, "/")
      .replace(/\/$/, "");
    return `https://${srv}/${pad(surahId)}.mp3`;
  }

  // Fallback to Alafasy for Ayah-by-Ayah rendering
  return `https://everyayah.com/data/Alafasy_128kbps/${ayahSlug}.mp3`;
};

// Global in-memory cache for verse durations by reciter
const durationCache = new Map<string, number>();
const durationExactCache = new Map<string, boolean>();

export function getReciterSpeedFactor(reciterId: string): { isMujawwad: boolean; secPerWord: number; pauseSec: number } {
  const reciter = RECITERS.find(r => r.id === reciterId);
  const isMujawwad = reciterId.includes("mjwd") || 
                     reciterId.includes("mujawwad") || 
                     Boolean(reciter?.name && reciter.name.includes("مجود"));
  let secPerWord = isMujawwad ? 3.8 : 1.75;
  if (reciterId.includes("minsh")) secPerWord = isMujawwad ? 4.2 : 1.85;
  if (reciterId.includes("basit")) secPerWord = isMujawwad ? 4.5 : 1.8;
  if (reciterId.includes("husr")) secPerWord = isMujawwad ? 4.0 : 1.95;
  if (reciterId.includes("dossary")) secPerWord = 1.65;
  if (reciterId.includes("afasy")) secPerWord = 1.6;
  return {
    isMujawwad,
    secPerWord,
    pauseSec: isMujawwad ? 3.0 : 1.5,
  };
}

export function estimateVerseDurationFallback(text: string, reciterId: string): number {
  const { isMujawwad, secPerWord, pauseSec } = getReciterSpeedFactor(reciterId);
  const words = text ? text.trim().split(/\s+/).filter(Boolean).length : 5;
  return Math.max(isMujawwad ? 16 : 4, Math.round(words * secPerWord + pauseSec));
}

/**
 * جلب مدة مجموعة آيات مرة واحدة من الـ batch API (أدق طريقة)
 * يحمّل كل ملف MP3 على السيرفر ويقرأ MPEG frames الفعلية
 */
export async function fetchBatchVerseDurations(
  surahId: number,
  startAyah: number,
  endAyah: number,
  reciterId: string
): Promise<{ durations: Record<number, number>; totalDuration: number; exact: boolean }> {
  // Check if all are cached
  const allCached: Record<number, number> = {};
  let allHit = true;
  let allCachedExact = true;
  for (let i = startAyah; i <= endAyah; i++) {
    const k = `${reciterId}:${surahId}:${i}`;
    if (durationCache.has(k)) {
      allCached[i] = durationCache.get(k)!;
      if (durationExactCache.get(k) === false) {
        allCachedExact = false;
      }
    } else {
      allHit = false;
      break;
    }
  }

  if (allHit) {
    const total = Object.values(allCached).reduce((s, d) => s + d, 0);
    return { durations: allCached, totalDuration: Math.round(total * 100) / 100, exact: allCachedExact };
  }

  // Call batch API
  if (typeof window !== "undefined") {
    try {
      const res = await fetch("/api/verse-durations-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ surahId, startAyah, endAyah, reciterId }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data?.durations && data?.totalDuration != null) {
          const isExact = Boolean(data.exact);
          // Cache all results
          for (const [ayahIdStr, dur] of Object.entries(data.durations)) {
            const ayahId = parseInt(ayahIdStr, 10);
            if (typeof dur === "number" && dur > 0) {
              const cacheKey = `${reciterId}:${surahId}:${ayahId}`;
              durationCache.set(cacheKey, dur as number);
              durationExactCache.set(cacheKey, isExact);
            }
          }
          return {
            durations: data.durations,
            totalDuration: data.totalDuration,
            exact: isExact,
          };
        }
      }
    } catch (e) {
      console.warn("[fetchBatchVerseDurations] Batch API failed, falling back:", e);
    }
  }

  // Fallback: fetch one by one
  const durations: Record<number, number> = {};
  let totalDuration = 0;
  let allExact = true;
  for (let i = startAyah; i <= endAyah; i++) {
    const { duration: dur, exact } = await fetchExactVerseDurationInternal(surahId, i, reciterId);
    durations[i] = dur;
    totalDuration += dur;
    if (!exact) allExact = false;
  }

  return { durations, totalDuration: Math.round(totalDuration * 100) / 100, exact: allExact };
}

async function fetchExactVerseDurationInternal(
  surahId: number,
  ayahId: number,
  reciterId: string,
  verseText?: string
): Promise<{ duration: number; exact: boolean }> {
  const cacheKey = `${reciterId}:${surahId}:${ayahId}`;
  if (durationCache.has(cacheKey)) {
    return {
      duration: durationCache.get(cacheKey)!,
      exact: durationExactCache.get(cacheKey) ?? true,
    };
  }

  const reciter = RECITERS.find(r => r.id === reciterId);
  const isSurahLevel = !reciter?.everyAyahFolder && (reciter?.mp3quranServer || reciter?.audioDirectUrl);
  if (isSurahLevel) {
    const dur = estimateVerseDurationFallback(verseText || "", reciterId);
    durationCache.set(cacheKey, dur);
    durationExactCache.set(cacheKey, false);
    return { duration: dur, exact: false };
  }

  // 1. PRIMARY: Server-side MP3 parser API (highest precision — downloads actual file)
  const words = verseText ? verseText.trim().split(/\s+/).filter(Boolean).length : 5;
  if (typeof window !== "undefined") {
    try {
      const res = await fetch(`/api/verse-duration?surah=${surahId}&ayah=${ayahId}&reciter=${reciterId}&words=${words}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.duration && typeof data.duration === "number" && data.exact) {
          durationCache.set(cacheKey, data.duration);
          durationExactCache.set(cacheKey, true);
          return { duration: data.duration, exact: true };
        }
      }
    } catch {}
  }

  // 2. FALLBACK: Browser Audio element metadata
  const audioUrl = getAudioUrl(surahId, ayahId, reciterId);
  if (typeof window !== "undefined") {
    try {
      const dur = await new Promise<number>((resolve) => {
        const audio = new Audio();
        audio.preload = "metadata";
        audio.crossOrigin = "anonymous";
        audio.src = audioUrl;
        const timer = setTimeout(() => {
          resolve(0);
        }, 4000);
        audio.onloadedmetadata = () => {
          clearTimeout(timer);
          if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration) && audio.duration > 0) {
            resolve(Math.round(audio.duration * 100) / 100);
          } else {
            resolve(0);
          }
        };
        audio.onerror = () => {
          clearTimeout(timer);
          resolve(0);
        };
        audio.load();
      });

      if (dur > 0) {
        durationCache.set(cacheKey, dur);
        durationExactCache.set(cacheKey, true);
        return { duration: dur, exact: true };
      }
    } catch {}
  }

  // 3. LAST RESORT: word-count estimation
  const fallback = estimateVerseDurationFallback(verseText || "", reciterId);
  durationCache.set(cacheKey, fallback);
  durationExactCache.set(cacheKey, false);
  return { duration: fallback, exact: false };
}

export async function fetchExactVerseDuration(surahId: number, ayahId: number, reciterId: string, verseText?: string): Promise<number> {
  const result = await fetchExactVerseDurationInternal(surahId, ayahId, reciterId, verseText);
  return result.duration;
}

/**
 * حساب حالة مدة الفيديو وتوافقه مع شورتس يوتيوب (الحد الأقصى 3 دقائق = 180 ثانية)
 * نستخدم 179 ثانية كحد أمان فني لمنع يوتيوب من تصنيف الفيديو كـ 3:01 بسبب تقريب الإطارات
 */
export function getShortsDurationInfo(totalSeconds: number) {
  const roundedSec = Math.round(totalSeconds);
  const minutes = Math.floor(roundedSec / 60);
  const seconds = roundedSec % 60;
  const isShort = roundedSec <= 180;
  const isSafeShort = roundedSec <= 179;
  const isOverThreeMinutes = roundedSec > 180;
  const formattedTime = `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  const formattedArabic = minutes > 0 
    ? `${minutes} دقيقة و ${seconds} ثانية` 
    : `${seconds} ثانية`;

  return {
    totalSeconds: roundedSec,
    exactSeconds: totalSeconds,
    minutes,
    seconds,
    isShort,
    isSafeShort,
    isOverThreeMinutes,
    formattedTime,
    formattedArabic,
  };
}

/**
 * إيجاد أفضل آية نهاية (endAyah) لتظل التلاوة أقل من 179 ثانية (ضمن شورتس يوتيوب بدقة تامة)
 */
export function findShortsOptimalEndAyah(
  verses: Array<{ id: number; text?: string }>,
  startAyah: number,
  reciterId: string,
  durationsCache: Record<string, number> = {},
  maxTargetSec = 179,
  surahId?: number | string
): { optimalEndAyah: number; calculatedDuration: number } {
  let effectiveSurahId = surahId != null ? String(surahId) : undefined;

  // Backwards compatibility for callers that pass durationsCache keyed as
  // `${reciterId}:${surahId}:${ayahId}` or `${reciterId}_${surahId}_${ayahId}` without surahId arg
  if (!effectiveSurahId) {
    const colonPrefix = `${reciterId}:`;
    const underscorePrefix = `${reciterId}_`;
    const cacheKeys = Object.keys(durationsCache);
    for (let i = cacheKeys.length - 1; i >= 0; i--) {
      const key = cacheKeys[i];
      let rest: string | null = null;
      if (key.startsWith(colonPrefix)) {
        rest = key.slice(colonPrefix.length);
        const match = /^(\d+):(\d+)$/.exec(rest);
        if (match && Number(match[2]) === startAyah) {
          effectiveSurahId = match[1];
          break;
        }
      } else if (key.startsWith(underscorePrefix)) {
        rest = key.slice(underscorePrefix.length);
        const match = /^(\d+)_(\d+)$/.exec(rest);
        if (match && Number(match[2]) === startAyah) {
          effectiveSurahId = match[1];
          break;
        }
      }
    }
    if (!effectiveSurahId) {
      for (let i = cacheKeys.length - 1; i >= 0; i--) {
        const key = cacheKeys[i];
        if (key.startsWith(colonPrefix)) {
          const match = /^(\d+):(\d+)$/.exec(key.slice(colonPrefix.length));
          if (match) {
            effectiveSurahId = match[1];
            break;
          }
        } else if (key.startsWith(underscorePrefix)) {
          const match = /^(\d+)_(\d+)$/.exec(key.slice(underscorePrefix.length));
          if (match) {
            effectiveSurahId = match[1];
            break;
          }
        }
      }
    }
  }

  let runningSec = 0;
  let optimalEndAyah = startAyah;

  for (const v of verses) {
    if (v.id < startAyah) continue;
    let cachedDur: number | undefined;
    if (effectiveSurahId !== undefined) {
      const colonKey = `${reciterId}:${effectiveSurahId}:${v.id}`;
      const underscoreKey = `${reciterId}_${effectiveSurahId}_${v.id}`;
      cachedDur =
        durationsCache[colonKey] ??
        durationsCache[underscoreKey] ??
        durationCache.get(colonKey);
    }
    if (cachedDur === undefined) {
      cachedDur = durationsCache[`${reciterId}_${v.id}`];
    }
    const dur = cachedDur || estimateVerseDurationFallback(v.text || "", reciterId);
    if (runningSec + dur <= maxTargetSec) {
      runningSec += dur;
      optimalEndAyah = v.id;
    } else {
      break;
    }
  }

  return {
    optimalEndAyah: Math.max(startAyah, optimalEndAyah),
    calculatedDuration: Math.round(runningSec),
  };
}

const API_ROOT = "https://api.quran.com/api/v4";

export const ARABIC_TAFSIRS = [
  { id: 16, name: "تفسير السعدي", author: "عبد الرحمن بن ناصر السعدي" },
  { id: 14, name: "التفسير الميسر", author: "مجمع الملك فهد" },
  { id: 164, name: "تفسير ابن كثير", author: "ابن كثير الدمشقي" },
  { id: 15, name: "تفسير القرطبي", author: "أبو عبد الله القرطبي" },
  { id: 9, name: "تفسير البغوي", author: "الحسين بن مسعود البغوي" },
];

/**
 * Fetch Tafsir for a specific verse in pure Arabic
 * @param verseKey e.g. "1:1"
 * @param tafsirId Default is 16 (تفسير السعدي باللغة العربية)
 */
export async function fetchVerseTafsir(verseKey: string, tafsirId: number = 16) {
  try {
    const response = await fetch(`${API_ROOT}/tafsirs/${tafsirId}/by_ayah/${verseKey}`);
    if (response.ok) {
      const data = await response.json();
      if (data?.tafsir?.text) {
        return data.tafsir;
      }
    }
  } catch (error) {
    console.warn("Quran.com Tafsir fetch fallback:", error);
  }

  // Robust Fallback: AlQuran Cloud Arabic Muyassar
  try {
    const fallbackRes = await fetch(`https://api.alquran.cloud/v1/ayah/${verseKey}/ar.muyassar`);
    if (fallbackRes.ok) {
      const fbData = await fallbackRes.json();
      if (fbData?.data?.text) {
        return {
          id: tafsirId,
          text: fbData.data.text,
          resource_name: "التفسير الميسر"
        };
      }
    }
  } catch (fbErr) {
    console.error("All Tafsir endpoints failed:", fbErr);
  }

  return null;
}

/**
 * Fetch accurate verse text in Uthmani script
 * @param verseKey e.g. "1:1"
 */
export async function fetchVerseDetails(verseKey: string) {
  try {
    const response = await fetch(`https://api.alquran.cloud/v1/ayah/${verseKey}/quran-uthmani`);
    if (response.ok) {
      const data = await response.json();
      if (data?.data) {
        return {
          text_uthmani: data.data.text,
          verse_number: data.data.numberInSurah,
          surah_number: data.data.surah?.number,
          surah_name: data.data.surah?.name
        };
      }
    }
  } catch (e) {
    console.warn("AlQuran Cloud Ayah text fallback", e);
  }

  try {
    const response = await fetch(`${API_ROOT}/verses/by_key/${verseKey}?fields=text_uthmani`);
    if (response.ok) {
      const data = await response.json();
      return data.verse ?? null;
    }
  } catch (error) {
    console.error("Error fetching verse text:", error);
  }
  return null;
}

/**
 * Fetch multiple translations for a specific verse
 * @param verseKey e.g. "1:1"
 * @param translationIds e.g. [136] (Arabic Muyassar)
 */
export async function fetchVerseTranslations(verseKey: string, translationIds: number[] = [14]) {
  return fetchVerseTafsir(verseKey, translationIds[0] || 14);
}

/**
 * List available Tafsirs
 */
export async function listTafsirs(language: string = 'ar') {
  return ARABIC_TAFSIRS;
}

