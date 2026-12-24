/**
 * Yaqeen AutoPublish Cloudflare Worker
 * ------------------------------------
 * Orchestrates daily dual-format YouTube publishing via Zernio API:
 *   1) 1 Portrait 9:16 Short per day (default 12:00 Cairo)
 *   2) 1 Landscape 16:9 Long video per day (default 20:00 Cairo — distinct time)
 *   3) Multi-Time A/B Experiment slot scheduling
 *   4) HF Render Server status polling -> Zernio publishing
 *   5) Zernio Analytics + Best-Time heatmap synchronization
 */

interface WorkerSecretsEnv extends Env {
  CRON_SECRET?: string;
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "https://yaqeenalquran.online",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-cron-key",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

function getCairoClock(now = new Date()): {
  iso: string;
  cairoDisplay: string;
  cairoHour: number;
  cairoMinute: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const hour = Number(map.hour) === 24 ? 0 : Number(map.hour || 0);
  const minute = Number(map.minute || 0);
  return {
    iso: now.toISOString(),
    cairoDisplay: `${map.year}-${map.month}-${map.day} ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    cairoHour: hour,
    cairoMinute: minute,
  };
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return new Uint8Array(digest);
}

async function timingSafeEquals(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const [ha, hb] = await Promise.all([sha256Bytes(a), sha256Bytes(b)]);
  if (ha.byteLength !== hb.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < ha.byteLength; i++) {
    diff |= ha[i] ^ hb[i];
  }
  return diff === 0;
}

async function isAuthorizedRequest(
  request: Request,
  env: WorkerSecretsEnv
): Promise<boolean> {
  const expected = (env.CRON_SECRET || "").trim();
  if (!expected) return false;
  const authHeader = request.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const cronKey = (request.headers.get("x-cron-key") || "").trim();
  const candidate = bearer || cronKey;
  if (!candidate) return false;
  return timingSafeEquals(candidate, expected);
}

async function callNextBackend(
  env: WorkerSecretsEnv,
  path: string,
  payload?: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const baseUrl = (env.APP_BASE_URL || "https://yaqeenalquran.online").replace(/\/+$/, "");
  const secret = (env.CRON_SECRET || "").trim();
  if (!secret) {
    return {
      ok: false,
      status: 503,
      data: { success: false, error: "CRON_SECRET secret is not configured on this Worker" },
    };
  }

  const target = `${baseUrl}${path}`;
  const res = await fetch(target, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${secret}`,
      "x-cron-key": secret,
      "User-Agent": "Yaqeen-Cloudflare-AutoPublish-Worker/1.0",
    },
    body: JSON.stringify(payload || {}),
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { raw: text.slice(0, 500) };
  }

  return { ok: res.ok, status: res.status, data: parsed };
}

async function executeScheduledTick(env: WorkerSecretsEnv, cronExpression: string): Promise<void> {
  const clock = getCairoClock();
  console.log(
    JSON.stringify({
      event: "autopublish_cron_start",
      cron: cronExpression,
      cairoDisplay: clock.cairoDisplay,
      cairoHour: clock.cairoHour,
    })
  );

  const result = await callNextBackend(env, "/api/autopublish/tick/", {
    source: "cloudflare_cron",
    cron: cronExpression,
  });

  if (result.ok) {
    console.log(
      JSON.stringify({
        event: "autopublish_cron_ok",
        status: result.status,
        cairoDisplay: clock.cairoDisplay,
        result: result.data,
      })
    );
  } else {
    console.error(
      JSON.stringify({
        event: "autopublish_cron_failed",
        status: result.status,
        cairoDisplay: clock.cairoDisplay,
        error: result.data,
      })
    );
  }
}

export default {
  async fetch(
    request: Request,
    env: WorkerSecretsEnv,
    _ctx: ExecutionContext
  ): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const clock = getCairoClock();

    if (url.pathname === "/" || url.pathname === "/health") {
      return jsonResponse({
        ok: true,
        service: "yaqeen-autopublish",
        timezone: env.TIMEZONE || "Africa/Cairo",
        cairoNow: clock.cairoDisplay,
        cairoHour: clock.cairoHour,
        cronSchedule: "*/15 * * * *",
        appBaseUrl: env.APP_BASE_URL || "https://yaqeenalquran.online",
        cronSecretConfigured: Boolean(env.CRON_SECRET?.trim()),
      });
    }

    if (url.pathname === "/tick" && request.method === "POST") {
      if (!(await isAuthorizedRequest(request, env))) {
        return jsonResponse({ success: false, error: "Unauthorized" }, 401);
      }
      const res = await callNextBackend(env, "/api/autopublish/tick/", {
        source: "cloudflare_cron",
      });
      return jsonResponse(res.data, res.status);
    }

    if (url.pathname === "/trigger" && request.method === "POST") {
      if (!(await isAuthorizedRequest(request, env))) {
        return jsonResponse({ success: false, error: "Unauthorized" }, 401);
      }
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const res = await callNextBackend(env, "/api/autopublish/trigger/", body);
      return jsonResponse(res.data, res.status);
    }

    if (url.pathname === "/sync-analytics" && request.method === "POST") {
      if (!(await isAuthorizedRequest(request, env))) {
        return jsonResponse({ success: false, error: "Unauthorized" }, 401);
      }
      const res = await callNextBackend(env, "/api/autopublish/trigger/", {
        action: "sync_analytics",
      });
      return jsonResponse(res.data, res.status);
    }

    return jsonResponse({ success: false, error: "Not Found" }, 404);
  },

  async scheduled(
    controller: ScheduledController,
    env: WorkerSecretsEnv,
    ctx: ExecutionContext
  ): Promise<void> {
    ctx.waitUntil(executeScheduledTick(env, controller.cron));
  },
} satisfies ExportedHandler<WorkerSecretsEnv>;
