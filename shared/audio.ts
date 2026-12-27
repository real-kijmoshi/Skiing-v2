/** Walkie-talkie audio: 16 kHz mono, G.711 mu-law, one byte per sample. */
export const RATE = 16_000
export const MAX_FRAME = 8_000

export function encodeMuLaw(input: Float32Array) {
  const out = new Uint8Array(input.length)
  for (let i = 0; i < input.length; i++) {
    let s = Math.round(Math.max(-1, Math.min(1, input[i]!)) * 32_635)
    const sign = s < 0 ? 0x80 : 0
    s = Math.abs(s) + 132
    const exp = Math.max(0, 31 - Math.clz32(s) - 7)
    out[i] = ~(sign | (exp << 4) | ((s >> (exp + 3)) & 15)) & 0xff
  }
  return out
}

export function decodeMuLaw(input: Uint8Array) {
  const out = new Float32Array(input.length)
  for (let i = 0; i < input.length; i++) {
    const u = ~input[i]! & 0xff
    const mag = ((((u & 15) << 3) + 132) << ((u >> 4) & 7)) - 132
    out[i] = (u & 0x80 ? -mag : mag) / 32_768
  }
  return out
}

/** Linear resampling, for microphones that can't deliver 16 kHz themselves. */
export function resample(input: Float32Array, from: number, to = RATE) {
  if (from === to) return input
  const out = new Float32Array(Math.floor((input.length * to) / from))
  for (let i = 0; i < out.length; i++) {
    const at = (i * from) / to, k = Math.floor(at), a = input[k]!, b = input[k + 1] ?? a
    out[i] = a + (b - a) * (at - k)
  }
  return out
}
