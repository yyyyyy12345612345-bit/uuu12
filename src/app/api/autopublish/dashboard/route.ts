import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { getAdminApp } from "@/lib/firebaseAdmin";
import { verifyAdminRequest } from "@/lib/adminAuth";
import {
  AutoPublishJob,
  TimeSlotExperiment,
  computeBestTimeReport,
  getAllSafeReciters,
  getAutoPublishConfig,
  getCairoNow,
  listTelegramBackgrounds,
} from "@/lib/autopublishEngine";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const authCheck = await verifyAdminRequest(request);
    if (!authCheck.ok) {
      return NextResponse.json(
        { success: false, error: authCheck.error },
        { status: authCheck.status }
      );
    }

    const adminApp = getAdminApp();
    const db = admin.firestore(adminApp);

    const [config, jobsSnap, expSnap, logsSnap, telegramBackgrounds] = await Promise.all([
      getAutoPublishConfig(db),
      db
        .collection("autopublish_jobs")
        .orderBy("createdAt", "desc")
        .limit(150)
        .get(),
      db
        .collection("autopublish_experiments")
        .orderBy("createdAt", "desc")
        .limit(20)
        .get(),
      db
        .collection("autopublish_worker_logs")
        .orderBy("createdAt", "desc")
        .limit(25)
        .get(),
      listTelegramBackgrounds(db).catch(() => ({
        totalDocs: 0,
        liveCount: 0,
        expiredCount: 0,
        liveVideos: [],
      })),
    ]);

    let renderServerHealth: { ok: boolean; queuePending?: number; queueSize?: number; uptimeSec?: number } = {
      ok: false,
    };
    try {
      const hRes = await fetch(`${config.renderServerUrl}/health`, {
        signal: AbortSignal.timeout(4500),
      });
      if (hRes.ok) {
        const hJson = await hRes.json().catch(() => ({}));
        renderServerHealth = {
          ok: true,
          queuePending: Number(hJson?.queue?.pending || 0),
          queueSize: Number(hJson?.queue?.size || 0),
          uptimeSec: Number(hJson?.uptimeSec || 0),
        };
      }
    } catch {}

    const jobs: AutoPublishJob[] = jobsSnap.docs.map((d) => ({
      ...(d.data() as AutoPublishJob),
      id: d.id,
    }));
    const experiments: TimeSlotExperiment[] = expSnap.docs.map((d) => ({
      ...(d.data() as TimeSlotExperiment),
      id: d.id,
    }));
    const workerLogs = logsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    const report = computeBestTimeReport(jobs, config.zernioBestTimeCache);
    const safeReciters = getAllSafeReciters(config);
    const cairoNow = getCairoNow();

    return NextResponse.json({
      success: true,
      cairoNow,
      config,
      jobs,
      experiments,
      workerLogs,
      report,
      safeReciters,
      telegramBackgrounds,
      renderServerHealth,
      envStatus: {
        zernioConfigured: Boolean(process.env.ZERNIO_API_KEY?.trim()),
        cronSecretConfigured: Boolean(process.env.CRON_SECRET?.trim()),
        renderApiKeyConfigured: Boolean(process.env.RENDER_API_KEY?.trim()),
      },
    });
  } catch (err: any) {
    console.error("[AutoPublish Dashboard] Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load autopublish dashboard" },
      { status: 500 }
    );
  }
}
