// audio-feeder.mjs - Track-aware audio source for the live encoder.
//
// Decodes Quran tracks one by one (a small ffmpeg per track) into raw PCM and
// pipes them into the main encoder's stdin. Advantages over ffconcat:
//  - Node always knows the REAL current track -> exact on-screen title / progress
//  - nothing is pre-downloaded: no disk usage, no 60s download timeouts on big surahs
//  - a failing track is retried (resuming at the same second) then skipped, never restarts the cycle
//  - when the main encoder restarts (network drop / hot-swap) playback resumes at the same position
import { spawn } from "node:child_process";

const SAMPLE_RATE = 44100;
const BYTES_PER_SEC = SAMPLE_RATE * 2 * 2; // s16le stereo
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

// thread_queue_size صغير = الصوت اللي بيتبث فعلاً متأخر عن الـ feeder أقل من ثانية ونص،
// فاسم السورة/الشريط/الخلفية بيتبدلوا مع الصوت مش قبله بدقائق.
export const FEEDER_INPUT_ARGS = ["-f", "s16le", "-ar", String(SAMPLE_RATE), "-ac", "2", "-thread_queue_size", "32"];

export class AudioFeeder {
  /**
   * @param {{ffmpeg:string, tracks:{url:string,title?:string,sub?:string}[], cycle:boolean, log?:(s:string)=>void, onTrack?:(t:object,i:number)=>void}} opts
   * cycle=false -> play the list once then end the stream; cycle=true -> loop the list forever.
   */
  constructor({ ffmpeg, tracks, cycle = true, startIndex = 0, startOffset = 0, log = () => {}, onTrack = () => {} }) {
    this.ffmpeg = ffmpeg;
    this.tracks = tracks;
    this.cycle = cycle;
    this.log = log;
    this.onTrack = onTrack;

    this.index = Math.min(Math.max(0, startIndex | 0), Math.max(0, tracks.length - 1));
    this.announcedIndex = -1;
    this.offsetSec = Math.max(0, Number(startOffset) || 0); // resume offset inside the current track
    this.bytesThisTrack = 0;
    this.durationSec = 0;
    this.sink = null;
    this.stopped = false;
    this.running = false;
    this.child = null;
    this._sinkWaiters = [];
  }

  /** Live position, used for the overlay (title, progress, up-next). */
  getNow() {
    const t = this.tracks[this.index] || {};
    const elapsed = this.offsetSec + this.bytesThisTrack / BYTES_PER_SEC;
    const next = this.tracks.length > 1 ? this.tracks[(this.index + 1) % this.tracks.length] : null;
    return {
      index: this.index,
      track: t,
      next,
      elapsedSec: elapsed,
      durationSec: this.durationSec,
      percent: this.durationSec > 0 ? Math.min(100, (elapsed / this.durationSec) * 100) : 0
    };
  }

  /** Connect (or reconnect) to a freshly spawned encoder's stdin. */
  attach(stream) {
    this.sink = stream;
    stream.on("error", () => {}); // EPIPE when the encoder dies - handled via detach()
    for (const w of this._sinkWaiters.splice(0)) w();
    if (!this.running) this._run();
  }

  /** Encoder went away - pause; playback resumes from the same second on attach(). */
  detach() {
    this.sink = null;
    this._killChild();
  }

  stop() {
    this.stopped = true;
    this.sink = null;
    this._killChild();
    for (const w of this._sinkWaiters.splice(0)) w();
  }

  _killChild() {
    const c = this.child;
    if (c) {
      try { c.kill("SIGKILL"); } catch { /* ignore */ }
    }
  }

  _waitForSink() {
    return new Promise((resolve) => this._sinkWaiters.push(resolve));
  }

  async _run() {
    this.running = true;
    let consecutiveFailures = 0;
    try {
      while (!this.stopped) {
        if (!this.sink) {
          await this._waitForSink();
          continue;
        }
        const track = this.tracks[this.index];
        if (this.announcedIndex !== this.index) {
          this.announcedIndex = this.index;
          this.durationSec = 0;
          try { this.onTrack(track, this.index); } catch { /* ignore */ }
        }

        const result = await this._playTrack(track);
        if (this.stopped) break;
        if (result === "detached") continue; // encoder restarted: resume same track at offset

        if (result === "ok") {
          consecutiveFailures = 0;
        } else {
          consecutiveFailures++;
          this.log(`⚠️ تعذر تشغيل (${track.title || track.url}) - تخطي للتالية`);
          if (consecutiveFailures >= Math.max(3, this.tracks.length)) {
            this.log("⚠️ كل المصادر الصوتية فاشلة حالياً - إعادة المحاولة بعد 15 ثانية");
            consecutiveFailures = 0;
            await new Promise((r) => setTimeout(r, 15000));
          }
        }

        // advance
        this.offsetSec = 0;
        this.bytesThisTrack = 0;
        this.index++;
        if (this.index >= this.tracks.length) {
          if (!this.cycle) {
            // finished the whole list: close the stream so the encoder exits cleanly (code 0)
            try { this.sink?.end(); } catch { /* ignore */ }
            break;
          }
          this.index = 0;
        }
      }
    } finally {
      this.running = false;
    }
  }

  /** @returns {Promise<"ok"|"fail"|"detached">} */
  _playTrack(track) {
    return new Promise((resolve) => {
      const sink = this.sink;
      const args = [
        "-hide_banner", "-loglevel", "info", "-nostdin",
        ...(/^https?:/i.test(track.url)
          ? [
              "-user_agent", UA,
              "-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_at_eof", "0",
              "-reconnect_delay_max", "5", "-rw_timeout", "20000000"
            ]
          : []),
        ...(this.offsetSec > 1 ? ["-ss", this.offsetSec.toFixed(1)] : []),
        "-i", track.url,
        "-vn", "-sn", "-dn",
        "-f", "s16le", "-ar", String(SAMPLE_RATE), "-ac", "2", "pipe:1"
      ];
      const child = spawn(this.ffmpeg, args, { stdio: ["ignore", "pipe", "pipe"] });
      this.child = child;
      let settled = false;
      let stderrTail = "";
      const startOffset = this.offsetSec;
      const baseBytes = this.bytesThisTrack;
      let producedBytes = 0;

      const finish = (r) => {
        if (settled) return;
        settled = true;
        if (this.child === child) this.child = null;
        resolve(r);
      };

      child.stderr.on("data", (d) => {
        const s = d.toString();
        stderrTail = (stderrTail + s).slice(-600);
        if (!this.durationSec) {
          const m = s.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
          if (m) this.durationSec = (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]);
        }
      });

      child.stdout.on("data", (chunk) => {
        if (this.sink !== sink || !sink) return;
        producedBytes += chunk.length;
        this.bytesThisTrack = baseBytes + producedBytes;
        const ok = sink.write(chunk);
        if (!ok) {
          child.stdout.pause();
          sink.once("drain", () => child.stdout.resume());
        }
      });

      child.on("error", (e) => {
        this.log(`❌ خطأ في مشغل الصوت: ${e.message}`);
        finish("fail");
      });

      child.on("close", (code) => {
        if (this.stopped) return finish("fail");
        if (this.sink !== sink || !this.sink) {
          // encoder restarted while this track was playing -> remember where we were
          this.offsetSec = startOffset + producedBytes / BYTES_PER_SEC;
          this.bytesThisTrack = 0;
          return finish("detached");
        }
        if (code === 0) return finish("ok");

        // network dropped mid-track: resume from the same second (up to a few times) instead of skipping
        if (producedBytes > BYTES_PER_SEC * 5 && (track._retries = (track._retries || 0) + 1) <= 5) {
          this.offsetSec = startOffset + producedBytes / BYTES_PER_SEC;
          this.bytesThisTrack = 0;
          this.log(`🔁 انقطاع أثناء ${track.title || "التلاوة"} - استئناف من نفس الثانية`);
          return finish("detached");
        }
        track._retries = 0;
        if (stderrTail) this.log(`[Audio] ${stderrTail.trim().split(/\r?\n/).pop()}`);
        finish(producedBytes > BYTES_PER_SEC * 5 ? "ok" : "fail");
      });
    });
  }
}

