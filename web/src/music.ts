import { audio } from './audio'
import { Observable } from './emitter'

interface State { mode: 'off' | 'beat' | 'files'; playing: boolean; titles: string[]; index: number; error: string | null }

/** Plays your own audio files, or a generated beat that builds up as you speed up. */
class Music extends Observable<State> {
  private el: HTMLAudioElement | null = null
  private files: File[] = []
  private url = ''
  private timer = 0
  private step = 0
  private nextAt = 0
  private energy = 0
  private target = 0
  private noise: AudioBuffer | null = null

  constructor() { super({ mode: 'off', playing: false, titles: [], index: 0, error: null }) }

  setSpeed(ms: number) { this.target = Math.min(1, ms / 17) }

  load(files: File[]) {
    if (!files.length) return
    this.stop()
    this.files = files
    this.set({ mode: 'files', titles: files.map((f) => f.name.replace(/\.[^.]+$/, '')) })
    this.open(0)
  }

  private open(index: number) {
    const { ctx, music } = audio()
    if (!this.el) {
      this.el = new Audio()
      this.el.onended = () => this.skip(1)
      this.el.onplay = () => this.set({ playing: true })
      this.el.onpause = () => { if (this.state.mode === 'files') this.set({ playing: false }) }
      this.el.onerror = () => { if (this.state.mode === 'files') this.set({ playing: false, error: `This browser can't play ${this.state.titles[this.state.index]}.` }) }
      ctx.createMediaElementSource(this.el).connect(music)
      navigator.mediaSession?.setActionHandler('nexttrack', () => this.skip(1))
      navigator.mediaSession?.setActionHandler('previoustrack', () => this.skip(-1))
    }
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = URL.createObjectURL(this.files[index]!)
    this.el.src = this.url
    this.set({ index, error: null })
    if (navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title: this.state.titles[index] })
    this.el.play().catch(() => { /* onerror or onpause reports it */ })
  }

  skip(by: number) {
    if (this.files.length) this.open((this.state.index + by + this.files.length) % this.files.length)
  }

  toggle() {
    audio()
    if (this.state.mode === 'beat') return this.stop()
    if (!this.el || !this.files.length) return
    if (this.state.playing) this.el.pause()
    else void this.el.play().catch(() => {})
  }

  stop() {
    clearInterval(this.timer)
    this.set({ mode: this.files.length ? 'files' : 'off', playing: false })
    this.el?.pause()
  }

  startBeat() {
    this.el?.pause()
    clearInterval(this.timer)
    const { ctx } = audio()
    this.noise ??= (() => {
      const b = ctx.createBuffer(1, ctx.sampleRate / 10, ctx.sampleRate)
      const d = b.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      return b
    })()
    this.step = 0
    this.nextAt = ctx.currentTime + 0.1
    this.timer = window.setInterval(() => this.schedule(), 100)
    this.set({ mode: 'beat', playing: true, error: null })
  }

  private schedule() {
    const { ctx, music } = audio()
    if (this.nextAt < ctx.currentTime) this.nextAt = ctx.currentTime + 0.05
    while (this.nextAt < ctx.currentTime + 0.4) {
      this.energy += (this.target - this.energy) * 0.04
      this.play(ctx, music, this.nextAt, this.step++)
      this.nextAt += 60 / (92 + this.energy * 36) / 4
    }
  }

  private play(ctx: AudioContext, out: AudioNode, t: number, step: number) {
    const e = this.energy
    const beat = step % 16
    const root = [45, 41, 48, 43][Math.floor(step / 32) % 4]! // A F C G
    const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)
    const tone = (type: OscillatorType, freq: number, vol: number, len: number, to = freq, cutoff = 8000) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter()
      o.type = type
      f.frequency.value = cutoff
      o.frequency.setValueAtTime(freq, t)
      if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + len)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, t + len)
      o.connect(f).connect(g).connect(out)
      o.start(t)
      o.stop(t + len + 0.02)
    }
    const hiss = (vol: number, len: number, freq: number) => {
      const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter()
      s.buffer = this.noise
      f.type = 'highpass'
      f.frequency.value = freq
      g.gain.setValueAtTime(vol, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + len)
      s.connect(f).connect(g).connect(out)
      s.start(t, 0, len)
    }
    if (e > 0.12 ? beat % 4 === 0 : beat === 0 || beat === 10) tone('sine', 130, 0.5, 0.22, 42)
    if (beat === 4 || beat === 12) hiss(0.12 + e * 0.1, 0.09, 1800)
    if (e > 0.25 ? beat % 2 === 0 : beat % 4 === 2) hiss(0.05 + e * 0.05, 0.03, 7000)
    if (beat % 4 === 0 || (e > 0.4 && beat % 2 === 0)) tone('sawtooth', hz(root - 12), 0.2, 0.2, undefined, 250 + e * 900)
    if (beat === 0) for (const n of [12, 19, 24]) tone('triangle', hz(root + n), 0.05, 1.6)
    if (e > 0.45) tone('square', hz(root + 24 + [0, 7, 12, 7, 3, 7, 12, 15][step % 8]!), 0.025 * e, 0.12, undefined, 2600)
  }
}
export const music = new Music()
