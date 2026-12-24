import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { getAdminApp } from "@/lib/firebaseAdmin";
import { hasValidCronCredentials, verifyAdminRequest } from "@/lib/adminAuth";
import { runAutoPublishTick } from "@/lib/autopublishEngine";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handleTick(request: Request) {
  try {
    const isCron = hasValidCronCredentials(request);
    if (!isCron) {
      const authCheck = await verifyAdminRequest(request);
      if (!authCheck.ok) {
        return NextResponse.json(
          { success: false, error: authCheck.error },
          { status: authCheck.status }
        );
      }
    }

    const adminApp = getAdminApp();
    const db = admin.firestore(adminApp);
    const result = await runAutoPublishTick(
      db,
      isCron ? "cloudflare_cron" : "manual_admin"
    );

    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error("[AutoPublish Tick] Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Tick failed" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return handleTick(request);
}

export async function GET(request: Request) {
  return handleTick(request);
}
