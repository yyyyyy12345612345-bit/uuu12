import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminAuth";

const ALLOWED_AUDIO_HOSTS = [
  "mp3quran.net",
  "everyayah.com",
  "quranicaudio.com",
  "islamic.network",
  "cloudinary.com",
];

const MAX_REDIRECT_HOPS = 3;

function isAllowedAudioUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
    return ALLOWED_AUDIO_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

async function fetchAudioWithSafeRedirects(
  initialUrl: string,
  method: "HEAD" | "GET",
  headers: Record<string, string>,
  timeoutMs = 5000
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let currentUrl = initialUrl;

    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
      if (!isAllowedAudioUrl(currentUrl)) {
        throw new Error("Redirect target is outside the allowed audio domain allowlist");
      }

      const response = await fetch(currentUrl, {
        method,
        headers,
        redirect: "manual",
        signal: controller.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) {
          return response;
        }
        if (hop === MAX_REDIRECT_HOPS) {
          throw new Error("Exceeded maximum redirect hops");
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      return response;
    }

    throw new Error("Failed to resolve audio URL");
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function GET(req: Request) {
  try {
    // Require verified Admin + strict HTTPS domain allowlist (prevents SSRF)
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const { searchParams } = new URL(req.url);
    const url = searchParams.get("url");
    if (!url || !isAllowedAudioUrl(url)) {
      return NextResponse.json({ error: "Invalid or disallowed audio URL" }, { status: 400 });
    }

    const userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";

    try {
      const response = await fetchAudioWithSafeRedirects(url, "HEAD", {
        "User-Agent": userAgent,
      });

      return NextResponse.json({
        url,
        status: response.status,
        ok: response.ok,
      });
    } catch (headError: any) {
      // Do NOT bypass allowlist errors with GET fallback
      if (headError?.message?.includes("allowlist")) {
        return NextResponse.json(
          { error: headError.message, ok: false },
          { status: 400 }
        );
      }

      // If HEAD is not supported or fails, try GET with Range header for first byte
      try {
        const response = await fetchAudioWithSafeRedirects(url, "GET", {
          Range: "bytes=0-0",
          "User-Agent": userAgent,
        });

        return NextResponse.json({
          url,
          status: response.status,
          ok: response.ok || response.status === 206,
        });
      } catch (e: any) {
        const isDisallowed = e?.message?.includes("allowlist");
        return NextResponse.json(
          {
            url,
            status: isDisallowed ? 400 : 500,
            ok: false,
            error: e?.message || "Connection timed out",
          },
          { status: isDisallowed ? 400 : 200 }
        );
      }
    }
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}
