import { inflateSync } from 'node:zlib'
import type { DB } from './db.js'
import type { Terrain } from '../shared/terrain.js'

const SIZE = 256
const M = 111_195
/** Points along each side of the answer. */
const GRID = 512
const PAUSE = 5 * 60_000

interface Box { north: number; south: number; west: number; east: number }
type Load = (z: number, x: number, y: number) => Promise<Buffer>

/** The open elevation tiles that Mapzen started, hosted by AWS. Free and without a key. */
const tiles: Load = async (z, x, y) => {
  const base = process.env.TERRAIN_URL || 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium'
  const res = await fetch(`${base}/${z}/${x}/${y}.png`, { signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`Elevation tiles answered ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

/** The shape of the mountains around a track. Tiles are kept in the database, because mountains don't move. */
export class Terrains {
  private loading = new Map<string, Promise<Float32Array>>()
  private pausedUntil = 0
  constructor(private db: DB, private load: Load = tiles, private grid = GRID) {}

  /** Null when the tiles can't be reached, or when the track covers more than one mountain region. */
  async around(track: Box): Promise<Terrain | null> {
    const lat = Math.round((track.north + track.south) / 2 / 0.02) * 0.02, lon = Math.round((track.west + track.east) / 2 / 0.02) * 0.02
    const squeeze = Math.cos((lat * Math.PI) / 180)
    const reach = Math.max(track.north - track.south, (track.east - track.west) * squeeze) / 2 * M
    if (reach > 25_000 || Math.abs(lat) > 75) return null
    // Steps of 2 km, so that a day in progress doesn't ask for a new map after every run.
    const half = Math.max(9000, Math.ceil((reach + 8500) / 2000) * 2000)
    const box = { north: lat + half / M, south: lat - half / M, west: lon - half / M / squeeze, east: lon + half / M / squeeze }
    if (Date.now() < this.pausedUntil) return null
    try {
      return await this.sample(box, half > 16_000 ? 11 : 12)
    } catch (e) {
      console.error('Terrain:', (e as Error).message)
      this.pausedUntil = Date.now() + PAUSE
      return null
    }
  }

  private async sample(box: Box, z: number): Promise<Terrain> {
    const world = SIZE * 2 ** z, n = this.grid
    const px = (lon: number) => ((lon + 180) / 360) * world - 0.5
    const py = (lat: number) => (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2 * world - 0.5
    const x0 = Math.floor(px(box.west) / SIZE), x1 = Math.floor((px(box.east) + 1) / SIZE), y0 = Math.floor(py(box.north) / SIZE), y1 = Math.floor((py(box.south) + 1) / SIZE)
    const wide = x1 - x0 + 1, jobs: Promise<Float32Array>[] = []
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) jobs.push(this.tile(z, ((x % 2 ** z) + 2 ** z) % 2 ** z, y))
    const parts = await Promise.all(jobs)
    const at = (x: number, y: number) => parts[(Math.floor(y / SIZE) - y0) * wide + Math.floor(x / SIZE) - x0]![(y % SIZE) * SIZE + (((x % SIZE) + SIZE) % SIZE)]!
    const heights = new Float32Array(n * n)
    for (let r = 0; r < n; r++) {
      const y = py(box.north + ((r + 0.5) / n) * (box.south - box.north)), j = Math.floor(y), v = y - j
      for (let c = 0; c < n; c++) {
        const x = px(box.west + ((c + 0.5) / n) * (box.east - box.west)), i = Math.floor(x), u = x - i
        heights[r * n + c] = (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
      }
    }
    return { width: n, height: n, ...box, heights }
  }

  private tile(z: number, x: number, y: number): Promise<Float32Array> {
    const key = `${z}/${x}/${y}`
    const row = this.db.prepare('SELECT png FROM tiles WHERE key = ?').get(key) as { png: Buffer } | undefined
    if (row) return Promise.resolve(elevations(row.png))
    let job = this.loading.get(key)
    if (!job) {
      job = this.load(z, x, y).then((png) => {
        const heights = elevations(png)
        this.db.prepare('INSERT OR REPLACE INTO tiles (key, png) VALUES (?, ?)').run(key, png)
        this.db.prepare('DELETE FROM tiles WHERE rowid <= (SELECT MAX(rowid) FROM tiles) - 2000').run()
        return heights
      }).finally(() => this.loading.delete(key))
      this.loading.set(key, job)
    }
    return job
  }
}

/** Metres from a "terrarium" PNG: red * 256 + green + blue / 256 - 32768. */
export function elevations(png: Buffer): Float32Array {
  if (png.readUInt32BE(0) !== 0x89504e47) throw new Error('Not a PNG')
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20), type = png[25]
  if (w !== SIZE || h !== SIZE || png[24] !== 8 || (type !== 2 && type !== 6) || png[28] !== 0) throw new Error('Unexpected PNG format')
  const data: Buffer[] = []
  for (let i = 8; i + 8 <= png.length;) {
    const length = png.readUInt32BE(i)
    if (png.toString('latin1', i + 4, i + 8) === 'IDAT') data.push(png.subarray(i + 8, i + 8 + length))
    i += length + 12
  }
  const bpp = type === 6 ? 4 : 3, line = w * bpp
  const raw = inflateSync(Buffer.concat(data), { maxOutputLength: (line + 1) * h })
  if (raw.length !== (line + 1) * h) throw new Error('Truncated PNG')
  const px = new Uint8Array(line * h), out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (line + 1)]!
    for (let i = 0; i < line; i++) {
      const k = y * line + i, a = i >= bpp ? px[k - bpp]! : 0, b = y ? px[k - line]! : 0, c = y && i >= bpp ? px[k - line - bpp]! : 0
      let add = 0
      if (filter === 1) add = a
      else if (filter === 2) add = b
      else if (filter === 3) add = (a + b) >> 1
      else if (filter === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c }
      px[k] = raw[y * (line + 1) + 1 + i]! + add
    }
    for (let x = 0; x < w; x++) { const k = y * line + x * bpp; out[y * w + x] = px[k]! * 256 + px[k + 1]! + px[k + 2]! / 256 - 32_768 }
  }
  return out
}
