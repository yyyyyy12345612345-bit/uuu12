import crypto from "crypto";

const OTP_EXPIRY_MS = 5 * 60 * 1000;
const WINDOW_MS = OTP_EXPIRY_MS;
const RESET_TOKEN_EXPIRY_MS = 15 * 60 * 1000;

function getOtpSecret(): string {
  const secret = process.env.OTP_SECRET?.trim();
  if (!secret) {
    throw new Error("Server configuration error: OTP_SECRET environment variable is not set.");
  }
  return secret;
}

function safeEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function getTimeSlot(): number {
  return Math.floor(Date.now() / WINDOW_MS);
}

export function generateCode(email: string, slot: number = getTimeSlot()): string {
  const secret = getOtpSecret();
  const hash = crypto
    .createHmac("sha256", secret)
    .update(`${email.toLowerCase().trim()}:${slot}`)
    .digest("hex");
  const num = parseInt(hash.slice(0, 8), 16) % 1000000;
  return num.toString().padStart(6, "0");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

export function setOtp(_key: string, _code: string) {
  // noop — stateless, code is derived deterministically from email + time
}

export function verifyOtp(email: string, code: string): boolean {
  const emailLower = email.toLowerCase().trim();
  const cleanCode = String(code || "").trim();
  if (!cleanCode) return false;
  const current = getTimeSlot();
  // Constant-time comparison across current and previous 5-min window
  for (const slot of [current, current - 1]) {
    if (safeEqual(generateCode(emailLower, slot), cleanCode)) return true;
  }
  return false;
}

export function createSignedToken(email: string, code: string): string {
  const secret = getOtpSecret();
  const payload = `${email.toLowerCase().trim()}:${code}:${Date.now() + OTP_EXPIRY_MS}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  const encoded = Buffer.from(payload).toString("base64url");
  return `${encoded}.${sig}`;
}

export function verifySignedToken(token: string): { email: string; code: string } | null {
  try {
    if (!token || typeof token !== "string") return null;
    const secret = getOtpSecret();
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const payload = Buffer.from(parts[0], "base64url").toString("utf-8");
    const expectedSig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    if (!safeEqual(parts[1], expectedSig)) return null;
    const [email, code, expiryStr] = payload.split(":");
    if (!email || !code || !expiryStr) return null;
    if (Date.now() > parseInt(expiryStr, 10)) return null;
    return { email, code };
  } catch {
    return null;
  }
}

export function createResetToken(uid: string): string {
  const secret = getOtpSecret();
  const expiry = Date.now() + RESET_TOKEN_EXPIRY_MS;
  const nonce = crypto.randomBytes(8).toString("hex");
  const payload = `reset:${uid}:${expiry}:${nonce}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  const encoded = Buffer.from(payload).toString("base64url");
  return `${encoded}.${sig}`;
}

export function verifyResetToken(token: string): string | null {
  try {
    if (!token || typeof token !== "string") return null;
    const secret = getOtpSecret();
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const payload = Buffer.from(parts[0], "base64url").toString("utf-8");
    const expectedSig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    if (!safeEqual(parts[1], expectedSig)) return null;
    const [prefix, uid, expiryStr] = payload.split(":");
    if (prefix !== "reset" || !uid || !expiryStr) return null;
    if (Date.now() > parseInt(expiryStr, 10)) return null;
    return uid;
  } catch {
    return null;
  }
}
