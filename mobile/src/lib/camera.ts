import { heightAt, type Terrain } from '@shared/terrain'

export interface Point { lat: number; lon: number; alt: number | null }
export interface View { lat: number; lon: number; heading: number; pitch: number; distance: number; /** Height of the point it looks at. */ ground: number; /** Moves the picture down, in points. */ drop: number }
export interface Frame { width: number; height: number; top: number; right: number; bottom: number; left: number }

/** Apple Maps shows about 30 degrees from the bottom to the top of the screen. */
const HALF = Math.tan((15 * Math.PI) / 180)
const NORTH = 111_195
const rad = (d: number) => { 'worklet'; return (d * Math.PI) / 180 }

/** Where a point lands on the screen, in points, seen by a tilted camera aimed at `v`. */
export function project(p: Point, v: View, width: number, height: number) {
  'worklet' // Signs follow the camera from the UI thread.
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

/** Behind and above a skier at a moment of their run, looking down the way they are going. `points` need times. */
export function chase(points: (Point & { t: number })[], t: number, land: Terrain, distance: number, pitch = 64): View {
  const at = (q: number) => { let i = points.findIndex((p) => p.t >= q); if (i < 0) i = points.length - 1; const b = points[i]!, a = points[Math.max(0, i - 1)]!, k = b.t > a.t ? Math.max(0, Math.min(1, (q - a.t) / (b.t - a.t))) : 0; return { lat: a.lat + (b.lat - a.lat) * k, lon: a.lon + (b.lon - a.lon) * k } }
  // The way ahead, evened out over most of a minute, so that turns don't shake the picture.
  const here = at(t), across = Math.cos(rad(here.lat)), end = points.at(-1)!.t, begin = points[0]!.t
  let e = 0, n = 0, lat = 0, lon = 0
  for (const s of [-24, -16, -8, 0, 8, 16, 24, 32]) { const mid = Math.max(begin, Math.min(end - 12_000, t + s * 1000)), a = at(mid - 10_000), b = at(mid + 22_000); e += (b.lon - a.lon) * across; n += b.lat - a.lat }
  for (const s of [-6, -3, 0, 3, 6]) { const p = at(t + s * 1000); lat += p.lat / 5; lon += p.lon / 5 }
  const heading = Math.abs(e) + Math.abs(n) < 1e-7 ? 0 : (Math.atan2(e, n) * 180 / Math.PI + 360) % 360
  // Where a ridge stands in between, it looks down over it.
  let v = lift({ lat, lon, heading, pitch, distance, ground: heightAt(land, lat, lon), drop: 0 }, land)
  while (v.pitch > 30 && !sees(v, land, here.lat, here.lon)) v = { ...v, pitch: v.pitch - 4 }
  return v
}
/** Somewhere between two cameras. */
export function blend(a: View, b: View, k: number): View {
  const f = (p: number, q: number) => p + (q - p) * k, by = ((b.heading - a.heading + 540) % 360) - 180
  return { lat: f(a.lat, b.lat), lon: f(a.lon, b.lon), heading: a.heading + by * k, pitch: f(a.pitch, b.pitch), distance: a.distance * (b.distance / a.distance) ** k, ground: f(a.ground, b.ground), drop: f(a.drop, b.drop) }
}

/** How much of the lower corners of the screen lies past the edge of the map, as a share of its size. */
export function beyond(v: View, t: Terrain, width: number, height: number) {
  const p = rad(v.pitch), h = rad(v.heading), k = (1 - (2 * v.drop) / height) * HALF
  const ahead = (-k * v.distance) / (Math.cos(p) + k * Math.sin(p)), side = ((v.distance + ahead * Math.sin(p)) * HALF * width) / height
  let out = 0
  for (const right of [-side, side]) {
    const y = (v.lat + (ahead * Math.cos(h) - right * Math.sin(h)) / NORTH - t.south) / (t.north - t.south), x = (v.lon + (ahead * Math.sin(h) + right * Math.cos(h)) / (NORTH * Math.cos(rad(v.lat))) - t.west) / (t.east - t.west)
    out = Math.max(out, 0.05 - y, y - 0.95, 0.05 - x, x - 0.95)
  }
  return out
}
/** Slides the mountain under a finger: whatever it holds stays below it. The camera keeps over the ground and out of it. */
export function slide(v: View, dx: number, dy: number, t: Terrain, height: number): View {
  const metres = (v.distance * HALF * 2) / height, h = rad(v.heading), right = -dx * metres, ahead = (dy * metres) / Math.max(0.36, Math.cos(rad(v.pitch)))
  const edge = 0.12, y = (t.north - t.south) * edge, x = (t.east - t.west) * edge
  const lat = Math.max(t.south + y, Math.min(t.north - y, v.lat + (ahead * Math.cos(h) - right * Math.sin(h)) / NORTH))
  const lon = Math.max(t.west + x, Math.min(t.east - x, v.lon + (ahead * Math.sin(h) + right * Math.cos(h)) / (NORTH * Math.cos(rad(v.lat)))))
  return lift({ ...v, lat, lon }, t)
}
/** Looks down more steeply where the camera would otherwise stand inside a mountain. */
export function lift(v: View, t: Terrain): View {
  let pitch = v.pitch
  for (; pitch > 20; pitch -= 2) {
    const h = rad(v.heading), back = Math.sin(rad(pitch)) * v.distance
    const lat = v.lat - (Math.cos(h) * back) / NORTH, lon = v.lon - (Math.sin(h) * back) / (NORTH * Math.cos(rad(v.lat)))
    if (lat > t.north || lat < t.south || lon < t.west || lon > t.east || heightAt(t, lat, lon) + 150 < v.ground + Math.cos(rad(pitch)) * v.distance) break
  }
  return pitch === v.pitch ? v : { ...v, pitch }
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
export function compose(all: Point[], t: Terrain, f: Frame, ridge: number, full = false): View {
  const points = all.map((p) => ({ lat: p.lat, lon: p.lon, alt: heightAt(t, p.lat, p.lon) }))
  const some = points.filter((_, i) => i % Math.ceil(points.length / 40) === 0)
  let best: View | null = null, most = -Infinity
  for (const turn of [0, -35, 35, -70, 70, -110, 110, 180]) for (const pitch of full ? [70, 64, 58, 52, 46] : [80, 75, 70, 64]) {
    const v = frame(points, f, pitch, turn)
    const low = Math.max(...some.map((p) => project(p, v, f.width, f.height).y))
    // Slides the whole picture until the ridge is where the design wants it, as far as the track allows.
    const flat = skyline(v, t, f.width, f.height)
    // On a full screen the track stands in the middle, and the sky takes no more than the title needs.
    v.drop = full ? Math.max(-80, Math.min(0, ridge + f.height * 0.1 - flat.mean)) : Math.max(-90, Math.min(ridge - flat.mean, f.height - f.bottom + 14 - low, 170))
    const sky = { top: flat.top + v.drop, mean: flat.mean + v.drop }
    const seen = some.filter((p) => sees(v, t, p.lat, p.lon)).length / some.length
    if (full) {
      const score = seen * 3 - beyond(v, t, f.width, f.height) * 6 - Math.max(0, sky.mean - ridge - f.height * 0.1) / f.height * 6 - Math.abs(pitch - 60) / 60 - Math.abs(turn) / 200
      if (score > most) { most = score; best = lift(v, t) }
      continue
    }
    // A peak far above the average ridge would hide what stands behind it.
    const score = seen * 3 - Math.abs(sky.mean - ridge) / f.height * 11 - Math.max(0, ridge - f.height * 0.04 - sky.top) / f.height * 30 - Math.abs(turn) / 200
    if (score > most) { most = score; best = v }
  }
  return best!
}
