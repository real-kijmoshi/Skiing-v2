export interface Point { lat: number; lon: number; alt: number | null }
export interface View { lat: number; lon: number; heading: number; pitch: number; distance: number }
export interface Frame { width: number; height: number; top: number; right: number; bottom: number; left: number }

/** Apple Maps shows about 30 degrees from the bottom to the top of the screen. */
const HALF = Math.tan((15 * Math.PI) / 180)
const NORTH = 111_195
const rad = (d: number) => (d * Math.PI) / 180

/** Where a point lands on the screen, in points, seen by a tilted camera aimed at `v` on the ground `ground` metres up. */
export function project(p: Point, v: View, ground: number, width: number, height: number) {
  const h = rad(v.heading), t = rad(v.pitch)
  const e = (p.lon - v.lon) * NORTH * Math.cos(rad(v.lat)), n = (p.lat - v.lat) * NORTH, u = (p.alt ?? ground) - ground
  const ahead = e * Math.sin(h) + n * Math.cos(h)
  const depth = v.distance + ahead * Math.sin(t) - u * Math.cos(t)
  const scale = height / 2 / (Math.max(1, depth) * HALF)
  return { x: width / 2 + (e * Math.cos(h) - n * Math.sin(h)) * scale, y: height / 2 - (ahead * Math.cos(t) + u * Math.sin(t)) * scale, depth }
}

export const groundOf = (points: Point[]) => {
  const alts = points.flatMap((p) => p.alt ?? [])
  return alts.length ? alts.reduce((a, b) => a + b, 0) / alts.length : 0
}

/** Looks up the mountain, from the lowest point towards the highest, with everything inside the free part of the screen. */
export function frame(all: Point[], f: Frame, pitch = 55): View {
  const points = all.filter((_, i) => i % Math.ceil(all.length / 400) === 0 || i === all.length - 1)
  const known = points.filter((p) => p.alt !== null)
  let low = known[0], high = known[0]
  for (const p of known) { if (p.alt! < low!.alt!) low = p; if (p.alt! > high!.alt!) high = p }
  const lat = points.reduce((a, p) => a + p.lat, 0) / points.length, lon = points.reduce((a, p) => a + p.lon, 0) / points.length
  const heading = low && high && high.alt! - low.alt! > 60
    ? (Math.atan2((high.lon - low.lon) * Math.cos(rad(lat)), high.lat - low.lat) * 180 / Math.PI + 360) % 360 : 0
  const v: View = { lat, lon, heading, pitch, distance: 6000 }
  const ground = groundOf(points)
  const w = f.width - f.left - f.right, hgt = f.height - f.top - f.bottom
  for (let i = 0; i < 30; i++) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of points) { const s = project(p, v, ground, f.width, f.height); x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y) }
    const metres = (v.distance * HALF * 2) / f.height
    const right = ((x0 + x1) / 2 - f.left - w / 2) * metres, ahead = -((y0 + y1) / 2 - f.top - hgt / 2) * metres / Math.cos(rad(pitch))
    const h = rad(heading)
    v.lat += (ahead * Math.cos(h) - right * Math.sin(h)) / NORTH * 0.8
    v.lon += (ahead * Math.sin(h) + right * Math.cos(h)) / (NORTH * Math.cos(rad(lat))) * 0.8
    v.distance = Math.max(1800, Math.min(60_000, v.distance * Math.min(2, Math.max(0.5, Math.max((x1 - x0) / w, (y1 - y0) / hgt))) ** 0.8))
  }
  return v
}
