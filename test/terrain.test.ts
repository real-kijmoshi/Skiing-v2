import { deflateSync } from 'node:zlib'
import { expect, test, vi } from 'vitest'
import { openDb } from '../server/db.js'
import { elevations, Terrains } from '../server/terrain.js'
import { sunAt } from '../shared/sun.js'
import { heightAt, pack, unpack } from '../shared/terrain.js'
import { lightAt } from '../mobile/src/lib/light.js'

/** A terrarium tile with one height, written with the given PNG filter. */
function tile(metres: number, filter = 0) {
  const v = metres + 32768, rgb = [v >> 8, v & 255, 0], raw = Buffer.alloc((256 * 3 + 1) * 256)
  for (let y = 0; y < 256; y++) {
    raw[y * 769] = filter
    for (let i = 0; i < 768; i++) {
      const left = i >= 3 ? rgb[i % 3]! : 0, up = y ? rgb[i % 3]! : 0, corner = y && i >= 3 ? rgb[i % 3]! : 0
      const guess = [0, left, up, (left + up) >> 1, left || corner ? left : up][filter]!
      raw[y * 769 + 1 + i] = rgb[i % 3]! - guess
    }
  }
  const chunk = (type: string, data: Buffer) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(type, 4, 'latin1'); data.copy(b, 8); return b }
  const head = Buffer.alloc(13); head.writeUInt32BE(256); head.writeUInt32BE(256, 4); head[8] = 8; head[9] = 2
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
const track = { north: 46.02, south: 45.98, west: 7.65, east: 7.7 }

test.each([0, 1, 2, 3, 4])('reads PNG filter %d', (f) => {
  const out = elevations(tile(2345, f))
  expect(out[0]).toBe(2345); expect(out[65535]).toBe(2345); expect(out[300]).toBe(2345)
})
test('loads each tile once and survives packing', async () => {
  const load = vi.fn(async (_z: number, _x: number, y: number) => tile(y)), terrains = new Terrains(openDb(':memory:'), load, 32)
  const t = (await terrains.around(track))!, n = load.mock.calls.length
  await terrains.around(track)
  expect(load).toHaveBeenCalledTimes(n)
  const u = unpack(pack(t).buffer as ArrayBuffer)
  expect(u.north).toBe(t.north)
  expect(Math.abs(heightAt(u, 46, 7.68) - heightAt(t, 46, 7.68))).toBeLessThan(0.06)
  expect(heightAt(t, 45.95, 7.68)).toBeGreaterThan(heightAt(t, 46.05, 7.68)) // tile rows count southwards
})
test('gives up quietly when the tiles are away or the track is huge', async () => {
  const load = vi.fn(async () => { throw new Error('offline') }), terrains = new Terrains(openDb(':memory:'), load, 32)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(await terrains.around(track)).toBeNull()
  const n = load.mock.calls.length
  expect(await terrains.around(track)).toBeNull()
  expect(load).toHaveBeenCalledTimes(n)
  expect(await new Terrains(openDb(':memory:'), async () => tile(1), 32).around({ north: 47, south: 45, west: 6, east: 9 })).toBeNull()
})
test('refuses bytes that are not a terrain', () => { expect(() => unpack(new ArrayBuffer(60))).toThrow() })
test('knows where the sun was', () => {
  // Zermatt at solar noon: 90 - 46 - 23.4 degrees in December, 90 - 46 + 23.4 in June.
  const [az, el] = sunAt(Date.UTC(2026, 11, 21, 11, 28), 46, 7.7)
  expect(az).toBeGreaterThan(178); expect(az).toBeLessThan(182); expect(el).toBeCloseTo(20.6, 0)
  expect(sunAt(Date.UTC(2026, 5, 21, 11, 31), 46, 7.7)[1]).toBeCloseTo(67.4, 0)
  expect(sunAt(Date.UTC(2026, 11, 21, 8, 0), 46, 7.7)[0]).toBeLessThan(140)
  expect(lightAt(Date.UTC(2026, 11, 21, 23, 0), 46, 7.7).dark).toBe(true)
  expect(lightAt(Date.UTC(2026, 11, 21, 11, 0), 46, 7.7).dark).toBe(false)
})
