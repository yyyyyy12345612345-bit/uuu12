/**
 * 📊 نظام تتبع أخطاء النشر الاحترافي
 * =====================================
 * يسجل كل خطوة في pipeline النشر مع timestamps ومدد التنفيذ
 * ويخزن التفاصيل في Firestore للمراجعة من لوحة التحكم
 */
import admin from "firebase-admin";

export type PublishStep =
  | "auth_check"
  | "metadata_build"
  | "firestore_log_init"
  | "video_url_validate"
  | "zernio_direct_post"
  | "make_webhook_send"
  | "make_webhook_response"
  | "zernio_youtube_post"
  | "zernio_tiktok_post"
  | "firestore_log_finalize"
  | "complete";

export interface StepLog {
  step: PublishStep;
  status: "ok" | "error" | "skip";
  ts: string;
  durationMs?: number;
  detail?: string;
  errorCode?: string | number;
  errorBody?: string;
}

export class PublishLogger {
  private steps: StepLog[] = [];
  private platform: "youtube" | "tiktok" | "both";
  private jobId: string;
  private videoUrl: string;
  private startTime: number;

  constructor(platform: "youtube" | "tiktok" | "both", jobId: string, videoUrl: string) {
    this.platform = platform;
    this.jobId = jobId;
    this.videoUrl = videoUrl;
    this.startTime = Date.now();
  }

  /** سجّل خطوة ناجحة */
  ok(step: PublishStep, detail?: string) {
    this.steps.push({
      step,
      status: "ok",
      ts: new Date().toISOString(),
      durationMs: Date.now() - this.startTime,
      detail,
    });
  }

  /** سجّل خطوة اتخطت */
  skip(step: PublishStep, detail?: string) {
    this.steps.push({
      step,
      status: "skip",
      ts: new Date().toISOString(),
      durationMs: Date.now() - this.startTime,
      detail,
    });
  }

  /** سجّل خطأ مع التفاصيل */
  error(step: PublishStep, detail: string, errorCode?: string | number, errorBody?: string) {
    this.steps.push({
      step,
      status: "error",
      ts: new Date().toISOString(),
      durationMs: Date.now() - this.startTime,
      detail,
      errorCode,
      errorBody: errorBody?.substring(0, 2000),
    });
  }

  /** هل في أي خطأ حصل؟ */
  hasErrors(): boolean {
    return this.steps.some((s) => s.status === "error");
  }

  /** أرجع ملخص الأخطاء */
  getErrorSummary(): string {
    const errors = this.steps.filter((s) => s.status === "error");
    if (errors.length === 0) return "✅ لا يوجد أخطاء";
    return errors
      .map((e) => `❌ [${e.step}] ${e.detail}${e.errorCode ? ` (${e.errorCode})` : ""}`)
      .join("\n");
  }

  /** كل الخطوات */
  getSteps(): StepLog[] {
    return [...this.steps];
  }

  /** احفظ في Firestore */
  async saveToFirestore(db: admin.firestore.Firestore) {
    try {
      const totalDuration = Date.now() - this.startTime;
      const hasErr = this.hasErrors();

      await db.collection("publish_diagnostics").add({
        platform: this.platform,
        jobId: this.jobId,
        videoUrl: this.videoUrl,
        status: hasErr ? "error" : "success",
        steps: this.steps,
        errorSummary: hasErr ? this.getErrorSummary() : null,
        totalDurationMs: totalDuration,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      if (hasErr) {
        await db.collection("error_alerts").add({
          type: "publish_error",
          platform: this.platform,
          jobId: this.jobId,
          videoUrl: this.videoUrl,
          summary: this.getErrorSummary(),
          steps: this.steps.filter((s) => s.status === "error"),
          read: false,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }
    } catch (e) {
      console.error("[PublishLogger] Failed to save diagnostics:", e);
    }
  }
}

/**
 * Strict SSRF guard for external video/media URLs.
 * Blocks non-HTTP(S), localhost, .local/.internal, IPv6 literals,
 * and private/loopback/link-local/metadata/CGNAT/reserved IPv4 addresses.
 */
export function validateSafeExternalUrl(urlStr: string):
  | { ok: true; url: URL }
  | { ok: false; error: string } {
  if (!urlStr || typeof urlStr !== "string") {
    return { ok: false, error: "الرابط فارغ أو غير صالح." };
  }

  let parsed: URL;
  try {
    parsed = new URL(urlStr.trim());
  } catch {
    return { ok: false, error: "صيغة الرابط غير صحيحة." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "يُسمح فقط بروابط HTTP/HTTPS." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "الروابط التي تحتوي على بيانات اعتماد غير مسموح بها." };
  }

  const rawHost = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  if (!rawHost) {
    return { ok: false, error: "اسم النطاق مفقود." };
  }

  // Block IPv6 literals (e.g. [::1], [fe80::1], [::ffff:127.0.0.1])
  if (rawHost.includes(":") || rawHost.startsWith("[") || rawHost.endsWith("]")) {
    return { ok: false, error: "عناوين IPv6 المباشرة غير مسموح بها." };
  }

  // Block localhost and internal DNS suffixes
  if (
    rawHost === "localhost" ||
    rawHost.endsWith(".localhost") ||
    rawHost.endsWith(".local") ||
    rawHost.endsWith(".internal") ||
    rawHost === "metadata.google.internal" ||
    rawHost === "metadata.goog" ||
    !rawHost.includes(".")
  ) {
    return { ok: false, error: "الروابط المحلية أو الداخلية غير مسموح بها." };
  }

  // Check IPv4 and numeric/hex/octal IP tricks
  const ipv4Candidate = /^(0x[0-9a-f]+|\d+)(\.(0x[0-9a-f]+|\d+)){0,3}$/i;
  if (ipv4Candidate.test(rawHost)) {
    const strictDottedQuad = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
    const match = rawHost.match(strictDottedQuad);
    if (!match) {
      return { ok: false, error: "صيغة عنوان IP غير مسموح بها." };
    }
    const octets = [match[1], match[2], match[3], match[4]];
    // Block octal leading zeros like 0177.0.0.1
    if (octets.some((part) => part.length > 1 && part.startsWith("0"))) {
      return { ok: false, error: "صيغة عنوان IP غير مسموح بها." };
    }
    const [a, b, c, d] = octets.map((part) => parseInt(part, 10));
    if (a > 255 || b > 255 || c > 255 || d > 255) {
      return { ok: false, error: "عنوان IP غير صالح." };
    }

    const isBlockedIpv4 =
      a === 0 || // 0.0.0.0/8
      a === 10 || // 10.0.0.0/8
      a === 127 || // 127.0.0.0/8 loopback
      (a === 169 && b === 254) || // 169.254.0.0/16 link-local & cloud metadata
      (a === 172 && b >= 16 && b <= 31) || // 172.16.0.0/12 private
      (a === 192 && b === 168) || // 192.168.0.0/16 private
      (a === 100 && b >= 64 && b <= 127) || // 100.64.0.0/10 CGNAT
      (a === 198 && (b === 18 || b === 19)) || // benchmarking
      a >= 224; // multicast & reserved

    if (isBlockedIpv4) {
      return { ok: false, error: "عناوين الشبكة الخاصة أو الداخلية غير مسموح بها." };
    }
  }

  return { ok: true, url: parsed };
}

/**
 * Fetches an external URL using redirect: "manual" and validates every hop with validateSafeExternalUrl.
 */
export async function fetchWithSafeRedirects(
  urlStr: string,
  init: RequestInit = {},
  maxRedirects = 5
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = urlStr;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const check = validateSafeExternalUrl(currentUrl);
    if (!check.ok) {
      throw new Error(check.error);
    }

    const response = await fetch(check.url.toString(), {
      ...init,
      redirect: "manual",
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        return { response, finalUrl: check.url.toString() };
      }
      if (hop === maxRedirects) {
        throw new Error("عدد التحويلات (Redirects) تجاوز الحد المسموح به.");
      }
      currentUrl = new URL(location, check.url).toString();
      continue;
    }

    return { response, finalUrl: check.url.toString() };
  }

  throw new Error("فشل تتبع الرابط.");
}

export const MAX_VIDEO_DOWNLOAD_BYTES = 50 * 1024 * 1024; // 50MB

/**
 * Downloads an external video safely (SSRF-validated + redirects re-validated + <= 50MB size cap).
 */
export async function downloadSafeVideoBuffer(
  videoUrl: string,
  maxBytes = MAX_VIDEO_DOWNLOAD_BYTES
): Promise<Buffer> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const { response } = await fetchWithSafeRedirects(videoUrl, {
      method: "GET",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Failed to download video file: HTTP ${response.status} ${response.statusText}`);
    }

    const contentLengthHeader = response.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredSize = parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredSize) && declaredSize > maxBytes) {
        throw new Error(`Video exceeds maximum allowed size (${Math.round(maxBytes / 1024 / 1024)}MB).`);
      }
    }

    if (!response.body) {
      const buf = Buffer.from(await response.arrayBuffer());
      if (buf.length > maxBytes) {
        throw new Error(`Video exceeds maximum allowed size (${Math.round(maxBytes / 1024 / 1024)}MB).`);
      }
      return buf;
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          controller.abort();
          throw new Error(`Video exceeds maximum allowed size (${Math.round(maxBytes / 1024 / 1024)}MB).`);
        }
        chunks.push(value);
      }
    }

    return Buffer.concat(chunks.map((c) => Buffer.from(c)), totalBytes);
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * تحقق إن رابط الفيديو آمن وشغال ويقدر يتحمّل
 * يرجع { ok, status, contentType, contentLength, error }
 */
export async function validateVideoUrl(videoUrl: string): Promise<{
  ok: boolean;
  status?: number;
  contentType?: string;
  contentLength?: number;
  error?: string;
}> {
  const safeCheck = validateSafeExternalUrl(videoUrl);
  if (!safeCheck.ok) {
    return { ok: false, error: safeCheck.error };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const { response: res } = await fetchWithSafeRedirects(safeCheck.url.toString(), {
      method: "HEAD",
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const contentType = res.headers.get("content-type") || "";
    const contentLength = parseInt(res.headers.get("content-length") || "0", 10);

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        contentType,
        error: `HTTP ${res.status} — السيرفر رفض الطلب. الفيديو ممكن يكون اتمسح أو الرابط منتهي.`,
      };
    }

    if (!contentType.includes("video") && !contentType.includes("octet-stream")) {
      return {
        ok: false,
        status: res.status,
        contentType,
        error: `الرابط رجع "${contentType}" مش فيديو. ممكن صفحة خطأ أو redirect.`,
      };
    }

    if (contentLength > 0 && contentLength < 10000) {
      return {
        ok: false,
        status: res.status,
        contentType,
        contentLength,
        error: `حجم الملف صغير جداً (${contentLength} bytes) — ممكن مش فيديو حقيقي.`,
      };
    }

    return { ok: true, status: res.status, contentType, contentLength };
  } catch (e: any) {
    clearTimeout(timeout);
    if (e?.name === "AbortError") {
      return { ok: false, error: "الرابط مرد خلال 15 ثانية — السيرفر بطيء أو الرابط مش شغال." };
    }
    return { ok: false, error: `فشل الاتصال: ${e?.message || "خطأ غير معروف"}` };
  }
}
