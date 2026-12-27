import { describe, expect, it } from 'vitest'
import type { Fix, Run } from '../shared/types.js'
import { JumpDetector } from '../shared/jumps.js'
import { decodeMuLaw, encodeMuLaw } from '../shared/audio.js'
import { direction, distance } from '../shared/geo.js'
import { advance, closeRun, newTrack } from '../server/tracker.js'
import { simulate, type Leg } from './sim.js'

const start = { t: 1_700_000_000_000, lat: 46, lon: 7, alt: 2000 }
const lift: Leg = { drop: -500, length: 1500, speed: 5, bearing: 0 }
const run: Leg = { drop: 500, length: 2500, speed: 15, bearing: 180 }

function track(fixes: Fix[]) {
  const t = newTrack()
  const runs: Run[] = []
  for (const f of fixes) { const r = advance(t, f).finished; if (r) runs.push(r) }
  const last = closeRun(t)
  if (last) runs.push(last)
  return runs
}

describe('tracker', () => {
  it('counts runs and ignores lifts', () => {
    const runs = track(simulate(start, [lift, run, lift, run]))
    expect(runs).toHaveLength(2)
    for (const r of runs) {
      // The corners here are sharper than on any piste, and the median rounds them off a little.
      expect(Math.abs(r.vertical - 500)).toBeLessThan(15)
      expect(r.distance).toBeGreaterThan(2350)
      expect(r.distance).toBeLessThan(2550)
      expect(r.maxSpeed).toBe(15)
      expect(r.distance / r.skiTime).toBeCloseTo(15, 0)
    }
  })
  it('survives noisy altitude', () => {
    expect(track(simulate(start, [lift, run, lift, run], 10))).toHaveLength(2)
  })
  it('keeps a run together over a flat stretch and leaves the lift queue out', () => {
    const flat = { drop: 0, length: 300, speed: 5, bearing: 180 }
    const runs = track(simulate(start, [run, flat, run, flat, lift]))
    expect(runs).toHaveLength(1)
    expect(runs[0]!.distance).toBeGreaterThan(5150)
    expect(runs[0]!.distance).toBeLessThan(5400)
  })
  it('ignores a GPS glitch, bad accuracy and repeated fixes', () => {
    const fixes = simulate(start, [run])
    const clean = track(fixes)[0]!
    fixes.splice(50, 0, { ...fixes[49]!, t: fixes[49]!.t + 1000, lat: 47 })
    fixes.splice(60, 0, { ...fixes[59]!, t: fixes[59]!.t + 500, lat: fixes[59]!.lat + 0.0002, accuracy: 200 })
    const r = track([...fixes, ...fixes])
    expect(r).toHaveLength(1)
    expect(r[0]!.distance).toBeCloseTo(clean.distance, 3)
  })
  it('makes no runs out of altitude spikes', () => {
    // Taken from real recordings: for a second or two the phone is 30 to 90 m off.
    const fixes = simulate(start, [lift, run, lift, run])
    const clean = track(fixes)
    for (const [i, by] of [[40, -87], [41, 64], [90, 33], [170, -45], [230, 35], [231, 31], [300, 110]] as const) fixes[i] = { ...fixes[i]!, alt: fixes[i]!.alt! + by }
    const spiky = track(fixes)
    expect(spiky).toHaveLength(2)
    spiky.forEach((r, i) => expect(Math.abs(r.vertical - clean[i]!.vertical)).toBeLessThan(15))
  })
  it('adds nothing while standing still', () => {
    const still = Array.from({ length: 600 }, (_, i): Fix => ({
      ...start, t: start.t + i * 1000, lat: 46 + (i % 3) * 0.00002, alt: 2000 + (i % 40), speed: 0, accuracy: 10,
    }))
    expect(track(still)).toEqual([])
  })
  it('starts over after a long gap', () => {
    const a = simulate(start, [run])
    const end = a.at(-1)!
    const b = simulate({ t: end.t + 3600_000, lat: 46.5, lon: 7, alt: 900 }, [run])
    const runs = track([...a, ...b])
    expect(runs.map((r) => Math.round(r.vertical / 10) * 10)).toEqual([500, 500])
  })
  it('works when the state is saved between fixes and early fixes have no altitude', () => {
    let t = newTrack()
    const fixes = simulate(start, [lift, run, lift])
    fixes[0]!.alt = fixes[1]!.alt = null
    let n = 0
    for (const f of fixes) { if (advance(t, f).finished) n++; t = JSON.parse(JSON.stringify(t)) }
    expect(n).toBe(1)
  })
})

it('measures distance and direction', () => {
  expect(distance({ lat: 46, lon: 7 }, { lat: 46.01, lon: 7 })).toBeCloseTo(1112, 0)
  expect(direction({ lat: 46, lon: 7 }, { lat: 46, lon: 7.1 })).toBe('east')
  expect(direction({ lat: 46, lon: 7 }, { lat: 46.1, lon: 6.999 })).toBe('north')
})

it('mu-law keeps audio recognisable', () => {
  const input = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 10) * 0.8)
  const out = decodeMuLaw(encodeMuLaw(input))
  for (let i = 0; i < input.length; i++) expect(Math.abs(out[i]! - input[i]!)).toBeLessThan(0.03)
})

describe('jump detector', () => {
  const feed = (samples: [number, number][]) => {
    const d = new JumpDetector()
    let t = 0
    const out = []
    for (const [g, ms] of samples) for (const end = t + ms; t < end; t += 20) { const j = d.feed(g, t); if (j) out.push(j.air) }
    return out
  }
  it('finds a jump with a landing', () => expect(feed([[9.8, 500], [1, 700], [25, 60], [9.8, 500]])).toEqual([0.7]))
  it('ignores bumps and endless falls', () => {
    expect(feed([[9.8, 500], [1, 160], [25, 60], [9.8, 500]])).toEqual([])
    expect(feed([[9.8, 500], [1, 700], [9.8, 2000], [25, 60]])).toEqual([])
  })
})
