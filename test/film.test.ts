import { expect, test } from 'vitest'
import type { Run } from '../shared/types.js'
import { heightAt } from '../shared/terrain.js'
import { blend, chase, project, sees, type View } from '../mobile/src/lib/camera.js'
import { plan, widthOf } from '../mobile/src/lib/film.js'
import { airOf, lightAt, under } from '../mobile/src/lib/light.js'
import { fallen, type Leg } from '../mobile/src/lib/timeline.js'
import { simulate } from './sim.js'

const width = 80, height = 80, land = { width, height, west: 7, east: 7.2, north: 46.1, south: 45.96, heights: Float32Array.from({ length: width * height }, (_, i) => 1000 + (height - Math.floor(i / width)) * 20) }
const leg = (n: number, drop: number, t: number): Leg => {
  const points = simulate({ t, lat: 46.05, lon: 7.1, alt: 2000 }, [{ drop, length: drop * 5, speed: 12, bearing: 180 }]), run: Run = { n, startedAt: t, endedAt: points.at(-1)!.t, distance: drop * 5, vertical: drop, maxSpeed: 12, skiTime: 60 }
  return { id: `r${n}`, kind: 'run', startedAt: t, endedAt: run.endedAt, points, gain: 0, run } as unknown as Leg
}
const legs = [leg(1, 200, 1e12), leg(2, 500, 1.0001e12), leg(3, 100, 1.0002e12), leg(4, 400, 1.0003e12), leg(5, 300, 1.0004e12)]
const whole: View = { lat: 46.04, lon: 7.1, heading: 20, pitch: 60, distance: 6000, ground: 1800, drop: 0 }
const story = { title: 'Powder day', under: 'Zermatt', legs, total: 1500, names: new Map(), credit: null }

test('the camera rides behind the skier, looks the way they go and never loses them', () => {
  const p = legs[1]!.points as ({ alt: number } & (typeof legs)[1]['points'][number])[]
  for (const k of [0, 0.3, 0.7, 1]) {
    const t = p[0]!.t + (p.at(-1)!.t - p[0]!.t) * k, v = chase(p, t, land, 2000), at = p.findLast((q) => q.t <= t)!
    expect(v.heading).toBeCloseTo(180, 0)
    expect(sees(v, land, at.lat, at.lon)).toBe(true)
    const s = project({ lat: at.lat, lon: at.lon, alt: heightAt(land, at.lat, at.lon) }, v, 360, 640)
    expect(Math.abs(s.x - 180)).toBeLessThan(40); expect(Math.abs(s.y - 320)).toBeLessThan(90)
  }
})
test('turns the short way round between two cameras', () => {
  expect(blend({ ...whole, heading: 350 }, { ...whole, heading: 10 }, 0.5).heading % 360).toBeCloseTo(0)
  expect(blend(whole, { ...whole, distance: 1500 }, 1).distance).toBeCloseTo(1500)
})
test('a video shows the three biggest runs in order, and ends on the whole day', () => {
  const { long, at } = plan(story, land, whole)
  expect(long).toBeGreaterThan(12); expect(long).toBeLessThan(30)
  const shown = Array.from({ length: Math.floor(long * 10) }, (_, i) => at(i / 10))
  expect([...new Set(shown.flatMap((m) => m.leg?.id ?? []))]).toEqual(['r2', 'r4', 'r5'])
  expect(at(1.2)).toMatchObject({ metres: 0, title: 1, leg: null })
  expect(at(long)).toMatchObject({ metres: 1500, until: null, end: 1 })
  for (let i = 1; i < shown.length; i++) {
    expect(shown[i]!.metres).toBeGreaterThanOrEqual(shown[i - 1]!.metres - 1)
    // No cut: from one tenth of a second to the next the camera never jumps.
    expect(Math.abs(shown[i]!.view.distance / shown[i - 1]!.view.distance - 1)).toBeLessThan(0.35)
  }
})
test('one run alone gets the whole video', () => {
  const { long, at } = plan({ ...story, legs: [legs[3]!], total: 400 }, land, whole)
  expect(at(long / 2).leg?.id).toBe('r4')
  expect(at(long).metres).toBe(400)
})
test('metres count up along the day', () => {
  expect(fallen(legs, { ...legs[4]!.points[0]! })).toBeCloseTo(1200, 0)
  expect(fallen(legs, legs[0]!.points[0]!)).toBe(0)
})
test('knows the letters of Alpine names', () => {
  expect(widthOf('Zermatt', 10)).toBeGreaterThan(10)
  for (const c of 'äöüßéèêçñøåłśżČŠŽ0123456789 -–’()&,./©') expect(widthOf(c, 1), c).toBeGreaterThan(0)
})
test('weather becomes something to see', () => {
  expect(airOf(null)).toBeNull(); expect(airOf({ code: 0, wind: 3 })).toBeNull()
  expect(airOf({ code: 75, wind: 9 })).toMatchObject({ snow: 1, rain: 0, drift: 0.5 })
  expect(airOf({ code: 45, wind: 0 })).toMatchObject({ fog: 1, snow: 0 })
  expect(airOf({ code: 63, wind: 0 })!.rain).toBeGreaterThan(0)
  for (const code of [2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]) for (const v of Object.values(airOf({ code, wind: 40 })!)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1) }
  const noon = lightAt(Date.UTC(2026, 11, 26, 11), 46, 7.7)
  expect(under(noon, null)).toBe(noon)
  for (const c of [under(noon, airOf({ code: 75, wind: 0 })).warm, under(noon, airOf({ code: 3, wind: 0 })).haze]) expect(c).toMatch(/^#[0-9a-f]{6}$/)
})
