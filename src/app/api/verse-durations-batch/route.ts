import { NextResponse } from "next/server";
import { RECITERS } from "@/data/reciters";
import {
  parseMp3Duration,
  getCachedDuration,
  setCachedDuration,
  padThree,
} from "@/lib/mp3Duration";

export const runtime = "nodejs";

const MAX_BATCH_SPAN = 100;

/**
 * POST /api/verse-durations-batch
 * Body: { surahId: number, startAyah: number, endAyah: number, reciterId: string }
 * Returns: { durations: { [ayahId]: number }, totalDuration: number, exact: boolean }
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { surahId, startAyah, endAyah, reciterId } = body;

    if (
      surahId === undefined ||
      startAyah === undefined ||
      endAyah === undefined ||
      !reciterId ||
      typeof reciterId !== "string"
    ) {
      return NextResponse.json(
        { error: "Missing required fields: surahId, startAyah, endAyah, reciterId" },
        { status: 400 }
      );
    }

    const parsedSurah = Number(surahId);
    const parsedStart = Number(startAyah);
    const parsedEnd = Number(endAyah);

    if (
      !Number.isInteger(parsedSurah) ||
      !Number.isInteger(parsedStart) ||
      !Number.isInteger(parsedEnd) ||
      parsedSurah < 1 ||
      parsedSurah > 114 ||
      parsedStart < 1 ||
      parsedStart > 286 ||
      parsedEnd < 1 ||
      parsedEnd > 286 ||
      parsedStart > parsedEnd
    ) {
      return NextResponse.json(
        { error: "Invalid bounds: surahId must be 1..114, startAyah/endAyah 1..286 with startAyah <= endAyah" },
        { status: 400 }
      );
    }

    const span = parsedEnd - parsedStart + 1;
    if (span > MAX_BATCH_SPAN) {
      return NextResponse.json(
        { error: `Batch span exceeds maximum of ${MAX_BATCH_SPAN} ayahs` },
        { status: 400 }
      );
    }

    const cleanReciterId = reciterId.trim();
    const reciter = RECITERS.find((r) => r.id === cleanReciterId);
    const folder = reciter?.everyAyahFolder || "Alafasy_128kbps";

    const durations: Record<number, number> = {};
    let totalDuration = 0;
    let allExact = true;

    const ayahIds: number[] = [];
    for (let i = parsedStart; i <= parsedEnd; i++) {
      ayahIds.push(i);
    }

    const BATCH_SIZE = 10;
    for (let batchStart = 0; batchStart < ayahIds.length; batchStart += BATCH_SIZE) {
      const batch = ayahIds.slice(batchStart, batchStart + BATCH_SIZE);

      const results = await Promise.all(
        batch.map(async (ayahId) => {
          const cacheKey = `${cleanReciterId}:${parsedSurah}:${ayahId}`;
          const cached = getCachedDuration(cacheKey);
          if (cached !== undefined) {
            return { ayahId, duration: cached, exact: true };
          }

          const ayahSlug = `${padThree(parsedSurah)}${padThree(ayahId)}`;
          const audioUrl = `https://everyayah.com/data/${folder}/${ayahSlug}.mp3`;

          try {
            const audioRes = await fetch(audioUrl, {
              signal: AbortSignal.timeout(8000),
            });

            if (audioRes.ok) {
              const buffer = await audioRes.arrayBuffer();
              const duration = parseMp3Duration(buffer);

              if (duration && duration > 0) {
                setCachedDuration(cacheKey, duration);
                return { ayahId, duration, exact: true };
              }
            }
          } catch (e) {
            console.warn(`[batch] Failed to parse ${cacheKey}:`, e);
          }

          return { ayahId, duration: 5, exact: false };
        })
      );

      for (const result of results) {
        durations[result.ayahId] = result.duration;
        totalDuration += result.duration;
        if (!result.exact) allExact = false;
      }
    }

    return NextResponse.json(
      {
        durations,
        totalDuration: Math.round(totalDuration * 100) / 100,
        count: ayahIds.length,
        exact: allExact,
      },
      {
        headers: { "Cache-Control": "public, s-maxage=86400, max-age=86400" },
      }
    );
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
