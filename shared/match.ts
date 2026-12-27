import type { Lift, Piste } from './types.js'

type Point = { lat: number; lon: number }

/** Metres from a point to a line of [lat, lon] pairs. Flat maths is fine at this size. */
export function offLine(p: Point, line: [number, number][]) {
  const ky = 111_195, kx = ky * Math.cos((p.lat * Math.PI) / 180)
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const ax = (line[i - 1]![1] - p.lon) * kx, ay = (line[i - 1]![0] - p.lat) * ky
    const dx = (line[i]![1] - line[i - 1]![1]) * kx, dy = (line[i]![0] - line[i - 1]![0]) * ky
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy))
  }
  return best
}

/** The pistes or lifts a track followed, longest first. Off-piste stretches match nothing. */
export function follow<T extends Piste | Lift>(points: Point[], lines: T[], within: number, share: number): T[] {
  const step = Math.max(1, Math.floor(points.length / 40))
  const some = points.filter((_, i) => i % step === 0)
  if (!some.length) return []
  const lat = some.map((p) => p.lat), lon = some.map((p) => p.lon), pad = 0.002
  const n = Math.max(...lat) + pad, s = Math.min(...lat) - pad, e = Math.max(...lon) + pad * 2, w = Math.min(...lon) - pad * 2
  const near = lines.filter((l) => l.line.some(([a, o]) => a < n && a > s && o < e && o > w) || l.line.length < 4)
  const hits = new Map<string, { count: number; best: T }>()
  for (const p of some) {
    let best: T | null = null, d = within
    for (const l of near) { const o = offLine(p, l.line); if (o < d) { d = o; best = l } }
    if (!best) continue
    // One piste is often several pieces with the same name.
    const key = best.name ?? `#${near.indexOf(best)}`
    const hit = hits.get(key)
    if (hit) hit.count++
    else hits.set(key, { count: 1, best })
  }
  return [...hits.values()].filter((h) => h.count >= some.length * share).sort((a, b) => b.count - a.count).map((h) => h.best)
}
export const pistesOf = (points: Point[], pistes: Piste[]) => follow(points, pistes, 40, 0.15)
/** One ride can be two lifts straight after each other. In the order they were ridden. */
export function liftsOf(points: Point[], lifts: Lift[]) {
  const first = points[0]
  return first ? follow(points, lifts, 60, 0.25).sort((a, b) => offLine(first, a.line) - offLine(first, b.line)) : []
}
