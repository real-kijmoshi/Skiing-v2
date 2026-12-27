import { expect, test } from 'vitest'
import { beyond, compose, frame, lift, project, sees, skyline, slide } from '../mobile/src/lib/camera.js'
import { evened, PACES, paceOf } from '../mobile/src/lib/pace.js'

const screen = { width: 402, height: 874, top: 110, right: 40, bottom: 460, left: 40 }
const track = (dLat: number, dLon: number, drop: number) => Array.from({ length: 50 }, (_, i) => ({ lat: 46 + (dLat * i) / 49 + Math.sin(i / 4) * 0.002, lon: 7.7 + (dLon * i) / 49 + Math.cos(i / 5) * 0.003, alt: 1600 + (drop * i) / 49 }))

test.each([[0.03, 0.01, 1400], [-0.02, 0.04, 900], [0.002, -0.003, 200], [0.001, 0, 0]])('keeps a track of %d, %d, %d m in the free part of the screen', (a, b, c) => {
  const points = track(a, b, c), v = frame(points, screen)
  for (const p of points) {
    const s = project(p, v, screen.width, screen.height)
    expect(s.x).toBeGreaterThan(screen.left - 8); expect(s.x).toBeLessThan(screen.width - screen.right + 8)
    expect(s.y).toBeGreaterThan(screen.top - 8); expect(s.y).toBeLessThan(screen.height - screen.bottom + 8)
  }
})
test('looks uphill', () => { expect(frame(track(0, 0.05, 1200), screen).heading).toBeGreaterThan(70) })

/** A ramp up to a wall in the north, with a ridge across the middle. */
const terrain = (ridge: number) => {
  const width = 80, height = 80, heights = new Float32Array(width * height)
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) heights[j * width + i] = 1000 + (height - j) * 20 + (j === 50 ? ridge : 0)
  return { width, height, west: 7, east: 7.2, north: 46.1, south: 45.96, heights }
}
test('knows when a ridge hides a point', () => {
  const v = { lat: 46.02, lon: 7.1, heading: 0, pitch: 78, distance: 9000, ground: 2000, drop: 0 }
  expect(sees(v, terrain(0), 46.03, 7.1)).toBe(true)
  expect(sees(v, terrain(1500), 46.017, 7.1)).toBe(false)
})
test('puts the ridge where the design wants it', () => {
  const t = terrain(0), points = track(0.02, 0.01, 0).map((p) => ({ ...p, lat: p.lat + 0.02, lon: p.lon - 0.6 }))
  const v = compose(points, t, { ...screen, bottom: 200 }, 300)
  expect(Math.abs(skyline(v, t, screen.width, screen.height).mean - 300)).toBeLessThan(90)
})

test('fills a whole screen with the mountain and keeps the track free of the panel', () => {
  const t = terrain(0), points = track(0.02, 0.01, 0).map((p) => ({ ...p, lat: p.lat + 0.02, lon: p.lon - 0.6 }))
  const v = compose(points, t, { ...screen, bottom: 300 }, 110, true)
  for (const p of points) {
    const s = project(p, v, screen.width, screen.height)
    expect(s.x).toBeGreaterThan(0); expect(s.x).toBeLessThan(screen.width)
    expect(s.y).toBeGreaterThan(60); expect(s.y).toBeLessThan(screen.height - 260)
  }
})
const above = { lat: 46.03, lon: 7.1, heading: 0, pitch: 40, distance: 5000, ground: 2000, drop: 0 }
test('the mountain follows the finger and stops at the edge of the map', () => {
  const t = terrain(0), spot = { lat: 46.03, lon: 7.1, alt: 2000 }
  const before = project(spot, above, 402, 874), after = project(spot, slide(above, 60, 80, t, 874), 402, 874)
  expect(after.x - before.x).toBeGreaterThan(40); expect(after.x - before.x).toBeLessThan(80)
  expect(after.y - before.y).toBeGreaterThan(40); expect(after.y - before.y).toBeLessThan(110)
  const far = slide(above, 0, 1e6, t, 874)
  expect(far.lat).toBeLessThan(t.north)
})
test('knows how far a view goes past the map', () => {
  const t = terrain(0)
  expect(beyond(above, t, 402, 874)).toBe(0)
  expect(beyond({ ...above, lat: t.south }, t, 402, 874)).toBeGreaterThan(0)
})
test('never puts the camera inside a mountain', () => {
  const v = { ...above, pitch: 85, distance: 1957, ground: 1000 }
  expect(lift(v, terrain(3000)).pitch).toBeLessThan(85)
  expect(lift(above, terrain(0))).toBe(above)
})
test('colours go from slow to fast', () => {
  expect(paceOf(0)).toBe(PACES[0]); expect(paceOf(40)).toBe(PACES.at(-1)); expect(paceOf(42 / 3.6)).toBe(PACES[2])
  expect(paceOf(34 / 3.6)).toMatch(/^#[0-9a-f]{6}$/)
  expect(evened([{ speed: 10 }, { speed: null }, { speed: 20 }])).toEqual([10, 10, 10])
})
