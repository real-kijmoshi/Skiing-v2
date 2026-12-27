import { heightAt, type Terrain } from '@shared/terrain'

export interface Point { lat: number; lon: number; alt: number | null }
export interface View { lat: number; lon: number; heading: number; pitch: number; distance: number; /** Height of the point it looks at. */ ground: number; /** Moves the picture down, in points. */ drop: number }
export interface Frame { width: number; height: number; top: number; right: number; bottom: number; left: number }

/** Apple Maps shows about 30 degrees from the bottom to the top of the screen. */
const HALF = Math.tan((15 * Math.PI) / 180)
const NORTH = 111_195
const rad = (d: number) => (d * Math.PI) / 180

/** Where a point lands on the screen, in points, seen by a tilted camera aimed at `v`. */
export function project(p: Point, v: View, width: number, height: number) {
  const h = rad(v.heading), t = rad(v.pitch)
  const e = (p.lon - v.lon) * NORTH * Math.cos(rad(v.lat)), n = (p.lat - v.lat) * NORTH, u = (p.alt ?? v.ground) - v.ground
  const ahead = e * Math.sin(h) + n * Math.cos(h)
  const depth = v.distance + ahead * Math.sin(t) - u * Math.cos(t)
  const scale = height / 2 / (Math.max(1, depth) * HALF)
  return { x: width / 2 + (e * Math.cos(h) - n * Math.sin(h)) * scale, y: height / 2 + v.drop - (ahead * Math.cos(t) + u * Math.sin(t)) * scale, depth }
}

export const groundOf = (points: Point[]) => {
  const alts = points.flatMap((p) => p.alt ?? [])
  return alts.length ? alts.reduce((a, b) => a + b, 0) / alts.length : 0
}

/** Looks up the mountain, from the lowest point towards the highest, with everything inside the free part of the screen. */
export function frame(all: Point[], f: Frame, pitch = 55, turn = 0): View {
  const points = all.filter((_, i) => i % Math.ceil(all.length / 120) === 0 || i === all.length - 1)
  const known = points.filter((p) => p.alt !== null)
  let low = known[0], high = known[0]
  for (const p of known) { if (p.alt! < low!.alt!) low = p; if (p.alt! > high!.alt!) high = p }
  const lat = points.reduce((a, p) => a + p.lat, 0) / points.length, lon = points.reduce((a, p) => a + p.lon, 0) / points.length
  const heading = low && high && high.alt! - low.alt! > 60
    ? (Math.atan2((high.lon - low.lon) * Math.cos(rad(lat)), high.lat - low.lat) * 180 / Math.PI + turn + 360) % 360 : turn
  const v: View = { lat, lon, heading, pitch, distance: 6000, ground: groundOf(points), drop: 0 }
  const w = f.width - f.left - f.right, hgt = f.height - f.top - f.bottom
  for (let i = 0; i < 18; i++) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of points) { const s = project(p, v, f.width, f.height); x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y) }
    const metres = (v.distance * HALF * 2) / f.height
    const right = ((x0 + x1) / 2 - f.left - w / 2) * metres, ahead = -((y0 + y1) / 2 - f.top - hgt / 2) * metres / Math.cos(rad(pitch))
    const h = rad(heading)
    v.lat += (ahead * Math.cos(h) - right * Math.sin(h)) / NORTH * 0.8
    v.lon += (ahead * Math.sin(h) + right * Math.cos(h)) / (NORTH * Math.cos(rad(lat))) * 0.8
    v.distance = Math.max(1800, Math.min(60_000, v.distance * Math.min(2, Math.max(0.5, Math.max((x1 - x0) / w, (y1 - y0) / hgt))) ** 0.8))
  }
  return v
}

/** Whether the camera sees this point, or a ridge stands in front of it. */
export function sees(v: View, t: Terrain, lat: number, lon: number) {
  const h = rad(v.heading), p = rad(v.pitch), across = NORTH * Math.cos(rad(v.lat)), back = Math.sin(p) * v.distance
  const eye = { lat: v.lat - (Math.cos(h) * back) / NORTH, lon: v.lon - (Math.sin(h) * back) / across, alt: v.ground + Math.cos(p) * v.distance }
  const alt = heightAt(t, lat, lon) + 20
  for (let i = 1; i < 40; i++) {
    const k = (i / 40) ** 2 * 0.85, y = lat + (eye.lat - lat) * k, x = lon + (eye.lon - lon) * k
    if (y > t.north || y < t.south || x < t.west || x > t.east) return true
    if (heightAt(t, y, x) > alt + (eye.alt - alt) * k) return false
  }
  return true
}

/** The height on the screen of the ridge against the sky: its top, and its average across the middle. */
export function skyline(v: View, t: Terrain, width: number, height: number): { top: number; mean: number } {
  const tops = new Array<number>(12).fill(height), step = Math.max(1, Math.round(t.width / 50))
  for (let j = 2; j < t.height; j += step) for (let i = 2; i < t.width; i += step) {
    const s = project({ lat: t.north - ((j + 0.5) / t.height) * (t.north - t.south), lon: t.west + ((i + 0.5) / t.width) * (t.east - t.west), alt: t.heights[j * t.width + i]! }, v, width, height)
    const k = Math.floor((s.x / width) * 12)
    if (s.depth > 500 && k >= 0 && k < 12 && s.y < tops[k]!) tops[k] = s.y
  }
  return { top: Math.min(...tops), mean: tops.reduce((a, b) => a + b, 0) / 12 }
}

/** Tries a few places to stand and takes the one that sees the most of the track, with the ridge near `ridge` on the screen. */
export function compose(all: Point[], t: Terrain, f: Frame, ridge: number): View {
  const points = all.map((p) => ({ lat: p.lat, lon: p.lon, alt: heightAt(t, p.lat, p.lon) }))
  const some = points.filter((_, i) => i % Math.ceil(points.length / 40) === 0)
  let best: View | null = null, most = -Infinity
  for (const turn of [0, -35, 35, -70, 70, -110, 110, 180]) for (const pitch of [80, 75, 70, 64]) {
    const v = frame(points, f, pitch, turn)
    const low = Math.max(...some.map((p) => project(p, v, f.width, f.height).y))
    // Slides the whole picture until the ridge is where the design wants it, as far as the track allows.
    const flat = skyline(v, t, f.width, f.height)
    v.drop = Math.max(-90, Math.min(ridge - flat.mean, f.height - f.bottom + 14 - low, 170))
    const sky = { top: flat.top + v.drop, mean: flat.mean + v.drop }
    const seen = some.filter((p) => sees(v, t, p.lat, p.lon)).length / some.length
    // A peak far above the average ridge would hide what stands behind it.
    const score = seen * 3 - Math.abs(sky.mean - ridge) / f.height * 11 - Math.max(0, ridge - f.height * 0.04 - sky.top) / f.height * 30 - Math.abs(turn) / 200
    if (score > most) { most = score; best = v }
  }
  return best!
}
