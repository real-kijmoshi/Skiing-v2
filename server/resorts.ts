import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import type { DB } from './db.js'
import { FAMOUS } from '../shared/famous.js'
import { distance } from '../shared/geo.js'
import type { Difficulty, Lift, Piste, Resort } from '../shared/types.js'

const KEEP = 30 * 24 * 3600_000
/** After a failure, leave the public server alone for a while. */
const PAUSE = 5 * 60_000
/** Between two areas fetched ahead of time, so that the public server hardly notices. */
const STEP = 3 * 60_000
/** A neighbouring area is better than none, as long as it still covers this spot. */
const NEARBY = 5000
const GRID = 0.05
const REACH = 0.06
const grid = (n: number) => Math.round(n / GRID) * GRID
export const keyOf = (at: { lat: number; lon: number }) => `${grid(at.lat).toFixed(2)},${grid(at.lon).toFixed(2)}`

interface Element {
  type: string; tags?: Record<string, string>; geometry?: { lat: number; lon: number }[]; center?: { lat: number; lon: number }
}
export interface Seed { /** When the oldest of them was fetched. */ at: number; areas: Record<string, Resort> }
type Load = (query: string) => Promise<{ elements: Element[]; remark?: string }>

const overpass: Load = async (query) => {
  const res = await fetch(process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter', {
    method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'ski-day-tracker/2' }, signal: AbortSignal.timeout(40_000),
  })
  if (!res.ok) throw new Error(`Overpass answered ${res.status}`)
  return res.json() as ReturnType<Load>
}

/** Ski areas from OpenStreetMap, kept in the database so each area is fetched about once a month. */
export class Resorts {
  private loading = new Map<string, Promise<Resort | null>>()
  private pausedUntil = 0
  private timer?: ReturnType<typeof setTimeout>
  constructor(private db: DB, private load: Load = overpass) {}

  /** Well-known mountains come with the app, so they are there even when OpenStreetMap is busy. What was fetched since is newer and stays. */
  seed(file: string) {
    if (!existsSync(file)) return
    const { at, areas } = JSON.parse(gunzipSync(readFileSync(file)).toString()) as Seed
    const add = this.db.prepare('INSERT INTO resorts (key, data, fetched_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET data = excluded.data, fetched_at = excluded.fetched_at WHERE excluded.fetched_at > fetched_at')
    for (const [key, resort] of Object.entries(areas)) add.run(key, JSON.stringify(resort), at)
  }
  /** Fetches the well-known mountains that are still missing, one at a time and slowly. */
  warm(step = STEP) {
    const next = FAMOUS.map(([, , lat, lon]) => ({ lat, lon })).find((at) => !this.stored(at))
    if (!next) return
    this.timer = setTimeout(() => void this.near(next).finally(() => { if (this.timer) this.warm(step) }), step)
    this.timer.unref()
  }
  rest() { clearTimeout(this.timer); this.timer = undefined }

  async near(at: { lat: number; lon: number }): Promise<Resort | null> {
    const lat = grid(at.lat), lon = grid(at.lon), key = keyOf(at)
    const row = this.db.prepare('SELECT data, fetched_at FROM resorts WHERE key = ?').get(key) as { data: string; fetched_at: number } | undefined
    const old = row ? JSON.parse(row.data) as Resort : null
    if (row && row.fetched_at > Date.now() - KEEP) return old
    if (Date.now() < this.pausedUntil) return old ?? this.beside(at)
    let job = this.loading.get(key)
    if (!job) {
      job = this.fetch(key, lat, lon).finally(() => this.loading.delete(key))
      this.loading.set(key, job)
    }
    return (await job) ?? old ?? this.beside(at)
  }

  /** What is already here, without asking anyone. */
  stored(at: { lat: number; lon: number }): Resort | null {
    const row = this.db.prepare('SELECT data FROM resorts WHERE key = ?').get(keyOf(at)) as { data: string } | undefined
    return row ? JSON.parse(row.data) : null
  }

  private beside(at: { lat: number; lon: number }): Resort | null {
    let best: string | null = null, near = NEARBY
    for (const { key } of this.db.prepare('SELECT key FROM resorts').all() as { key: string }[]) {
      const [lat, lon] = key.split(',').map(Number) as [number, number], d = distance(at, { lat, lon })
      if (d < near) { near = d; best = key }
    }
    return best ? JSON.parse((this.db.prepare('SELECT data FROM resorts WHERE key = ?').get(best) as { data: string }).data) : null
  }

  private async fetch(key: string, lat: number, lon: number): Promise<Resort | null> {
    const w = REACH / Math.max(0.2, Math.cos((lat * Math.PI) / 180))
    const box = [lat - REACH, lon - w, lat + REACH, lon + w].map((n) => n.toFixed(4)).join(',')
    try {
      const { elements, remark } = await this.load(`[out:json][timeout:30];
(way["piste:type"="downhill"](${box});way["aerialway"](${box}););out tags geom;
nwr["landuse"="winter_sports"]["name"](${box});out tags center;`)
      // Overpass reports timeouts inside a normal answer.
      if (remark?.includes('error')) throw new Error(remark)
      const resort = parse(elements, { lat, lon })
      this.db.prepare('INSERT INTO resorts (key, data, fetched_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET data = excluded.data, fetched_at = excluded.fetched_at')
        .run(key, JSON.stringify(resort), Date.now())
      return resort
    } catch (e) {
      console.error('Piste data:', (e as Error).message)
      this.pausedUntil = Date.now() + PAUSE
      return null
    }
  }
}

const LIFTS = new Set(['cable_car', 'gondola', 'mixed_lift', 'chair_lift', 'drag_lift', 't-bar', 'j-bar', 'platter', 'rope_tow', 'magic_carpet'])

export function parse(elements: Element[], middle: { lat: number; lon: number }): Resort {
  const pistes: Piste[] = [], lifts: Lift[] = []
  let name: string | null = null, nearest = Infinity
  for (const { tags = {}, geometry, center } of elements) {
    if (tags.landuse === 'winter_sports' && center) {
      const d = distance(center, middle)
      if (d < nearest) { nearest = d; name = tags.name ?? null }
    }
    if (!geometry || geometry.length < 2) continue
    const line = geometry.map((p): [number, number] => [round(p.lat), round(p.lon)])
    if (LIFTS.has(tags.aerialway ?? '')) lifts.push({ name: tags.name ?? tags.ref ?? null, kind: tags.aerialway!, line })
    else if (tags['piste:type'] === 'downhill' && tags.area !== 'yes') pistes.push({ name: pisteName(tags), difficulty: difficulty(tags['piste:difficulty'], line[0]![1]), line })
  }
  return { name, pistes, lifts }
}
const round = (n: number) => Math.round(n * 1e5) / 1e5

function pisteName(tags: Record<string, string>) {
  const name = tags['piste:name'] ?? tags.name, ref = tags['piste:ref'] ?? tags.ref
  if (!name || !ref || name.split(/\s+/).includes(ref)) return name ?? ref ?? null
  return `${ref} ${name}`
}
/** The colour on the sign: North America has no red pistes. */
function difficulty(tag: string | undefined, lon: number): Difficulty {
  const america = lon < -30
  if (tag === 'novice') return 'green'
  if (tag === 'easy') return america ? 'green' : 'blue'
  if (tag === 'intermediate') return america ? 'blue' : 'red'
  if (tag === 'advanced' || tag === 'expert') return 'black'
  return tag === 'freeride' || tag === 'extreme' ? 'freeride' : 'unknown'
}
