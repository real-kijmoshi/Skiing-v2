import type { Fix, Phase, Run, Stats } from '../shared/types.js'
import { distance } from '../shared/geo.js'

/** Altitude change that turns "wobble" into "skiing down" or "riding up". */
const TURN = 30
/** Movement below this is treated as GPS jitter. */
const STEP = 8
const MAX_ACCURACY = 50
/** 160 km/h: anything faster is a GPS glitch. */
const MAX_SPEED = 45
/** After this long without fixes we can't know what happened in between. */
const GAP = 5 * 60_000

interface Leg { distance: number; time: number; maxSpeed: number }
const leg = (): Leg => ({ distance: 0, time: 0, maxSpeed: 0 })

/**
 * Splits a stream of GPS fixes into lift rides and runs using altitude hysteresis.
 * `pending` is what happened since the last extreme altitude: it belongs to the current
 * leg if the direction continues, or to the next one if it reverses (e.g. the lift queue).
 */
export interface Track {
  phase: Phase
  anchor: Fix | null
  lastT: number
  /** Highest and lowest altitude of the current leg; null until a fix has an altitude. */
  hi: number | null
  lo: number | null
  pending: Leg
  current: Run | null
  runs: number
}

export const newTrack = (): Track => ({
  phase: 'unknown', anchor: null, lastT: 0, hi: null, lo: null, pending: leg(), current: null, runs: 0,
})

/** Applies one fix. `finished` is set when it completes a run. */
export function advance(track: Track, fix: Fix): { accepted: boolean; finished: Run | null } {
  const no = { accepted: false, finished: null }
  if (fix.t <= track.lastT) return no
  if (fix.accuracy !== null && fix.accuracy > MAX_ACCURACY) return no

  if (!track.anchor || fix.t - track.lastT > GAP) {
    const finished = closeRun(track)
    Object.assign(track, { phase: 'unknown', anchor: fix, lastT: fix.t, pending: leg() })
    track.hi = track.lo = fix.alt
    return { accepted: true, finished }
  }

  const step = distance(track.anchor, fix)
  if (step - STEP > MAX_SPEED * ((fix.t - track.lastT) / 1000)) return no
  track.lastT = fix.t
  if (step < STEP) return { accepted: true, finished: null }

  const dt = (fix.t - track.anchor.t) / 1000
  const implied = step / dt
  const speed = fix.speed !== null && fix.speed >= 0 && fix.speed <= MAX_SPEED ? fix.speed : Math.min(implied, MAX_SPEED)
  track.anchor = fix
  const { pending } = track
  pending.distance += step
  if (implied > 0.5) pending.time += dt
  pending.maxSpeed = Math.max(pending.maxSpeed, speed)
  if (track.phase === 'down') addTo(track.current!, { distance: step, time: implied > 0.5 ? dt : 0, maxSpeed: speed })

  const alt = fix.alt
  if (alt === null) return { accepted: true, finished: null }
  track.hi ??= alt
  track.lo ??= alt

  let finished: Run | null = null
  if (track.phase !== 'down' && alt <= track.hi - TURN) {
    track.phase = 'down'
    track.runs++
    track.current = {
      n: track.runs, startedAt: Math.round(fix.t - pending.time * 1000), endedAt: fix.t,
      distance: 0, vertical: track.hi - alt, maxSpeed: 0, skiTime: 0,
    }
    addTo(track.current, pending)
    track.lo = alt
    track.pending = leg()
  } else if (track.phase !== 'up' && alt >= track.lo + TURN) {
    finished = closeRun(track)
    track.phase = 'up'
    track.hi = alt
    track.pending = leg()
  } else if (track.phase === 'down') {
    if (alt < track.lo) {
      track.current!.vertical += track.lo - alt
      track.current!.endedAt = fix.t
      track.lo = alt
      track.pending = leg()
    }
  } else if (alt > track.hi) {
    track.hi = alt
    track.pending = leg()
  }
  if (track.phase === 'unknown') track.lo = Math.min(track.lo, alt)
  return { accepted: true, finished }
}

function addTo(run: Run, l: Leg) {
  run.distance += l.distance
  run.skiTime += l.time
  run.maxSpeed = Math.max(run.maxSpeed, l.maxSpeed)
}

/** Ends the current run, handing back the flat bit after its lowest point (usually the lift queue). */
export function closeRun(track: Track): Run | null {
  const run = track.current
  if (!run) return null
  run.distance = Math.max(0, run.distance - track.pending.distance)
  run.skiTime = Math.max(0, run.skiTime - track.pending.time)
  track.current = null
  track.phase = 'unknown'
  track.pending = leg()
  track.hi = track.lo
  return run
}

export function totals(runs: Run[]): Omit<Stats, 'jumps' | 'bestAir'> {
  return {
    runs: runs.length,
    distance: runs.reduce((s, r) => s + r.distance, 0),
    vertical: runs.reduce((s, r) => s + r.vertical, 0),
    maxSpeed: runs.reduce((s, r) => Math.max(s, r.maxSpeed), 0),
    skiTime: runs.reduce((s, r) => s + r.skiTime, 0),
  }
}
