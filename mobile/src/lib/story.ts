import type { DaySummary, Difficulty } from '@shared/types'
import { clock, hours, km, kmh, metres, runs } from './format'
import { seasonOf, type Leg } from './timeline'

/** Heights people can picture, from the ground up. */
export const LANDMARKS: [height: number, name: string][] = [
  [96, 'Big Ben'], [330, 'Eiffel Tower'], [828, 'Burj Khalifa'], [1642, 'Lake Baikal, floor to surface'], [4478, 'Matterhorn'], [8849, 'Everest'],
  [18_900, 'Water boils at body heat'], [38_969, 'Baumgartner’s jump'], [100_000, 'Space'], [408_000, 'Space Station'],
]
export interface Chapter {
  id: 'day' | 'fast' | 'long' | 'height' | 'season'
  /** The run the camera flies to. */
  leg: string | null
  /** What stands behind the ridge, and what it counts. */
  figure: number; unit: string
  title: string; text: string
}
const said = (h: { name: string }) => (h.name === 'Everest' ? 'Everest' : `the ${h.name}`)
const took = (ms: number) => { const m = Math.max(1, Math.round(ms / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }

/** The day in a few pictures. It says what the numbers mean next to your own days, and never asks for more. */
export function storyOf(day: DaySummary, days: DaySummary[], legs: Leg[], places: Map<string, { sign: string | null; name: string; difficulty: Difficulty | null }>): Chapter[] {
  const { mine } = day
  const skied = legs.filter((l) => l.kind === 'run')
  // As it was that evening: later days don't count.
  const others = days.filter((d) => d.id !== day.id && d.startedAt <= day.startedAt && d.mine.runs > 0)
  const season = others.filter((d) => seasonOf(d.startedAt) === seasonOf(day.startedAt))
  if (!mine.runs || !skied.length) return [{ id: 'day', leg: null, figure: 0, unit: 'metres down', title: 'No runs this time', text: 'Some days are for the view. A run counts once you have dropped 30 metres.' }]

  const out: Chapter[] = []
  const name = (l: Leg) => places.get(l.id)?.name ?? `run ${l.run!.n}`
  const first = skied[0]!, last = skied.at(-1)!
  const most = Math.max(0, ...season.map((d) => d.mine.vertical)), usual = season.length ? season.reduce((a, d) => a + d.mine.vertical, 0) / season.length : 0
  out.push({
    id: 'day', leg: null, figure: mine.vertical, unit: 'metres down',
    title: !others.length ? 'Your first day is in' : !season.length ? 'The season is open' : mine.vertical > most ? 'Your biggest day so far this season' : mine.vertical > usual ? 'More than your usual day' : mine.runs < 4 ? 'Short, and it counts' : 'An easy day out',
    text: mine.runs === 1 ? `One run at ${clock(first.startedAt)}, ${km(mine.distance)} km.` : `${runs(mine.runs)} between ${clock(first.startedAt)} and ${clock(last.endedAt)}. ${hours(mine.skiTime).join('\u00a0')} of that on your skis.`,
  })

  const fast = skied.reduce((a, l) => (l.run!.maxSpeed > a.run!.maxSpeed ? l : a))
  const quickest = others.reduce<DaySummary | null>((a, d) => (!a || d.mine.maxSpeed > a.mine.maxSpeed ? d : a), null)
  const v = kmh(fast.run!.maxSpeed), before = quickest ? kmh(quickest.mine.maxSpeed) : 0
  if (skied.length > 1) out.push({
    id: 'fast', leg: fast.id, figure: v, unit: 'km/h', title: `Fastest on ${name(fast)}`,
    text: !quickest ? `At ${clock(fast.startedAt)}. That is your mark from now on.` : v > before ? `At ${clock(fast.startedAt)}. Your fastest so far, ${v - before} km/h more than on “${quickest.name}”.` : v === before ? `At ${clock(fast.startedAt)}. Level with your fastest ever.` : `At ${clock(fast.startedAt)}. Your fastest is still ${before}, on “${quickest.name}”.`,
  })
  const long = skied.reduce((a, l) => (l.run!.vertical > a.run!.vertical ? l : a))
  if (skied.length > 2 && long !== fast) out.push({
    id: 'long', leg: long.id, figure: long.run!.vertical, unit: 'metres in one go', title: `Longest was ${name(long)}`,
    text: `${km(long.run!.distance)}\u00a0km in ${took(long.endedAt - long.startedAt)}, from ${clock(long.startedAt)}.`,
  })

  const h = LANDMARKS.filter((m) => m[0] <= mine.vertical && m[0] <= 8849).at(-1)
  if (h) {
    const n = mine.vertical / h[0]
    out.push({
      id: 'height', leg: null, figure: mine.vertical, unit: 'metres down',
      title: n < 1.15 ? `The height of ${said({ name: h[1].split(',')[0]! })}` : `${n < 10 ? n.toFixed(1).replace('.0', '') : Math.round(n)} times ${said({ name: h[1].split(',')[0]! })}`,
      text: `${h[1]} is ${metres(h[0])} metres. You came down ${metres(mine.vertical)}, a run at a time.`,
    })
  }
  if (season.length) {
    const total = season.reduce((a, d) => a + d.mine.vertical, mine.vertical), share = Math.round((mine.vertical / usual - 1) * 100)
    out.push({
      id: 'season', leg: null, figure: total, unit: 'metres this season', title: `${season.length + 1} days so far`,
      text: Math.abs(share) < 8 ? 'This one was right around your average.' : share > 0 ? (share > 150 ? `This one was ${(mine.vertical / usual).toFixed(1)} times your average. Tired legs tomorrow are normal.` : `This one was ${share}% above your average. Tired legs tomorrow are normal.`) : `This one was lighter than your average of ${metres(usual)}. Easy days keep the season long.`,
    })
  }
  return out
}
