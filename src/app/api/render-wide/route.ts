import { NextResponse } from "next/server";
import { getClientIp } from "@/lib/adminAuth";

export const maxDuration = 60;

// Per-IP rate limit: 20 render requests / 15 minutes
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_REQUESTS = 20;
const MAX_TRACKED_IPS = 5000;
const ipHits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now >= entry.resetAt) {
    if (ipHits.size >= MAX_TRACKED_IPS) {
      for (const [k, v] of ipHits.entries()) {
        if (now >= v.resetAt) ipHits.delete(k);
        if (ipHits.size < MAX_TRACKED_IPS) break;
      }
      if (ipHits.size >= MAX_TRACKED_IPS) {
        const oldest = ipHits.keys().next().value;
        if (oldest !== undefined) ipHits.delete(oldest);
      }
    }
    ipHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) return false;
  entry.count += 1;
  return true;
}

/**
 * Wide Render Route — تحويل طلبات الرندرة العريضة إلى خادم الرندرة المخصص
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        { success: false, error: "تجاوزت الحد المسموح لطلبات الرندرة، يرجى المحاولة بعد قليل." },
        { status: 429 }
      );
    }

    const body = await req.json();

    if (!Array.isArray(body?.verses) || body.verses.length === 0 || body.verses.length > 500) {
      return NextResponse.json(
        { success: false, error: "Invalid verses: must be a non-empty array of at most 500 items." },
        { status: 400 }
      );
    }

    if (typeof body.backgroundUrl === "string" && body.backgroundUrl.includes("/api/background/")) {
      body.backgroundUrl += (body.backgroundUrl.includes("?") ? "&" : "?") + "direct=true";
    }

    const renderConfig = {
      ...body,
      width: 1920,
      height: 1080,
      aspectRatio: "16:9",
      orientation: "landscape",
    };

    const renderServerUrl = (
      process.env.RENDER_SERVER_URL || "https://yousef891238-render-server.hf.space"
    ).replace(/\/+$/, "");

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const renderApiKey = process.env.RENDER_API_KEY?.trim();
    if (renderApiKey) {
      headers["x-api-key"] = renderApiKey;
    }

    const hfRes = await fetch(`${renderServerUrl}/render`, {
      method: "POST",
      headers,
      body: JSON.stringify(renderConfig),
    });

    const data = await hfRes.json().catch(() => ({}));
    return NextResponse.json(data, { status: hfRes.status });
  } catch (error: any) {
    console.error("Wide Render Forwarding Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
