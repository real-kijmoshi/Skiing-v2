import type { Fix } from '../shared/types.js'

export interface Leg { drop: number; length: number; speed: number; bearing?: number }

/** Fixes every 2 s along straight legs. Positive `drop` skis down, negative rides up. */
export function simulate(start: { t: number; lat: number; lon: number; alt: number }, legs: Leg[], noise = 0): Fix[] {
  const out: Fix[] = [{ ...start, speed: 0, accuracy: 5 }]
  let { t, lat, lon, alt } = start
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * noise
  for (const leg of legs) {
    const steps = Math.max(1, Math.round(leg.length / leg.speed / 2))
    const b = ((leg.bearing ?? 0) * Math.PI) / 180
    for (let i = 0; i < steps; i++) {
      t += 2000
      alt -= leg.drop / steps
      lat += ((leg.length / steps) * Math.cos(b)) / 111_195
      lon += ((leg.length / steps) * Math.sin(b)) / (111_195 * Math.cos((lat * Math.PI) / 180))
      out.push({ t, lat, lon, alt: alt + rnd(), speed: leg.speed, accuracy: 5 })
    }
  }
  return out
}
