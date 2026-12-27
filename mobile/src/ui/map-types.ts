import type { Difficulty, Fix, Member, Resort } from '@shared/types'
import type { Leg } from '../lib/timeline'

export interface MapHandle { showEveryone(): void }
export interface MapProps {
  members: Member[]
  meId: number
  selected: number
  talkers: number[]
  legs: Leg[]
  /** The leg shown alone, or null for all. */
  focus: string | null
  /** Where the replay is. */
  cursor: Fix | null
  /** Pistes and lifts to draw. Until they load, OpenSnowMap's tiles stand in. */
  resort: Resort | null
  satellite: boolean
  /** What is shown, for example a day. The camera moves when this changes. */
  scene: string | number
  /** Space covered by the header and the sheet, in points. */
  inset: { top: number; bottom: number }
  onSelect: (id: number) => void
}
export const LEG_COLORS = { run: '#ff6a00', lift: '#d5deee', break: '#8e8e93' }
export const PISTE_COLORS: Record<Difficulty, string> = { green: '#1f9d55', blue: '#1f6fe5', red: '#d5202f', black: '#15181f', freeride: '#e59a00', unknown: '#7a8699' }
export const MATTERHORN = { lat: 45.982, lon: 7.668, heading: 205, pitch: 66, distance: 11_000 }
export const PISTES = 'https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png'

/** What to fit on screen: one leg, or the whole track with everyone who was around. */
export function framing(members: Member[], legs: Leg[], focus: string | null) {
  const one = legs.find((l) => l.id === focus)
  return one && one.points.length > 1 ? one.points : [...legs.flatMap((l) => l.points), ...placesOf(members)]
}

/** Coordinates to show: people seen in the last three hours, or everyone if nobody was. */
export function placesOf(members: Member[]) {
  const places = members.flatMap((m) => (m.last ? [m.last] : []))
  const recent = places.filter((p) => Date.now() - p.t < 3 * 3600_000)
  return recent.length ? recent : places
}
