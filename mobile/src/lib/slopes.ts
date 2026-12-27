import { distance } from '@shared/geo'
import { sunAt } from '@shared/sun'
import { heightAt, type Terrain } from '@shared/terrain'
import type { Difficulty, Lift, Resort } from '@shared/types'

const M = 111_195, rad = Math.PI / 180
type At = { lat: number; lon: number }

/** A piste as people know it: one name, however many pieces the map has it in. */
export interface Slope { name: string; difficulty: Difficulty; lines: [number, number][][] }
/** Mappers don't always agree on capitals. */
export const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
export function slopesOf(resort: Resort): Slope[] {
  const by = new Map<string, Slope>()
  for (const p of resort.pistes) {
    if (!p.name) continue
    const s = by.get(p.name.toLowerCase())
    if (s) s.lines.push(p.line); else by.set(p.name.toLowerCase(), { name: p.name, difficulty: p.difficulty, lines: [p.line] })
  }
  return [...by.values()]
}

export interface Shape { top: number; bottom: number; length: number; steepest: number; faces: string }
const FACES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']

/** What the ground says about a piste. The steepest part is measured over about 100 metres, as skiers feel it. */
export function shapeOf(slope: Slope, t: Terrain): Shape {
  let top = -Infinity, bottom = Infinity, length = 0, steepest = 0, x = 0, y = 0
  for (const line of slope.lines) {
    const pts = even(line, 25).map((p) => ({ ...p, alt: heightAt(t, p.lat, p.lon) }))
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!
      top = Math.max(top, p.alt); bottom = Math.min(bottom, p.alt)
      if (i) length += distance(pts[i - 1]!, p)
      const ahead = pts[i + 4]
      if (ahead) steepest = Math.max(steepest, Math.atan(Math.abs(p.alt - ahead.alt) / Math.max(60, distance(p, ahead))) / rad)
      const [e, n] = fall(t, p)
      x += e; y += n
    }
  }
  return { top, bottom, length, steepest, faces: FACES[Math.round(((Math.atan2(x, y) / rad + 360) % 360) / 45) % 8]! }
}

/** Points along a line, about `step` metres apart. */
export function even(line: [number, number][], step: number): At[] {
  const out: At[] = [{ lat: line[0]![0], lon: line[0]![1] }]
  for (let i = 1; i < line.length; i++) {
    const [a, o] = line[i - 1]!, [b, q] = line[i]!, n = Math.max(1, Math.round(distance({ lat: a, lon: o }, { lat: b, lon: q }) / step))
    for (let k = 1; k <= n; k++) out.push({ lat: a + ((b - a) * k) / n, lon: o + ((q - o) * k) / n })
  }
  return out
}
/** The way down, east and north. */
function fall(t: Terrain, p: At): [number, number] {
  const d = 60, dy = d / M, dx = dy / Math.cos(p.lat * rad)
  return [(heightAt(t, p.lat, p.lon - dx) - heightAt(t, p.lat, p.lon + dx)) / (2 * d), (heightAt(t, p.lat - dy, p.lon) - heightAt(t, p.lat + dy, p.lon)) / (2 * d)]
}

/** Whether the sun reaches this spot, or the slope itself or a ridge is in the way. */
export function inSun(t: Terrain, p: At, time: number) {
  const [azimuth, height] = sunAt(time, p.lat, p.lon)
  if (height < 1) return false
  const e = Math.sin(azimuth * rad), n = Math.cos(azimuth * rad), rise = Math.tan(height * rad), squeeze = Math.cos(p.lat * rad)
  const [fe, fn] = fall(t, p)
  if (fe * e + fn * n + rise < 0.02) return false
  const from = heightAt(t, p.lat, p.lon) + 4
  for (let d = 60; d < 9000; d *= 1.09) {
    const lat = p.lat + (n * d) / M, lon = p.lon + (e * d) / M / squeeze
    if (lat > t.north || lat < t.south || lon < t.west || lon > t.east) return true
    if (heightAt(t, lat, lon) > from + rise * d) return false
  }
  return true
}

/** The middle of a piste stands for all of it. */
export const middle = (s: Slope): At => { const l = s.lines.reduce((a, b) => (b.length > a.length ? b : a)), p = l[l.length >> 1]!; return { lat: p[0], lon: p[1] } }

/** From when until when most of a piste is in the sun on that day, in steps of ten minutes. Null if it never is. */
export function sunOn(slope: Slope, t: Terrain, noon: number): [from: number, to: number] | null {
  const pts = slope.lines.flatMap((l) => even(l, 150)), some = pts.filter((_, i) => i % Math.ceil(pts.length / 7) === 0), step = 10 * 60_000
  // The longest stretch: a ridge can cut the sun in two.
  let best: [number, number] | null = null, from: number | null = null
  for (let k = -39; k <= 39; k++) {
    const at = noon + k * step, on = some.filter((p) => inSun(t, p, at)).length * 2 > some.length
    if (on) { from ??= at; if (!best || at - from > best[1] - best[0]) best = [from, at] } else from = null
  }
  // Ten minutes is as exact as the elevation data allows.
  const round = (t: number) => Math.round(t / step) * step
  return best && best[1] > best[0] ? [round(best[0]), round(best[1])] : null
}
/** The moment the sun stands highest there, on the day of `time`. */
export function noonAt(time: number, lon: number) {
  const day = 86_400_000, shift = (lon / 360) * day
  return Math.floor((time + shift) / day) * day + day / 2 - shift
}

/** The lift whose top is nearest to where a piste begins. */
export function liftTo(slope: Slope, t: Terrain, lifts: Lift[]): Lift | null {
  const ends = slope.lines.flatMap((l) => [l[0]!, l.at(-1)!]).map(([lat, lon]) => ({ lat, lon, alt: heightAt(t, lat, lon) }))
  const top = ends.reduce((a, b) => (b.alt > a.alt ? b : a))
  let best: Lift | null = null, near = 350
  for (const l of lifts) {
    if (!l.name) continue
    const [a, b] = [l.line[0]!, l.line.at(-1)!].map(([lat, lon]) => ({ lat, lon, alt: heightAt(t, lat, lon) })) as [At & { alt: number }, At & { alt: number }]
    const d = distance(a.alt > b.alt ? a : b, top)
    if (d < near) { near = d; best = l }
  }
  return best
}
