import { NextResponse } from "next/server";
import { RECITERS } from "@/data/reciters";
import {
  parseMp3Duration,
  getCachedDuration,
  setCachedDuration,
  padThree,
} from "@/lib/mp3Duration";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawSurah = searchParams.get("surah") ?? "1";
    const rawAyah = searchParams.get("ayah") ?? "1";
    const reciterId = (searchParams.get("reciter") || "afasy").trim();

    if (!/^\d+$/.test(rawSurah) || !/^\d+$/.test(rawAyah)) {
      return NextResponse.json({ error: "Invalid surah or ayah parameter" }, { status: 400 });
    }

    const surahId = parseInt(rawSurah, 10);
    const ayahId = parseInt(rawAyah, 10);

    if (surahId < 1 || surahId > 114 || ayahId < 1 || ayahId > 286) {
      return NextResponse.json(
        { error: "Parameter out of bounds: surah must be 1..114 and ayah must be 1..286" },
        { status: 400 }
      );
    }

    const cacheKey = `${reciterId}:${surahId}:${ayahId}`;
    const cached = getCachedDuration(cacheKey);
    if (cached !== undefined) {
      return NextResponse.json(
        { duration: cached, exact: true, source: "cache" },
        { headers: { "Cache-Control": "public, s-maxage=86400, max-age=86400" } }
      );
    }

    const reciter = RECITERS.find((r) => r.id === reciterId);
    const ayahSlug = `${padThree(surahId)}${padThree(ayahId)}`;
    const folder = reciter?.everyAyahFolder || "Alafasy_128kbps";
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
          return NextResponse.json(
            { duration, exact: true, source: "mp3-parsed", fileSize: buffer.byteLength },
            { headers: { "Cache-Control": "public, s-maxage=86400, max-age=86400" } }
          );
        }
      }
    } catch (e) {
      console.warn(`[verse-duration] MP3 parse failed for ${cacheKey}:`, e);
    }

    const isMujawwad =
      reciterId.includes("mjwd") ||
      reciterId.includes("mujawwad") ||
      Boolean(reciter?.name?.includes("مجود"));
    const secPerWord = isMujawwad ? 3.8 : 1.75;
    const wordsRaw = parseInt(searchParams.get("words") || "8", 10);
    const words = Number.isFinite(wordsRaw) ? Math.min(200, Math.max(1, wordsRaw)) : 8;
    const estimated = Math.max(
      isMujawwad ? 16 : 4,
      Math.round(words * secPerWord + (isMujawwad ? 3 : 1.5))
    );

    return NextResponse.json(
      { duration: estimated, exact: false, source: "fallback-estimate" },
      { headers: { "Cache-Control": "public, s-maxage=3600, max-age=3600" } }
    );
  } catch (error: any) {
    return NextResponse.json(
      { duration: 6, error: error.message, source: "error" },
      { status: 500 }
    );
  }
}
