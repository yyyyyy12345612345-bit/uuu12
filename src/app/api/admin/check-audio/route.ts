import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/adminAuth";

const ALLOWED_AUDIO_HOSTS = [
  "mp3quran.net",
  "everyayah.com",
  "quranicaudio.com",
  "islamic.network",
  "cloudinary.com",
];

function isAllowedAudioUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_AUDIO_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

export async function GET(req: Request) {
  try {
    // 🔒 Require verified Admin + strict HTTPS domain allowlist (prevents SSRF)
    const authCheck = await verifyAdminRequest(req);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const { searchParams } = new URL(req.url);
    const url = searchParams.get("url");
    if (!url || !isAllowedAudioUrl(url)) {
      return NextResponse.json({ error: "Invalid or disallowed audio URL" }, { status: 400 });
    }

    // Attempt to make a HEAD request with a 5-second timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(url, {
        method: "HEAD",
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        }
      });

      clearTimeout(timeoutId);

      return NextResponse.json({
        url,
        status: response.status,
        ok: response.ok
      });

    } catch (fetchError: any) {
      clearTimeout(timeoutId);
      
      // If HEAD is not supported or fails, try a GET request with Range header to get just the first byte
      const getController = new AbortController();
      const getTimeoutId = setTimeout(() => getController.abort(), 5000);
      
      try {
        const response = await fetch(url, {
          method: "GET",
          headers: {
            "Range": "bytes=0-0",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
          },
          signal: getController.signal
        });
        
        clearTimeout(getTimeoutId);
        
        return NextResponse.json({
          url,
          status: response.status,
          ok: response.ok
        });
      } catch (e: any) {
        clearTimeout(getTimeoutId);
        return NextResponse.json({
          url,
          status: 500,
          ok: false,
          error: e.message || "Connection timed out"
        });
      }
    }

  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
  }
}
