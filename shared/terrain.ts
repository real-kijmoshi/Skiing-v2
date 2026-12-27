/** Heights in metres, row by row from the north-west corner. */
export interface Terrain { width: number; height: number; west: number; east: number; north: number; south: number; heights: Float32Array }

const HEAD = 6 * 8
/** Tenths of a metre above -500 m, which covers every ski area on earth in two bytes a point. */
export function pack(t: Terrain): Uint8Array {
  const out = new Uint8Array(HEAD + t.heights.length * 2), view = new DataView(out.buffer)
  ;[t.width, t.height, t.west, t.east, t.north, t.south].forEach((n, i) => view.setFloat64(i * 8, n, true))
  t.heights.forEach((h, i) => view.setUint16(HEAD + i * 2, Math.max(0, Math.min(65_535, Math.round((h + 500) * 10))), true))
  return out
}
export function unpack(data: ArrayBuffer): Terrain {
  const view = new DataView(data)
  const [width, height, west, east, north, south] = Array.from({ length: 6 }, (_, i) => view.getFloat64(i * 8, true)) as [number, number, number, number, number, number]
  if (!(width > 1 && height > 1 && data.byteLength === HEAD + width * height * 2)) throw new Error('Not a terrain')
  const heights = new Float32Array(width * height)
  for (let i = 0; i < heights.length; i++) heights[i] = view.getUint16(HEAD + i * 2, true) / 10 - 500
  return { width, height, west, east, north, south, heights }
}

export function heightAt(t: Terrain, lat: number, lon: number) {
  const x = Math.min(t.width - 1.001, Math.max(0, ((lon - t.west) / (t.east - t.west)) * t.width - 0.5)), y = Math.min(t.height - 1.001, Math.max(0, ((t.north - lat) / (t.north - t.south)) * t.height - 0.5))
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = j * t.width + i
  return (t.heights[k]! * (1 - u) + t.heights[k + 1]! * u) * (1 - v) + (t.heights[k + t.width]! * (1 - u) + t.heights[k + t.width + 1]! * u) * v
}
