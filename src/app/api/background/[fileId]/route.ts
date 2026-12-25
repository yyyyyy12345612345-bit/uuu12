import { NextResponse } from "next/server";

export const runtime = "edge";

interface CacheEntry {
  url: string;
  fileSize: number;
  expiresAt: number;
}

const urlCache = new Map<string, CacheEntry>();
const CACHE_DURATION_MS = 50 * 60 * 1000; // 50 minutes (Telegram links expire in 60 min)
const MAX_CACHE_ENTRIES = 500;

function setCachedUrl(fileId: string, url: string, fileSize: number, now: number) {
  if (urlCache.has(fileId)) {
    urlCache.delete(fileId);
  } else if (urlCache.size >= MAX_CACHE_ENTRIES) {
    for (const [k, v] of urlCache.entries()) {
      if (v.expiresAt <= now) urlCache.delete(k);
      if (urlCache.size < MAX_CACHE_ENTRIES) break;
    }
    if (urlCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = urlCache.keys().next().value;
      if (oldestKey !== undefined) urlCache.delete(oldestKey);
    }
  }
  urlCache.set(fileId, { url, fileSize, expiresAt: now + CACHE_DURATION_MS });
}

async function resolveTelegramDownloadUrl(
  cleanFileId: string,
  token: string,
  forceRefresh = false
): Promise<{ ok: true; url: string; fileSize: number } | { ok: false; status: number; error: string }> {
  const now = Date.now();
  const cached = !forceRefresh ? urlCache.get(cleanFileId) : undefined;
  if (cached && cached.expiresAt > now) {
    return { ok: true, url: cached.url, fileSize: cached.fileSize };
  }

  const getFileUrl = `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(cleanFileId)}`;
  const fileRes = await fetch(getFileUrl, { cache: "no-store" });
  if (!fileRes.ok) {
    console.error(`[Telegram API] getFile failed: status ${fileRes.status}`);
    return { ok: false, status: fileRes.status, error: "Failed to get file from Telegram" };
  }

  const fileData = await fileRes.json();
  if (!fileData?.ok || !fileData?.result?.file_path) {
    console.error("[Telegram API] Telegram returned error or missing path");
    return { ok: false, status: 400, error: "Invalid file data from Telegram" };
  }

  const filePath = String(fileData.result.file_path);
  const fileSize = Number(fileData.result.file_size || 0);
  const directDownloadUrl = `https://api.telegram.org/file/bot${token}/${filePath}`;
  setCachedUrl(cleanFileId, directDownloadUrl, fileSize, now);

  return { ok: true, url: directDownloadUrl, fileSize };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ fileId: string }> }
) {
  try {
    const { fileId } = await params;
    if (!fileId) {
      return NextResponse.json({ error: "Missing fileId" }, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const returnJson = searchParams.get("json") === "true";
    const cleanFileId = fileId.replace(/\.mp4$/i, "");

    // Validate Telegram fileId strictly before hitting Telegram API
    if (!/^[A-Za-z0-9_-]{10,250}$/.test(cleanFileId)) {
      return NextResponse.json({ error: "Invalid fileId format" }, { status: 400 });
    }

    // NEVER return or redirect to raw api.telegram.org/file/bot<TOKEN>/... URL!
    if (returnJson) {
      return NextResponse.json(
        { url: `/api/background/${cleanFileId}.mp4` },
        { headers: { "Cache-Control": "public, max-age=3600" } }
      );
    }

    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) {
      console.error("[Telegram API] TELEGRAM_BOT_TOKEN is not defined in env variables.");
      return NextResponse.json({ error: "Server configuration error" }, { status: 500 });
    }

    let resolved = await resolveTelegramDownloadUrl(cleanFileId, token, false);
    if (!resolved.ok) {
      return NextResponse.json({ error: resolved.error }, { status: resolved.status });
    }
    let resolvedFileSize = resolved.fileSize;

    const upstreamHeaders: Record<string, string> = {};
    const rangeHeader = request.headers.get("range");
    if (rangeHeader) {
      upstreamHeaders["Range"] = rangeHeader;
    }

    let videoRes = await fetch(resolved.url, { headers: upstreamHeaders });

    // If a cached Telegram path expired early, refresh once and retry
    if ((videoRes.status === 404 || videoRes.status === 410) && urlCache.has(cleanFileId)) {
      urlCache.delete(cleanFileId);
      const refreshed = await resolveTelegramDownloadUrl(cleanFileId, token, true);
      if (refreshed.ok) {
        resolved = refreshed;
        resolvedFileSize = refreshed.fileSize;
        videoRes = await fetch(refreshed.url, { headers: upstreamHeaders });
      }
    }

    if (!videoRes.ok && videoRes.status !== 206) {
      return NextResponse.json(
        { error: "Failed to fetch video stream from Telegram" },
        { status: videoRes.status }
      );
    }

    const responseHeaders = new Headers();
    responseHeaders.set("Content-Type", "video/mp4");
    responseHeaders.set("Accept-Ranges", "bytes");
    // CRITICAL: Never allow Vercel Edge CDN to cache 206 Partial Content or Range probes (e.g. bytes=0-1)
    // under the full-file URL, which previously poisoned full MP4 downloads and caused "moov atom not found"!
    responseHeaders.set("Cache-Control", "private, no-store, no-transform");
    responseHeaders.set("CDN-Cache-Control", "no-store");
    responseHeaders.set("Vercel-CDN-Cache-Control", "no-store");
    responseHeaders.set("Vary", "Range");
    responseHeaders.set("Access-Control-Allow-Origin", "*");
    if (resolvedFileSize > 0) {
      responseHeaders.set("X-File-Size", String(resolvedFileSize));
    }

    const contentLength = videoRes.headers.get("content-length");
    if (contentLength && contentLength.trim() !== "") {
      responseHeaders.set("Content-Length", contentLength);
    } else if (!rangeHeader && resolvedFileSize > 0) {
      responseHeaders.set("Content-Length", String(resolvedFileSize));
    }

    const contentRange = videoRes.headers.get("content-range");
    if (contentRange && contentRange.trim() !== "") {
      responseHeaders.set("Content-Range", contentRange);
    }

    const status = videoRes.status === 206 ? 206 : 200;
    return new Response(videoRes.body, { status, headers: responseHeaders });
  } catch (error: any) {
    console.error("[Telegram API] Error resolving background video:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
