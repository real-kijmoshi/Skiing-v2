import { distance } from '../shared/geo.js'
import { pistesOf } from '../shared/match.js'
import type { KnownMountain, Mountain, Resort, Visit } from '../shared/types.js'
import type { Resorts } from './resorts.js'
import type { Store } from './store.js'
import type { Weathers } from './weather.js'

/** Days this close together were on the same mountain. */
const SAME = 8000
/** Enough for years of weekends in one place. */
const DAYS = 60

/** Ski areas as places you come back to. */
export class Mountains {
  private matched = new Map<string, string[]>()
  constructor(private store: Store, private resorts: Resorts, private weathers: Weathers) {}

  /** Where you have skied, the latest first. */
  yours(userId: number): KnownMountain[] {
    const out: KnownMountain[] = []
    for (const d of this.store.days(userId)) {
      const w = d.mine.distance > 0 && this.store.usual(d, userId)
      if (!w) continue
      const known = out.find((m) => distance(m, w) < SAME)
      if (known) { known.days++; known.name ??= d.location } else out.push({ ...w, name: this.resorts.stored(w)?.name ?? d.location, days: 1, lastAt: d.startedAt })
    }
    return out
  }

  async at(userId: number, at: { lat: number; lon: number }): Promise<Mountain> {
    const [resort, weather] = await Promise.all([this.resorts.near(at), this.weathers.at(at)])
    return { resort, weather, visits: resort ? await this.visits(userId, at, resort) : [] }
  }

  /** Runs of everyone in your days there. You could already see each of them in its day. */
  private async visits(userId: number, at: { lat: number; lon: number }, resort: Resort) {
    const out: Visit[] = []
    for (const day of this.store.daysNear(userId, at, SAME, DAYS)) {
      for (const m of day.members) for (const r of this.store.runs(day.id, m.id)) {
        const key = `${day.id}/${m.id}/${r.n}/${r.endedAt}`
        let pistes = this.matched.get(key)
        if (!pistes) {
          pistes = pistesOf(this.store.points(day.id, m.id, r.startedAt, r.endedAt), resort.pistes).flatMap((p) => p.name ?? [])
          if (this.matched.size > 20_000) this.matched.clear()
          this.matched.set(key, pistes)
        }
        out.push({ dayId: day.id, userId: m.id, username: m.username, n: r.n, startedAt: r.startedAt, endedAt: r.endedAt, vertical: r.vertical, distance: r.distance, maxSpeed: r.maxSpeed, pistes })
      }
      // Others are waiting for this server too.
      await new Promise((r) => setImmediate(r))
    }
    return out.sort((a, b) => b.startedAt - a.startedAt)
  }
}
