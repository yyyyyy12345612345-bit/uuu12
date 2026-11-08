// audio-feeder.mjs - Real-time paced, duration-aware audio feeder for Yaqeen Live Studio.
//
// Why this is rock-solid:
//  1. Decodes each Reciter's Surah MP3 via a lightweight FFmpeg decoder into a bounded in-memory PCM queue (~4 MB max).
//  2. Measures the EXACT duration of each Reciter's Surah MP3 (from FFmpeg's Duration header + exact decoded PCM byte count).
//  3. Feeds raw PCM (s16le, 44100 Hz, stereo) into the main encoder's stdin at EXACT 1.0x wall-clock real-time speed
//     (176,400 bytes/sec = 7,056 bytes per 40ms frame), instead of dumping megabytes into the OS pipe ahead of time.
//  4. Advances to the next Surah (and triggers onTrack -> Surah banner + Background change) at the EXACT second
//     the current Surah's audio finishes playing on the stream!
//  5. During brief network handshakes between Surahs, emits silence frames so the main RTMP encoder never stalls.
import { spawn } from "node:child_process";

const SAMPLE_RATE = 44100;
const CHANNELS = 2;
const BYTES_PER_SAMPLE = 2; // s16le
export const BYTES_PER_SEC = SAMPLE_RATE * CHANNELS * BYTES_PER_SAMPLE; // 176,400 bytes/sec
const TICK_MS = 40; // 25 ticks/sec
const CHUNK_BYTES = (BYTES_PER_SEC * TICK_MS) / 1000; // 7,056 bytes per 40ms tick
const MAX_QUEUE_BYTES = BYTES_PER_SEC * 20; // buffer up to 20s of decoded PCM in RAM
const LOW_WATER_BYTES = BYTES_PER_SEC * 10; // resume child stdout when queue drops below 10s
const SILENCE_CHUNK = Buffer.alloc(CHUNK_BYTES);

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

// Small thread_queue_size because AudioFeeder already paces at exact 1.0x real-time
export const FEEDER_INPUT_ARGS = ["-f", "s16le", "-ar", String(SAMPLE_RATE), "-ac", String(CHANNELS), "-thread_queue_size", "8"];

export class AudioFeeder {
  /**
   * @param {{
   *   ffmpeg: string,
   *   tracks: {url:string,surahId?:number,title?:string,reciterId?:string,reciterName?:string,sub?:string,backgroundUrl?:string}[],
   *   cycle: boolean,
   *   startIndex?: number,
   *   startOffset?: number,
   *   log?: (s:string)=>void,
   *   onTrack?: (t:object,i:number)=>void
   * }} opts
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
    this.playedBytes = 0; // bytes actually sent to sink at real-time for the current track
    this.durationSec = 0; // exact duration of current reciter's surah in seconds
    this.sink = null;
    this.stopped = false;
    this.running = false;
    this.child = null;
    this._pacerTimer = null;
    this._sinkWaiters = [];
  }

  /** Live real-time position, used for the overlay (title, progress, remaining time, up-next). */
  getNow() {
    const t = this.tracks[this.index] || {};
    const elapsed = this.offsetSec + this.playedBytes / BYTES_PER_SEC;
    const dur = this.durationSec > 0 ? Math.max(this.durationSec, elapsed) : 0;
    const next = this.tracks.length > 1 ? this.tracks[(this.index + 1) % this.tracks.length] : null;
    return {
      index: this.index,
      track: t,
      next,
      elapsedSec: elapsed,
      durationSec: dur,
      remainingSec: dur > 0 ? Math.max(0, dur - elapsed) : 0,
      percent: dur > 0 ? Math.min(100, (elapsed / dur) * 100) : 0
    };
  }

  /** Connect (or reconnect) to a freshly spawned encoder's stdin. */
  attach(stream) {
    this.sink = stream;
    stream.on("error", () => {}); // EPIPE when encoder dies - handled via detach()
    for (const w of this._sinkWaiters.splice(0)) w();
    if (!this.running) this._run();
  }

  /** Encoder went away - pause; playback resumes from the exact played second on attach(). */
  detach() {
    this.sink = null;
    this._stopPacer();
    this._killChild();
  }

  stop() {
    this.stopped = true;
    this.sink = null;
    this._stopPacer();
    this._killChild();
    for (const w of this._sinkWaiters.splice(0)) w();
  }

  _stopPacer() {
    if (this._pacerTimer) {
      clearInterval(this._pacerTimer);
      this._pacerTimer = null;
    }
  }

  _killChild() {
    const c = this.child;
    this.child = null;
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
        if (!track) break;

        if (this.announcedIndex !== this.index) {
          this.announcedIndex = this.index;
          this.durationSec = 0;
          try { this.onTrack(track, this.index); } catch { /* ignore */ }
        }

        const result = await this._playTrackRealTime(track);
        if (this.stopped) break;
        if (result === "detached") continue; // encoder restarted: resume same track at exact played offset

        if (result === "ok") {
          consecutiveFailures = 0;
        } else {
          consecutiveFailures++;
          this.log(`⚠️ تعذر تشغيل (${track.title || track.url}) - الانتقال للسورة التالية`);
          if (consecutiveFailures >= Math.max(3, this.tracks.length)) {
            this.log("⚠️ كل المصادر الصوتية غير متاحة مؤقتاً - إعادة المحاولة بعد 10 ثوانٍ");
            consecutiveFailures = 0;
            await new Promise((r) => setTimeout(r, 10000));
          }
        }

        // Current Surah finished playing in real-time -> advance to next Surah
        this.offsetSec = 0;
        this.playedBytes = 0;
        this.index++;
        if (this.index >= this.tracks.length) {
          if (!this.cycle) {
            try { this.sink?.end(); } catch { /* ignore */ }
            break;
          }
          this.index = 0;
          // Force onTrack even if tracks.length === 1 and looping
          this.announcedIndex = -1;
        }
      }
    } finally {
      this._stopPacer();
      this.running = false;
    }
  }

  /**
   * Decodes `track` into a bounded PCM queue and drains it to `this.sink` at exact 1.0x real-time.
   * Resolves ONLY when the last decoded PCM byte has actually been sent at real-time!
   * @returns {Promise<"ok"|"fail"|"detached">}
   */
  _playTrackRealTime(track) {
    return new Promise((resolve) => {
      const sink = this.sink;
      if (!sink) return resolve("detached");

      const startOffset = this.offsetSec;
      this.playedBytes = 0;

      // Queue of decoded PCM buffers waiting to be sent at real-time
      const queue = [];
      let queueBytes = 0;
      let totalDecodedBytes = 0;
      let childPaused = false;
      let decoderDone = false;
      let decoderOk = false;
      let settled = false;
      let durationLogged = false;

      const pullBytes = (n) => {
        if (queueBytes === 0) return null;
        if (queueBytes <= n) {
          const out = queue.length === 1 ? queue[0] : Buffer.concat(queue, queueBytes);
          queue.length = 0;
          queueBytes = 0;
          return out;
        }
        const out = Buffer.allocUnsafe(n);
        let filled = 0;
        while (filled < n && queue.length > 0) {
          const head = queue[0];
          const take = Math.min(head.length, n - filled);
          head.copy(out, filled, 0, take);
          filled += take;
          if (take === head.length) {
            queue.shift();
          } else {
            queue[0] = head.subarray(take);
          }
        }
        queueBytes -= filled;
        return out;
      };

      const finish = (status) => {
        if (settled) return;
        settled = true;
        this._stopPacer();
        this._killChild();
        resolve(status);
      };

      // Spawn FFmpeg decoder (with auto-retry mid-stream if network drops before EOF)
      let retries = 0;
      const spawnDecoder = (seekSec) => {
        if (settled || this.stopped) return;
        const args = [
          "-hide_banner", "-loglevel", "info", "-nostdin",
          ...(/^https?:/i.test(track.url)
            ? [
                "-user_agent", UA,
                "-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_at_eof", "0",
                "-reconnect_delay_max", "5", "-rw_timeout", "20000000"
              ]
            : []),
          ...(seekSec > 0.5 ? ["-ss", seekSec.toFixed(2)] : []),
          "-i", track.url,
          "-vn", "-sn", "-dn",
          "-f", "wav", "-c:a", "pcm_s16le", "-ar", String(SAMPLE_RATE), "-ac", String(CHANNELS), "pipe:1"
        ];
        const child = spawn(this.ffmpeg, args, { stdio: ["ignore", "pipe", "pipe"] });
        this.child = child;
        childPaused = false;
        let stderrTail = "";
        let wavHeaderStripped = false;
        let headerBuf = Buffer.alloc(0);

        child.stderr.on("data", (d) => {
          stderrTail = (stderrTail + d.toString()).slice(-1200);
          if (!this.durationSec) {
            const m = stderrTail.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
            if (m) {
              this.durationSec = (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]);
              if (!durationLogged && this.durationSec > 0) {
                durationLogged = true;
                const mm = Math.floor(this.durationSec / 60);
                const ss = Math.round(this.durationSec % 60);
                this.log(`⏱️ مدة ${track.title || "التلاوة"} (${track.reciterName || ""}): ${mm}د و${ss}ث`);
              }
            }
          }
        });

        child.stdout.on("data", (chunk) => {
          if (settled || this.child !== child) return;
          if (!wavHeaderStripped) {
            headerBuf = headerBuf.length === 0 ? chunk : Buffer.concat([headerBuf, chunk]);
            const dataIdx = headerBuf.indexOf("data");
            if (dataIdx >= 0 && headerBuf.length >= dataIdx + 8) {
              wavHeaderStripped = true;
              chunk = headerBuf.subarray(dataIdx + 8);
              headerBuf = Buffer.alloc(0);
              if (chunk.length === 0) return;
            } else if (headerBuf.length > 512) {
              // Fallback if no WAV header found
              wavHeaderStripped = true;
              chunk = headerBuf;
              headerBuf = Buffer.alloc(0);
            } else {
              return;
            }
          }
          queue.push(chunk);
          queueBytes += chunk.length;
          totalDecodedBytes += chunk.length;
          if (queueBytes >= MAX_QUEUE_BYTES && !childPaused) {
            childPaused = true;
            child.stdout.pause();
          }
        });

        child.on("error", (e) => {
          if (settled || this.child !== child) return;
          this.log(`❌ خطأ في قارئ الصوت: ${e.message}`);
          decoderDone = true;
          decoderOk = totalDecodedBytes > BYTES_PER_SEC * 3;
        });

        child.on("close", (code) => {
          if (settled || this.child !== child) return;
          this.child = null;
          if (code === 0) {
            // Exact duration from actual decoded PCM bytes
            const exactDur = startOffset + totalDecodedBytes / BYTES_PER_SEC;
            if (exactDur > 1) this.durationSec = exactDur;
            decoderDone = true;
            decoderOk = totalDecodedBytes > BYTES_PER_SEC;
            return;
          }
          // Network dropped mid-track: resume decoding from the exact decoded second while queue keeps playing!
          const decodedSec = startOffset + totalDecodedBytes / BYTES_PER_SEC;
          if (totalDecodedBytes > BYTES_PER_SEC * 2 && retries < 5 && (!this.durationSec || decodedSec < this.durationSec - 2)) {
            retries++;
            this.log(`🔁 استئناف تحميل باقي ${track.title || "السورة"} من الثانية ${Math.floor(decodedSec)}...`);
            setTimeout(() => spawnDecoder(decodedSec), 800);
            return;
          }
          decoderDone = true;
          decoderOk = totalDecodedBytes > BYTES_PER_SEC * 3;
        });
      };

      spawnDecoder(startOffset);

      // Wall-clock real-time pacer: drains exactly BYTES_PER_SEC (176,400 B/s) into sink
      let wallStart = 0; // set as soon as first decoded audio arrives (or after 1.5s timeout)
      const launchTime = Date.now();
      let backpressured = false;

      this._pacerTimer = setInterval(() => {
        if (settled) return;
        if (this.sink !== sink || !this.sink) {
          // Encoder restarted: save exact played offset so next attach() resumes from this exact second
          this.offsetSec = startOffset + this.playedBytes / BYTES_PER_SEC;
          this.playedBytes = 0;
          return finish("detached");
        }
        if (backpressured) return;

        // Resume child stdout if queue drained below low water mark
        if (childPaused && queueBytes < LOW_WATER_BYTES && this.child) {
          childPaused = false;
          try { this.child.stdout.resume(); } catch { /* ignore */ }
        }

        // Wait briefly for initial audio bytes before starting wall-clock, emitting silence if connecting > 400ms
        if (!wallStart) {
          if (queueBytes >= CHUNK_BYTES * 3) {
            // 120ms prebuffer ready -> start real-time clock with 120ms lead
            wallStart = Date.now() - TICK_MS * 2;
          } else if (decoderDone) {
            return finish(decoderOk ? "ok" : "fail");
          } else if (Date.now() - launchTime > 400) {
            // Keep encoder alive with silence while HTTP connection opens
            sink.write(SILENCE_CHUNK);
            return;
          } else {
            return;
          }
        }

        const targetBytes = Math.floor(((Date.now() - wallStart) * BYTES_PER_SEC) / 1000);
        let due = targetBytes - this.playedBytes;
        // Align to 4-byte stereo sample boundary and cap burst per tick
        due = Math.min(due, CHUNK_BYTES * 4) & ~3;

        while (due >= CHUNK_BYTES) {
          if (queueBytes > 0) {
            const take = Math.min(due, CHUNK_BYTES, queueBytes) & ~3;
            if (take <= 0) break;
            const buf = pullBytes(take);
            if (!buf) break;
            this.playedBytes += buf.length;
            due -= buf.length;
            if (!sink.write(buf)) {
              backpressured = true;
              sink.once("drain", () => { backpressured = false; });
              break;
            }
          } else if (decoderDone) {
            // All decoded bytes of this Surah have now been played in real-time!
            return finish(decoderOk ? "ok" : "fail");
          } else {
            // Decoder temporarily lagging behind network: feed silence so stream doesn't stall
            sink.write(SILENCE_CHUNK);
            break;
          }
        }

        if (decoderDone && queueBytes === 0) {
          return finish(decoderOk ? "ok" : "fail");
        }
      }, TICK_MS);
    });
  }
}
