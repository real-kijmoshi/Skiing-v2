import { expect, test } from 'vitest'
import { carve, paint } from '../mobile/src/lib/mountain.js'

test('the same day always gets the same mountain', () => {
  expect(paint(7, 400, 560).body).toBe(paint(7, 400, 560).body)
  expect(paint(7, 400, 560).body).not.toBe(paint(8, 400, 560).body)
})
test('a real track always lies on the mountain', () => {
  for (let seed = 1; seed < 40; seed++) {
    const cover = Array.from({ length: 40 }, (_, i) => ({ x: 60 + i * 7, y: 200 + ((i * 37 * seed) % 180) }))
    const m = paint(seed, 400, 560, { cover })
    for (const p of cover) expect(m.skyline(p.x)).toBeLessThan(p.y)
    expect(JSON.stringify(m)).not.toMatch(/NaN|Infinity/)
  }
})
test('a poster has one track per run, up to 24', () => {
  const m = paint(3, 180, 250)
  expect(carve(m, 3, 0, 180, 250)).toHaveLength(0)
  expect(carve(m, 3, 9, 180, 250)).toHaveLength(9)
  expect(carve(m, 3, 60, 180, 250)).toHaveLength(24)
})
