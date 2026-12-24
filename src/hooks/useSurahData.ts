"use client";

import { useState, useEffect } from "react";

interface Verse {
  id: number;
  text: string;
  translation: string;
}

interface SurahData {
  id: number;
  name: string;
  transliteration: string;
  verses: Verse[];
}

export function useSurahData(surahId: string) {
  const [data, setData] = useState<SurahData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!surahId) return;

    const controller = new AbortController();
    let cancelled = false;

    async function fetchSurah() {
      // 1. Try Cache First
      const cacheKey = `surah_cache_${surahId}`;
      let cached: string | null = null;
      try {
        cached = localStorage.getItem(cacheKey);
        if (cached && !cancelled) {
          setData(JSON.parse(cached));
        }
      } catch (e) {
        console.error("Cache parse failed", e);
      }

      if (cancelled) return;
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `https://cdn.jsdelivr.net/npm/quran-json@3.1.2/dist/chapters/${surahId}.json`,
          { signal: controller.signal }
        );
        if (cancelled) return;
        if (!response.ok) {
          if (cached) return; // Keep cached if fetch fails
          throw new Error("Failed to fetch surah data");
        }
        const result = await response.json();
        if (cancelled) return;
        setData(result);
        // 2. Save to Cache
        try {
          localStorage.setItem(cacheKey, JSON.stringify(result));
        } catch {}
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        if (!cached) setError(err instanceof Error ? err.message : "An error occurred");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchSurah();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [surahId]);

  return { data, loading, error };
}
