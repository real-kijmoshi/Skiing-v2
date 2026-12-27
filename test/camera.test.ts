import { expect, test } from 'vitest'
import { frame, groundOf, project } from '../mobile/src/lib/camera.js'
import { bySpeed } from '../mobile/src/lib/speed.js'

const screen = { width: 402, height: 874, top: 110, right: 40, bottom: 460, left: 40 }
const track = (dLat: number, dLon: number, drop: number) => Array.from({ length: 50 }, (_, i) => ({ lat: 46 + (dLat * i) / 49 + Math.sin(i / 4) * 0.002, lon: 7.7 + (dLon * i) / 49 + Math.cos(i / 5) * 0.003, alt: 1600 + (drop * i) / 49 }))

test.each([[0.03, 0.01, 1400], [-0.02, 0.04, 900], [0.002, -0.003, 200], [0.001, 0, 0]])('keeps a track of %d, %d, %d m in the free part of the screen', (a, b, c) => {
  const points = track(a, b, c), v = frame(points, screen), ground = groundOf(points)
  for (const p of points) {
    const s = project(p, v, ground, screen.width, screen.height)
    expect(s.x).toBeGreaterThan(screen.left - 8); expect(s.x).toBeLessThan(screen.width - screen.right + 8)
    expect(s.y).toBeGreaterThan(screen.top - 8); expect(s.y).toBeLessThan(screen.height - screen.bottom + 8)
  }
})
test('looks uphill', () => { expect(frame(track(0, 0.05, 1200), screen).heading).toBeGreaterThan(70) })
test('colours a run by speed without gaps', () => {
  const run = bySpeed([...Array(20).fill({ speed: 3 }), ...Array(20).fill({ speed: 20 })].map((p, i) => ({ ...p, t: i * 1000 })))
  expect(run[0]!.color).not.toBe(run.at(-1)!.color)
  expect(bySpeed([{ speed: 20, t: 0 }, { speed: 20, t: 3_600_000 }])[0]!.color).toBe(run[0]!.color)
  for (let i = 1; i < run.length; i++) expect(run[i]!.points[0]).toBe(run[i - 1]!.points.at(-1))
})
