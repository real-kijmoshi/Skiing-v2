import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createApp } from './app.js'
import { openDb } from './db.js'
import { Resorts } from './resorts.js'

if (existsSync('.env')) process.loadEnvFile('.env')

const db = openDb(resolve(process.env.DB_PATH || 'data/skiing.db'))
const resorts = new Resorts(db)
resorts.seed(resolve('server/resorts.json.gz'))
if (process.env.WARM !== '0') resorts.warm()
const { server, live } = createApp(db, { resorts, webDir: resolve('dist/web'), trustProxy: Number(process.env.TRUST_PROXY || 0) })
const port = Number(process.env.PORT || 3000)
server.listen(port, () => {
  console.log(`Skiing v2 on http://localhost:${port}`)
  console.log(process.env.ANTHROPIC_API_KEY ? 'AI coaches: on' : 'AI coaches: built-in tips only (set ANTHROPIC_API_KEY to turn on AI)')
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => { resorts.rest(); live.close(); server.close(() => { db.close(); process.exit(0) }) })
}
