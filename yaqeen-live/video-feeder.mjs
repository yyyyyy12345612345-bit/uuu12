// video-feeder.mjs - Seamless background switching.
//
// Decodes the background (video loop or still image) to raw yuv420p frames and pipes them
// into the main encoder (fd 3). Switching the background = swapping the small decoder process;
// the main encoder (and therefore the YouTube/Kick/TikTok connection) is never restarted.
// Only whole frames are ever written, so the switch always lands on a frame boundary.
import { spawn } from "node:child_process";

export class VideoFeeder {
  constructor({ ffmpeg, width, height, fps = 25, log = () => {} }) {
    this.ffmpeg = ffmpeg;
    this.width = width;
    this.height = height;
    this.fps = fps;
    this.log = log;
    this.frameSize = (width * height * 3) / 2; // yuv420p
    this.sink = null;
    this.source = null; // { path, isImage }
    this.child = null;
    this.stopped = false;
    this.gen = 0; // generation counter - ignores output from replaced decoders
    this.frameBuf = null;
    this.filled = 0;
    this.restartTimer = null;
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
    this.sink = null;
    clearTimeout(this.restartTimer);
    this._kill();
  }

  /** Switch the background on the fly (applied at the next frame boundary). */
  setSource(path, isImage) {
    this.source = { path, isImage: !!isImage };
    if (this.sink) this._start();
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

    const input = isImage ? ["-loop", "1", "-framerate", String(fps), "-i", path] : ["-stream_loop", "-1", "-i", path];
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

