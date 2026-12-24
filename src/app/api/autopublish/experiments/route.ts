import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { getAdminApp } from "@/lib/firebaseAdmin";
import { verifyAdminRequest } from "@/lib/adminAuth";
import {
  ExperimentSlotStats,
  TimeSlotExperiment,
  VideoFormat,
  updateAutoPublishConfig,
} from "@/lib/autopublishEngine";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const authCheck = await verifyAdminRequest(request);
    if (!authCheck.ok) {
      return NextResponse.json(
        { success: false, error: authCheck.error },
        { status: authCheck.status }
      );
    }

    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || "create");
    const adminApp = getAdminApp();
    const db = admin.firestore(adminApp);

    if (action === "create") {
      const name = String(body?.name || "").trim() || `اختبار أوقات النشر ${new Date().toLocaleDateString("ar-EG")}`;
      const format: VideoFormat = body?.format === "landscape" ? "landscape" : "portrait";
      const rawHours: number[] = Array.isArray(body?.candidateHours)
        ? body.candidateHours.map((h: unknown) => Math.floor(Number(h)))
        : [];
      const candidateHours = Array.from(
        new Set(rawHours.filter((h) => Number.isFinite(h) && h >= 0 && h <= 23))
      )
        .sort((a, b) => a - b)
        .slice(0, 6);

      if (candidateHours.length < 2) {
        return NextResponse.json(
          { success: false, error: "اختر على الأقل ساعتين مختلفتين للمقارنة (من 2 إلى 6 ساعات)" },
          { status: 400 }
        );
      }

      const trialsPerHour = Math.max(1, Math.min(7, Math.floor(Number(body?.trialsPerHour || 2))));

      // Pause any currently active experiment for the same format so only 1 runs per format
      const existingActive = await db
        .collection("autopublish_experiments")
        .where("status", "==", "active")
        .where("format", "==", format)
        .get();
      for (const docSnap of existingActive.docs) {
        await docSnap.ref.update({
          status: "paused",
          updatedAt: new Date().toISOString(),
        });
      }

      const slotStats: Record<string, ExperimentSlotStats> = {};
      for (const h of candidateHours) {
        slotStats[String(h)] = {
          hour: h,
          trials: 0,
          publishedJobIds: [],
          totalViews: 0,
          avgViews: 0,
          totalLikes: 0,
          totalComments: 0,
          avgEngagement: 0,
          score: 0,
        };
      }

      const nowIso = new Date().toISOString();
      const ref = db.collection("autopublish_experiments").doc();
      const experiment: TimeSlotExperiment = {
        id: ref.id,
        name,
        format,
        candidateHours,
        trialsPerHour,
        status: "active",
        slotStats,
        winnerHour: null,
        winnerConfidence: 0,
        nextHourCursor: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        completedAt: null,
      };

      await ref.set(experiment);
      return NextResponse.json({ success: true, experiment });
    }

    const experimentId = String(body?.experimentId || "").trim();
    if (!experimentId) {
      return NextResponse.json({ success: false, error: "experimentId مطلوب" }, { status: 400 });
    }
    const expRef = db.collection("autopublish_experiments").doc(experimentId);
    const snap = await expRef.get();
    if (!snap.exists) {
      return NextResponse.json({ success: false, error: "التجربة غير موجودة" }, { status: 404 });
    }
    const exp = snap.data() as TimeSlotExperiment;

    if (action === "set_status") {
      const nextStatus =
        body?.status === "active" || body?.status === "paused" || body?.status === "completed"
          ? body.status
          : "paused";

      if (nextStatus === "active") {
        const others = await db
          .collection("autopublish_experiments")
          .where("status", "==", "active")
          .where("format", "==", exp.format)
          .get();
        for (const d of others.docs) {
          if (d.id !== experimentId) {
            await d.ref.update({ status: "paused", updatedAt: new Date().toISOString() });
          }
        }
      }

      await expRef.update({
        status: nextStatus,
        ...(nextStatus === "completed" ? { completedAt: new Date().toISOString() } : {}),
        updatedAt: new Date().toISOString(),
      });
      return NextResponse.json({ success: true, status: nextStatus });
    }

    if (action === "apply_winner") {
      const winner =
        typeof body?.hour === "number"
          ? Math.max(0, Math.min(23, Math.floor(body.hour)))
          : exp.winnerHour;
      if (winner === null || winner === undefined) {
        return NextResponse.json(
          { success: false, error: "لا يوجد وقت فائز بعد — انتظر مزامنة مشاهدات الفيديوهات" },
          { status: 400 }
        );
      }
      const updatedConfig = await updateAutoPublishConfig(
        db,
        exp.format === "portrait"
          ? { portraitHourCairo: winner }
          : { landscapeHourCairo: winner }
      );
      await expRef.update({
        status: "completed",
        winnerHour: winner,
        completedAt: exp.completedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      return NextResponse.json({ success: true, appliedHour: winner, config: updatedConfig });
    }

    if (action === "delete") {
      await expRef.delete();
      return NextResponse.json({ success: true, deletedId: experimentId });
    }

    return NextResponse.json({ success: false, error: "Unknown action" }, { status: 400 });
  } catch (err: any) {
    console.error("[AutoPublish Experiments] Error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Experiment action failed" },
      { status: 500 }
    );
  }
}
