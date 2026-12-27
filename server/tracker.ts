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
  /** The last altitude that made sense, and where it was. Missing in tracks saved before this was checked. */
  sure?: { t: number; lat: number; lon: number; alt: number } | null
  /** The latest altitudes. Runs are found in their median, so a short blip can't start or split one. */
  recent?: number[]
}

export const newTrack = (): Track => ({
  phase: 'unknown', anchor: null, lastT: 0, hi: null, lo: null, pending: leg(), current: null, runs: 0,
})

/** Phones sometimes report an altitude 80 m off for a second. The ground doesn't do that: you can only drop as far as you travel along a cliff. */
function altitude(track: Track, fix: Fix): number | null {
  if (fix.alt === null) return null
  const { sure } = track
  if (sure && fix.t - sure.t < GAP && Math.abs(fix.alt - sure.alt) > 10 + distance(sure, fix) * 1.2 + ((fix.t - sure.t) / 1000) * 1.5) return null
  track.sure = { t: fix.t, lat: fix.lat, lon: fix.lon, alt: fix.alt }
  track.recent = [...(track.recent ?? []), fix.alt].slice(-5)
  return fix.alt
}
const median = (all: number[]) => [...all].sort((a, b) => a - b)[all.length >> 1]!


/** Applies one fix. `finished` is set when it completes a run, `alt` is the altitude if it can be trusted. */
export function advance(track: Track, fix: Fix): { accepted: boolean; finished: Run | null; alt: number | null } {
  const no = { accepted: false, finished: null, alt: null }
  if (fix.t <= track.lastT) return no
  if (fix.accuracy !== null && fix.accuracy > MAX_ACCURACY) return no

  if (!track.anchor || fix.t - track.lastT > GAP) {
    const finished = closeRun(track)
    Object.assign(track, { phase: 'unknown', anchor: fix, lastT: fix.t, pending: leg() })
    track.sure = null
    track.recent = []
    track.hi = track.lo = altitude(track, fix)
    return { accepted: true, finished, alt: track.hi }
  }

  const step = distance(track.anchor, fix)
  if (step - STEP > MAX_SPEED * ((fix.t - track.lastT) / 1000)) return no
  track.lastT = fix.t
  const real = altitude(track, fix)
  if (step < STEP) return { accepted: true, finished: null, alt: real }

  const dt = (fix.t - track.anchor.t) / 1000
  const implied = step / dt
  const speed = fix.speed !== null && fix.speed >= 0 && fix.speed <= MAX_SPEED ? fix.speed : Math.min(implied, MAX_SPEED)
  track.anchor = fix
  const { pending } = track
  pending.distance += step
  if (implied > 0.5) pending.time += dt
  pending.maxSpeed = Math.max(pending.maxSpeed, speed)
  if (track.phase === 'down') addTo(track.current!, { distance: step, time: implied > 0.5 ? dt : 0, maxSpeed: speed })

  if (real === null) return { accepted: true, finished: null, alt: null }
  const alt = median(track.recent!)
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
  return { accepted: true, finished, alt: real }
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
  // The median runs a moment behind, so the last few metres are still missing when tracking stops on the way down.
  const rest = track.lo !== null && track.sure ? track.lo - track.sure.alt : 0
  if (rest > 0) { run.vertical += Math.min(TURN, rest); track.lo = track.sure!.alt; track.pending = leg() }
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
