import fs from "fs";
import path from "path";
import crypto from "crypto";
import dns from "dns/promises";
import net from "net";
import { Readable } from "stream";
import { finished } from "stream/promises";
import { URL } from "url";
import { isDomainAllowed, EXTRA_ALLOWED_DOMAINS, MAX_DOWNLOAD_MB } from "../config.js";
import { logger } from "./logger.js";

export function validateUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (!["http:", "https:"].includes(u.protocol)) return false;
    const hostname = u.hostname.toLowerCase();
    return isDomainAllowed(hostname);
  } catch {
    return false;
  }
}

export function safePath(base, filename) {
  const resolved = path.resolve(base, filename);
  const baseResolved = path.resolve(base);
  if (resolved !== baseResolved && !resolved.startsWith(baseResolved + path.sep)) {
    throw new Error("Path traversal detected!");
  }
  return resolved;
}

export function hashKey(str) {
  return crypto.createHash("sha256").update(str).digest("hex").slice(0, 24);
}

/**
 * يتحقق هل عنوان IP خاص/داخلي/محجوز (SSRF protection):
 * IPv4: 0.0.0.0/8, 10.0.0.0/8, 100.64.0.0/10, 127.0.0.0/8, 169.254.0.0/16,
 *       172.16.0.0/12, 192.168.0.0/16, 224.0.0.0/4+
 * IPv6: ::, ::1, ::ffff:<private-v4>, fc00::/7, fe80::/10, ff00::/8
 */
export function isPrivateIp(rawIp) {
  if (!rawIp || typeof rawIp !== "string") return true;
  let ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const zoneIdx = ip.indexOf("%");
  if (zoneIdx !== -1) ip = ip.slice(0, zoneIdx);

  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split(".").map(Number);
    if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true; // 127.0.0.0/8
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (family === 6) {
    // IPv4-mapped IPv6: ::ffff:a.b.c.d or ::ffff:xxxx:yyyy
    if (ip.startsWith("::ffff:")) {
      const rest = ip.slice(7);
      if (net.isIP(rest) === 4) return isPrivateIp(rest);
      const hexParts = rest.split(":");
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const v4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
          return isPrivateIp(v4);
        }
      }
      return true;
    }
    if (ip === "::" || ip === "::1" || /^0:0:0:0:0:0:0:[01]$/.test(ip)) return true;
    // fc00::/7 (ULA)
    if (/^f[cd][0-9a-f]{0,2}:/.test(ip)) return true;
    // fe80::/10 (link-local)
    if (/^fe[89ab][0-9a-f]?:/.test(ip)) return true;
    // ff00::/8 (multicast)
    if (/^ff[0-9a-f]{0,2}:/.test(ip)) return true;
    return false;
  }

  return true;
}

async function resolvesOnlyToPublicIps(hostname) {
  const cleanHost = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (net.isIP(cleanHost)) return !isPrivateIp(cleanHost);
  try {
    const records = await dns.lookup(cleanHost, { all: true, verbatim: true });
    if (!Array.isArray(records) || records.length === 0) return false;
    return records.every(r => !isPrivateIp(r.address));
  } catch {
    return false;
  }
}

function normalizeUrl(rawUrl) {
  let clean = String(rawUrl || "").trim();
  // لا نعمل decodeURIComponent عام على الرابط كله لأنه يفسد روابط الـ CDN الموقّعة (query params المشفّرة).
  // نفك التشفير فقط لو الرابط نفسه بالكامل مشفّر (مثلاً https%3A%2F%2F...)
  if (/^https?%3a%2f%2f/i.test(clean)) {
    try {
      clean = decodeURIComponent(clean);
    } catch {
      // نسيبه زي ما هو
    }
  }

  if (clean.startsWith("https://verses.quran.com///")) {
    clean = "https://" + clean.substring("https://verses.quran.com///".length);
  } else if (clean.includes("verses.quran.com//")) {
    clean = clean.replace("verses.quran.com//", "verses.quran.com/");
  }
  return clean;
}

// هدف إعادة توجيه (redirect) آمن: https فقط، مش IP مباشر، مش localhost/شبكة داخلية،
// وبتأكيد DNS lookup إنه مش بيشاور على أي IP داخلي.
export async function isSafeRedirectTarget(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return false;
    if (net.isIP(h) !== 0) return false; // IPv4/IPv6 literal
    return await resolvesOnlyToPublicIps(h);
  } catch {
    return false;
  }
}

function isExplicitExtraDomain(hostname) {
  const h = hostname.toLowerCase();
  return EXTRA_ALLOWED_DOMAINS.some(d => h === d || h.endsWith(`.${d}`));
}

const MAX_BYTES = MAX_DOWNLOAD_MB * 1024 * 1024;

// تحميل ملف مع: تحقق أمني + timeout + إعادة محاولة + تتبّع redirects يدوياً (بحد أقصى 4)
// + تجاوز كيش CDN لروابط /api/background/ والتحقق من اكتمال الحجم (منع بتر الـ moov atom).
export async function downloadFile(url, dest, { timeoutMs = 30000, retries = 2 } = {}) {
  const decodedUrl = normalizeUrl(url);
  if (!validateUrl(decodedUrl)) {
    throw new Error(`URL غير مسموح به أمنياً: ${decodedUrl}`);
  }

  const isBgProxy = /\/api\/background\/[A-Za-z0-9_-]+/i.test(decodedUrl);
  const isMp4Dest = /\.mp4$/i.test(dest);

  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(timeoutMs, isBgProxy ? 120000 : timeoutMs));
    try {
      // Bypass any stale CDN 206 partial-range cache on /api/background/ proxy URLs
      const fetchTarget = isBgProxy
        ? `${decodedUrl}${decodedUrl.includes("?") ? "&" : "?"}_dl=${Date.now()}_${attempt}`
        : decodedUrl;
      let current = new URL(fetchTarget).href;
      let res;
      for (let hop = 0; hop <= 4; hop++) {
        res = await fetch(current, {
          headers: {
            "x-render-server": "true",
            "User-Agent": "HyperRender-Node/v24",
            ...(isBgProxy ? { "Cache-Control": "no-cache" } : {}),
          },
          redirect: "manual",
          signal: controller.signal,
        });
        if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
          const next = new URL(res.headers.get("location"), current).href;
          const nextHost = new URL(next).hostname.toLowerCase();
          const allowedByExtra = isExplicitExtraDomain(nextHost);
          const safeRedirect = await isSafeRedirectTarget(next);
          const allowedPublic = validateUrl(next) && (allowedByExtra || await resolvesOnlyToPublicIps(nextHost));
          if (!safeRedirect && !allowedPublic) {
            throw new Error(`Redirect to disallowed target blocked: ${next}`);
          }
          current = next;
          continue;
        }
        break;
      }
      if (!res.ok) throw new Error(`Download failed (${res.status}): ${current}`);
      if (res.status === 206) {
        throw new Error(`Unexpected 206 Partial Content on full download: ${current}`);
      }

      const declared = parseInt(res.headers.get("content-length") || res.headers.get("x-file-size") || "0", 10);
      if (declared > MAX_BYTES) throw new Error(`File too large (${Math.round(declared / 1048576)}MB > ${MAX_DOWNLOAD_MB}MB)`);

      let received = 0;
      const limiter = new (await import("stream")).Transform({
        transform(chunk, _enc, cb) {
          received += chunk.length;
          if (received > MAX_BYTES) return cb(new Error(`File exceeded ${MAX_DOWNLOAD_MB}MB limit`));
          cb(null, chunk);
        },
      });
      const ws = fs.createWriteStream(dest);
      await finished(Readable.fromWeb(res.body).pipe(limiter).pipe(ws));
      clearTimeout(timer);

      if (declared > 0 && received < declared) {
        throw new Error(`Truncated download (${received}/${declared} bytes)`);
      }
      if (isMp4Dest && received < 8192) {
        throw new Error(`Downloaded MP4 too small (${received} bytes)`);
      }
      return;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      try { fs.rmSync(dest, { force: true }); } catch {}
      logger.warn("download_retry", { url: decodedUrl, attempt, error: e.message });
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}
