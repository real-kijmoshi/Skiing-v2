import { expect, test } from 'vitest'
import { advance, closeRun, newTrack } from '../server/tracker.js'
import type { Run } from '../shared/types.js'
import { seasonOf, timeline } from '../mobile/src/lib/timeline.js'
import { simulate, type Leg } from './sim.js'

test('a day becomes lifts and runs in order', () => {
  const up: Leg = { drop: -400, length: 1500, speed: 5 }, down: Leg = { drop: 400, length: 2500, speed: 14 }
  const trail = simulate({ t: 1e12, lat: 46, lon: 7.7, alt: 1900 }, [up, down, up, down, up], 3)
  const track = newTrack(), runs: Run[] = []
  for (const f of trail) { const { finished } = advance(track, f); if (finished) runs.push(finished) }
  const last = closeRun(track); if (last) runs.push(last)
  const legs = timeline(trail, runs)
  expect(legs.map((l) => l.kind)).toEqual(['lift', 'run', 'lift', 'run', 'lift'])
  for (const l of legs.filter((x) => x.kind === 'lift')) expect(l.gain).toBeGreaterThan(340)
  for (let i = 1; i < legs.length; i++) expect(legs[i]!.startedAt).toBeGreaterThanOrEqual(legs[i - 1]!.endedAt)
})
test('lunch halfway up is a break, not a slow lift', () => {
  const up: Leg = { drop: -400, length: 1500, speed: 5 }
  const first = simulate({ t: 1e12, lat: 46, lon: 7.7, alt: 1900 }, [up])
  const end = first.at(-1)!
  const second = simulate({ t: end.t + 40 * 60_000, lat: end.lat, lon: end.lon, alt: end.alt! }, [up])
  const legs = timeline([...first, ...second], [])
  expect(legs.map((l) => l.kind)).toEqual(['lift', 'break', 'lift'])
  for (const l of [legs[0]!, legs[2]!]) expect((l.endedAt - l.startedAt) / 60_000).toBeLessThan(6)
})
test('nothing tracked gives an empty day', () => expect(timeline([], [])).toEqual([]))
test('seasons cross the new year', () => {
  expect(seasonOf(new Date(2026, 11, 27).getTime())).toBe('2026/27')
  expect(seasonOf(new Date(2027, 2, 1).getTime())).toBe('2026/27')
})
