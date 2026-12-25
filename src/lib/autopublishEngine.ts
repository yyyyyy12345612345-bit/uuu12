import admin from "firebase-admin";
import surahsData from "@/data/surahs.json";
import {
  SAFE_AUTOPUBLISH_RECITERS,
  SafeReciter,
  buildSafeReciterAudioUrl,
} from "@/data/safeReciters";
import { STATIC_VIDEOS } from "@/data/backgrounds";
import { generateIslamicSEO } from "@/lib/seoGenerator";

export type VideoFormat = "portrait" | "landscape";

export interface VideoMetrics {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  impressions: number;
  reach: number;
  engagementRate: number;
  score: number;
  lastSyncedAt: string | null;
}

export interface ZernioBestTimeSlot {
  dayOfWeek?: string | number | null;
  hourUtc?: number;
  hourCairo: number;
  score: number;
}

export interface AutoPublishConfig {
  enabled: boolean;
  timezone: string;
  portraitHourCairo: number;
  landscapeHourCairo: number;
  minGapHours: number;
  zernioYouTubeAccountId: string;
  youtubeChannelId: string;
  renderServerUrl: string;
  workerUrl: string;
  enabledReciterIds: string[];
  customReciters: SafeReciter[];
  portraitTemplate: "default" | "brainrot_detox";
  portraitBackgroundOnly?: boolean;
  thumbnailStyle?: string;
  reciterThumbnailMap?: Record<string, string>;
  landscapeMultiBgCount: number;
  landscapeBackgroundOnly: boolean;
  selectedLandscapeBgUrls?: string[];
  selectedPortraitBgUrls?: string[];
  lastPortraitDate: string | null;
  lastLandscapeDate: string | null;
  lastReciterId: string | null;
  recentReciterIds: string[];
  recentSurahIds: number[];
  lastWorkerTickAt: string | null;
  lastWorkerSource: string | null;
  lastAnalyticsSyncAt: string | null;
  zernioBestTimeCache: {
    fetchedAt: string;
    slots: ZernioBestTimeSlot[];
  } | null;
  updatedAt?: string;
}

export interface AutoPublishJob {
  id: string;
  dateCairo: string;
  format: VideoFormat;
  status: "rendering" | "draft_ready" | "publishing" | "published" | "failed";
  publishToYouTube?: boolean;
  backgroundOnly?: boolean;
  thumbnailStyle?: string | null;
  scheduledHourCairo: number;
  actualPublishHourCairo: number | null;
  experimentId: string | null;
  experimentSlotHour: number | null;
  reciterId: string;
  reciterName: string;
  reciterEnglishName: string;
  surahId: number;
  surahName: string;
  startAyah: number;
  endAyah: number;
  estimatedDurationSec: number;
  renderJobId: string | null;
  renderProgress: number;
  renderPhase: string | null;
  videoUrl: string | null;
  thumbnailUrl?: string | null;
  backgroundUrls: string[];
  title: string;
  description: string;
  tags: string[];
  firstComment: string;
  zernioPostId: string | null;
  youtubeVideoId: string | null;
  youtubeUrl: string | null;
  metrics: VideoMetrics;
  error: string | null;
  triggerSource: "cloudflare_cron" | "manual_admin" | "experiment";
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface ExperimentSlotStats {
  hour: number;
  trials: number;
  publishedJobIds: string[];
  totalViews: number;
  avgViews: number;
  totalLikes: number;
  totalComments: number;
  avgEngagement: number;
  score: number;
}

export interface TimeSlotExperiment {
  id: string;
  name: string;
  format: VideoFormat;
  candidateHours: number[];
  trialsPerHour: number;
  status: "active" | "completed" | "paused";
  slotStats: Record<string, ExperimentSlotStats>;
  winnerHour: number | null;
  winnerConfidence: number;
  nextHourCursor: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface HourlyPerformanceBucket {
  hourCairo: number;
  label: string;
  videoCount: number;
  portraitCount: number;
  landscapeCount: number;
  totalViews: number;
  avgViews: number;
  avgPortraitViews: number;
  avgLandscapeViews: number;
  totalLikes: number;
  totalComments: number;
  avgEngagementRate: number;
  zernioSignalScore: number;
  combinedScore: number;
}

export interface ReciterPerformanceStat {
  reciterId: string;
  reciterName: string;
  videoCount: number;
  portraitCount: number;
  landscapeCount: number;
  totalViews: number;
  avgViews: number;
  totalLikes: number;
}

export interface BestTimeReport {
  hourly: HourlyPerformanceBucket[];
  recommendedPortraitHour: number;
  recommendedLandscapeHour: number;
  topHoursOverall: HourlyPerformanceBucket[];
  reciterStats: ReciterPerformanceStat[];
  totals: {
    totalVideos: number;
    publishedVideos: number;
    renderingVideos: number;
    failedVideos: number;
    portraitVideos: number;
    landscapeVideos: number;
    totalViews: number;
    totalLikes: number;
    totalComments: number;
    totalShares: number;
    totalImpressions: number;
    avgViewsPerVideo: number;
    avgEngagementRate: number;
    successRate: number;
  };
}

export const CONFIG_DOC_PATH = "autopublish_config/main";
const JOBS_COLLECTION = "autopublish_jobs";
const EXPERIMENTS_COLLECTION = "autopublish_experiments";
const WORKER_LOGS_COLLECTION = "autopublish_worker_logs";

// Soulful surahs well-suited for 16:9 Long Recitations (3-15 min) and 9:16 Shorts slices
const PRIORITY_LONG_SURAHS = [
  67, 55, 56, 36, 18, 19, 20, 12, 31, 32, 44, 50, 51, 52, 53, 54, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78,
];

const PRIORITY_SHORT_SURAHS = [
  1, 2, 3, 12, 13, 14, 18, 19, 20, 23, 25, 31, 36, 39, 41, 50, 55, 56, 59, 67, 73, 75, 76, 78, 80, 82, 85, 87, 89, 90, 91, 93, 94, 95, 97, 102, 103, 112,
];

// 12 custom nostalgic & sacred viral thumbnail presets (served via public/thumbnails/*.jpg & disk-cached on HF Space)
export const VIRAL_THUMBNAIL_STYLE_IDS = [
  "living-room",
  "balcony-sunset",
  "cassette-boombox",
  "knight-meadow",
  "rainy-window",
  "mosque-dawn",
  "dawn-radio",
  "twilight-terrace",
  "makkah-golden-dawn",
  "medina-green-dome",
  "old-cairo-window",
  "desert-night-stars",
] as const;

export function pickSheikhSmartThumbnailStyle(
  reciter: SafeReciter,
  surahId: number,
  format: VideoFormat,
  config: AutoPublishConfig,
  requestedStyle?: string
): string {
  const req = (requestedStyle || "").trim();
  if (req && req !== "auto" && req !== "smart_sheikh") return req;

  // 1) Admin per-Sheikh pinned override in reciterThumbnailMap
  const mapped = config.reciterThumbnailMap?.[reciter.id];
  if (mapped && mapped !== "auto" && mapped !== "smart_sheikh") return mapped;

  // 2) Smart Sheikh School / Country automatic scene pool matching
  const hay = `${reciter.name} ${reciter.id} ${reciter.country || ""}`.toLowerCase();
  const isMadinah = /البدير|budair|القاسم|qasim|الحذيفي|القرافي|qarafi/.test(hay);
  const isMakkahSaudi = /السديس|الدوسري|المعيقلي|الشريم|القطامي|القحطاني|المحيسني|المطرود|سهل ياسين|الزامل|المهنا|العصيمي|الحارثي|برهجي|الدغريري|الشهري|البدر|الزبيدي|ابن عون|السعودية/.test(hay);
  const isEgypt = /المنشاوي|الحصري|عبد\s*الباسط|الطبلاوي|البنا|العلاقمي|ياسر سلامة|السويسي|حسن صالح|اللاهوني|الواعر|أحمد عامر|مصر/.test(hay);

  let pool: readonly string[];
  if (isMadinah) {
    pool = ["medina-green-dome", "makkah-golden-dawn", "mosque-dawn", "twilight-terrace"];
  } else if (isMakkahSaudi) {
    pool = ["makkah-golden-dawn", "medina-green-dome", "desert-night-stars", "mosque-dawn"];
  } else if (isEgypt) {
    pool = ["living-room", "old-cairo-window", "cassette-boombox", "balcony-sunset", "dawn-radio", "mosque-dawn"];
  } else {
    pool = ["desert-night-stars", "knight-meadow", "rainy-window", "twilight-terrace", "old-cairo-window", "balcony-sunset"];
  }

  const idx = (surahId + (format === "landscape" ? 1 : 0) + Math.floor(Math.random() * pool.length)) % pool.length;
  return pool[idx];
}

// Verified zero-black-bars true 16:9 widescreen backup videos (NEVER pillarboxed 1122_* clips!)
const TRUE_WIDESCREEN_FALLBACK_VIDEOS = [
  "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881189/5920292944983629707_g77wkb.mp4",
  "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881185/1_zvcyor.mp4",
  "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881182/2_lceeb7.mp4",
  "https://res.cloudinary.com/dtuyo4gqm/video/upload/v1782881177/5_nxtzqz.mp4",
];

// Telegram bot token was rotated on 2026-10-09 (~1791500000s); older fileIds return HTTP 400
const TELEGRAM_LIVE_CUTOFF_SEC = 1791500000;

export interface TelegramBackgroundEntry {
  id: string;
  title: string;
  src: string;
  fullUrl: string;
  category: string;
  orientation: "landscape" | "portrait";
  createdAtSec: number;
  createdAtIso: string;
}

export async function listTelegramBackgrounds(
  db: admin.firestore.Firestore
): Promise<{
  totalDocs: number;
  liveCount: number;
  expiredCount: number;
  liveVideos: TelegramBackgroundEntry[];
}> {
  const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://yaqeenalquran.online").replace(/\/+$/, "");
  const snap = await db.collection("backgrounds").get();
  const liveVideos: TelegramBackgroundEntry[] = [];
  let expiredCount = 0;

  for (const d of snap.docs) {
    const x = d.data();
    if (x?.type && x.type !== "video") continue;
    const rawSrc = String(x?.src || "").trim();
    if (!rawSrc) continue;
    const ts = Number(x?.createdAt?._seconds || x?.createdAt?.seconds || 0);
    const isRelativeTg = rawSrc.startsWith("/api/background/");
    if (isRelativeTg && ts > 0 && ts < TELEGRAM_LIVE_CUTOFF_SEC) {
      expiredCount++;
      continue;
    }
    const fullUrl = isRelativeTg ? `${appOrigin}${rawSrc}` : rawSrc;
    if (!fullUrl.startsWith("https://")) continue;
    liveVideos.push({
      id: d.id,
      title: String(x?.title || "فيديو تليجرام 16:9"),
      src: rawSrc,
      fullUrl,
      category: String(x?.category || "طبيعة"),
      orientation: x?.orientation === "portrait" ? "portrait" : "landscape",
      createdAtSec: ts,
      createdAtIso: ts > 0 ? new Date(ts * 1000).toISOString() : "",
    });
  }

  liveVideos.sort((a, b) => b.createdAtSec - a.createdAtSec);
  return {
    totalDocs: snap.size,
    liveCount: liveVideos.length,
    expiredCount,
    liveVideos,
  };
}

export async function cleanupExpiredTelegramBackgrounds(
  db: admin.firestore.Firestore
): Promise<{ deletedCount: number; remainingCount: number }> {
  const snap = await db.collection("backgrounds").get();
  const toDelete: admin.firestore.DocumentReference[] = [];
  for (const d of snap.docs) {
    const x = d.data();
    const rawSrc = String(x?.src || "").trim();
    const ts = Number(x?.createdAt?._seconds || x?.createdAt?.seconds || 0);
    if (rawSrc.startsWith("/api/background/") && ts > 0 && ts < TELEGRAM_LIVE_CUTOFF_SEC) {
      toDelete.push(d.ref);
    }
  }
  const BATCH_SIZE = 400;
  for (let i = 0; i < toDelete.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const ref of toDelete.slice(i, i + BATCH_SIZE)) batch.delete(ref);
    await batch.commit();
  }
  return {
    deletedCount: toDelete.length,
    remainingCount: Math.max(0, snap.size - toDelete.length),
  };
}

export function getDefaultAutoPublishConfig(): AutoPublishConfig {
  return {
    enabled: true,
    timezone: "Africa/Cairo",
    portraitHourCairo: 12, // 12:00 PM Cairo (#1 Shorts peak on @yaqeenalquran1 + MENA lunch peak)
    landscapeHourCairo: 7, // 07:00 AM Cairo (1h before #1 Long peak at 8 AM + Friday Kahf surge — 5h gap!)
    minGapHours: 4,
    zernioYouTubeAccountId:
      process.env.ZERNIO_YOUTUBE_ACCOUNT_ID || "6a9cfafb77555aae01e37454",
    youtubeChannelId:
      process.env.YOUTUBE_CHANNEL_ID || "UCN3RoN1VmXVeIQ5TmnVJ5uQ",
    renderServerUrl: (
      process.env.RENDER_SERVER_URL ||
      "https://yousef891238-render-server.hf.space"
    ).replace(/\/+$/, ""),
    workerUrl: (
      process.env.CLOUDFLARE_AUTOPUBLISH_WORKER_URL ||
      "https://yaqeen-autopublish.quran1.workers.dev"
    ).replace(/\/+$/, ""),
    enabledReciterIds: SAFE_AUTOPUBLISH_RECITERS.map((r) => r.id),
    customReciters: [],
    portraitTemplate: "default",
    portraitBackgroundOnly: false,
    thumbnailStyle: "smart_sheikh",
    reciterThumbnailMap: {},
    landscapeMultiBgCount: 6,
    landscapeBackgroundOnly: true, // ZERO Quran text overlay on 16:9 long videos — pure cinema + Viral Thumbnail Opening Scene!
    selectedLandscapeBgUrls: [],
    selectedPortraitBgUrls: [],
    lastPortraitDate: null,
    lastLandscapeDate: null,
    lastReciterId: null,
    recentReciterIds: [],
    recentSurahIds: [],
    lastWorkerTickAt: null,
    lastWorkerSource: null,
    lastAnalyticsSyncAt: null,
    zernioBestTimeCache: null,
  };
}

export function getCairoNow(now = new Date()): {
  dateStr: string;
  hour: number;
  minute: number;
  dayOfWeek: number;
  iso: string;
  displayCairo: string;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    weekday: "short",
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }

  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  const hourNum = Number(map.hour) === 24 ? 0 : Number(map.hour || 0);
  const minuteNum = Number(map.minute || 0);
  const dateStr = `${map.year}-${map.month}-${map.day}`;

  return {
    dateStr,
    hour: hourNum,
    minute: minuteNum,
    dayOfWeek: weekdayMap[map.weekday || "Sun"] ?? 0,
    iso: now.toISOString(),
    displayCairo: `${dateStr} ${String(hourNum).padStart(2, "0")}:${String(minuteNum).padStart(2, "0")}`,
  };
}

export function computePerformanceScore(m: Partial<VideoMetrics>): number {
  const views = Number(m.views || 0);
  const likes = Number(m.likes || 0);
  const comments = Number(m.comments || 0);
  const shares = Number(m.shares || 0);
  const eng = Number(m.engagementRate || 0);
  return Math.round(views + likes * 15 + comments * 30 + shares * 25 + eng * 10);
}

export function getAllSafeReciters(config: AutoPublishConfig): SafeReciter[] {
  const custom = Array.isArray(config.customReciters) ? config.customReciters : [];
  const merged = [...SAFE_AUTOPUBLISH_RECITERS];
  const existingIds = new Set(merged.map((r) => r.id));
  for (const c of custom) {
    if (c?.id && !existingIds.has(c.id)) {
      merged.push(c);
      existingIds.add(c.id);
    }
  }
  return merged;
}

export async function getAutoPublishConfig(
  db: admin.firestore.Firestore
): Promise<AutoPublishConfig> {
  const defaults = getDefaultAutoPublishConfig();
  const snap = await db.doc(CONFIG_DOC_PATH).get();
  if (!snap.exists) {
    await db.doc(CONFIG_DOC_PATH).set({
      ...defaults,
      updatedAt: new Date().toISOString(),
    });
    return defaults;
  }
  const data = snap.data() || {};
  return {
    ...defaults,
    ...data,
    enabledReciterIds:
      Array.isArray(data.enabledReciterIds) && data.enabledReciterIds.length > 0
        ? data.enabledReciterIds
        : defaults.enabledReciterIds,
    customReciters: Array.isArray(data.customReciters) ? data.customReciters : [],
    recentReciterIds: Array.isArray(data.recentReciterIds) ? data.recentReciterIds : [],
    recentSurahIds: Array.isArray(data.recentSurahIds) ? data.recentSurahIds : [],
  };
}

export async function updateAutoPublishConfig(
  db: admin.firestore.Firestore,
  patch: Partial<AutoPublishConfig>
): Promise<AutoPublishConfig> {
  const current = await getAutoPublishConfig(db);
  const next: AutoPublishConfig = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  // Validate hours (0..23) and strictly prevent portrait & landscape from publishing at the same hour
  next.portraitHourCairo = Math.max(0, Math.min(23, Math.floor(Number(next.portraitHourCairo))));
  next.landscapeHourCairo = Math.max(0, Math.min(23, Math.floor(Number(next.landscapeHourCairo))));
  if (next.portraitHourCairo === next.landscapeHourCairo) {
    next.landscapeHourCairo = (next.portraitHourCairo + Math.max(2, next.minGapHours || 4)) % 24;
  }

  next.landscapeMultiBgCount = Math.max(1, Math.min(12, Math.floor(Number(next.landscapeMultiBgCount || 5))));
  next.minGapHours = Math.max(1, Math.min(12, Math.floor(Number(next.minGapHours || 4))));

  if (typeof next.renderServerUrl === "string") {
    next.renderServerUrl = next.renderServerUrl.trim().replace(/\/+$/, "");
  }
  if (typeof next.workerUrl === "string") {
    next.workerUrl = next.workerUrl.trim().replace(/\/+$/, "");
  }

  await db.doc(CONFIG_DOC_PATH).set(next, { merge: true });
  return next;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

async function fetchSurahVerses(
  surahId: number
): Promise<Array<{ id: number; text: string; translation?: string }>> {
  const res = await fetch(
    `https://cdn.jsdelivr.net/npm/quran-json@3.1.2/dist/chapters/${surahId}.json`,
    { signal: AbortSignal.timeout(12000) }
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch surah ${surahId} text (HTTP ${res.status})`);
  }
  const data = await res.json();
  const verses = Array.isArray(data?.verses) ? data.verses : [];
  return verses.map((v: any) => ({
    id: Number(v.id),
    text: String(v.text || ""),
    translation: String(v.translation || ""),
  }));
}

async function isVideoUrlLive(url: string): Promise<boolean> {
  try {
    // Use isolated query param on /api/background/ probes so Range: bytes=0-1 never collides with full-file CDN cache
    const probeUrl = url.includes("/api/background/")
      ? `${url}${url.includes("?") ? "&" : "?"}_probe=1`
      : url;
    const res = await fetch(probeUrl, {
      method: "GET",
      headers: { Range: "bytes=0-1", "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(8000),
    });
    if (res.body) {
      try { await res.body.cancel(); } catch {}
    }
    return res.status === 200 || res.status === 206;
  } catch {
    return false;
  }
}

async function pickBackgroundVideos(
  db: admin.firestore.Firestore,
  count: number,
  format: VideoFormat,
  preferredUrls?: string[]
): Promise<string[]> {
  const targetCount = Math.max(1, Math.min(10, count));
  const verified: string[] = [];
  const seen = new Set<string>();

  const tryAddCandidates = async (candidates: string[]) => {
    // Shuffle candidate list for organic variety
    const pool = [...candidates].filter((u) => u && !seen.has(u));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    // Probe in small batches of 3 so we never trigger timeouts
    for (let i = 0; i < pool.length && verified.length < targetCount; i += 3) {
      const slice = pool.slice(i, i + 3);
      const checks = await Promise.all(
        slice.map(async (url) => ({ url, ok: await isVideoUrlLive(url) }))
      );
      for (const c of checks) {
        if (c.ok && !seen.has(c.url) && verified.length < targetCount) {
          seen.add(c.url);
          verified.push(c.url);
        }
      }
      if (i >= 15) break; // cap network probes per tick
    }
  };

  // 1. Admin hand-picked URLs first (if provided)
  if (Array.isArray(preferredUrls) && preferredUrls.length > 0) {
    const appOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://yaqeenalquran.online").replace(/\/+$/, "");
    const normalized = preferredUrls
      .map((u) => (u.startsWith("/") ? `${appOrigin}${u}` : u))
      .filter((u) => u.startsWith("https://"));
    await tryAddCandidates(normalized);
  }

  // 2. Real Live Full-HD 1920x1080 Widescreen Telegram Videos from Firestore `backgrounds`
  if (verified.length < targetCount) {
    try {
      const tg = await listTelegramBackgrounds(db);
      const tgUrls = tg.liveVideos.map((v) => v.fullUrl);
      if (tgUrls.length > 0) {
        await tryAddCandidates(tgUrls);
      }
    } catch (err) {
      console.warn("[AutoPublish] Failed to load Telegram backgrounds:", err);
    }
  }

  // 3. True zero-black-bars 16:9 widescreen fallback (NEVER pillarboxed 1122_* clips!)
  if (verified.length < targetCount) {
    for (const u of TRUE_WIDESCREEN_FALLBACK_VIDEOS) {
      if (!seen.has(u) && verified.length < targetCount) {
        seen.add(u);
        verified.push(u);
      }
    }
  }

  // 4. Only for Portrait 9:16 if still short (never used for Landscape 16:9)
  if (format === "portrait" && verified.length < targetCount) {
    for (const v of STATIC_VIDEOS) {
      if (v.src && !seen.has(v.src) && verified.length < targetCount) {
        seen.add(v.src);
        verified.push(v.src);
      }
    }
  }

  return verified.slice(0, targetCount);
}

function selectSafeReciter(
  format: VideoFormat,
  config: AutoPublishConfig,
  forcedReciterId?: string
): SafeReciter {
  const all = getAllSafeReciters(config);
  if (forcedReciterId) {
    const found = all.find((r) => r.id === forcedReciterId);
    if (found) return found;
  }

  const enabledSet = new Set(config.enabledReciterIds || []);
  let pool = all.filter((r) => enabledSet.has(r.id));
  if (pool.length === 0) pool = all;

  // For Portrait 9:16 Shorts, strongly prefer ayah-by-ayah reciters for crisp verse timing
  if (format === "portrait") {
    const ayahPool = pool.filter((r) => r.supportsAyahByAyah && r.everyAyahFolder);
    if (ayahPool.length > 0) pool = ayahPool;
  } else {
    // For Landscape 16:9 Long, prefer full-surah rare/lesser-known reciters (or any enabled reciter)
    const fullSurahPool = pool.filter((r) => r.supportsFullSurah && r.mp3quranServer);
    if (fullSurahPool.length > 0) pool = fullSurahPool;
  }

  // Rotate so we NEVER repeat the last reciter or recently used ones
  const recentSet = new Set(config.recentReciterIds.slice(-Math.min(12, Math.max(1, pool.length - 1))));
  const fresh = pool.filter((r) => !recentSet.has(r.id) && r.id !== config.lastReciterId);
  const candidates = fresh.length > 0 ? fresh : pool.filter((r) => r.id !== config.lastReciterId);
  return pickRandom(candidates.length > 0 ? candidates : pool);
}

function selectSurahForFormat(
  format: VideoFormat,
  config: AutoPublishConfig,
  forcedSurahId?: number
): { id: number; name: string; total_verses: number } {
  if (forcedSurahId) {
    const exact = surahsData.find((s) => s.id === forcedSurahId);
    if (exact) return exact;
  }
  const preferredIds = format === "portrait" ? PRIORITY_SHORT_SURAHS : PRIORITY_LONG_SURAHS;
  const recent = new Set(config.recentSurahIds.slice(-15));
  const freshIds = preferredIds.filter((id) => !recent.has(id));
  const chosenId = pickRandom(freshIds.length > 0 ? freshIds : preferredIds);
  return surahsData.find((s) => s.id === chosenId) || surahsData[66]; // fallback Al-Mulk
}

export async function triggerAutoPublishJob(
  db: admin.firestore.Firestore,
  format: VideoFormat,
  options: {
    source: "cloudflare_cron" | "manual_admin" | "experiment";
    scheduledHourCairo?: number;
    experimentId?: string | null;
    experimentSlotHour?: number | null;
    forcedReciterId?: string;
    forcedSurahId?: number;
    forcedStartAyah?: number;
    forcedEndAyah?: number;
    forcedBackgroundOnly?: boolean;
    forcedThumbnailStyle?: string;
    forcedBackgroundUrls?: string[];
    forcedMultiBgCount?: number;
    publishToYouTube?: boolean;
  }
): Promise<AutoPublishJob> {
  const config = await getAutoPublishConfig(db);
  const cairo = getCairoNow();
  const scheduledHourCairo =
    typeof options.scheduledHourCairo === "number"
      ? options.scheduledHourCairo
      : format === "portrait"
      ? config.portraitHourCairo
      : config.landscapeHourCairo;

  const reciter = selectSafeReciter(format, config, options.forcedReciterId);
  const surahMeta = selectSurahForFormat(format, config, options.forcedSurahId);
  const allVerses = await fetchSurahVerses(surahMeta.id);

  // Landscape 16:9 defaults to pure cinema NO-TEXT (backgroundOnly: true); user can override per job or in config
  const effectiveBackgroundOnly =
    typeof options.forcedBackgroundOnly === "boolean"
      ? options.forcedBackgroundOnly
      : format === "landscape"
      ? config.landscapeBackgroundOnly !== false
      : Boolean(config.portraitBackgroundOnly);
  const shouldPublishToYouTube = options.publishToYouTube !== false;

  let startAyah = 1;
  let endAyah = surahMeta.total_verses;
  let estimatedDurationSec = 120;
  let renderVerses: Array<{ id: number; text: string; translation?: string; audio: string }> = [];

  const hasCustomRange =
    typeof options.forcedStartAyah === "number" &&
    typeof options.forcedEndAyah === "number" &&
    options.forcedStartAyah >= 1 &&
    options.forcedEndAyah >= options.forcedStartAyah;

  if (format === "portrait") {
    if (hasCustomRange) {
      startAyah = Math.min(surahMeta.total_verses, Math.max(1, Math.round(options.forcedStartAyah!)));
      endAyah = Math.min(surahMeta.total_verses, Math.max(startAyah, Math.round(options.forcedEndAyah!)));
    } else {
      // Pick a compelling slice between ~55s and ~145s (always strictly <= 175s for YouTube Shorts)
      const maxStart = Math.max(1, surahMeta.total_verses - 5);
      startAyah = surahMeta.total_verses <= 12 ? 1 : 1 + Math.floor(Math.random() * Math.min(maxStart, 20));
      let runningSec = 0;
      endAyah = startAyah;
      for (const v of allVerses) {
        if (v.id < startAyah) continue;
        const words = v.text.trim().split(/\s+/).filter(Boolean).length;
        const vSec = Math.max(4, Math.min(28, words * 0.95));
        if (runningSec + vSec > 140 && endAyah > startAyah) break;
        runningSec += vSec;
        endAyah = v.id;
        if (runningSec >= 70 && endAyah - startAyah >= 3) break;
      }
      estimatedDurationSec = Math.round(runningSec);
    }
    const picked = allVerses.filter((v) => v.id >= startAyah && v.id <= endAyah);
    if (hasCustomRange) {
      estimatedDurationSec = Math.round(
        picked.reduce((s, v) => s + Math.max(4, v.text.trim().split(/\s+/).length * 0.95), 0)
      );
    }
    renderVerses = picked.map((v) => ({
      id: v.id,
      text: effectiveBackgroundOnly ? "" : v.text,
      translation: effectiveBackgroundOnly ? "" : v.translation || "",
      audio: buildSafeReciterAudioUrl(reciter, surahMeta.id, v.id),
    }));
  } else {
    // Landscape 16:9: rich long recitation (ZERO Quran text when effectiveBackgroundOnly === true!)
    if (reciter.supportsFullSurah && reciter.mp3quranServer && effectiveBackgroundOnly && !hasCustomRange) {
      startAyah = 1;
      endAyah = surahMeta.total_verses;
      const fullAudio = buildSafeReciterAudioUrl(reciter, surahMeta.id);
      estimatedDurationSec = Math.max(240, Math.min(900, surahMeta.total_verses * 12));
      renderVerses = [{ id: 1, text: "", audio: fullAudio }];
    } else if (reciter.supportsAyahByAyah && reciter.everyAyahFolder) {
      startAyah = hasCustomRange ? Math.max(1, Math.round(options.forcedStartAyah!)) : 1;
      endAyah = hasCustomRange
        ? Math.min(surahMeta.total_verses, Math.round(options.forcedEndAyah!))
        : Math.min(surahMeta.total_verses, 40);
      let runningSec = 0;
      const picked = allVerses.filter((v) => v.id >= startAyah && v.id <= endAyah);
      for (const v of picked) {
        const words = v.text.trim().split(/\s+/).filter(Boolean).length;
        runningSec += Math.max(4, words * 0.95);
      }
      estimatedDurationSec = Math.round(runningSec);
      renderVerses = picked.map((v) => ({
        id: v.id,
        text: effectiveBackgroundOnly ? "" : v.text,
        translation: effectiveBackgroundOnly ? "" : v.translation || "",
        audio: buildSafeReciterAudioUrl(reciter, surahMeta.id, v.id),
      }));
    } else {
      startAyah = hasCustomRange ? Math.max(1, Math.round(options.forcedStartAyah!)) : 1;
      endAyah = hasCustomRange
        ? Math.min(surahMeta.total_verses, Math.round(options.forcedEndAyah!))
        : surahMeta.total_verses;
      const fullAudio = buildSafeReciterAudioUrl(reciter, surahMeta.id);
      estimatedDurationSec = Math.max(210, Math.min(840, (endAyah - startAyah + 1) * 11));
      renderVerses = effectiveBackgroundOnly
        ? [{ id: 1, text: "", audio: fullAudio }]
        : allVerses
            .filter((v) => v.id >= startAyah && v.id <= Math.min(endAyah, 45))
            .map((v) => ({
              id: v.id,
              text: v.text,
              translation: v.translation || "",
              audio: fullAudio,
            }));
    }
  }

  const bgCount =
    typeof options.forcedMultiBgCount === "number" && options.forcedMultiBgCount >= 1
      ? Math.min(10, Math.round(options.forcedMultiBgCount))
      : format === "landscape"
      ? Math.max(4, config.landscapeMultiBgCount || 6)
      : 3;
  const preferredBgs =
    options.forcedBackgroundUrls && options.forcedBackgroundUrls.length > 0
      ? options.forcedBackgroundUrls
      : format === "landscape"
      ? config.selectedLandscapeBgUrls
      : config.selectedPortraitBgUrls;
  const backgroundUrls = await pickBackgroundVideos(db, bgCount, format, preferredBgs);

  const seo = generateIslamicSEO({
    surahName: surahMeta.name,
    surahNumber: surahMeta.id,
    reciterName: reciter.name,
    startAyah,
    endAyah,
  });

  const title =
    format === "portrait"
      ? `${seo.title.replace(/#Shorts/gi, "").trim().slice(0, 88)} #Shorts`
      : `${seo.title.replace(/#Shorts/gi, "").trim().slice(0, 96)}`;

  const requestedStyle = options.forcedThumbnailStyle || config.thumbnailStyle || "smart_sheikh";
  const chosenThumbnailStyle = pickSheikhSmartThumbnailStyle(
    reciter,
    surahMeta.id,
    format,
    config,
    requestedStyle
  );

  const renderPayload: Record<string, unknown> = {
    verses: renderVerses,
    surahName: surahMeta.name,
    reciterId: reciter.id,
    reciterName: reciter.name,
    reciterNameAr: reciter.name,
    reciterCountry: reciter.country || "",
    backgroundUrl: backgroundUrls[0],
    ...(backgroundUrls.length > 1 ? { backgroundUrls } : {}),
    backgroundFit: "cover",
    aspectRatio: format === "landscape" ? "16:9" : "9:16",
    orientation: format === "landscape" ? "landscape" : "portrait",
    width: format === "landscape" ? 1920 : 720,
    height: format === "landscape" ? 1080 : 1280,
    videoTemplate: format === "portrait" ? config.portraitTemplate : "default",
    backgroundOnly: effectiveBackgroundOnly,
    fontFamily: "Amiri",
    fontSize: format === "landscape" ? 64 : 46,
    textColor: "#ffffff",
    filter: "cinematic",
    overlay: "rays",
    animation: "fade",
    ayahDecoration: "bracket1",
    antiCopyright: true,
    showVerseText: !effectiveBackgroundOnly,
    introThumbnail: true,
    introDurationSec: format === "landscape" ? 1.8 : 1.0,
    thumbnailStyle: chosenThumbnailStyle,
  };

  const renderHeaders: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const renderApiKey = process.env.RENDER_API_KEY?.trim();
  if (renderApiKey) renderHeaders["x-api-key"] = renderApiKey;

  let renderJobId: string | null = null;
  let initialStatus: AutoPublishJob["status"] = "rendering";
  let renderError: string | null = null;

  try {
    const renderRes = await fetch(`${config.renderServerUrl}/render`, {
      method: "POST",
      headers: renderHeaders,
      body: JSON.stringify(renderPayload),
      signal: AbortSignal.timeout(25000),
    });
    const renderBody = await renderRes.json().catch(() => ({}));
    if (!renderRes.ok || !renderBody?.jobId) {
      initialStatus = "failed";
      renderError = renderBody?.error || `Render server HTTP ${renderRes.status}`;
    } else {
      renderJobId = String(renderBody.jobId);
    }
  } catch (err: any) {
    initialStatus = "failed";
    renderError = `تعذر الاتصال بسيرفر الرندر: ${err?.message || String(err)}`;
  }

  const nowIso = new Date().toISOString();
  const docRef = db.collection(JOBS_COLLECTION).doc();
  const job: AutoPublishJob = {
    id: docRef.id,
    dateCairo: cairo.dateStr,
    format,
    status: initialStatus,
    publishToYouTube: shouldPublishToYouTube,
    backgroundOnly: effectiveBackgroundOnly,
    thumbnailStyle: chosenThumbnailStyle,
    scheduledHourCairo,
    actualPublishHourCairo: null,
    experimentId: options.experimentId ?? null,
    experimentSlotHour: options.experimentSlotHour ?? null,
    reciterId: reciter.id,
    reciterName: reciter.name,
    reciterEnglishName: reciter.englishName,
    surahId: surahMeta.id,
    surahName: surahMeta.name,
    startAyah,
    endAyah,
    estimatedDurationSec,
    renderJobId,
    renderProgress: initialStatus === "rendering" ? 5 : 0,
    renderPhase: initialStatus === "rendering" ? "في طابور الرندر" : null,
    videoUrl: null,
    thumbnailUrl: null,
    backgroundUrls,
    title,
    description: seo.description,
    tags: seo.tags,
    firstComment: seo.firstComment,
    zernioPostId: null,
    youtubeVideoId: null,
    youtubeUrl: null,
    metrics: {
      views: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      impressions: 0,
      reach: 0,
      engagementRate: 0,
      score: 0,
      lastSyncedAt: null,
    },
    error: renderError,
    triggerSource: options.source,
    createdAt: nowIso,
    updatedAt: nowIso,
    publishedAt: null,
  };

  await docRef.set(job);

  // Update reciter/surah rotation history and today's slot marker (if cron/experiment or succeeded)
  const nextRecentReciters = [...config.recentReciterIds.filter((x) => x !== reciter.id), reciter.id].slice(-20);
  const nextRecentSurahs = [...config.recentSurahIds.filter((x) => x !== surahMeta.id), surahMeta.id].slice(-20);

  const configPatch: Partial<AutoPublishConfig> = {
    lastReciterId: reciter.id,
    recentReciterIds: nextRecentReciters,
    recentSurahIds: nextRecentSurahs,
  };
  if (options.source !== "manual_admin" || initialStatus === "rendering") {
    if (format === "portrait") configPatch.lastPortraitDate = cairo.dateStr;
    else configPatch.lastLandscapeDate = cairo.dateStr;
  }
  await updateAutoPublishConfig(db, configPatch);

  return job;
}

async function publishJobToZernio(
  job: AutoPublishJob,
  videoUrl: string,
  config: AutoPublishConfig,
  thumbnailUrl?: string | null
): Promise<{ ok: true; postId: string; youtubeVideoId?: string; youtubeUrl?: string } | { ok: false; error: string }> {
  const zernioApiKey = process.env.ZERNIO_API_KEY?.trim();
  if (!zernioApiKey) {
    return { ok: false, error: "ZERNIO_API_KEY غير مضبوط في متغيرات البيئة" };
  }

  const mediaItem: Record<string, string> = { type: "video", url: videoUrl };
  if (thumbnailUrl && thumbnailUrl.startsWith("http")) {
    mediaItem.thumbnail = thumbnailUrl;
  }

  const payload = {
    title: job.title,
    content: job.description,
    tags: job.tags,
    mediaItems: [mediaItem],
    platforms: [
      {
        platform: "youtube",
        accountId: config.zernioYouTubeAccountId,
        platformSpecificData: {
          title: job.title,
          description: job.description,
          tags: job.tags,
          firstComment: job.firstComment,
          visibility: "public",
          categoryId: "27",
          madeForKids: false,
        },
      },
    ],
    publishNow: true,
    isDraft: false,
  };

  try {
    const res = await fetch("https://zernio.com/api/v1/posts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${zernioApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });

    const rawText = await res.text();
    let data: any = null;
    try {
      data = JSON.parse(rawText);
    } catch {}

    const postId = data?.post?._id || data?._id || data?.id;
    if (!res.ok || !postId) {
      return {
        ok: false,
        error: data?.message || data?.error || `Zernio HTTP ${res.status}: ${rawText.slice(0, 200)}`,
      };
    }

    const ytPlatform = Array.isArray(data?.post?.platforms)
      ? data.post.platforms.find((p: any) => p.platform === "youtube")
      : null;
    const ytId = ytPlatform?.platformPostId || ytPlatform?.externalPostId || undefined;
    const ytUrl = ytPlatform?.platformPostUrl || (ytId ? `https://www.youtube.com/watch?v=${ytId}` : undefined);

    return { ok: true, postId: String(postId), youtubeVideoId: ytId, youtubeUrl: ytUrl };
  } catch (err: any) {
    return { ok: false, error: `Zernio request failed: ${err?.message || String(err)}` };
  }
}

export async function publishDraftJobNow(
  db: admin.firestore.Firestore,
  jobId: string
): Promise<{ ok: true; postId: string; youtubeUrl?: string } | { ok: false; error: string }> {
  const docRef = db.collection(JOBS_COLLECTION).doc(jobId);
  const snap = await docRef.get();
  if (!snap.exists) return { ok: false, error: "المهمة غير موجودة" };
  const job = { ...(snap.data() as AutoPublishJob), id: snap.id };
  if (!job.videoUrl) return { ok: false, error: "الفيديو لم يكتمل رندرته بعد" };

  const config = await getAutoPublishConfig(db);
  await docRef.update({
    status: "publishing",
    renderPhase: "جاري النشر على يوتيوب عبر Zernio...",
    updatedAt: new Date().toISOString(),
  });

  const pubRes = await publishJobToZernio(job, job.videoUrl, config, job.thumbnailUrl || null);
  const cairo = getCairoNow();
  if (pubRes.ok) {
    const nowIso = new Date().toISOString();
    await docRef.update({
      status: "published",
      publishToYouTube: true,
      renderPhase: "تم النشر بنجاح على يوتيوب",
      zernioPostId: pubRes.postId,
      youtubeVideoId: pubRes.youtubeVideoId || null,
      youtubeUrl: pubRes.youtubeUrl || null,
      actualPublishHourCairo: cairo.hour,
      publishedAt: nowIso,
      updatedAt: nowIso,
      error: null,
    });
    if (job.experimentId && typeof job.experimentSlotHour === "number") {
      await recordExperimentTrial(db, job.experimentId, job.experimentSlotHour, docRef.id);
    }
    return { ok: true, postId: pubRes.postId, youtubeUrl: pubRes.youtubeUrl };
  }

  await docRef.update({
    status: "failed",
    error: pubRes.error,
    updatedAt: new Date().toISOString(),
  });
  return { ok: false, error: pubRes.error };
}

export async function pollAndPublishRenderingJobs(
  db: admin.firestore.Firestore,
  config: AutoPublishConfig
): Promise<{ checked: number; published: number; failed: number }> {
  const snap = await db
    .collection(JOBS_COLLECTION)
    .where("status", "==", "rendering")
    .limit(10)
    .get();

  let checked = 0;
  let published = 0;
  let failed = 0;

  const headers: Record<string, string> = {};
  const renderApiKey = process.env.RENDER_API_KEY?.trim();
  if (renderApiKey) headers["x-api-key"] = renderApiKey;

  for (const docSnap of snap.docs) {
    checked++;
    const job = docSnap.data() as AutoPublishJob;
    const ageMs = Date.now() - new Date(job.createdAt).getTime();

    if (!job.renderJobId) {
      await docSnap.ref.update({
        status: "failed",
        error: "Missing renderJobId",
        updatedAt: new Date().toISOString(),
      });
      failed++;
      continue;
    }

    if (ageMs > 45 * 60 * 1000) {
      await docSnap.ref.update({
        status: "failed",
        error: "انتهت مهلة الرندر (أكثر من 45 دقيقة بدون اكتمال)",
        updatedAt: new Date().toISOString(),
      });
      failed++;
      continue;
    }

    try {
      const statusRes = await fetch(
        `${config.renderServerUrl}/status/${encodeURIComponent(job.renderJobId)}`,
        { headers, signal: AbortSignal.timeout(12000) }
      );

      if (statusRes.status === 404) {
        if (ageMs > 5 * 60 * 1000) {
          await docSnap.ref.update({
            status: "failed",
            error: "سيرفر الرندر أعيد تشغيله وفُقدت المهمة (404)",
            updatedAt: new Date().toISOString(),
          });
          failed++;
        }
        continue;
      }

      if (!statusRes.ok) continue;
      const statusData = await statusRes.json();

      if (statusData.status === "failed") {
        await docSnap.ref.update({
          status: "failed",
          error: statusData.error || "فشل الرندر في السيرفر",
          updatedAt: new Date().toISOString(),
        });
        failed++;
        continue;
      }

      if (statusData.status === "completed" && (statusData.url || statusData.telegramUrl)) {
        const rawUrl = String(statusData.url || statusData.telegramUrl);
        const finalVideoUrl = rawUrl.startsWith("http")
          ? rawUrl
          : `${config.renderServerUrl}${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`;
        const rawThumbUrl = statusData.thumbnailUrl ? String(statusData.thumbnailUrl) : "";
        const finalThumbnailUrl = rawThumbUrl
          ? (rawThumbUrl.startsWith("http")
            ? rawThumbUrl
            : `${config.renderServerUrl}${rawThumbUrl.startsWith("/") ? "" : "/"}${rawThumbUrl}`)
          : null;

        // If admin requested Preview/Draft mode (publishToYouTube === false), save ready video without publishing yet
        if (job.publishToYouTube === false) {
          await docSnap.ref.update({
            status: "draft_ready",
            renderProgress: 100,
            renderPhase: "جاهز للمعاينة — اضغط نشر لاعتماده على يوتيوب",
            videoUrl: finalVideoUrl,
            ...(finalThumbnailUrl ? { thumbnailUrl: finalThumbnailUrl } : {}),
            updatedAt: new Date().toISOString(),
            error: null,
          });
          continue;
        }

        await docSnap.ref.update({
          status: "publishing",
          renderProgress: 100,
          renderPhase: "جاري النشر على يوتيوب عبر Zernio...",
          videoUrl: finalVideoUrl,
          ...(finalThumbnailUrl ? { thumbnailUrl: finalThumbnailUrl } : {}),
          updatedAt: new Date().toISOString(),
        });

        const pubRes = await publishJobToZernio(job, finalVideoUrl, config, finalThumbnailUrl);
        const cairo = getCairoNow();

        if (pubRes.ok) {
          const nowIso = new Date().toISOString();
          await docSnap.ref.update({
            status: "published",
            renderProgress: 100,
            renderPhase: "تم النشر بنجاح على يوتيوب",
            videoUrl: finalVideoUrl,
            ...(finalThumbnailUrl ? { thumbnailUrl: finalThumbnailUrl } : {}),
            zernioPostId: pubRes.postId,
            youtubeVideoId: pubRes.youtubeVideoId || null,
            youtubeUrl: pubRes.youtubeUrl || null,
            actualPublishHourCairo: cairo.hour,
            publishedAt: nowIso,
            updatedAt: nowIso,
            error: null,
          });
          published++;

          // Record trial on experiment if applicable
          if (job.experimentId && typeof job.experimentSlotHour === "number") {
            await recordExperimentTrial(db, job.experimentId, job.experimentSlotHour, docSnap.id);
          }
        } else {
          await docSnap.ref.update({
            status: "failed",
            videoUrl: finalVideoUrl,
            error: pubRes.error,
            updatedAt: new Date().toISOString(),
          });
          failed++;
        }
      } else {
        await docSnap.ref.update({
          renderProgress: Number(statusData.progress || job.renderProgress || 10),
          renderPhase: statusData.phaseAr || statusData.phase || "جاري المعالجة...",
          updatedAt: new Date().toISOString(),
        });
      }
    } catch {
      // Transient poll error; next cron tick will retry
    }
  }

  return { checked, published, failed };
}

async function recordExperimentTrial(
  db: admin.firestore.Firestore,
  experimentId: string,
  slotHour: number,
  jobId: string
): Promise<void> {
  const ref = db.collection(EXPERIMENTS_COLLECTION).doc(experimentId);
  const snap = await ref.get();
  if (!snap.exists) return;
  const exp = snap.data() as TimeSlotExperiment;
  const key = String(slotHour);
  const existing: ExperimentSlotStats = exp.slotStats?.[key] || {
    hour: slotHour,
    trials: 0,
    publishedJobIds: [],
    totalViews: 0,
    avgViews: 0,
    totalLikes: 0,
    totalComments: 0,
    avgEngagement: 0,
    score: 0,
  };

  if (!existing.publishedJobIds.includes(jobId)) {
    existing.publishedJobIds.push(jobId);
    existing.trials = existing.publishedJobIds.length;
  }

  const nextCursor = (Number(exp.nextHourCursor || 0) + 1) % Math.max(1, exp.candidateHours.length);
  await ref.update({
    [`slotStats.${key}`]: existing,
    nextHourCursor: nextCursor,
    updatedAt: new Date().toISOString(),
  });
}

function extractPostMetrics(raw: any): Partial<VideoMetrics> {
  const a = raw?.analytics || raw?.metrics || raw?.stats || raw || {};
  const views = Number(a.views ?? a.videoViews ?? a.plays ?? 0) || 0;
  const likes = Number(a.likes ?? a.likeCount ?? 0) || 0;
  const comments = Number(a.comments ?? a.commentCount ?? 0) || 0;
  const shares = Number(a.shares ?? a.shareCount ?? 0) || 0;
  const impressions = Number(a.impressions ?? 0) || 0;
  const reach = Number(a.reach ?? 0) || 0;
  const engagementRate =
    typeof a.engagementRate === "number"
      ? Number(a.engagementRate.toFixed(2))
      : views > 0
      ? Number((((likes + comments + shares) / views) * 100).toFixed(2))
      : 0;
  return {
    views,
    likes,
    comments,
    shares,
    impressions,
    reach,
    engagementRate,
    score: computePerformanceScore({ views, likes, comments, shares, engagementRate }),
    lastSyncedAt: new Date().toISOString(),
  };
}

export async function syncZernioAnalyticsAndBestTimes(
  db: admin.firestore.Firestore,
  config: AutoPublishConfig
): Promise<{
  syncedPosts: number;
  bestTimeSlots: number;
  experimentsUpdated: number;
  warning?: string;
}> {
  const zernioApiKey = process.env.ZERNIO_API_KEY?.trim();
  if (!zernioApiKey) {
    return {
      syncedPosts: 0,
      bestTimeSlots: 0,
      experimentsUpdated: 0,
      warning: "ZERNIO_API_KEY غير مضبوط في متغيرات البيئة — تم تخطي المزامنة السحابية",
    };
  }

  const headers = { Authorization: `Bearer ${zernioApiKey}` };
  const analyticsByPostId = new Map<string, any>();

  // 1. Fetch paginated post analytics from Zernio GET /v1/analytics
  try {
    const url = new URL("https://zernio.com/api/v1/analytics");
    url.searchParams.set("platform", "youtube");
    if (config.zernioYouTubeAccountId) {
      url.searchParams.set("accountId", config.zernioYouTubeAccountId);
    }
    url.searchParams.set("limit", "100");
    const res = await fetch(url.toString(), {
      headers,
      signal: AbortSignal.timeout(20000),
    });
    if (res.ok) {
      const data = await res.json();
      const posts = Array.isArray(data?.posts)
        ? data.posts
        : Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data?.items)
        ? data.items
        : [];
      for (const p of posts) {
        const platformIds = Array.isArray(p.platforms)
          ? p.platforms.flatMap((pl: any) => [pl?.platformPostId, pl?.externalPostId]).filter(Boolean)
          : [];
        const ids = [
          p._id,
          p.id,
          p.latePostId,
          p.postId,
          p.externalPostId,
          p.platformPostId,
          ...platformIds,
        ].filter(Boolean);
        for (const id of ids) analyticsByPostId.set(String(id), p);
      }
    }
  } catch (err) {
    console.warn("[AutoPublish] Zernio analytics list failed:", err);
  }

  // 2. Fetch Zernio Best-Time Recommendations GET /v1/analytics/best-time
  const zernioSlots: ZernioBestTimeSlot[] = [];
  try {
    const btUrl = new URL("https://zernio.com/api/v1/analytics/best-time");
    btUrl.searchParams.set("platform", "youtube");
    if (config.zernioYouTubeAccountId) {
      btUrl.searchParams.set("accountId", config.zernioYouTubeAccountId);
    }
    const btRes = await fetch(btUrl.toString(), {
      headers,
      signal: AbortSignal.timeout(15000),
    });
    if (btRes.ok) {
      const btData = await btRes.json();
      const rawSlots = Array.isArray(btData?.bestTimes)
        ? btData.bestTimes
        : Array.isArray(btData?.bestSlots)
        ? btData.bestSlots
        : Array.isArray(btData?.slots)
        ? btData.slots
        : Array.isArray(btData?.data)
        ? btData.data
        : [];
      for (const s of rawSlots) {
        const hUtc = Number(s.hour ?? s.hourUtc ?? s.hour_utc ?? 0);
        if (Number.isFinite(hUtc) && hUtc >= 0 && hUtc <= 23) {
          // Convert UTC hour -> Cairo (UTC+2 base)
          const hCairo = (hUtc + 2) % 24;
          zernioSlots.push({
            dayOfWeek: s.dayOfWeek ?? s.day_of_week ?? s.day ?? null,
            hourUtc: hUtc,
            hourCairo: hCairo,
            score:
              Number(
                s.score ?? s.avg_engagement ?? s.avgEngagement ?? s.engagement ?? 1
              ) || 1,
          });
        }
      }
    }
  } catch (err) {
    console.warn("[AutoPublish] Zernio best-time fetch failed:", err);
  }

  // 3. Match & update published autopublish_jobs (single-field orderBy avoids composite index requirement)
  const jobsSnap = await db
    .collection(JOBS_COLLECTION)
    .orderBy("createdAt", "desc")
    .limit(150)
    .get();

  let syncedPosts = 0;
  const updatedJobsById = new Map<string, AutoPublishJob>();

  for (const docSnap of jobsSnap.docs) {
    const job = docSnap.data() as AutoPublishJob;
    if (job.status !== "published") continue;
    let raw =
      (job.zernioPostId && analyticsByPostId.get(job.zernioPostId)) ||
      (job.youtubeVideoId && analyticsByPostId.get(job.youtubeVideoId)) ||
      null;

    // Fallback: single-post lookup for recent 10 posts not yet in list
    if (!raw && job.zernioPostId && syncedPosts < 10) {
      try {
        const singleRes = await fetch(
          `https://zernio.com/api/v1/analytics?postId=${encodeURIComponent(job.zernioPostId)}`,
          { headers, signal: AbortSignal.timeout(8000) }
        );
        if (singleRes.ok) {
          raw = await singleRes.json();
        }
      } catch {}
    }

    if (raw) {
      const ytPlat = Array.isArray(raw?.platforms)
        ? raw.platforms.find((pl: any) => pl?.platform === "youtube")
        : null;
      const metricsPatch = extractPostMetrics(
        raw?.analytics ? raw : ytPlat?.analytics ? ytPlat : raw
      );
      const ytUrl = raw?.platformPostUrl || ytPlat?.platformPostUrl || raw?.url || job.youtubeUrl;
      const ytId =
        raw?.platformPostId ||
        ytPlat?.platformPostId ||
        raw?.externalPostId ||
        job.youtubeVideoId;
      const mergedMetrics: VideoMetrics = {
        ...job.metrics,
        ...metricsPatch,
      };
      await docSnap.ref.update({
        metrics: mergedMetrics,
        ...(ytUrl ? { youtubeUrl: ytUrl } : {}),
        ...(ytId ? { youtubeVideoId: ytId } : {}),
        updatedAt: new Date().toISOString(),
      });
      updatedJobsById.set(docSnap.id, { ...job, metrics: mergedMetrics });
      syncedPosts++;
    } else {
      updatedJobsById.set(docSnap.id, job);
    }
  }

  // 4. Recalculate active & completed Time-Slot Experiments
  const expSnap = await db.collection(EXPERIMENTS_COLLECTION).limit(30).get();
  let experimentsUpdated = 0;

  for (const expDoc of expSnap.docs) {
    const exp = expDoc.data() as TimeSlotExperiment;
    const slotStats: Record<string, ExperimentSlotStats> = {};

    for (const h of exp.candidateHours) {
      const key = String(h);
      const prevIds = exp.slotStats?.[key]?.publishedJobIds || [];
      const matchingJobs = Array.from(updatedJobsById.values()).filter(
        (j) =>
          (j.experimentId === expDoc.id && j.experimentSlotHour === h) ||
          prevIds.includes(j.id)
      );

      const totalViews = matchingJobs.reduce((s, j) => s + (j.metrics?.views || 0), 0);
      const totalLikes = matchingJobs.reduce((s, j) => s + (j.metrics?.likes || 0), 0);
      const totalComments = matchingJobs.reduce((s, j) => s + (j.metrics?.comments || 0), 0);
      const avgViews = matchingJobs.length > 0 ? Math.round(totalViews / matchingJobs.length) : 0;
      const avgEngagement =
        matchingJobs.length > 0
          ? Number(
              (
                matchingJobs.reduce((s, j) => s + (j.metrics?.engagementRate || 0), 0) /
                matchingJobs.length
              ).toFixed(2)
            )
          : 0;
      const avgScore =
        matchingJobs.length > 0
          ? Math.round(
              matchingJobs.reduce((s, j) => s + (j.metrics?.score || 0), 0) / matchingJobs.length
            )
          : 0;

      slotStats[key] = {
        hour: h,
        trials: matchingJobs.length,
        publishedJobIds: matchingJobs.map((j) => j.id),
        totalViews,
        avgViews,
        totalLikes,
        totalComments,
        avgEngagement,
        score: avgScore,
      };
    }

    const statsList = Object.values(slotStats).sort((a, b) => b.score - a.score);
    const allReached =
      exp.candidateHours.length > 0 &&
      statsList.every((s) => s.trials >= exp.trialsPerHour);

    let winnerHour: number | null = null;
    let winnerConfidence = 0;
    if (statsList.length >= 2 && statsList[0].trials > 0) {
      winnerHour = statsList[0].hour;
      const top = statsList[0].score;
      const second = statsList[1].score;
      const sampleFactor = Math.min(1, statsList[0].trials / Math.max(1, exp.trialsPerHour));
      const marginFactor = top > 0 ? Math.min(1, (top - second) / Math.max(1, top)) : 0;
      winnerConfidence = Math.round(
        Math.min(98, 40 * sampleFactor + 58 * marginFactor * sampleFactor)
      );
    }

    const nextStatus = exp.status === "active" && allReached ? "completed" : exp.status;
    await expDoc.ref.update({
      slotStats,
      winnerHour,
      winnerConfidence,
      status: nextStatus,
      ...(nextStatus === "completed" && !exp.completedAt
        ? { completedAt: new Date().toISOString() }
        : {}),
      updatedAt: new Date().toISOString(),
    });
    experimentsUpdated++;
  }

  // 5. Save sync timestamp + Zernio best-time cache
  await updateAutoPublishConfig(db, {
    lastAnalyticsSyncAt: new Date().toISOString(),
    ...(zernioSlots.length > 0
      ? {
          zernioBestTimeCache: {
            fetchedAt: new Date().toISOString(),
            slots: zernioSlots,
          },
        }
      : {}),
  });

  return {
    syncedPosts,
    bestTimeSlots: zernioSlots.length,
    experimentsUpdated,
  };
}

export function computeBestTimeReport(
  jobs: AutoPublishJob[],
  zernioBestTimeCache: AutoPublishConfig["zernioBestTimeCache"]
): BestTimeReport {
  const zernioByHour = new Map<number, number>();
  if (zernioBestTimeCache?.slots) {
    for (const s of zernioBestTimeCache.slots) {
      const prev = zernioByHour.get(s.hourCairo) || 0;
      zernioByHour.set(s.hourCairo, prev + (Number(s.score) || 0));
    }
  }
  const maxZernio = Math.max(1, ...Array.from(zernioByHour.values()));

  const hourly: HourlyPerformanceBucket[] = Array.from({ length: 24 }, (_, h) => {
    const hJobs = jobs.filter(
      (j) =>
        j.status === "published" &&
        (j.actualPublishHourCairo ?? j.scheduledHourCairo) === h
    );
    const pJobs = hJobs.filter((j) => j.format === "portrait");
    const lJobs = hJobs.filter((j) => j.format === "landscape");

    const totalViews = hJobs.reduce((s, j) => s + (j.metrics?.views || 0), 0);
    const pViews = pJobs.reduce((s, j) => s + (j.metrics?.views || 0), 0);
    const lViews = lJobs.reduce((s, j) => s + (j.metrics?.views || 0), 0);
    const totalLikes = hJobs.reduce((s, j) => s + (j.metrics?.likes || 0), 0);
    const totalComments = hJobs.reduce((s, j) => s + (j.metrics?.comments || 0), 0);
    const avgViews = hJobs.length > 0 ? Math.round(totalViews / hJobs.length) : 0;
    const avgPortraitViews = pJobs.length > 0 ? Math.round(pViews / pJobs.length) : 0;
    const avgLandscapeViews = lJobs.length > 0 ? Math.round(lViews / lJobs.length) : 0;
    const avgEngagementRate =
      hJobs.length > 0
        ? Number(
            (
              hJobs.reduce((s, j) => s + (j.metrics?.engagementRate || 0), 0) / hJobs.length
            ).toFixed(2)
          )
        : 0;
    const zernioSignalScore = Math.round(((zernioByHour.get(h) || 0) / maxZernio) * 100);
    const ownScore =
      hJobs.length > 0
        ? Math.round(
            hJobs.reduce((s, j) => s + (j.metrics?.score || 0), 0) / hJobs.length
          )
        : 0;
    const combinedScore = Math.round(ownScore + zernioSignalScore * 2.5);

    const h12 = h === 0 ? "12 ص" : h < 12 ? `${h} ص` : h === 12 ? "12 م" : `${h - 12} م`;

    return {
      hourCairo: h,
      label: h12,
      videoCount: hJobs.length,
      portraitCount: pJobs.length,
      landscapeCount: lJobs.length,
      totalViews,
      avgViews,
      avgPortraitViews,
      avgLandscapeViews,
      totalLikes,
      totalComments,
      avgEngagementRate,
      zernioSignalScore,
      combinedScore,
    };
  });

  // Recommend best portrait hour (default 12 if no data yet)
  const portraitRanked = [...hourly].sort(
    (a, b) =>
      b.avgPortraitViews * 1.2 + b.combinedScore - (a.avgPortraitViews * 1.2 + a.combinedScore)
  );
  const recommendedPortraitHour =
    portraitRanked[0] && portraitRanked[0].combinedScore > 0 ? portraitRanked[0].hourCairo : 12;

  // Recommend best landscape hour with at least 4h separation from portrait hour
  const landscapeRanked = [...hourly]
    .filter((b) => {
      const diff = Math.abs(b.hourCairo - recommendedPortraitHour);
      const circularDiff = Math.min(diff, 24 - diff);
      return circularDiff >= 4;
    })
    .sort(
      (a, b) =>
        b.avgLandscapeViews * 1.2 +
        b.combinedScore -
        (a.avgLandscapeViews * 1.2 + a.combinedScore)
    );
  const recommendedLandscapeHour =
    landscapeRanked[0] && landscapeRanked[0].combinedScore > 0
      ? landscapeRanked[0].hourCairo
      : (recommendedPortraitHour + 8) % 24;

  // Per-reciter stats
  const reciterMap = new Map<string, ReciterPerformanceStat>();
  for (const j of jobs) {
    if (j.status !== "published") continue;
    const existing = reciterMap.get(j.reciterId) || {
      reciterId: j.reciterId,
      reciterName: j.reciterName,
      videoCount: 0,
      portraitCount: 0,
      landscapeCount: 0,
      totalViews: 0,
      avgViews: 0,
      totalLikes: 0,
    };
    existing.videoCount++;
    if (j.format === "portrait") existing.portraitCount++;
    else existing.landscapeCount++;
    existing.totalViews += j.metrics?.views || 0;
    existing.totalLikes += j.metrics?.likes || 0;
    existing.avgViews = Math.round(existing.totalViews / existing.videoCount);
    reciterMap.set(j.reciterId, existing);
  }

  const published = jobs.filter((j) => j.status === "published");
  const rendering = jobs.filter((j) => j.status === "rendering" || j.status === "publishing");
  const failed = jobs.filter((j) => j.status === "failed");
  const totalViews = published.reduce((s, j) => s + (j.metrics?.views || 0), 0);
  const totalLikes = published.reduce((s, j) => s + (j.metrics?.likes || 0), 0);
  const totalComments = published.reduce((s, j) => s + (j.metrics?.comments || 0), 0);
  const totalShares = published.reduce((s, j) => s + (j.metrics?.shares || 0), 0);
  const totalImpressions = published.reduce((s, j) => s + (j.metrics?.impressions || 0), 0);
  const avgEngagementRate =
    published.length > 0
      ? Number(
          (
            published.reduce((s, j) => s + (j.metrics?.engagementRate || 0), 0) /
            published.length
          ).toFixed(2)
        )
      : 0;
  const terminalCount = published.length + failed.length;

  return {
    hourly,
    recommendedPortraitHour,
    recommendedLandscapeHour,
    topHoursOverall: [...hourly]
      .filter((h) => h.combinedScore > 0)
      .sort((a, b) => b.combinedScore - a.combinedScore)
      .slice(0, 5),
    reciterStats: Array.from(reciterMap.values()).sort((a, b) => b.totalViews - a.totalViews),
    totals: {
      totalVideos: jobs.length,
      publishedVideos: published.length,
      renderingVideos: rendering.length,
      failedVideos: failed.length,
      portraitVideos: jobs.filter((j) => j.format === "portrait").length,
      landscapeVideos: jobs.filter((j) => j.format === "landscape").length,
      totalViews,
      totalLikes,
      totalComments,
      totalShares,
      totalImpressions,
      avgViewsPerVideo: published.length > 0 ? Math.round(totalViews / published.length) : 0,
      avgEngagementRate,
      successRate: terminalCount > 0 ? Math.round((published.length / terminalCount) * 100) : 100,
    },
  };
}

async function getActiveExperimentForFormat(
  db: admin.firestore.Firestore,
  format: VideoFormat
): Promise<TimeSlotExperiment | null> {
  // Single-field where avoids requiring a Firestore composite index
  const snap = await db
    .collection(EXPERIMENTS_COLLECTION)
    .where("status", "==", "active")
    .limit(20)
    .get();
  for (const d of snap.docs) {
    const exp = d.data() as TimeSlotExperiment;
    if (exp.format === format) {
      return { ...exp, id: d.id };
    }
  }
  return null;
}

function getNextUntestedHourForExperiment(exp: TimeSlotExperiment): number | null {
  if (!Array.isArray(exp.candidateHours) || exp.candidateHours.length === 0) return null;
  const len = exp.candidateHours.length;
  for (let offset = 0; offset < len; offset++) {
    const idx = (Number(exp.nextHourCursor || 0) + offset) % len;
    const h = exp.candidateHours[idx];
    const trials = exp.slotStats?.[String(h)]?.trials || 0;
    if (trials < exp.trialsPerHour) return h;
  }
  return null;
}

export async function runAutoPublishTick(
  db: admin.firestore.Firestore,
  source: "cloudflare_cron" | "manual_admin"
): Promise<{
  cairo: ReturnType<typeof getCairoNow>;
  enabled: boolean;
  polled: { checked: number; published: number; failed: number };
  triggered: Array<{ format: VideoFormat; jobId: string; hourCairo: number; experimentId: string | null }>;
  analyticsSync: { ran: boolean; syncedPosts?: number; bestTimeSlots?: number };
}> {
  const cairo = getCairoNow();
  const config = await getAutoPublishConfig(db);

  // Record Worker heartbeat immediately
  await db.doc(CONFIG_DOC_PATH).set(
    {
      lastWorkerTickAt: cairo.iso,
      lastWorkerSource: source,
    },
    { merge: true }
  );

  // Phase 1: Poll any rendering jobs and publish completed ones to Zernio
  const polled = await pollAndPublishRenderingJobs(db, config);

  const triggered: Array<{
    format: VideoFormat;
    jobId: string;
    hourCairo: number;
    experimentId: string | null;
  }> = [];

  // Phase 2: Check daily schedule (Portrait 9:16 + Landscape 16:9 at distinct Cairo hours!)
  if (config.enabled) {
    // 2A. Portrait 9:16 Shorts slot
    const activePortraitExp = await getActiveExperimentForFormat(db, "portrait");
    const portraitTargetHour =
      (activePortraitExp && getNextUntestedHourForExperiment(activePortraitExp)) ??
      config.portraitHourCairo;

    if (
      config.lastPortraitDate !== cairo.dateStr &&
      cairo.hour === portraitTargetHour
    ) {
      const job = await triggerAutoPublishJob(db, "portrait", {
        source: activePortraitExp ? "experiment" : source,
        scheduledHourCairo: portraitTargetHour,
        experimentId: activePortraitExp?.id || null,
        experimentSlotHour: activePortraitExp ? portraitTargetHour : null,
      });
      triggered.push({
        format: "portrait",
        jobId: job.id,
        hourCairo: portraitTargetHour,
        experimentId: activePortraitExp?.id || null,
      });
    }

    // 2B. Landscape 16:9 Long slot (NEVER same hour as Portrait!)
    const activeLandscapeExp = await getActiveExperimentForFormat(db, "landscape");
    let landscapeTargetHour =
      (activeLandscapeExp && getNextUntestedHourForExperiment(activeLandscapeExp)) ??
      config.landscapeHourCairo;

    if (landscapeTargetHour === portraitTargetHour) {
      landscapeTargetHour = (portraitTargetHour + Math.max(2, config.minGapHours || 4)) % 24;
    }

    if (
      config.lastLandscapeDate !== cairo.dateStr &&
      cairo.hour === landscapeTargetHour
    ) {
      const job = await triggerAutoPublishJob(db, "landscape", {
        source: activeLandscapeExp ? "experiment" : source,
        scheduledHourCairo: landscapeTargetHour,
        experimentId: activeLandscapeExp?.id || null,
        experimentSlotHour: activeLandscapeExp ? landscapeTargetHour : null,
      });
      triggered.push({
        format: "landscape",
        jobId: job.id,
        hourCairo: landscapeTargetHour,
        experimentId: activeLandscapeExp?.id || null,
      });
    }
  }

  // Phase 3: Periodic Zernio Analytics + Best-Time Sync (every ~2 hours)
  let analyticsSync: { ran: boolean; syncedPosts?: number; bestTimeSlots?: number } = {
    ran: false,
  };
  const lastSyncMs = config.lastAnalyticsSyncAt
    ? new Date(config.lastAnalyticsSyncAt).getTime()
    : 0;
  if (Date.now() - lastSyncMs > 110 * 60 * 1000) {
    const res = await syncZernioAnalyticsAndBestTimes(db, config);
    analyticsSync = {
      ran: true,
      syncedPosts: res.syncedPosts,
      bestTimeSlots: res.bestTimeSlots,
    };
  }

  // Log heartbeat summary
  await db.collection(WORKER_LOGS_COLLECTION).add({
    source,
    cairoDisplay: cairo.displayCairo,
    cairoHour: cairo.hour,
    enabled: config.enabled,
    polled,
    triggeredCount: triggered.length,
    triggered,
    analyticsRan: analyticsSync.ran,
    createdAt: cairo.iso,
  });

  return {
    cairo,
    enabled: config.enabled,
    polled,
    triggered,
    analyticsSync,
  };
}
