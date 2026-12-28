import { expect, test } from 'vitest'
import { distance } from '../shared/geo.js'
import type { Fix, Visit } from '../shared/types.js'
import { leadText, race, rivals } from '../mobile/src/lib/race.js'
import { between } from '../mobile/src/lib/timeline.js'
import { simulate } from './sim.js'

const down = (speed: number, t = 1e12, lon = 7.7, length = 1600) => simulate({ t, lat: 46.02, lon, alt: 2500 }, [{ drop: length / 5, length, speed, bearing: 180 }])

test('two runs down one piste start together, and the faster one leads', () => {
  const mine = down(10), theirs = down(8, 2e12, 7.7001), r = race(mine, theirs)!
  // 1600 metres take 160 seconds at 10 m/s, and 200 at 8 m/s.
  expect(r.lead(r.from)).toBeCloseTo(0, 0)
  expect(Math.abs(r.lead(r.to) - 40)).toBeLessThan(4)
  expect(r.lead(1e12 + 80_000)).toBeGreaterThan(15)
  // Halfway in time, the slower one is a fifth of the way behind.
  const at = 1e12 + 80_000
  expect(Math.abs(distance(r.at(at), between(mine, at)) - 160)).toBeLessThan(25)
  expect(race(theirs, mine)!.lead(2e12 + 200_000)).toBeLessThan(-35)
})
test('starts where the shorter run starts', () => {
  const mine = down(10), late = down(10, 2e12).slice(20), r = race(mine, late)!
  expect((r.from - 1e12) / 1000).toBeGreaterThan(34)
  expect(Math.abs(r.lead(r.to))).toBeLessThan(2)
})
test('no race on different pistes, or on hardly any way', () => {
  expect(race(down(10), down(10, 2e12, 7.71))).toBeNull()
  expect(race(down(10), down(10, 2e12, 7.7, 150))).toBeNull()
  expect(race([], down(10))).toBeNull()
  // Together at first, then each on another side of the mountain.
  const fork = (bearing: number, t: number) => simulate({ t, lat: 46.02, lon: 7.7, alt: 2500 }, [{ drop: 80, length: 400, speed: 10, bearing: 180 }, { drop: 300, length: 1500, speed: 10, bearing }])
  expect(race(fork(180, 1e12), fork(90, 2e12))).toBeNull()
})
test('says how it stands in words', () => {
  expect(leadText(2.44, 'Alex')).toBe('2.4 s ahead of Alex')
  expect(leadText(-31.7, 'your best')).toBe('32 s behind your best')
  expect(leadText(0.2, 'Alex')).toBe('Side by side with Alex')
})

const visit = (o: Partial<Visit>): Visit => ({ dayId: 1, userId: 1, username: 'You', n: 1, startedAt: 0, endedAt: 100_000, vertical: 300, distance: 1500, maxSpeed: 15, pistes: ['8 National'], ...o })
test('offers your own best first, then friends, and never the run itself', () => {
  const run = visit({ n: 4 })
  const found = rivals([run, visit({ n: 1, endedAt: 120_000 }), visit({ n: 2, endedAt: 90_000 }), visit({ n: 3, distance: 300, endedAt: 10_000 }), visit({ userId: 2, username: 'Alex', endedAt: 80_000 }), visit({ userId: 3, username: 'Maja', pistes: ['Elsewhere'] })], ['8 national'], 1, run)
  expect(found.map((l) => [l[0]!.username, ...l.map((v) => v.n)])).toEqual([['You', 2, 1, 3], ['Alex', 1]])
})
test('moves smoothly between two points', () => {
  const p = between([{ t: 0, lat: 46, lon: 7, alt: 100, speed: 0, accuracy: null }, { t: 1000, lat: 46.1, lon: 7.2, alt: null, speed: 10, accuracy: null }] as Fix[], 500)
  expect(p).toMatchObject({ t: 500, lat: 46.05, lon: 7.1, alt: 100, speed: 5 })
})
