import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { getAdminApp, getAdminAuth } from "@/lib/firebaseAdmin";
import { getCorsHeaders, getClientIp, isVerifiedAdminToken } from "@/lib/adminAuth";

export interface PublicUser {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
  country: string;
  governorate: string;
  gender: string;
  totalPoints: number;
  quranPoints: number;
  athkarPoints: number;
  listenPoints: number;
  istighfarPoints: number;
  salawatPoints: number;
  badges: any[];
  streak: number;
  readAyahs: number;
  audioSeconds: number;
  videoRendersCount: number;
  completedSurahsCount: number;
  privacySettings: {
    phone: string;
    birthDate: string;
  };
  createdAt: string | null;
  isBanned: boolean;
  phoneNumber?: string;
  birthDate?: string;
}

// Per-IP rate limit: 60 requests / minute
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 60;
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

  if (entry.count >= RATE_MAX_REQUESTS) {
    return false;
  }

  entry.count += 1;
  return true;
}

function serializeTimestamp(val: any): string | null {
  if (!val) return null;
  if (typeof val === "string") return val;
  if (typeof val?.toDate === "function") {
    try {
      return val.toDate().toISOString();
    } catch {
      return null;
    }
  }
  return null;
}

function sanitizeUserDoc(
  uid: string,
  d: Record<string, any>,
  viewer: { uid: string | null; isAdmin: boolean; isFriend: boolean }
): PublicUser {
  const isOwnerOrAdmin = viewer.isAdmin || (Boolean(viewer.uid) && viewer.uid === uid);
  const phonePrivacy = String(d.privacySettings?.phone || "private");
  const birthPrivacy = String(d.privacySettings?.birthDate || "public");

  const user: PublicUser = {
    uid,
    username: typeof d.username === "string" ? d.username : "",
    displayName: typeof d.displayName === "string" && d.displayName.trim()
      ? d.displayName
      : (typeof d.username === "string" ? d.username : "قارئ"),
    photoURL: typeof d.photoURL === "string" ? d.photoURL : "",
    country: typeof d.country === "string" ? d.country : "",
    governorate: typeof d.governorate === "string" ? d.governorate : "",
    gender: typeof d.gender === "string" ? d.gender : "",
    totalPoints: Number(d.totalPoints) || 0,
    quranPoints: Number(d.quranPoints) || 0,
    athkarPoints: Number(d.athkarPoints) || 0,
    listenPoints: Number(d.listenPoints) || 0,
    istighfarPoints: Number(d.istighfarPoints) || 0,
    salawatPoints: Number(d.salawatPoints) || 0,
    badges: Array.isArray(d.badges) ? d.badges : [],
    streak: Number(d.streak) || 0,
    readAyahs: Number(d.readAyahs) || 0,
    audioSeconds: Number(d.audioSeconds) || 0,
    videoRendersCount: Number(d.videoRendersCount) || 0,
    completedSurahsCount: Number(d.completedSurahsCount) || 0,
    privacySettings: {
      phone: phonePrivacy,
      birthDate: birthPrivacy,
    },
    createdAt: serializeTimestamp(d.createdAt),
    isBanned: d.isBanned === true,
  };

  const canSeePhone =
    phonePrivacy === "public" ||
    isOwnerOrAdmin ||
    (phonePrivacy === "friends" && viewer.isFriend);

  if (canSeePhone && typeof d.phoneNumber === "string" && d.phoneNumber.trim()) {
    user.phoneNumber = d.phoneNumber.trim();
  }

  const canSeeBirthDate =
    birthPrivacy === "public" ||
    isOwnerOrAdmin ||
    (birthPrivacy === "friends" && viewer.isFriend);

  if (canSeeBirthDate && typeof d.birthDate === "string" && d.birthDate.trim()) {
    user.birthDate = d.birthDate.trim();
  }

  return user;
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(request, "POST, OPTIONS", "Content-Type, Authorization"),
  });
}

export async function POST(request: Request) {
  const corsHeaders = getCorsHeaders(request, "POST, OPTIONS", "Content-Type, Authorization");

  try {
    const ip = getClientIp(request);
    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        { success: false, error: "طلبات كثيرة جداً، يرجى المحاولة بعد قليل" },
        { status: 429, headers: corsHeaders }
      );
    }

    // Optional Bearer token decoding to identify requesterUid / admin status
    let requesterUid: string | null = null;
    let requesterIsAdmin = false;
    const authHeader = request.headers.get("authorization") || "";
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (bearerMatch && bearerMatch[1]?.trim()) {
      try {
        const decoded = await getAdminAuth().verifyIdToken(bearerMatch[1].trim());
        requesterUid = decoded.uid;
        requesterIsAdmin = isVerifiedAdminToken(decoded);
      } catch {
        // Invalid or expired token -> degrade safely to unauthenticated public view
      }
    }

    const body = await request.json().catch(() => ({}));
    const action = body?.action;

    const adminApp = getAdminApp();
    const db = admin.firestore(adminApp);

    if (action === "get") {
      if (!Array.isArray(body?.uids)) {
        return NextResponse.json(
          { success: false, error: "uids array is required" },
          { status: 400, headers: corsHeaders }
        );
      }

      const uniqueUids: string[] = Array.from(
        new Set<string>(
          body.uids
            .filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0 && id.trim().length <= 128)
            .map((id: string) => id.trim())
        )
      ).slice(0, 50);

      if (uniqueUids.length === 0) {
        return NextResponse.json(
          { success: true, users: {}, list: [] },
          { headers: corsHeaders }
        );
      }

      // Check friendship when single UID requested & requester is logged in
      let singleTargetIsFriend = false;
      if (
        uniqueUids.length === 1 &&
        requesterUid &&
        requesterUid !== uniqueUids[0] &&
        !requesterIsAdmin
      ) {
        const targetUid = uniqueUids[0];
        const friendshipId =
          requesterUid < targetUid
            ? `${requesterUid}_${targetUid}`
            : `${targetUid}_${requesterUid}`;
        try {
          const friendshipSnap = await db.collection("friendships").doc(friendshipId).get();
          singleTargetIsFriend = friendshipSnap.exists;
        } catch {
          singleTargetIsFriend = false;
        }
      }

      const docRefs = uniqueUids.map((uid) => db.collection("users").doc(uid));
      const snapshots = await db.getAll(...docRefs);

      const users: Record<string, PublicUser> = {};
      const list: PublicUser[] = [];

      for (const snap of snapshots) {
        if (!snap.exists) continue;
        const data = snap.data() || {};
        const sanitized = sanitizeUserDoc(snap.id, data, {
          uid: requesterUid,
          isAdmin: requesterIsAdmin,
          isFriend: uniqueUids.length === 1 ? singleTargetIsFriend : false,
        });
        users[snap.id] = sanitized;
        list.push(sanitized);
      }

      return NextResponse.json(
        { success: true, users, list },
        { headers: corsHeaders }
      );
    }

    if (action === "search") {
      const rawQuery = String(body?.query || "").trim().toLowerCase();
      if (!rawQuery) {
        return NextResponse.json(
          { success: true, users: {}, list: [] },
          { headers: corsHeaders }
        );
      }

      const limit = Math.min(20, Math.max(1, Math.floor(Number(body?.limit) || 10)));
      const snap = await db
        .collection("users")
        .where("username", ">=", rawQuery)
        .where("username", "<=", `${rawQuery}\uf8ff`)
        .limit(limit)
        .get();

      const users: Record<string, PublicUser> = {};
      const list: PublicUser[] = [];

      for (const docSnap of snap.docs) {
        const data = docSnap.data() || {};
        if (data.isBanned === true && !requesterIsAdmin) continue;
        const sanitized = sanitizeUserDoc(docSnap.id, data, {
          uid: requesterUid,
          isAdmin: requesterIsAdmin,
          isFriend: false,
        });
        users[docSnap.id] = sanitized;
        list.push(sanitized);
      }

      return NextResponse.json(
        { success: true, users, list },
        { headers: corsHeaders }
      );
    }

    return NextResponse.json(
      { success: false, error: "Unsupported action. Expected 'get' or 'search'." },
      { status: 400, headers: corsHeaders }
    );
  } catch (error: any) {
    console.error("[users/public] Error:", error);
    return NextResponse.json(
      { success: false, error: "فشل جلب بيانات المستخدمين" },
      { status: 500, headers: corsHeaders }
    );
  }
}
