import { distance } from '@shared/geo'
import type { Fix, Visit } from '@shared/types'
import { between } from './timeline'

/** Closer than this, two tracks are on the same piste. */
const SAME = 60

/**
 * Who could be raced on this run, you first, each with their runs down the same piste, fastest first.
 * A piste often belongs to several ways down, so the fastest run may share too little and the next one is tried. Much shorter runs come last.
 */
export function rivals(visits: Visit[], pistes: string[], me: number, run: { dayId: number; userId: number; n: number; distance: number }, most = 5): Visit[][] {
  const names = new Set(pistes.map((p) => p.toLowerCase())), by = new Map<number, Visit[]>()
  const pace = (v: Visit) => v.distance / Math.max(1, v.endedAt - v.startedAt), long = (v: Visit) => v.distance > run.distance * 0.7, same = (v: Visit) => v.pistes.filter((p) => names.has(p.toLowerCase())).length
  for (const v of visits) if (same(v) && !(v.dayId === run.dayId && v.userId === run.userId && v.n === run.n)) by.set(v.userId, [...(by.get(v.userId) ?? []), v])
  for (const [id, list] of by) by.set(id, list.sort((a, b) => Number(long(b)) - Number(long(a)) || pace(b) - pace(a)).slice(0, 8))
  return [...by.values()].sort((a, b) => Number(b[0]!.userId === me) - Number(a[0]!.userId === me) || pace(b[0]!) - pace(a[0]!)).slice(0, most)
}

export interface Race {
  /** Where the other one was, as long after the start as you are at `t`. */
  at(t: number): Fix
  /** Seconds you are ahead at that point of the piste. Behind is negative. */
  lead(t: number): number
  /** The part both skied, in your time. */
  from: number; to: number
}
/** Lets two runs start together where both were on the same way. Null if they hardly share one. */
export function race(mine: Fix[], theirs: Fix[]): Race | null {
  if (mine.length < 2 || theirs.length < 2) return null
  // The time at which they passed nearest to each of your points. Nobody skis back up, so it only goes forward.
  const passed: { t: number; other: number; d: number }[] = []
  let k = 0
  for (const p of mine) {
    let best = Infinity, t = 0, at = k, outside = false
    for (let i = k; i < theirs.length - 1; i++) {
      const q = nearest(p, theirs[i]!, theirs[i + 1]!)
      if (q.d < best) { best = q.d; t = q.t; at = i; outside = (i === 0 && q.k < 0) || (i === theirs.length - 2 && q.k > 1) }
      // Far past the best place, a loop of the piste could come near again.
      else if (best < SAME && q.d > SAME * 4) break
    }
    if (best < SAME) k = at
    // Before they started or after they stopped there is nothing to compare, however near it is.
    passed.push({ t: p.t, other: t, d: outside ? Infinity : best })
  }
  const both = passed.filter((p) => p.d < SAME), a = both[0], b = both.at(-1)
  if (!a || !b || b.t - a.t < 15_000 || b.other - a.other < 15_000 || both.length < passed.filter((p) => p.t >= a.t && p.t <= b.t).length * 0.6) return null
  let long = 0
  for (let i = 1; i < mine.length; i++) if (mine[i]!.t > a.t && mine[i]!.t <= b.t) long += distance(mine[i - 1]!, mine[i]!)
  // A race over the first bend only would be over before it began.
  if (long < Math.max(200, Math.min(length(mine), length(theirs)) * 0.5)) return null
  return {
    from: a.t, to: b.t,
    at: (t) => between(theirs, Math.max(theirs[0]!.t, Math.min(theirs.at(-1)!.t, a.other + t - a.t))),
    lead: (t) => {
      const q = Math.max(a.t, Math.min(b.t, t)), i = Math.max(1, both.findIndex((p) => p.t >= q)), x = both[i - 1]!, y = both[i] ?? x
      const other = x.other + (y.other - x.other) * (y.t > x.t ? (q - x.t) / (y.t - x.t) : 0)
      return (other - a.other - (q - a.t)) / 1000
    },
  }
}
const length = (pts: Fix[]) => { let d = 0; for (let i = 1; i < pts.length; i++) d += distance(pts[i - 1]!, pts[i]!); return d }
function nearest(p: Fix, a: Fix, b: Fix) {
  const s = Math.cos((p.lat * Math.PI) / 180), x = (b.lon - a.lon) * s, y = b.lat - a.lat, u = (p.lon - a.lon) * s, v = p.lat - a.lat, l = x * x + y * y
  const raw = l ? (u * x + v * y) / l : 0, k = Math.max(0, Math.min(1, raw))
  return { d: Math.hypot(u - x * k, v - y * k) * 111_195, t: a.t + (b.t - a.t) * k, k: raw }
}
/** "2.4 s ahead of Alex" */
export function leadText(lead: number, who: string) {
  const s = Math.abs(lead)
  return s < 0.5 ? `Side by side with ${who}` : `${s < 10 ? s.toFixed(1) : Math.round(s)} s ${lead > 0 ? 'ahead of' : 'behind'} ${who}`
}
