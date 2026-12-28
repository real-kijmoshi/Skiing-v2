import { expect, test } from 'vitest'
import { openDb } from '../server/db.js'
import { keyOf, parse, Resorts } from '../server/resorts.js'
import { liftsOf, pistesOf } from '../shared/match.js'
import { simulate } from './sim.js'

const way = (tags: Record<string, string>, ...line: [number, number][]) => ({ type: 'way', tags, geometry: line.map(([lat, lon]) => ({ lat, lon })) })
const elements = [
  way({ 'piste:type': 'downhill', 'piste:difficulty': 'intermediate', name: 'National', ref: '8' }, [46.02, 7.7], [46, 7.7]),
  way({ 'piste:type': 'downhill', 'piste:difficulty': 'easy', ref: '3' }, [46.02, 7.71], [46, 7.71]),
  way({ aerialway: 'chair_lift', name: 'Sunnegga' }, [46, 7.705], [46.02, 7.705]),
  way({ aerialway: 'goods', name: 'Not for people' }, [46, 7.705], [46.02, 7.705]),
  { type: 'way', tags: { landuse: 'winter_sports', name: 'Zermatt' }, center: { lat: 46, lon: 7.7 } },
]

test('reads OpenStreetMap tags', () => {
  const r = parse(elements, { lat: 46, lon: 7.7 })
  expect(r.name).toBe('Zermatt')
  expect(r.pistes.map((p) => [p.name, p.difficulty])).toEqual([['8 National', 'red'], ['3', 'blue']])
  expect(r.lifts.map((l) => l.name)).toEqual(['Sunnegga'])
  expect(parse([way({ 'piste:type': 'downhill', 'piste:difficulty': 'intermediate' }, [39, -106], [39.1, -106])], { lat: 39, lon: -106 }).pistes[0]!.difficulty).toBe('blue')
})

test('names the piste and lift of a track, but not off-piste', () => {
  const r = parse(elements, { lat: 46, lon: 7.7 })
  const south = (lon: number) => simulate({ t: 1, lat: 46.02, lon, alt: 2500 }, [{ drop: 400, length: 2200, speed: 12, bearing: 180 }])
  expect(pistesOf(south(7.7002), r.pistes).map((p) => p.name)).toEqual(['8 National'])
  expect(pistesOf(south(7.72), r.pistes)).toEqual([])
  expect(liftsOf(south(7.7051), r.lifts).map((l) => l.name)).toEqual(['Sunnegga'])
})

test('fetches an area once, and backs off after a failure', async () => {
  let calls = 0
  const good = new Resorts(openDb(':memory:'), async () => { calls++; return { elements } })
  await Promise.all([good.near({ lat: 46.001, lon: 7.701 }), good.near({ lat: 46.002, lon: 7.702 })])
  expect((await good.near({ lat: 46, lon: 7.7 }))?.pistes).toHaveLength(2)
  expect(calls).toBe(1)
  calls = 0
  const bad = new Resorts(openDb(':memory:'), async () => { calls++; throw new Error('expected in this test') })
  expect(await bad.near({ lat: 46, lon: 7.7 })).toBeNull()
  expect(await bad.near({ lat: 46, lon: 7.7 })).toBeNull()
  expect(calls).toBe(1)
})

const busy = async () => { throw new Error('expected in this test') }
test('comes with well-known mountains, and keeps what it fetched since', async () => {
  const db = openDb(':memory:'), r = new Resorts(db, busy)
  r.seed('server/resorts.json.gz')
  const zermatt = await r.near({ lat: 45.99, lon: 7.73 })
  expect(zermatt!.name).toContain('Zermatt'); expect(zermatt!.pistes.length).toBeGreaterThan(100)
  db.prepare('UPDATE resorts SET data = ?, fetched_at = ? WHERE key = ?').run(JSON.stringify({ name: 'Newer', pistes: [], lifts: [] }), Date.now() + 1000, keyOf({ lat: 45.99, lon: 7.73 }))
  r.seed('server/resorts.json.gz')
  expect(r.stored({ lat: 45.99, lon: 7.73 })!.name).toBe('Newer')
  r.seed('server/no-such-file.gz')
})
test('shows the neighbouring area while OpenStreetMap is busy', async () => {
  const db = openDb(':memory:')
  await new Resorts(db, async () => ({ elements })).near({ lat: 46, lon: 7.7 })
  const r = new Resorts(db, busy)
  expect((await r.near({ lat: 46.03, lon: 7.7 }))?.name).toBe('Zermatt')
  expect(await r.near({ lat: 46.5, lon: 7.7 })).toBeNull()
})
test('fetches missing mountains ahead of time, one after another', async () => {
  let calls = 0, open = 0, most = 0
  const r = new Resorts(openDb(':memory:'), async () => { calls++; most = Math.max(most, ++open); await new Promise((ok) => setTimeout(ok, 2)); open--; return { elements } })
  r.warm(1)
  await new Promise((ok) => setTimeout(ok, 80))
  r.rest()
  const then = calls
  await new Promise((ok) => setTimeout(ok, 30))
  expect(then).toBeGreaterThan(2); expect(most).toBe(1); expect(calls - then).toBeLessThanOrEqual(1)
})
