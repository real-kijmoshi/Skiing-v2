// Fills an empty database with a demo day so there is something to look at. Log in as "demo", password "demodemo".
import { existsSync } from 'node:fs'
import { Auth } from '../server/auth.js'
import { openDb } from '../server/db.js'
import { Store } from '../server/store.js'
import { simulate, type Leg } from '../test/sim.js'

if (existsSync('.env')) process.loadEnvFile('.env')
const db = openDb(process.env.DB_PATH || 'data/skiing.db')
const auth = new Auth(db)
const store = new Store(db)
const demo = await auth.register('demo', 'demodemo')
if (!demo) { console.log('The demo user already exists. Nothing changed.'); process.exit(0) }

const HOUR = 3600_000
function skiDay(name: string, location: string, start: number, people: { id: number; runs: number; speed: number; bearing: number }[], end: boolean) {
  const day = store.createDay(demo!.id, name, location, start)
  for (const p of people) {
    store.addMember(day, p.id)
    const legs: Leg[] = []
    for (let i = 0; i < p.runs; i++) {
      const drop = 380 + ((i * 97) % 160)
      legs.push({ drop: -drop, length: 1500, speed: 5, bearing: p.bearing })
      for (let s = 0; s < 6; s++) legs.push({ drop: drop / 6, length: 420, speed: p.speed * (0.7 + ((i + s * 3) % 7) / 12), bearing: p.bearing + 180 + (s % 2 ? 48 : -48) })
    }
    const fixes = simulate({ t: start, lat: 46.0207, lon: 7.7491, alt: 1900 }, legs, 3).filter((f) => f.t < Date.now())
    store.record(day, p.id, fixes)
    store.jump(day, p.id, start + HOUR / 2, 0.4 + p.speed / 40)
  }
  if (end) store.endDay(day)
}
const alex = (await auth.register('Alex', crypto.randomUUID()))!
const maja = (await auth.register('Maja', crypto.randomUUID()))!
skiDay('Opening weekend', 'Zermatt', Date.now() - 200 * HOUR, [{ id: demo.id, runs: 7, speed: 13, bearing: 15 }, { id: alex.id, runs: 9, speed: 17, bearing: 40 }], true)
skiDay('Powder day', 'Zermatt', Date.now() - 1.2 * HOUR, [
  { id: demo.id, runs: 12, speed: 14, bearing: 15 }, { id: alex.id, runs: 12, speed: 18, bearing: 40 }, { id: maja.id, runs: 12, speed: 12, bearing: -20 },
], false)
console.log('Added a demo day. Log in as "demo" with the password "demodemo".')
