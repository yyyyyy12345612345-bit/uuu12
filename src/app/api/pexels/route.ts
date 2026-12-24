import { NextResponse } from "next/server";

async function fetchPexelsImages(apiKey: string, query: string, perPage: number) {
  const response = await fetch(
    `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${perPage}&orientation=portrait`,
    {
      headers: {
        Authorization: apiKey,
      },
    }
  );

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const data = await response.json();
  return (
    data.photos?.map((photo: any) => ({
      type: "image",
      src: photo.src.large2x || photo.src.large || photo.src.original,
      poster: photo.src.medium,
    })) ?? []
  );
}

async function fetchPexelsVideos(apiKey: string, query: string, perPage: number) {
  const response = await fetch(
    `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=${perPage}&orientation=portrait`,
    {
      headers: {
        Authorization: apiKey,
      },
    }
  );

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const data = await response.json();
  return (
    data.videos
      ?.map((video: any) => {
        const file = Array.isArray(video.video_files)
          ? video.video_files.find((item: any) => item.quality === "sd") || video.video_files[0]
          : null;

        return file
          ? {
              type: "video",
              src: file.link,
              poster: video.image,
            }
          : null;
      })
      .filter(Boolean) ?? []
  );
}

export async function POST(req: Request) {
  const apiKey = process.env.PEXELS_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({
      items: [
        { type: "image", src: "https://images.pexels.com/photos/1537086/pexels-photo-1537086.jpeg", tags: ["مكة", "كعبة"] },
        { type: "image", src: "https://images.pexels.com/photos/1624496/pexels-photo-1624496.jpeg", tags: ["طبيعة", "جبال"] },
        { type: "image", src: "https://images.pexels.com/photos/1366919/pexels-photo-1366919.jpeg", tags: ["ثلج", "شتاء"] },
        { type: "image", src: "https://images.pexels.com/photos/2088205/pexels-photo-2088205.jpeg", tags: ["سماء", "ليل"] },
      ],
      warning: "PEXELS_API_KEY missing, using fallback library.",
    });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const query = String(body.query || "islamic nature").trim().slice(0, 120) || "islamic nature";
    const rawPerPage = Number(body.per_page);
    const perPage = Math.min(40, Math.max(1, Number.isFinite(rawPerPage) ? Math.floor(rawPerPage) : 12));
    const type = body.type || "both";

    const items = [] as Array<{ type: "image" | "video"; src: string; poster?: string }>;

    if (type === "image" || type === "images") {
      items.push(...(await fetchPexelsImages(apiKey, query, perPage)));
    } else if (type === "video" || type === "videos") {
      items.push(...(await fetchPexelsVideos(apiKey, query, perPage)));
    } else {
      const imageCount = Math.max(1, Math.ceil(perPage / 2));
      const videoCount = Math.max(1, Math.floor(perPage / 2));
      const [images, videos] = await Promise.all([
        fetchPexelsImages(apiKey, query, imageCount),
        fetchPexelsVideos(apiKey, query, videoCount),
      ]);
      items.push(...images, ...videos);
    }

    return NextResponse.json({ items });
  } catch (error) {
    return NextResponse.json(
      { error: "Pexels API request failed.", details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
