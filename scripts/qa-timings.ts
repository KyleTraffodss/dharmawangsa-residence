/**
 * Feed the timestamp of every frame actually presented by the render loop.
 * Never feed simulation dt: clamping to 1/60 here would conceal stalls.
 * No timers, DOM, I/O, identifiers or global state. One ring holds >15 min at 240 Hz.
 */
export class FrameProbe {
  private ring: Float64Array;
  private last = NaN;
  private count = 0;
  private elapsed = 0;
  private stalls = 0;
  private max = 0;

  constructor(capacity = 230400) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError('invalid frame capacity');
    this.ring = new Float64Array(Math.min(capacity, 500000));
  }
  /** Pause before focus loss, settings, backgrounding or an explicit loading interval. */
  pause() { this.last = NaN; }
  reset() { this.count = this.elapsed = this.stalls = this.max = 0; this.pause(); }
  sample(nowMs: number) {
    if (!Number.isFinite(nowMs)) { this.pause(); return; }
    if (!Number.isFinite(this.last)) { this.last = nowMs; return; }
    const interval = nowMs - this.last;
    if (interval <= 0) return;
    this.last = nowMs;
    this.ring[this.count++ % this.ring.length] = interval;
    this.elapsed += interval;
    this.max = Math.max(this.max, interval);
    if (interval > 100) this.stalls++;
  }
  /** Percentiles use nearest-rank on the most recent ring; totals cover the full run. */
  report() {
    const sorted = this.ring.slice(0, Math.min(this.count, this.ring.length)).sort();
    const percentile = (q: number) => sorted.length ? sorted[Math.ceil(q * sorted.length) - 1] : null;
    return {
      sampleCount: this.count, distributionCount: sorted.length,
      activeMs: this.elapsed, medianMs: percentile(.5), p95Ms: percentile(.95),
      slow100: this.stalls, maxMs: this.count ? this.max : null,
      fps: this.elapsed > 0 ? 1000 * this.count / this.elapsed : null
    };
  }
}
