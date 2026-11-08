// video-feeder.mjs - Seamless background + live overlay + scrolling ticker compositor.
//
// Decodes the background (video loop or still image) to raw yuv420p frames at real-time (fps=25),
// composites the scrolling Hadith ticker strip and the live Surah/Reciter/Clock/Progress overlay
// directly onto each yuv420p frame in memory (<0.4ms/frame), and pipes whole frames into the main encoder.
//
// Why this is rock-solid:
//  1. Background changes (per-surah or hourly) swap only the lightweight decoder child; main RTMP encoder never restarts.
//  2. Surah name, Reciter name, Progress bar, and Clocks update on the VERY NEXT FRAME (40ms) without relying on
//     FFmpeg's broken `-f image2 -loop 1` file reloading (which buffers/freezes on the first image).
//  3. Works on both Linux (fd 3 pipe) and Windows (local loopback TCP socket).
import { spawn } from "node:child_process";
import net from "node:net";

// BT.601 RGB -> YUV conversion helpers
function rgbToY(r, g, b) {
  return ((66 * r + 129 * g + 25 * b + 128) >> 8) + 16;
}
function rgbToU(r, g, b) {
  return ((-38 * r - 74 * g + 112 * b + 128) >> 8) + 128;
}
function rgbToV(r, g, b) {
  return ((112 * r - 94 * g - 18 * b + 128) >> 8) + 128;
}

/**
 * Pre-compiles an RGBA buffer (width x height x 4) into a sparse YUV420p alpha-blend table
 * containing only pixels with alpha > 0. Takes ~12ms once per overlay update, and <0.3ms per frame to apply.
 */
export function compileRgbaOverlay(rgba, width, height) {
  if (!rgba || rgba.length < width * height * 4) return null;
  let yCount = 0;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] > 2) yCount++;
  }
  const yIdx = new Uint32Array(yCount);
  const yPre = new Uint16Array(yCount);
  const yInv = new Uint8Array(yCount);

  let k = 0;
  const totalPixels = width * height;
  for (let p = 0; p < totalPixels; p++) {
    const off = p * 4;
    const a = rgba[off + 3];
    if (a > 2) {
      const r = rgba[off];
      const g = rgba[off + 1];
      const b = rgba[off + 2];
      const y = rgbToY(r, g, b);
      yIdx[k] = p;
      yPre[k] = y * a;
      yInv[k] = 255 - a;
      k++;
    }
  }

  const uvW = width >> 1;
  const uvH = height >> 1;
  let uvCount = 0;
  for (let cy = 0; cy < uvH; cy++) {
    const row0 = (cy * 2) * width;
    for (let cx = 0; cx < uvW; cx++) {
      const p0 = (row0 + cx * 2) * 4;
      if (rgba[p0 + 3] > 2) uvCount++;
    }
  }

  const uvIdx = new Uint32Array(uvCount);
  const uPre = new Uint16Array(uvCount);
  const vPre = new Uint16Array(uvCount);
  const uvInv = new Uint8Array(uvCount);

  let uk = 0;
  for (let cy = 0; cy < uvH; cy++) {
    const row0 = (cy * 2) * width;
    const uvRow = cy * uvW;
    for (let cx = 0; cx < uvW; cx++) {
      const p0 = (row0 + cx * 2) * 4;
      const a = rgba[p0 + 3];
      if (a > 2) {
        const r = rgba[p0];
        const g = rgba[p0 + 1];
        const b = rgba[p0 + 2];
        uvIdx[uk] = uvRow + cx;
        uPre[uk] = rgbToU(r, g, b) * a;
        vPre[uk] = rgbToV(r, g, b) * a;
        uvInv[uk] = 255 - a;
        uk++;
      }
    }
  }

  return { width, height, yCount, yIdx, yPre, yInv, uvCount, uvIdx, uPre, vPre, uvInv };
}

/**
 * Pre-converts an RGBA ticker strip (stripW x stripH x 4, where stripW = chunkWidth * 2)
 * into planar Y, U, V buffers so scrolling 42 rows at the bottom of the frame is just Buffer.copy().
 */
export function compileRgbaTicker(rgba, stripW, stripH, chunkWidth) {
  if (!rgba || rgba.length < stripW * stripH * 4) return null;
  const yPlane = Buffer.allocUnsafe(stripW * stripH);
  const uvW = stripW >> 1;
  const uvH = stripH >> 1;
  const uPlane = Buffer.allocUnsafe(uvW * uvH);
  const vPlane = Buffer.allocUnsafe(uvW * uvH);

  for (let y = 0; y < stripH; y++) {
    const rowOff = y * stripW;
    for (let x = 0; x < stripW; x++) {
      const p = (rowOff + x) * 4;
      yPlane[rowOff + x] = rgbToY(rgba[p], rgba[p + 1], rgba[p + 2]);
    }
  }
  for (let cy = 0; cy < uvH; cy++) {
    const rowOff = (cy * 2) * stripW;
    const uvRow = cy * uvW;
    for (let cx = 0; cx < uvW; cx++) {
      const p = (rowOff + cx * 2) * 4;
      const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
      uPlane[uvRow + cx] = rgbToU(r, g, b);
      vPlane[uvRow + cx] = rgbToV(r, g, b);
    }
  }
  return { stripW, stripH, chunkWidth, yPlane, uPlane, vPlane };
}

export class VideoFeeder {
  constructor({ ffmpeg, width, height, fps = 25, log = () => {} }) {
    this.ffmpeg = ffmpeg;
    this.width = width;
    this.height = height;
    this.fps = fps;
    this.log = log;
    this.ySize = width * height;
    this.uvSize = (width >> 1) * (height >> 1);
    this.frameSize = this.ySize + this.uvSize * 2; // yuv420p
    this.sink = null;
    this.source = null; // { path, isImage }
    this.overlay = null; // compiled overlay table
    this.ticker = null;  // compiled ticker planar buffers
    this.frameCount = 0;
    this.child = null;
    this.stopped = false;
    this.gen = 0; // generation counter - ignores output from replaced decoders
    this.frameBuf = null;
    this.filled = 0;
    this.restartTimer = null;
    this.tcpServer = null;
  }

  /**
   * On Windows (where FFmpeg doesn't support pipe:3), opens an ephemeral loopback TCP server
   * and returns the `tcp://127.0.0.1:<port>` URL for FFmpeg's `-i` input.
   */
  listenTcp() {
    return new Promise((resolve, reject) => {
      const srv = net.createServer((sock) => {
        sock.setNoDelay(true);
        this.attach(sock);
      });
      srv.on("error", reject);
      srv.listen(0, "127.0.0.1", () => {
        this.tcpServer = srv;
        const addr = srv.address();
        resolve(`tcp://127.0.0.1:${addr.port}`);
      });
    });
  }

  attach(stream) {
    this.sink = stream;
    stream.on("error", () => {});
    this._start();
  }

  detach() {
    this.sink = null;
    this._kill();
  }

  stop() {
    this.stopped = true;
    if (this.sink) {
      try { this.sink.destroy?.(); } catch { /* ignore */ }
    }
    this.sink = null;
    if (this.tcpServer) {
      try { this.tcpServer.close(); } catch { /* ignore */ }
      this.tcpServer = null;
    }
    clearTimeout(this.restartTimer);
    this._kill();
  }

  /** Switch the background on the fly (applied at the next frame boundary). */
  setSource(path, isImage) {
    const changed = !this.source || this.source.path !== path;
    this.source = { path, isImage: !!isImage };
    if (this.sink && changed) this._start();
    else if (this.sink && !this.child) this._start();
  }

  /** Update the on-screen overlay (Surah title, Reciter, Progress, Clocks) on the very next frame. */
  setOverlayRgba(rgba, width = this.width, height = this.height) {
    if (!rgba) {
      this.overlay = null;
      return;
    }
    if (width === this.width && height === this.height) {
      this.overlay = compileRgbaOverlay(rgba, width, height);
    }
  }

  /** Update the bottom scrolling Hadith ticker strip. */
  setTickerRgba(rgba, stripW, stripH, chunkWidth) {
    if (!rgba) {
      this.ticker = null;
      return;
    }
    this.ticker = compileRgbaTicker(rgba, stripW, stripH, chunkWidth);
  }

  _compositeFrame(frame) {
    const w = this.width;
    const h = this.height;
    const uOff = this.ySize;
    const vOff = this.ySize + this.uvSize;

    // 1. Draw scrolling ticker at the bottom (from Left to Right: -chunkW + mod(t*28, chunkW))
    const tk = this.ticker;
    if (tk && tk.stripH <= h && tk.chunkWidth > w) {
      const sh = tk.stripH;
      const sw = tk.stripW;
      const cw = tk.chunkWidth;
      // Left-to-right scroll: x offset in strip decreases by 28px/sec
      const shift = Math.floor((this.frameCount * 28) / this.fps) % cw;
      const srcX = ((cw - shift) % cw) & ~1; // even pixel alignment for YUV420p
      const startY = (h - sh) & ~1;

      for (let r = 0; r < sh; r++) {
        const srcStart = r * sw + srcX;
        const dstStart = (startY + r) * w;
        tk.yPlane.copy(frame, dstStart, srcStart, srcStart + w);
      }
      const uvW = w >> 1;
      const uvSw = sw >> 1;
      const uvSrcX = srcX >> 1;
      const uvSh = sh >> 1;
      const uvStartY = startY >> 1;
      for (let r = 0; r < uvSh; r++) {
        const srcStart = r * uvSw + uvSrcX;
        const dstStart = (uvStartY + r) * uvW;
        tk.uPlane.copy(frame, uOff + dstStart, srcStart, srcStart + uvW);
        tk.vPlane.copy(frame, vOff + dstStart, srcStart, srcStart + uvW);
      }
    }

    // 2. Alpha-blend the live overlay (Surah banner, Brand badge, Mecca/Egypt clocks, Up-Next pill)
    const ov = this.overlay;
    if (ov && ov.width === w && ov.height === h) {
      const { yCount, yIdx, yPre, yInv, uvCount, uvIdx, uPre, vPre, uvInv } = ov;
      for (let i = 0; i < yCount; i++) {
        const p = yIdx[i];
        frame[p] = (yPre[i] + frame[p] * yInv[i]) >> 8;
      }
      for (let i = 0; i < uvCount; i++) {
        const p = uvIdx[i];
        const up = uOff + p;
        const vp = vOff + p;
        const inv = uvInv[i];
        frame[up] = (uPre[i] + frame[up] * inv) >> 8;
        frame[vp] = (vPre[i] + frame[vp] * inv) >> 8;
      }
    }
    this.frameCount++;
  }

  _kill() {
    this.gen++;
    const c = this.child;
    this.child = null;
    if (c) {
      try { c.kill("SIGKILL"); } catch { /* ignore */ }
    }
  }

  _start() {
    if (this.stopped || !this.sink || !this.source) return;
    this._kill();
    clearTimeout(this.restartTimer);
    const gen = this.gen;
    const sink = this.sink;
    const { path, isImage } = this.source;
    const { width: w, height: h, fps } = this;

    const input = isImage
      ? ["-re", "-loop", "1", "-framerate", String(fps), "-i", path]
      : ["-re", "-stream_loop", "-1", "-i", path];
    const args = [
      "-hide_banner", "-loglevel", "error", "-nostdin",
      ...input,
      "-an",
      "-vf", `fps=${fps},scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,format=yuv420p`,
      "-f", "rawvideo", "-pix_fmt", "yuv420p", "pipe:1"
    ];
    const child = spawn(this.ffmpeg, args, { stdio: ["ignore", "pipe", "pipe"] });
    this.child = child;
    // new decoder -> drop any half-written frame of the old one
    this.frameBuf = null;
    this.filled = 0;

    child.stderr.on("data", (d) => {
      if (gen === this.gen) this.log(`[BG] ${d.toString().trim().slice(-200)}`);
    });

    child.stdout.on("data", (chunk) => {
      if (gen !== this.gen || this.sink !== sink) return;
      let off = 0;
      while (off < chunk.length) {
        if (!this.frameBuf) {
          this.frameBuf = Buffer.allocUnsafe(this.frameSize);
          this.filled = 0;
        }
        const n = Math.min(chunk.length - off, this.frameSize - this.filled);
        chunk.copy(this.frameBuf, this.filled, off, off + n);
        this.filled += n;
        off += n;
        if (this.filled === this.frameSize) {
          const frame = this.frameBuf;
          this.frameBuf = null;
          this.filled = 0;
          this._compositeFrame(frame);
          if (!sink.write(frame)) {
            child.stdout.pause();
            sink.once("drain", () => { if (gen === this.gen) child.stdout.resume(); });
          }
        }
      }
    });

    child.on("close", () => {
      if (gen !== this.gen || this.stopped) return;
      // decoder died on its own (bad file / network): retry shortly
      this.child = null;
      this.restartTimer = setTimeout(() => this._start(), 2000);
    });
    child.on("error", (e) => this.log(`❌ مشغل الخلفية: ${e.message}`));
  }
}
