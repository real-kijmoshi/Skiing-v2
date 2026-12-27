import type { Fix } from '../../../shared/types.js'

/** Blue is slow, red is fast. The steps are the same every day, so colours can be compared. */
const STEPS: [kmh: number, color: string][] = [[18, '#2f9bff'], [28, '#1fc7c1'], [38, '#4fd675'], [50, '#ffd12e'], [62, '#ff9230'], [Infinity, '#ff4a3d']]
export const SPEED_COLORS = STEPS.map((s) => s[1])

/** Cuts a run into pieces of one colour. Neighbouring pieces share a point, so the line has no gaps. */
export function bySpeed<P extends Pick<Fix, 'speed' | 't'>>(points: P[]): { color: string; points: P[] }[] {
  const out: { color: string; points: P[] }[] = []
  for (let i = 1; i < points.length; i++) {
    const near = points.slice(Math.max(0, i - 4), i + 5)
    const v = near.reduce((a, p) => a + (p.speed ?? 0), 0) / near.length * 3.6
    // Without points for a minute you were standing still or indoors.
    const color = points[i]!.t - points[i - 1]!.t > 60_000 ? SPEED_COLORS[0]! : STEPS.find((s) => v < s[0])![1]
    const last = out.at(-1)
    if (last?.color === color) last.points.push(points[i]!)
    else out.push({ color, points: [points[i - 1]!, points[i]!] })
  }
  return out
}
