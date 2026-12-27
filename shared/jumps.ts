/** In free fall an accelerometer reads close to 0 g. A jump is at least 0.3 s of that, then a landing. */
export class JumpDetector {
  private since: number | null = null
  private pending: { start: number; air: number; end: number } | null = null

  /** Feed the acceleration including gravity (m/s²) and time in ms. Returns airtime in seconds on landing. */
  feed(g: number, t: number): { t: number; air: number } | null {
    if (g < 4) {
      this.since ??= t
      this.pending = null
      return null
    }
    if (this.since !== null) {
      const air = (t - this.since) / 1000
      if (air >= 0.3 && air <= 4) this.pending = { start: this.since, air, end: t }
      this.since = null
    }
    if (!this.pending) return null
    const { start, air, end } = this.pending
    if (t - end > 300) { this.pending = null; return null }
    if (g < 15) return null
    this.pending = null
    return { t: Math.round(start), air: Math.round(air * 100) / 100 }
  }
}
