import { expect, test } from 'vitest'
import { openDb } from '../server/db.js'
import { Mountains } from '../server/mountains.js'
import { Resorts } from '../server/resorts.js'
import { Store } from '../server/store.js'
import { read, Weathers } from '../server/weather.js'
import { simulate } from './sim.js'

const line = (lon: number, name: string) => ({ type: 'way', tags: { 'piste:type': 'downhill', 'piste:difficulty': 'easy', name }, geometry: [{ lat: 46.02, lon }, { lat: 46, lon }] })
const HOUR = 3600_000
const answer = (now: number) => ({
  elevation: 2500, utc_offset_seconds: 3600, current: { temperature_2m: -7.4, weather_code: 73, wind_speed_10m: 5, wind_gusts_10m: 12 },
  hourly: { time: Array.from({ length: 72 }, (_, i) => Math.floor(now / HOUR) * 3600 + (i - 36) * 3600), temperature_2m: Array(72).fill(-8), weather_code: Array(72).fill(73), snowfall: Array.from({ length: 72 }, (_, i) => (i < 36 ? 0.5 : 0.25)) },
})

function setup(weathers = new Weathers(async () => { throw new Error('offline') })) {
  const db = openDb(':memory:'), store = new Store(db)
  const [ola, jan, eva] = ['Ola', 'Jan', 'Eva'].map((n) => Number(db.prepare("INSERT INTO users (username, password, created_at) VALUES (?, 'x', 0)").run(n).lastInsertRowid)) as [number, number, number]
  const resorts = new Resorts(db, async () => ({ elements: [line(7.7, 'Home run'), line(7.71, 'Other side')] }))
  const start = Date.now() - 5 * HOUR
  const ski = (day: number, who: number, lon: number, speed: number) => store.record(day, who, simulate({ t: start, lat: 46.02, lon, alt: 2500 }, [{ drop: 400, length: 2200, speed, bearing: 180 }, { drop: -60, length: 300, speed: 3 }]))
  return { store, ski, start, ola, jan, eva, mountains: new Mountains(store, resorts, weathers) }
}

test('a mountain knows who went down which piste, but only from days you were in', async () => {
  const { store, ski, start, ola, jan, eva, mountains } = setup()
  const ours = store.createDay(ola, 'Ours', null, start), theirs = store.createDay(jan, 'Without Ola', null, start)
  store.addMember(ours, jan); store.addMember(theirs, eva)
  ski(ours, ola, 7.7, 10); ski(ours, jan, 7.71, 15); ski(theirs, jan, 7.7, 20); ski(theirs, eva, 7.7, 20)
  store.endDay(ours); store.endDay(theirs)

  const { visits, weather, resort } = await mountains.at(ola, { lat: 46.01, lon: 7.7 })
  expect(resort!.pistes).toHaveLength(2)
  expect(weather).toBeNull()
  expect(visits.map((v) => [v.username, v.pistes]).sort()).toEqual([['Jan', ['Other side']], ['Ola', ['Home run']]])
  expect((await mountains.at(ola, { lat: 47, lon: 9 })).visits).toEqual([])
  expect(mountains.yours(ola)).toMatchObject([{ days: 1 }])

  expect(store.friends(ola).map((f) => [f.username, f.days.map((d) => d.name), f.live])).toEqual([['Jan', ['Ours'], null]])
  expect(store.friends(jan).map((f) => f.username).sort()).toEqual(['Eva', 'Ola'])
})

test('friends are live only in a day that is still open, and only for a while', () => {
  const { store, ola, jan, eva } = setup()
  const day = store.createDay(ola, 'Today', null, Date.now() - HOUR)
  store.addMember(day, jan)
  store.record(day, jan, simulate({ t: Date.now() - 240_000, lat: 46.02, lon: 7.7, alt: 2500 }, [{ drop: 100, length: 600, speed: 10, bearing: 180 }]))
  expect(store.friends(ola)[0]!.live).toMatchObject({ dayId: day })
  expect(store.friends(eva)).toEqual([])
  store.endDay(day)
  expect(store.friends(ola)[0]!.live).toBeNull()
})

test('reads the weather and asks once per mountain', async () => {
  const now = Date.now(), w = read(answer(now), now)
  expect(w).toMatchObject({ temp: -7.4, elevation: 2500, offset: 3600 })
  expect(w.fresh).toBeGreaterThanOrEqual(11)
  expect(w.fresh).toBeLessThanOrEqual(12)
  expect(w.coming).toBe(6)
  expect(w.hours[0]!.t).toBeLessThanOrEqual(now)
  expect(w.hours.length).toBeGreaterThan(11)
  let asked = 0
  const weathers = new Weathers(async () => { asked++; return answer(now) })
  await Promise.all([weathers.at({ lat: 46.011, lon: 7.7 }), weathers.at({ lat: 46.012, lon: 7.7 })])
  expect(asked).toBe(1)
})
