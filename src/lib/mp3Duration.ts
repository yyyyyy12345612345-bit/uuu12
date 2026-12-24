/**
 * Shared MP3 Duration Parser — Exact MPEG Frame Analysis + Bounded Cache
 */

const BITRATE_TABLE: Record<string, number[]> = {
  // MPEG1, Layer I
  "3_3": [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 0],
  // MPEG1, Layer II
  "3_2": [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 0],
  // MPEG1, Layer III
  "3_1": [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0],
  // MPEG2/2.5, Layer I
  "2_3": [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256, 0],
  "0_3": [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256, 0],
  // MPEG2/2.5, Layer II
  "2_2": [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
  "0_2": [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
  // MPEG2/2.5, Layer III
  "2_1": [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
  "0_1": [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
};

const SAMPLE_RATE_TABLE: Record<number, number[]> = {
  3: [44100, 48000, 32000], // MPEG1
  2: [22050, 24000, 16000], // MPEG2
  0: [11025, 12000, 8000],  // MPEG2.5
};

const SAMPLES_PER_FRAME: Record<string, number> = {
  "3_3": 384,  "3_2": 1152, "3_1": 1152, // MPEG1
  "2_3": 384,  "2_2": 1152, "2_1": 576,  // MPEG2
  "0_3": 384,  "0_2": 1152, "0_1": 576,  // MPEG2.5
};

function readUInt32BE(data: Uint8Array, offset: number): number {
  return (
    ((data[offset] << 24) |
      (data[offset + 1] << 16) |
      (data[offset + 2] << 8) |
      data[offset + 3]) >>>
    0
  );
}

export function parseMp3Duration(buffer: ArrayBuffer): number | null {
  const data = new Uint8Array(buffer);
  let offset = 0;

  // Skip ID3v2 tag
  if (data.length > 10 && data[0] === 0x49 && data[1] === 0x44 && data[2] === 0x33) {
    const size =
      (((data[6] & 0x7f) << 21) |
        ((data[7] & 0x7f) << 14) |
        ((data[8] & 0x7f) << 7) |
        (data[9] & 0x7f)) >>>
      0;
    offset = 10 + size;
    if (data[5] & 0x10) offset += 10;
  }

  // Find first MPEG frame sync (0xFFE0+)
  let frameStart = -1;
  for (let i = offset; i < Math.min(data.length - 4, offset + 8192); i++) {
    if (data[i] === 0xff && (data[i + 1] & 0xe0) === 0xe0) {
      frameStart = i;
      break;
    }
  }
  if (frameStart < 0 || frameStart + 4 >= data.length) return null;

  const b1 = data[frameStart + 1];
  const b2 = data[frameStart + 2];

  const mpegVersion = (b1 >>> 3) & 3;
  const layer = (b1 >>> 1) & 3;
  const bitrateIndex = (b2 >>> 4) & 0xf;
  const sampleRateIndex = (b2 >>> 2) & 3;
  const channelMode = (data[frameStart + 3] >>> 6) & 3;

  if (
    mpegVersion === 1 ||
    layer === 0 ||
    bitrateIndex === 0 ||
    bitrateIndex === 15 ||
    sampleRateIndex === 3
  ) {
    return null;
  }

  const bitrateKey = `${mpegVersion}_${layer}`;
  const bitrate = (BITRATE_TABLE[bitrateKey] || BITRATE_TABLE["3_1"])[bitrateIndex];
  const sampleRate = (SAMPLE_RATE_TABLE[mpegVersion] || SAMPLE_RATE_TABLE[3])[sampleRateIndex];
  const samplesPerFrame = SAMPLES_PER_FRAME[bitrateKey] || 1152;

  if (!bitrate || !sampleRate) return null;

  // Check Xing/Info VBR header
  const xingSearchOffset =
    mpegVersion === 3
      ? frameStart + (channelMode === 3 ? 21 : 36)
      : frameStart + (channelMode === 3 ? 13 : 21);

  if (xingSearchOffset + 12 <= data.length) {
    const tag = String.fromCharCode(
      data[xingSearchOffset],
      data[xingSearchOffset + 1],
      data[xingSearchOffset + 2],
      data[xingSearchOffset + 3]
    );

    if (tag === "Xing" || tag === "Info") {
      const flags = readUInt32BE(data, xingSearchOffset + 4);
      if ((flags & 0x01) !== 0) {
        const totalFrames = readUInt32BE(data, xingSearchOffset + 8);
        if (totalFrames > 0) {
          const duration = (totalFrames * samplesPerFrame) / sampleRate;
          return Math.round(duration * 100) / 100;
        }
      }
    }
  }

  // Check VBRI header
  const vbriOffset = frameStart + 36;
  if (vbriOffset + 18 <= data.length) {
    const vbriTag = String.fromCharCode(
      data[vbriOffset],
      data[vbriOffset + 1],
      data[vbriOffset + 2],
      data[vbriOffset + 3]
    );
    if (vbriTag === "VBRI") {
      const totalFrames = readUInt32BE(data, vbriOffset + 14);
      if (totalFrames > 0) {
        const duration = (totalFrames * samplesPerFrame) / sampleRate;
        return Math.round(duration * 100) / 100;
      }
    }
  }

  // CBR fallback: count actual frames for small files (<2MB)
  const audioDataSize = data.length - frameStart;
  if (audioDataSize < 2 * 1024 * 1024) {
    let frameCount = 0;
    let pos = frameStart;
    const baseFrameSize = Math.floor(((samplesPerFrame / 8) * (bitrate * 1000)) / sampleRate);

    if (baseFrameSize > 0) {
      while (pos + 4 < data.length) {
        if (data[pos] === 0xff && (data[pos + 1] & 0xe0) === 0xe0) {
          frameCount++;
          const padding = (data[pos + 2] >>> 1) & 1;
          const step = baseFrameSize + (padding ? (layer === 3 ? 4 : 1) : 0);
          pos += Math.max(1, step);
        } else {
          pos++;
        }
        if (frameCount > 100000) break;
      }

      if (frameCount > 0) {
        const duration = (frameCount * samplesPerFrame) / sampleRate;
        return Math.round(duration * 100) / 100;
      }
    }
  }

  // Final CBR estimate from file size
  const duration = (audioDataSize * 8) / (bitrate * 1000);
  return Math.round(duration * 100) / 100;
}

export const MAX_DURATION_CACHE_ENTRIES = 2000;
const durationCache = new Map<string, number>();

export function getCachedDuration(key: string): number | undefined {
  return durationCache.get(key);
}

export function setCachedDuration(key: string, duration: number): void {
  if (durationCache.has(key)) {
    durationCache.delete(key);
  } else if (durationCache.size >= MAX_DURATION_CACHE_ENTRIES) {
    const oldestKey = durationCache.keys().next().value;
    if (oldestKey !== undefined) {
      durationCache.delete(oldestKey);
    }
  }
  durationCache.set(key, duration);
}

export function padThree(n: number): string {
  return n.toString().padStart(3, "0");
}
