import type { DaySummary, Fix, Run, Stats } from '@shared/types'

export interface Leg { id: string; kind: 'run' | 'lift' | 'break'; run: Run | null; startedAt: number; endedAt: number; gain: number; points: Fix[] }

/** The day as it happened: runs from the server, with the lifts and breaks between them found in the track. */
export function timeline(trail: Fix[], runs: Run[]): Leg[] {
  const legs: Leg[] = []
  const between = (a: number, b: number) => trail.filter((p) => p.t >= a && p.t <= b)
  function gap(a: number, b: number) {
    const points = between(a, b)
    if (points.length < 2) return
    let low = points[0]!, from = low, to = low
    for (const p of points) {
      if (p.alt === null) continue
      if (low.alt === null || p.alt < low.alt) low = p
      if (p.alt - (low.alt ?? p.alt) > (to.alt ?? 0) - (from.alt ?? 0)) { from = low; to = p }
    }
    const gain = (to.alt ?? 0) - (from.alt ?? 0)
    if (gain >= 30) {
      if (from.t - a > 10 * 60_000) legs.push({ id: `b${a}`, kind: 'break', run: null, startedAt: a, endedAt: from.t, gain: 0, points: between(a, from.t) })
      climb(from.t, to.t)
    } else if (b - a > 10 * 60_000) legs.push({ id: `b${a}`, kind: 'break', run: null, startedAt: a, endedAt: b, gain: 0, points })
  }
  /** A climb with a long stop in it, such as lunch halfway up, is two lifts with a break between them. */
  function climb(a: number, b: number) {
    const points = between(a, b)
    let start = a, high = points[0]?.alt ?? 0, t = a
    const lift = (end: number, top: number) => {
      const part = between(start, end)
      legs.push({ id: `l${start}`, kind: 'lift', run: null, startedAt: start, endedAt: end, gain: top - (part[0]?.alt ?? top), points: part })
    }
    for (const p of points) {
      if (p.alt === null || p.alt < high + 5) continue
      if (p.t - t > 10 * 60_000) {
        if (t > start) lift(t, high)
        legs.push({ id: `b${t}`, kind: 'break', run: null, startedAt: t, endedAt: p.t, gain: 0, points: between(t, p.t) })
        start = p.t
      }
      high = p.alt
      t = p.t
    }
    lift(b, points.at(-1)?.alt ?? high)
  }
  let at = trail[0]?.t ?? 0
  for (const run of runs) {
    gap(at, run.startedAt)
    legs.push({ id: `r${run.n}`, kind: 'run', run, startedAt: run.startedAt, endedAt: run.endedAt, gain: 0, points: between(run.startedAt, run.endedAt) })
    at = run.endedAt
  }
  if (trail.length) gap(at, trail.at(-1)!.t)
  return legs
}

/** Metres skied down before a moment, counting the run in progress. */
export function fallen(legs: Leg[], at: Fix) {
  let sum = 0
  for (const l of legs) {
    if (!l.run || l.startedAt > at.t) continue
    if (l.endedAt <= at.t) sum += l.run.vertical
    else sum += Math.max(0, Math.min(l.run.vertical, (l.points.find((p) => p.alt !== null)?.alt ?? 0) - (at.alt ?? 0)))
  }
  return sum
}
/** A moment between two recorded points, so a replay moves instead of jumping. */
export function between(pts: Fix[], t: number): Fix {
  let a = 0, b = pts.length - 1
  while (b - a > 1) { const m = (a + b) >> 1; if (pts[m]!.t <= t) a = m; else b = m }
  const p = pts[a]!, q = pts[b]!, k = q.t > p.t ? Math.max(0, Math.min(1, (t - p.t) / (q.t - p.t))) : 0, f = (x: number, y: number) => x + (y - x) * k
  return { ...p, t: f(p.t, q.t), lat: f(p.lat, q.lat), lon: f(p.lon, q.lon), alt: p.alt === null || q.alt === null ? p.alt ?? q.alt : f(p.alt, q.alt), speed: f(p.speed ?? 0, q.speed ?? 0) }
}

/** Altitude without the blips of a second or two, for drawing. */
export function calm(points: Fix[]): Fix[] {
  const known = points.filter((p) => p.alt !== null)
  return known.map((p, i) => ({ ...p, alt: known.slice(Math.max(0, i - 2), i + 3).map((q) => q.alt!).sort((a, b) => a - b)[Math.min(2, (Math.min(known.length, i + 3) - Math.max(0, i - 2)) >> 1)]! }))
}

/** Seasons run from July to June. */
export function seasonOf(t: number) {
  const d = new Date(t), y = d.getFullYear() - (d.getMonth() < 6 ? 1 : 0)
  return `${y}/${String((y + 1) % 100).padStart(2, '0')}`
}
export function seasons(days: DaySummary[]) {
  const by = new Map<string, DaySummary[]>()
  for (const d of [...days].sort((a, b) => b.startedAt - a.startedAt)) by.set(seasonOf(d.startedAt), [...(by.get(seasonOf(d.startedAt)) ?? []), d])
  return [...by].map(([name, list]) => ({ name, days: list, total: sum(list.map((d) => d.mine)) }))
}
export const sum = (all: Stats[]): Stats => all.reduce((a, s) => ({
  runs: a.runs + s.runs, distance: a.distance + s.distance, vertical: a.vertical + s.vertical, skiTime: a.skiTime + s.skiTime, jumps: a.jumps + s.jumps,
  maxSpeed: Math.max(a.maxSpeed, s.maxSpeed), bestAir: Math.max(a.bestAir, s.bestAir),
}), { runs: 0, distance: 0, vertical: 0, skiTime: 0, jumps: 0, maxSpeed: 0, bestAir: 0 })
