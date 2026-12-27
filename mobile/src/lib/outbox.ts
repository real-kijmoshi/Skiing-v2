import { openDatabaseSync } from 'expo-sqlite'
import type { Fix } from '@shared/types'
import { account } from './account'
import { ApiError, post } from './api'

/** Fixes and jumps wait in SQLite until the server has them, so a dead zone or a restart loses nothing. */
const db = openDatabaseSync('outbox.db')
db.execSync(`PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS outbox (user INTEGER, day INTEGER, kind TEXT, t INTEGER, data TEXT, PRIMARY KEY (user, day, kind, t)) WITHOUT ROWID;`)

interface Row { day: number; t: number; data: string }
let busy = false

function add(day: number, kind: 'fix' | 'jump', t: number, data: object) {
  const user = account.login?.id
  if (user) db.runSync('INSERT OR IGNORE INTO outbox VALUES (?, ?, ?, ?, ?)', user, day, kind, t, JSON.stringify(data))
}

async function send(path: string, body: unknown) {
  try { await post(path, body) } catch (e) {
    // The server will never accept these, so retrying is pointless.
    if (e instanceof ApiError && [400, 404, 409].includes(e.status)) return
    throw e
  }
}

export const outbox = {
  addFix: (day: number, fix: Fix) => add(day, 'fix', fix.t, fix),
  addJump: (day: number, jump: { t: number; air: number }) => add(day, 'jump', jump.t, jump),
  waiting() {
    return db.getFirstSync<{ n: number }>('SELECT COUNT(*) AS n FROM outbox WHERE user = ?', account.login?.id ?? 0)!.n
  },
  forget(user: number) { db.runSync('DELETE FROM outbox WHERE user = ?', user) },

  /** Returns false if something is still waiting. */
  async flush(): Promise<boolean> {
    const user = account.login?.id
    if (!user || busy) return true
    busy = true
    try {
      for (;;) {
        const first = db.getFirstSync<{ day: number }>(`SELECT day FROM outbox WHERE user = ? AND kind = 'fix' ORDER BY day LIMIT 1`, user)
        if (!first) break
        const rows = db.getAllSync<Row>(`SELECT day, t, data FROM outbox WHERE user = ? AND day = ? AND kind = 'fix' ORDER BY t LIMIT 500`, user, first.day)
        await send(`/days/${first.day}/positions`, { fixes: rows.map((r) => JSON.parse(r.data)) })
        db.runSync(`DELETE FROM outbox WHERE user = ? AND day = ? AND kind = 'fix' AND t <= ?`, user, first.day, rows.at(-1)!.t)
      }
      for (const r of db.getAllSync<Row>(`SELECT day, t, data FROM outbox WHERE user = ? AND kind = 'jump'`, user)) {
        await send(`/days/${r.day}/jumps`, JSON.parse(r.data))
        db.runSync(`DELETE FROM outbox WHERE user = ? AND day = ? AND kind = 'jump' AND t = ?`, user, r.day, r.t)
      }
      return true
    } catch { return false } finally { busy = false }
  },
}
