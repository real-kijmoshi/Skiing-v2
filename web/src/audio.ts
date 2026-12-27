let ctx: AudioContext | null = null
let music: GainNode | null = null
const holds = new Set<string>()

/** Browsers only allow sound after a tap, so call this from a click handler first. */
export function audio() {
  if (!ctx) {
    ctx = new AudioContext()
    music = ctx.createGain()
    music.connect(ctx.destination)
  }
  if (ctx.state !== 'running') void ctx.resume()
  return { ctx, music: music! }
}

/** Turns the music down while something is speaking. */
export function duck(who: string, on: boolean) {
  on ? holds.add(who) : holds.delete(who)
  if (ctx && music) music.gain.setTargetAtTime(holds.size ? 0.15 : 1, ctx.currentTime, on ? 0.05 : 0.4)
}

export function beep(freq: number, length = 0.09) {
  const { ctx } = audio()
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.15, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start()
  osc.stop(ctx.currentTime + length)
}
