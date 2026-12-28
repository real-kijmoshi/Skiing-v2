import { randomInt } from 'node:crypto'
import type { DB } from './db.js'
import type { Day, DaySummary, Fix, Friend, LeaderRow, Member, Metric, Run, Stats, Totals, User } from '../shared/types.js'
import { distance } from '../shared/geo.js'
import { advance, closeRun, newTrack, totals, type Track } from './tracker.js'

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O, 1/I/L
const newCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')

interface MemberRow extends Stats {
  day_id: number; user_id: number; username: string; track: string | null; last: string | null; altitude: number | null
}
interface DayRow {
  id: number; code: string; name: string; location: string | null
  creator_id: number; started_at: number; ended_at: number | null
}

const statsOf = (r: Stats): Stats => ({
  runs: r.runs, distance: r.distance, vertical: r.vertical, maxSpeed: r.maxSpeed,
  skiTime: r.skiTime, jumps: r.jumps, bestAir: r.bestAir,
})

/** Phones' clocks drift a little, so allow some slack around "now" and the start of the day. */
const SKEW = 5 * 60_000

export class Store {
  constructor(private db: DB) {}

  createDay(userId: number, name: string, location: string | null, startedAt = Date.now()): number {
    return this.db.transaction(() => {
      const insert = this.db.prepare(`INSERT INTO days (code, name, location, creator_id, started_at)
        VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`)
      let r = insert.run(newCode(), name, location, userId, startedAt)
      while (!r.changes) r = insert.run(newCode(), name, location, userId, startedAt)
      const id = Number(r.lastInsertRowid)
      this.addMember(id, userId)
      return id
    })()
  }

  addMember(dayId: number, userId: number) {
    this.db.prepare('INSERT INTO members (day_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING').run(dayId, userId)
  }

  /**
   * Deletes the account with its positions, runs and jumps. Days they started go to another member,
   * or are deleted if nobody else is in them. Returns the days that remain.
   */
  deleteUser(userId: number): number[] {
    return this.db.transaction(() => {
      const days = (this.db.prepare('SELECT day_id FROM members WHERE user_id = ?').all(userId) as { day_id: number }[]).map((r) => r.day_id)
      this.db.prepare('DELETE FROM members WHERE user_id = ?').run(userId)
      this.db.prepare(`DELETE FROM days WHERE creator_id = ? AND id NOT IN (SELECT day_id FROM members)`).run(userId)
      this.db.prepare(`UPDATE days SET creator_id = (SELECT MIN(user_id) FROM members WHERE day_id = days.id)
        WHERE creator_id = ?`).run(userId)
      this.db.prepare('DELETE FROM users WHERE id = ?').run(userId)
      const alive = this.db.prepare('SELECT 1 FROM days WHERE id = ?')
      return days.filter((id) => alive.get(id))
    })()
  }

  dayByCode(code: string) {
    return this.db.prepare('SELECT * FROM days WHERE code = ?').get(code.toUpperCase()) as DayRow | undefined
  }

  /** The day, only if this user belongs to it. */
  dayFor(dayId: number, userId: number) {
    return this.db.prepare(`SELECT d.* FROM days d JOIN members m ON m.day_id = d.id AND m.user_id = ? WHERE d.id = ?`)
      .get(userId, dayId) as DayRow | undefined
  }

  private memberRow(dayId: number, userId: number) {
    return this.db.prepare(`SELECT m.*, u.username FROM members m JOIN users u ON u.id = m.user_id
      WHERE day_id = ? AND user_id = ?`).get(dayId, userId) as MemberRow | undefined
  }

  private toMember(r: MemberRow): Member {
    return {
      id: r.user_id, username: r.username, stats: statsOf(r),
      phase: r.track ? (JSON.parse(r.track) as Track).phase : 'unknown',
      last: r.last ? JSON.parse(r.last) : null,
    }
  }

  member(dayId: number, userId: number): Member | null {
    const row = this.memberRow(dayId, userId)
    return row ? this.toMember(row) : null
  }

  days(userId: number): DaySummary[] {
    const rows = this.db.prepare(`SELECT d.*, m.*, (SELECT COUNT(*) FROM members WHERE day_id = d.id) AS memberCount
      FROM members m JOIN days d ON d.id = m.day_id WHERE m.user_id = ? ORDER BY d.started_at DESC LIMIT 200`)
      .all(userId) as (DayRow & MemberRow & { memberCount: number })[]
    return rows.map((r) => this.summary(r, r.memberCount, statsOf(r)))
  }

  private summary(d: DayRow, memberCount: number, mine: Stats): DaySummary {
    return {
      id: d.id, name: d.name, location: d.location, startedAt: d.started_at, endedAt: d.ended_at,
      creatorId: d.creator_id, memberCount, mine,
    }
  }

  day(dayId: number, userId: number): Day | null {
    const d = this.dayFor(dayId, userId)
    if (!d) return null
    const members = (this.db.prepare(`SELECT m.*, u.username FROM members m JOIN users u ON u.id = m.user_id
      WHERE day_id = ? ORDER BY u.username`).all(dayId) as MemberRow[]).map((r) => this.toMember(r))
    const mine = members.find((m) => m.id === userId)!.stats
    return { ...this.summary(d, members.length, mine), code: d.code, members }
  }

  /** Ends the day and closes runs still in progress. */
  endDay(dayId: number): number {
    return this.db.transaction(() => {
      const now = Date.now()
      this.db.prepare('UPDATE days SET ended_at = ? WHERE id = ? AND ended_at IS NULL').run(now, dayId)
      for (const row of this.db.prepare(`SELECT m.*, u.username FROM members m JOIN users u ON u.id = m.user_id
        WHERE day_id = ? AND track IS NOT NULL`).all(dayId) as MemberRow[]) {
        const track = JSON.parse(row.track!) as Track
        const run = closeRun(track)
        if (run) this.saveRun(dayId, row.user_id, run)
        this.saveProgress(dayId, row.user_id, track)
      }
      return (this.db.prepare('SELECT ended_at FROM days WHERE id = ?').get(dayId) as DayRow).ended_at!
    })()
  }

  private saveRun(dayId: number, userId: number, run: Run) {
    this.db.prepare(`INSERT INTO runs VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET data = excluded.data`)
      .run(dayId, userId, run.n, JSON.stringify(run))
  }

  runs(dayId: number, userId: number): Run[] {
    return (this.db.prepare('SELECT data FROM runs WHERE day_id = ? AND user_id = ? ORDER BY n')
      .all(dayId, userId) as { data: string }[]).map((r) => JSON.parse(r.data))
  }

  private saveProgress(dayId: number, userId: number, track: Track) {
    const t = totals(this.runs(dayId, userId))
    this.db.prepare(`UPDATE members SET track = ?, runs = ?, distance = ?, vertical = ?, maxSpeed = ?, skiTime = ?
      WHERE day_id = ? AND user_id = ?`)
      .run(JSON.stringify(track), t.runs, t.distance, t.vertical, t.maxSpeed, t.skiTime, dayId, userId)
  }

  /** Records a batch. Resending a batch is harmless: fixes at or before the last one are skipped. */
  record(dayId: number, userId: number, fixes: Fix[]): { accepted: number; finished: Run[] } {
    return this.db.transaction(() => {
      const row = this.memberRow(dayId, userId)!
      const day = this.dayFor(dayId, userId)!
      const track: Track = row.track ? JSON.parse(row.track) : newTrack()
      const from = day.started_at - SKEW
      const to = Math.min(Date.now() + SKEW, day.ended_at ?? Infinity)
      const insert = this.db.prepare('INSERT INTO positions VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
      const finished: Run[] = []
      let accepted = 0
      let last: Fix | null = null
      let altitude = row.altitude
      for (const fix of [...fixes].sort((a, b) => a.t - b.t)) {
        if (fix.t < from || fix.t > to) continue
        const r = advance(track, fix)
        if (r.finished) { this.saveRun(dayId, userId, r.finished); finished.push(r.finished) }
        if (!r.accepted) continue
        insert.run(dayId, userId, fix.t, fix.lat, fix.lon, r.alt, fix.speed)
        if (r.alt !== null) altitude = Math.max(altitude ?? -Infinity, r.alt)
        last = r.alt === fix.alt ? fix : { ...fix, alt: track.sure?.alt ?? null }
        accepted++
      }
      if (day.ended_at) { // late upload from a phone that was out of signal
        const run = closeRun(track)
        if (run) { this.saveRun(dayId, userId, run); finished.push(run) }
      }
      if (track.current) this.saveRun(dayId, userId, track.current)
      this.saveProgress(dayId, userId, track)
      if (last) {
        this.db.prepare('UPDATE members SET last = ?, altitude = ? WHERE day_id = ? AND user_id = ?')
          .run(JSON.stringify(last), altitude, dayId, userId)
      }
      return { accepted, finished }
    })()
  }

  jump(dayId: number, userId: number, t: number, air: number): boolean {
    return this.db.transaction(() => {
      const r = this.db.prepare('INSERT INTO jumps VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').run(dayId, userId, t, air)
      if (r.changes) {
        this.db.prepare('UPDATE members SET jumps = jumps + 1, bestAir = MAX(bestAir, ?) WHERE day_id = ? AND user_id = ?')
          .run(air, dayId, userId)
      }
      return r.changes > 0
    })()
  }

  /** At most ~2000 evenly spaced points, enough for a map line. */
  trail(dayId: number, userId: number) {
    const { n } = this.db.prepare('SELECT COUNT(*) AS n FROM positions WHERE day_id = ? AND user_id = ?')
      .get(dayId, userId) as { n: number }
    return this.db.prepare(`SELECT t, lat, lon, alt, speed, NULL AS accuracy FROM (
        SELECT *, ROW_NUMBER() OVER (ORDER BY t) AS i FROM positions WHERE day_id = ? AND user_id = ?
      ) WHERE i % ? = 0 OR i = ? ORDER BY t`).all(dayId, userId, Math.ceil(n / 2000) || 1, n) as Fix[]
  }

  /** Roughly where someone skied that day; null before their first position. */
  whereabouts(dayId: number, userId: number) {
    const r = this.db.prepare('SELECT AVG(lat) AS lat, AVG(lon) AS lon FROM positions WHERE day_id = ? AND user_id = ?')
      .get(dayId, userId) as { lat: number | null; lon: number | null }
    return r.lat === null || r.lon === null ? null : { lat: r.lat, lon: r.lon }
  }

  /** The corners of someone's track. */
  extent(dayId: number, userId: number) {
    const r = this.db.prepare('SELECT MAX(lat) AS north, MIN(lat) AS south, MIN(lon) AS west, MAX(lon) AS east FROM positions WHERE day_id = ? AND user_id = ?')
      .get(dayId, userId) as { north: number | null; south: number; west: number; east: number }
    return r.north === null ? null : { ...r, north: r.north }
  }

  /** Fills in the place if nobody typed one. */
  suggestLocation(dayId: number, name: string) {
    this.db.prepare(`UPDATE days SET location = ? WHERE id = ? AND COALESCE(location, '') = ''`).run(name.slice(0, 60), dayId)
  }

  totals(userId: number): Totals {
    return this.db.prepare(`SELECT COUNT(*) AS days, COALESCE(SUM(runs),0) AS runs, COALESCE(SUM(distance),0) AS distance,
      COALESCE(SUM(vertical),0) AS vertical, COALESCE(MAX(maxSpeed),0) AS maxSpeed, COALESCE(SUM(skiTime),0) AS skiTime,
      COALESCE(SUM(jumps),0) AS jumps, COALESCE(MAX(bestAir),0) AS bestAir, MAX(altitude) AS altitude
      FROM members WHERE user_id = ?`).get(userId) as Totals
  }

  /** Your days around a place, newest first, with everyone who was in them. */
  daysNear(userId: number, at: { lat: number; lon: number }, within: number, limit: number) {
    return this.days(userId).filter((d) => { const w = this.usual(d, userId); return w && distance(w, at) < within }).slice(0, limit)
      .map((d) => ({ id: d.id, members: this.db.prepare('SELECT u.id, u.username FROM members m JOIN users u ON u.id = m.user_id WHERE m.day_id = ? AND m.runs > 0').all(d.id) as User[] }))
  }
  private spots = new Map<string, { lat: number; lon: number } | null>()
  /** whereabouts() reads a whole track, so finished days are remembered. */
  usual(d: DaySummary, userId: number) {
    const key = `${d.id}/${userId}/${d.endedAt ? d.mine.runs : 'open'}`
    if (d.endedAt && this.spots.has(key)) return this.spots.get(key)!
    const w = this.whereabouts(d.id, userId)
    if (d.endedAt) { if (this.spots.size > 5000) this.spots.clear(); this.spots.set(key, w) }
    return w
  }
  points(dayId: number, userId: number, from: number, to: number) {
    return this.db.prepare('SELECT lat, lon FROM positions WHERE day_id = ? AND user_id = ? AND t BETWEEN ? AND ? ORDER BY t').all(dayId, userId, from, to) as { lat: number; lon: number }[]
  }

  /** Every point between two times. */
  stretch(dayId: number, userId: number, from: number, to: number) {
    return this.db.prepare('SELECT t, lat, lon, alt, speed, NULL AS accuracy FROM positions WHERE day_id = ? AND user_id = ? AND t BETWEEN ? AND ? ORDER BY t').all(dayId, userId, from, to) as Fix[]
  }

  /** Everyone you have shared a day with, whoever you skied with last first. */
  friends(userId: number): Friend[] {
    const rows = this.db.prepare(`SELECT u.id, u.username, d.id AS dayId, d.name, d.location, d.started_at AS startedAt, d.ended_at AS endedAt,
        a.runs AS myRuns, a.vertical AS myVertical, b.runs, b.vertical, b.last, b.track
      FROM members a JOIN members b ON b.day_id = a.day_id AND b.user_id <> a.user_id JOIN days d ON d.id = a.day_id JOIN users u ON u.id = b.user_id
      WHERE a.user_id = ? ORDER BY d.started_at DESC LIMIT 1000`).all(userId) as (User & { dayId: number; name: string; location: string | null; startedAt: number; endedAt: number | null; myRuns: number; myVertical: number; runs: number; vertical: number; last: string | null; track: string | null })[]
    const by = new Map<number, Friend>()
    for (const r of rows) {
      let f = by.get(r.id)
      if (!f) by.set(r.id, f = { id: r.id, username: r.username, days: [], live: null })
      f.days.push({ dayId: r.dayId, name: r.name, location: r.location, startedAt: r.startedAt, mine: { runs: r.myRuns, vertical: r.myVertical }, theirs: { runs: r.runs, vertical: r.vertical } })
      const last = !r.endedAt && r.last ? JSON.parse(r.last) as Fix : null
      if (last && !f.live && Date.now() - last.t < 30 * 60_000) f.live = { dayId: r.dayId, phase: r.track ? (JSON.parse(r.track) as Track).phase : 'unknown', last }
    }
    return [...by.values()]
  }

  /** You and everyone you have shared a day with. */
  leaderboard(userId: number, metric: Metric): LeaderRow[] {
    const agg = { maxSpeed: 'MAX(m.maxSpeed)', bestAir: 'MAX(m.bestAir)', distance: 'SUM(m.distance)', vertical: 'SUM(m.vertical)', runs: 'SUM(m.runs)' }[metric]
    return this.db.prepare(`SELECT u.id, u.username, ${agg} AS value FROM members m JOIN users u ON u.id = m.user_id
      WHERE m.user_id = @me OR m.user_id IN (
        SELECT b.user_id FROM members a JOIN members b ON b.day_id = a.day_id WHERE a.user_id = @me)
      GROUP BY u.id HAVING value > 0 ORDER BY value DESC LIMIT 100`).all({ me: userId }) as LeaderRow[]
  }
}
