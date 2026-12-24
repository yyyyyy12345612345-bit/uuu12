import crypto from "crypto";
import { getAdminAuth } from "@/lib/firebaseAdmin";

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS || "youssefosama@gmail.com,youssef@yaqeen.app")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

export const CANONICAL_APP_ORIGIN =
  (process.env.NEXT_PUBLIC_APP_URL || "https://yaqeenalquran.online").replace(/\/+$/, "");

/**
 * Constant-time string comparison using SHA-256 digests so length differences
 * never throw or leak timing information.
 */
export function safeCompare(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function isVerifiedAdminToken(decoded: {
  email?: string;
  email_verified?: boolean;
  admin?: boolean;
}): boolean {
  if (decoded.admin === true) return true;
  const email = (decoded.email || "").trim().toLowerCase();
  return ADMIN_EMAILS.has(email) && decoded.email_verified === true;
}

export async function verifyAdminRequest(request: Request, bodyToken?: string | null) {
  const headerToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  const token = headerToken || bodyToken?.trim();
  if (!token) {
    return { ok: false as const, status: 401, error: "Unauthorized: Missing admin token" };
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    if (!isVerifiedAdminToken(decoded)) {
      return { ok: false as const, status: 403, error: "Forbidden: Admin access only" };
    }
    return { ok: true as const, decoded };
  } catch (e: any) {
    return { ok: false as const, status: 401, error: `Unauthorized session: ${e?.message || "Invalid token"}` };
  }
}

/**
 * Verifies cron requests against CRON_SECRET (fail-closed if unset).
 * Accepts either `Authorization: Bearer <secret>` or `x-cron-key: <secret>`.
 */
export function verifyCronRequest(request: Request): { ok: true } | { ok: false; status: number; error: string } {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return { ok: false, status: 503, error: "Server configuration error: CRON_SECRET is not set" };
  }
  const authHeader = request.headers.get("authorization") || "";
  const bearerToken = authHeader.replace(/^Bearer\s+/i, "").trim();
  const headerKey = (request.headers.get("x-cron-key") || "").trim();

  if (
    (bearerToken && safeCompare(bearerToken, cronSecret)) ||
    (headerKey && safeCompare(headerKey, cronSecret))
  ) {
    return { ok: true };
  }

  return { ok: false, status: 401, error: "Unauthorized: Invalid cron credentials" };
}

export function hasValidCronCredentials(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) return false;
  const authHeader = request.headers.get("authorization") || "";
  const bearerToken = authHeader.replace(/^Bearer\s+/i, "").trim();
  const headerKey = (request.headers.get("x-cron-key") || "").trim();
  return (
    (Boolean(bearerToken) && safeCompare(bearerToken, cronSecret)) ||
    (Boolean(headerKey) && safeCompare(headerKey, cronSecret))
  );
}

const EXACT_ALLOWED_ORIGINS = new Set([
  CANONICAL_APP_ORIGIN,
  "http://localhost:3000",
  "https://localhost",
  "capacitor://localhost",
]);

export function isAllowedOrigin(origin: string | null | undefined): boolean {
  if (!origin) return false;
  const normalized = origin.trim().replace(/\/+$/, "");
  if (EXACT_ALLOWED_ORIGINS.has(normalized)) return true;
  try {
    const parsed = new URL(normalized);
    if (
      parsed.protocol === "https:" &&
      (parsed.hostname === "yaqeenalquran.online" || parsed.hostname.endsWith(".yaqeenalquran.online"))
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function resolveAllowedOrigin(origin: string | null | undefined): string {
  if (origin && isAllowedOrigin(origin)) {
    return origin.trim().replace(/\/+$/, "");
  }
  return CANONICAL_APP_ORIGIN;
}

export function getCorsHeaders(
  request?: Request,
  methods = "POST, OPTIONS",
  allowHeaders = "Content-Type, Authorization"
): Record<string, string> {
  const reqOrigin = request?.headers.get("origin");
  const allowedOrigin = resolveAllowedOrigin(reqOrigin);
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": allowHeaders,
    "Vary": "Origin",
  };
}

export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return (
    request.headers.get("cf-connecting-ip")?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

export interface OAuthStatePayload {
  state: string;
  uid: string;
  origin: string;
  exp: number;
}

function getOAuthCookieSecret(providerSecret?: string): string {
  const secret =
    process.env.OTP_SECRET?.trim() ||
    providerSecret?.trim() ||
    process.env.TIKTOK_CLIENT_SECRET?.trim() ||
    process.env.YOUTUBE_CLIENT_SECRET?.trim();
  if (!secret) {
    throw new Error("Server configuration error: Missing OAuth signing secret");
  }
  return secret;
}

export function createOAuthStateSession(params: {
  cookieName: string;
  uid: string;
  origin: string;
  isSecure: boolean;
  providerSecret?: string;
}): { state: string; setCookieHeader: string } {
  const secret = getOAuthCookieSecret(params.providerSecret);
  const state = crypto.randomBytes(24).toString("hex");
  const payload: OAuthStatePayload = {
    state,
    uid: params.uid,
    origin: resolveAllowedOrigin(params.origin),
    exp: Date.now() + 10 * 60 * 1000, // 10 minutes
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(encoded).digest("hex");
  const cookieValue = `${encoded}.${sig}`;
  const secureFlag = params.isSecure || process.env.NODE_ENV === "production" ? "; Secure" : "";
  const setCookieHeader = `${params.cookieName}=${cookieValue}; HttpOnly; SameSite=Lax; Path=/api/auth/; Max-Age=600${secureFlag}`;
  return { state, setCookieHeader };
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    cookies[key] = val;
  }
  return cookies;
}

export function verifyOAuthStateSession(params: {
  request: Request;
  cookieName: string;
  queryState: string;
  providerSecret?: string;
}): { ok: true; payload: OAuthStatePayload } | { ok: false; status: number; error: string } {
  try {
    const secret = getOAuthCookieSecret(params.providerSecret);
    const cookies = parseCookies(params.request.headers.get("cookie"));
    const rawCookie = cookies[params.cookieName];
    if (!rawCookie) {
      return { ok: false, status: 401, error: "Unauthorized: Missing OAuth state cookie" };
    }
    const parts = rawCookie.split(".");
    if (parts.length !== 2) {
      return { ok: false, status: 401, error: "Unauthorized: Malformed OAuth state cookie" };
    }
    const [encoded, providedSig] = parts;
    const expectedSig = crypto.createHmac("sha256", secret).update(encoded).digest("hex");
    if (!safeCompare(providedSig, expectedSig)) {
      return { ok: false, status: 401, error: "Unauthorized: Invalid OAuth state signature" };
    }
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as OAuthStatePayload;
    if (!payload || !payload.state || !payload.uid || typeof payload.exp !== "number") {
      return { ok: false, status: 401, error: "Unauthorized: Corrupted OAuth state payload" };
    }
    if (Date.now() > payload.exp) {
      return { ok: false, status: 401, error: "Unauthorized: OAuth state expired" };
    }
    if (!safeCompare(payload.state, params.queryState)) {
      return { ok: false, status: 403, error: "Forbidden: OAuth state mismatch" };
    }
    return {
      ok: true,
      payload: {
        ...payload,
        origin: resolveAllowedOrigin(payload.origin),
      },
    };
  } catch (e: any) {
    return { ok: false, status: 401, error: `Unauthorized OAuth state: ${e?.message || "Invalid"}` };
  }
}

export function buildClearOAuthCookieHeader(cookieName: string, isSecure: boolean): string {
  const secureFlag = isSecure || process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${cookieName}=; HttpOnly; SameSite=Lax; Path=/api/auth/; Max-Age=0${secureFlag}`;
}

export function escapeHtml(input: string): string {
  return String(input || "").replace(/[&<>"']/g, (c) => {
    switch (c) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      case "'": return "&#39;";
      default: return c;
    }
  });
}
