// Fetches the well-known mountains from OpenStreetMap into server/resorts.json.gz, which ships with the server.
// It keeps what it has and only asks for what is missing. `npm run resorts -- --all` fetches everything again.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { openDb } from '../server/db.js'
import { keyOf, Resorts, type Seed } from '../server/resorts.js'
import { FAMOUS } from '../shared/famous.js'

const FILE = 'server/resorts.json.gz', wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const had: Seed | null = existsSync(FILE) && !process.argv.includes('--all') ? JSON.parse(gunzipSync(readFileSync(FILE)).toString()) : null
const seed: Seed = had ?? { at: Date.now(), areas: {} }
for (let round = 0; round < 8; round++) {
  const missing = FAMOUS.filter(([, , lat, lon]) => !seed.areas[keyOf({ lat, lon })])
  if (!missing.length) break
  for (const [name, , lat, lon] of missing) {
    // A new one each time, because it leaves the public server alone for minutes after a failure.
    const found = await new Resorts(openDb(':memory:')).near({ lat, lon })
    console.log(name, found ? `${found.pistes.length} pistes, ${found.lifts.length} lifts` : 'not now')
    if (found?.pistes.length) { seed.areas[keyOf({ lat, lon })] = found; writeFileSync(FILE, gzipSync(JSON.stringify(seed), { level: 9 })) }
    await wait(found ? 15_000 : 45_000)
  }
}
console.log(`${Object.keys(seed.areas).length} of ${FAMOUS.length} mountains`)
