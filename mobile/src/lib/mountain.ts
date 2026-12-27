/** Paints a mountain: pure geometry, no React. The same seed always gives the same mountain. */
export interface Point { x: number; y: number }
export interface Mountain {
  far: string[]
  body: string
  /** Faces turned away from the sun, and lit ribs inside them. */
  shade: string
  deep: string
  ribs: string
  rocks: string
  trees: string[]
  summit: Point
  /** Height of the skyline at x. */
  skyline: (x: number) => number
}

export function random(seed: number) {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const f = (n: number) => n.toFixed(1)
const path = (pts: Point[], close = true) => pts.map((p, i) => `${i ? 'L' : 'M'}${f(p.x)} ${f(p.y)}`).join('') + (close ? 'Z' : '')

/** Fractal noise from midpoint displacement, in -1..1. */
function noise(rand: () => number, n: number, decay: number) {
  const a = new Float32Array(n + 1)
  let amp = 1
  for (let step = n; step > 1; step >>= 1, amp *= decay) {
    for (let i = step >> 1; i < n; i += step) a[i] = (a[i - (step >> 1)]! + a[Math.min(n, i + (step >> 1))]!) / 2 + (rand() * 2 - 1) * amp
  }
  return a
}

/** A line that zigzags down a face from `from` to `to`, like a rock spur seen from afar. */
function spur(rand: () => number, from: Point, to: Point, wobble: number, steps: number) {
  const out: Point[] = [from]
  let dir = 1
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    // Mostly alternating, with some longer runs, so it doesn't look like a saw
    if (rand() < 0.72) dir = -dir
    const swing = dir * wobble * (0.15 + rand() * rand() * 1.1) * Math.min(1, t * 3)
    out.push({ x: from.x + (to.x - from.x) * t + swing, y: from.y + (to.y - from.y) * (t + (rand() - 0.5) * 0.3 / steps) })
  }
  out.push(to)
  return out
}

/**
 * `cover` lists points that must lie on the mountain, such as a real ski track,
 * so the summit rises above the highest place someone skied.
 * `peaks` places the summits exactly.
 */
export function paint(seed: number, w: number, h: number, { summit = 0.24, cover = [], peaks: given, steep = 1.25 }: { summit?: number; cover?: Point[]; peaks?: Point[]; steep?: number } = {}): Mountain {
  const rand = random(seed)
  const N = 128
  const dx = w / N
  const u = Math.min(w, h)

  const far = [0, 1].map((k) => {
    const n = noise(rand, N, 0.56)
    const top = h * (summit + 0.13 + k * 0.1)
    const phase = rand() * 6
    return path([...Array.from(n, (v, i) => ({ x: i * dx, y: top + v * u * 0.1 - Math.sin(i / 17 + phase) * u * 0.035 })), { x: w, y: h }, { x: 0, y: h }])
  })

  // One main summit and a few lower ones.
  let top: Point = { x: w * (0.42 + rand() * 0.24), y: h * summit }
  if (cover.length) {
    const high = cover.reduce((a, b) => (b.y < a.y ? b : a))
    top = { x: Math.max(w * 0.25, Math.min(w * 0.75, high.x)), y: Math.max(h * 0.04, Math.min(h * summit, high.y - u * 0.09)) }
  }
  const peaks = given ?? [top]
  if (given) top = given.reduce((a, b) => (b.y < a.y ? b : a))
  const side = rand() < 0.5 ? -1 : 1
  if (!given) {
    peaks.push({ x: top.x + side * w * (0.2 + rand() * 0.06), y: top.y + u * (0.15 + rand() * 0.06) })
    peaks.push({ x: top.x - side * w * (0.27 + rand() * 0.08), y: top.y + u * (0.23 + rand() * 0.08) })
    peaks.push({ x: top.x + side * w * (0.46 + rand() * 0.1), y: top.y + u * (0.3 + rand() * 0.08) })
  }
  peaks.sort((a, b) => a.x - b.x)

  const rough = noise(rand, N, 0.6)
  const ys = Array.from({ length: N + 1 }, (_, i) => {
    const x = i * dx
    let y = h * 0.86
    for (const p of peaks) {
      const d = Math.abs(x - p.x) / u
      // Steep near the top, easing out below: the shape of a horn.
      y = Math.min(y, p.y + u * (steep * d - 0.42 * d * d))
    }
    const near = Math.min(...peaks.map((p) => Math.abs(x - p.x))) / u
    return y + rough[i]! * u * 0.045 * Math.min(1, near * 9 + 0.12)
  })
  for (const p of cover) {
    const i = Math.round(p.x / dx)
    for (let k = Math.max(0, i - 6); k <= Math.min(N, i + 6); k++) ys[k] = Math.min(ys[k]!, p.y - u * 0.035 + Math.abs(k - i) * u * 0.012)
  }
  const skyline = (x: number) => {
    const i = Math.max(0, Math.min(N - 1, Math.floor(x / dx))), t = Math.max(0, Math.min(1, x / dx - i))
    return ys[i]! * (1 - t) + ys[i + 1]! * t
  }
  const line = ys.map((y, i) => ({ x: i * dx, y }))
  const body = path([...line, { x: w, y: h }, { x: 0, y: h }])

  // Local summits of the finished skyline carry the light: sun from the left.
  const tops = line.filter((p, i) => i > 2 && i < N - 2 && [1, 2, 3].every((k) => p.y <= (line[i - k]?.y ?? 0) && p.y <= (line[i + k]?.y ?? 0)))
  const shade: string[] = [], deep: string[] = [], ribs: string[] = [], rocks: string[] = []
  tops.forEach((p, k) => {
    const next = tops[k + 1]?.x ?? w + dx * 8
    // Lowest point before the next summit
    let valley = p
    for (const q of line) if (q.x > p.x && q.x <= next && q.y >= valley.y) valley = q
    const prominence = valley.y - p.y
    if (prominence < u * 0.012) return
    const big = Math.min(1, prominence / (u * 0.25))
    const reach = Math.min(h * 0.98, p.y + u * (0.16 + big * 0.75) + (valley.y - p.y) * 0.6)
    const foot = { x: p.x + (valley.x - p.x) * (0.35 + rand() * 0.35), y: reach }
    const divide = spur(rand, p, foot, u * (0.012 + 0.03 * big), 8 + Math.round(big * 18))
    const right = line.filter((q) => q.x > p.x && q.x <= valley.x)
    const back = spur(rand, valley, foot, u * 0.02 * big, 6 + Math.round(big * 10))
    shade.push(path([p, ...right, ...back, ...[...divide].reverse()]))
    // Darker gully just right of the divide
    const g = spur(rand, p, { x: foot.x + u * 0.07 * big, y: p.y + (reach - p.y) * 0.72 }, u * 0.02 * big, 8)
    deep.push(path([...divide.slice(0, Math.ceil(divide.length * 0.6)), ...[...g].reverse()]))
    // Lit ribs cut into the shaded face
    for (let r = 0; r < 1 + big * 5; r++) {
      const s = right[Math.floor((0.12 + rand() * 0.7) * right.length)]
      if (!s) continue
      const len = u * (0.05 + rand() * 0.2 * big), lean = u * (0.01 + rand() * 0.05)
      const a = spur(rand, s, { x: s.x + lean, y: s.y + len }, u * 0.007, 5)
      const b = spur(rand, s, { x: s.x + lean - u * 0.01, y: s.y + len * 1.02 }, u * 0.011, 5).map((q, i, all) => ({ x: q.x - u * 0.02 * Math.sin((i / (all.length - 1)) * Math.PI), y: q.y }))
      ribs.push(path([...a, ...b.reverse()]))
    }
    // Shaded cuts in the sunny face
    const left = line.filter((q) => q.x < p.x && q.x > (tops[k - 1]?.x ?? 0))
    for (let r = 0; r < big * 7; r++) {
      const s = left[Math.floor(rand() * left.length)]
      if (!s) continue
      const y0 = s.y + u * (0.015 + rand() * 0.1), len = u * (0.04 + rand() * 0.17) * (0.5 + big / 2), lean = -u * (0.005 + rand() * 0.04)
      const o = { x: s.x, y: y0 }
      const a = spur(rand, o, { x: s.x + lean, y: y0 + len }, u * 0.006, 5)
      const b = spur(rand, o, { x: s.x + lean, y: y0 + len }, u * 0.009, 5).map((q, i, all) => ({ x: q.x + u * 0.017 * Math.sin((i / (all.length - 1)) * Math.PI), y: q.y }))
      shade.push(path([...a, ...b.reverse()]))
    }
    // Bare rock under the summits, where snow doesn't stick
    for (let r = 0; r < 3 + big * 16; r++) {
      const t = rand() * rand(), i = Math.floor(rand() * 30) - 15
      const x = p.x + i * dx * (0.25 + t), y = skyline(x) + u * (0.012 + t * 0.24)
      const s = u * (0.006 + rand() * 0.018)
      rocks.push(path([{ x, y }, { x: x + s * 0.5, y: y + s * 0.8 }, { x: x + s * 0.25, y: y + s * 2.6 }, { x: x - s * 0.25, y: y + s * 1.5 }]))
    }
  })

  // Firs, denser and larger towards the front
  const rows = [0, 1, 2].map((k) => {
    const out: string[] = []
    const base = h * (0.86 + k * 0.06), size = u * (0.026 + k * 0.017)
    const hill = noise(rand, 64, 0.5)
    for (let x = -size; x < w + size; x += size * (0.34 + rand() * 0.42)) {
      const at = Math.max(0, Math.min(63, Math.floor((x / w) * 64)))
      const y = base + hill[at]! * u * 0.05
      const s = size * (0.65 + rand() * 0.75), q = s * 0.24
      out.push(`M${f(x)} ${f(y - s * 1.7)}l${f(q * 0.55)} ${f(s * 0.6)}h${f(-q * 0.2)}l${f(q * 0.45)} ${f(s * 0.55)}h${f(-q * 0.2)}l${f(q * 0.5)} ${f(s * 0.6)}h${f(-q * 2.2)}l${f(q * 0.5)} ${f(-s * 0.6)}h${f(-q * 0.2)}l${f(q * 0.45)} ${f(-s * 0.55)}h${f(-q * 0.2)}z`)
    }
    const ground = Array.from({ length: 65 }, (_, i) => ({ x: (i / 64) * w, y: base + hill[Math.min(63, i)]! * u * 0.05 - size * 0.1 }))
    out.push(path([...ground, { x: w, y: h }, { x: 0, y: h }]))
    return out.join('')
  })

  return { far, body, shade: shade.join(''), deep: deep.join(''), ribs: ribs.join(''), rocks: rocks.join(''), trees: rows, summit: top, skyline }
}

/** Ski tracks carved down the sunny face: one line for every run. */
export function carve(m: Mountain, seed: number, runs: number, w: number, h: number) {
  const rand = random(seed + 77)
  const n = Math.min(runs, 24)
  const turns = 5 + rand() * 3, phase = rand() * 6
  return Array.from({ length: n }, (_, k) => {
    const t = n === 1 ? 0.5 : k / (n - 1)
    const x0 = m.summit.x - w * 0.012 - t * w * 0.05, x1 = m.summit.x + w * 0.02 - t * Math.min(w * 0.55, m.summit.x * 0.95)
    const y0 = Math.max(m.skyline(x0), m.summit.y) + h * (0.03 + rand() * 0.02), y1 = h * 0.88
    const own = (rand() - 0.5) * 0.7
    return Array.from({ length: 60 }, (_, i) => {
      const s = i / 59
      const x = x0 + (x1 - x0) * (s * 0.55 + s * s * 0.45) + Math.sin(s * turns * Math.PI * 2 + phase + own) * w * 0.016 * Math.min(1, s * 3)
      const y = y0 + (y1 - y0) * s
      return `${i ? 'L' : 'M'}${f(x)} ${f(Math.max(y, m.skyline(x) + 6))}`
    }).join('')
  })
}

export interface Light { sky: [string, string, string]; far: [string, string]; snow: [string, string]; shade: [string, string]; deep: string; rock: string; trees: [string, string, string]; sun: string }

/** The light of one hour in the Alps. Snow shadows are always blue; only the sun changes colour. */
export const LIGHTS = {
  bluebird: { sky: ['#0b4fb3', '#3f8fe6', '#bfe0fa'], far: ['#9cc4ec', '#7fafe2'], snow: ['#ffffff', '#e6f1fc'], shade: ['#5b93d6', '#a9cbee'], deep: '#2f68b5', rock: '#1f4376', trees: ['#2c5f86', '#1b4468', '#0c2a47'], sun: '#fff6d8' },
  dawn: { sky: ['#2a4a8f', '#e08a86', '#ffd9b0'], far: ['#c98f9f', '#9d7ba0'], snow: ['#ffe9d6', '#f6d3cf'], shade: ['#5a64a6', '#a58fb8'], deep: '#3b478a', rock: '#2a2f63', trees: ['#46497f', '#2b3064', '#151a42'], sun: '#fff0cf' },
  glow: { sky: ['#0c1440', '#5a3f86', '#ff8f6b'], far: ['#8a527f', '#5f3f78'], snow: ['#ffb493', '#e88a8e'], shade: ['#3a3f87', '#6d568f'], deep: '#232a66', rock: '#171c4c', trees: ['#2b2a5e', '#191b46', '#0a0e2c'], sun: '#ffd9a8' },
  night: { sky: ['#040a22', '#0d2150', '#2c5590'], far: ['#1d3d72', '#16305f'], snow: ['#b9d3f5', '#7fa3d6'], shade: ['#1b3a72', '#30578f'], deep: '#10275a', rock: '#0a1a40', trees: ['#0f2a55', '#0a1d40', '#050f26'], sun: '#eaf3ff' },
} satisfies Record<string, Light>
export type LightName = keyof typeof LIGHTS

export function lightAt(t: number): LightName {
  const hour = new Date(t).getHours()
  return hour < 6 || hour >= 19 ? 'night' : hour < 9 ? 'dawn' : hour < 16 ? 'bluebird' : 'glow'
}
