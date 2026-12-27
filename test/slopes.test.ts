import { expect, test } from 'vitest'
import { inSun, liftTo, noonAt, shapeOf, slopesOf, sunOn } from '../mobile/src/lib/slopes.js'
import type { Terrain } from '../shared/terrain.js'
import type { Resort } from '../shared/types.js'

/** 20 km of ground around 46 N, 7.7 E. `h` gets metres east and north of the middle. */
function land(h: (e: number, n: number) => number): Terrain {
  const n = 200, half = 10_000, dy = half / 111_195, dx = dy / Math.cos((46 * Math.PI) / 180)
  const heights = Float32Array.from({ length: n * n }, (_, i) => h((((i % n) + 0.5) / n) * 2 * half - half, half - ((Math.floor(i / n) + 0.5) / n) * 2 * half))
  return { width: n, height: n, north: 46 + dy, south: 46 - dy, west: 7.7 - dx, east: 7.7 + dx, heights }
}
const resort: Resort = {
  name: 'Test', lifts: [{ name: 'Far', kind: 'gondola', line: [[45.98, 7.75], [46.01, 7.75]] }, { name: 'Near', kind: 'chair_lift', line: [[45.99, 7.701], [46.0095, 7.701]] }],
  pistes: [{ name: '8 National', difficulty: 'red', line: [[46.01, 7.7], [46, 7.7]] }, { name: '8 National', difficulty: 'red', line: [[46, 7.7], [45.99, 7.7]] }, { name: null, difficulty: 'blue', line: [[46.01, 7.71], [46, 7.71]] }],
}
// Midday and evening in Zermatt, at the end of December.
const noon = noonAt(Date.UTC(2026, 11, 26, 9), 7.7), slope = slopesOf(resort)[0]!

test('one piste is one place, however many pieces the map has', () => {
  expect(slopesOf(resort).map((s) => [s.name, s.lines.length])).toEqual([['8 National', 2]])
})

test('measures a piste from the ground under it', () => {
  // One metre up for every four to the north: 14 degrees, falling south.
  const s = shapeOf(slope, land((_, n) => 2000 + n / 4))
  expect(s.length).toBeCloseTo(2224, -2)
  expect(s.top - s.bottom).toBeCloseTo(556, -2)
  expect(s.steepest).toBeCloseTo(14, 0)
  expect(s.faces).toBe('south')
  expect(shapeOf(slope, land((e) => 2000 - e / 4)).faces).toBe('east')
})

test('knows when the sun is on it', () => {
  expect(new Date(noon).getUTCHours()).toBe(11)
  const south = land((_, n) => 2000 + n / 4)
  const [from, to] = sunOn(slope, south, noon)!
  expect(from).toBeLessThan(noon - 3 * 3600_000)
  expect(to).toBeGreaterThan(noon + 3 * 3600_000)
  // In December the sun stays below 21 degrees there, so a steep north face never sees it.
  expect(sunOn(slope, land((_, n) => 2000 - n / 2), noon)).toBeNull()
  // A wall two kilometres to the south.
  const walled = land((_, n) => (n < -2500 && n > -4000 ? 4500 : 2000))
  expect(inSun(walled, { lat: 46, lon: 7.7 }, noon)).toBe(false)
  expect(inSun(land(() => 2000), { lat: 46, lon: 7.7 }, noon)).toBe(true)
})

test('finds the lift to the top', () => {
  expect(liftTo(slope, land((_, n) => 2000 + n / 4), resort.lifts)?.name).toBe('Near')
})
