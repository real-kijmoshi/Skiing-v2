/** How fast you were, as a colour. The steps are the same every day, so days can be compared. */
const STEPS: [kmh: number, rgb: [number, number, number]][] = [[12, [47, 184, 166]], [26, [70, 208, 110]], [42, [255, 209, 46]], [56, [255, 140, 40]], [72, [242, 48, 32]]]
export const PACES = STEPS.map((s) => hexOf(s[1]))
function hexOf(c: number[]) { return '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('') }
/** Metres a second to a colour, blended between the steps. */
export function paceOf(speed: number) {
  const v = speed * 3.6, i = STEPS.findIndex((s) => s[0] >= v)
  if (i === 0) return PACES[0]!
  if (i < 0) return PACES.at(-1)!
  const [a, from] = STEPS[i - 1]!, [b, to] = STEPS[i]!, k = (v - a) / (b - a)
  return hexOf(from.map((x, j) => x + (to[j]! - x) * k))
}
/** The speed at each point, evened out over its neighbours so that the GPS doesn't make the colours flicker. */
export function evened(points: { speed?: number | null }[]) {
  return points.map((_, i) => {
    let v = 0, n = 0
    for (let k = Math.max(0, i - 6); k <= Math.min(points.length - 1, i + 6); k++) { v += points[k]!.speed ?? 0; n++ }
    return v / n
  })
}
