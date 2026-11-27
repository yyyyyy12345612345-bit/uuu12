import { getAdminAuth } from "@/lib/firebaseAdmin";

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS || "youssefosama@gmail.com,youssef@yaqeen.app")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

export function isVerifiedAdminToken(decoded: {
  email?: string;
  email_verified?: boolean;
  admin?: boolean;
}): boolean {
  if (decoded.admin === true) return true;
  const email = (decoded.email || "").trim().toLowerCase();
  return ADMIN_EMAILS.has(email) && decoded.email_verified !== false;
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

export const CANONICAL_APP_ORIGIN =
  (process.env.NEXT_PUBLIC_APP_URL || "https://yaqeenalquran.online").replace(/\/+$/, "");
