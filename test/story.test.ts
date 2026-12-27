import { expect, test } from 'vitest'
import type { DaySummary, Fix, Run } from '../shared/types.js'
import { storyOf } from '../mobile/src/lib/story.js'
import { metres } from '../mobile/src/lib/format.js'
import { calm, type Leg } from '../mobile/src/lib/timeline.js'

const at = (d: number, h = 9) => Date.UTC(2026, 11, d, h)
const day = (id: number, d: number, vertical: number, runs = 5, maxSpeed = 15): DaySummary => ({ id, name: `Day ${id}`, location: null, startedAt: at(d), endedAt: at(d, 15), creatorId: 1, memberCount: 1, mine: { runs, distance: vertical * 5, vertical, maxSpeed, skiTime: 3600, jumps: 0, bestAir: 0 } })
const run = (n: number, vertical: number, maxSpeed: number): Leg => {
  const r: Run = { n, startedAt: at(20, 9 + n), endedAt: at(20, 9 + n) + 240_000, distance: vertical * 5, vertical, maxSpeed, skiTime: 240 }
  return { id: `r${n}`, kind: 'run', run: r, startedAt: r.startedAt, endedAt: r.endedAt, gain: 0, points: [] }
}
const legs = [run(1, 400, 14), run(2, 700, 16), run(3, 300, 20)]

test('compares a day with the days before it, never with later ones', () => {
  const today = day(3, 20, 5000, 3, 20)
  const story = storyOf(today, [day(1, 5, 3000), day(2, 10, 4000, 5, 18), today, day(4, 25, 9000, 9, 30)], legs, new Map())
  expect(story.map((c) => c.id)).toEqual(['day', 'fast', 'long', 'height', 'season'])
  expect(story[0]!.title).toMatch(/biggest/)
  expect(story[1]).toMatchObject({ leg: 'r3', figure: 72 })
  expect(story[1]!.text).toMatch(/7 km\/h more than on “Day 2”/)
  expect(story[2]).toMatchObject({ leg: 'r2', figure: 700 })
  expect(story[3]!.title).toBe('The height of the Matterhorn')
  expect(story[4]).toMatchObject({ figure: 12_000, title: '3 days so far' })
})
test('is kind to a first day, a single run and a day without any', () => {
  const first = day(1, 20, 60, 1)
  const story = storyOf(first, [first], [run(1, 60, 9)], new Map())
  expect(story.map((c) => c.id)).toEqual(['day'])
  expect(story[0]!.title).toBe('Your first day is in')
  const none = day(2, 21, 0, 0)
  expect(storyOf(none, [first, none], [], new Map())).toHaveLength(1)
})
test('draws altitude without blips and writes long numbers with a gap', () => {
  const points = [2300, 2298, 2296, 2340, 2292, 2290, 2288].map((alt, i): Fix => ({ t: i * 1000, lat: 45, lon: 6, alt, speed: 5, accuracy: 5 }))
  expect(Math.max(...calm(points).map((p) => p.alt!))).toBeLessThanOrEqual(2300)
  expect([metres(7724.4), metres(10_268), metres(1_234_567)]).toEqual(['7724', '10\u00a0268', '1\u00a0234\u00a0567'])
})
