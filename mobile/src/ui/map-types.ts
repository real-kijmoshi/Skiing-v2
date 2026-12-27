import type { Fix, Member } from '@shared/types'

export interface MapHandle { showEveryone(): void }
export interface MapProps {
  members: Member[]
  meId: number
  selected: number
  talkers: number[]
  trail: Fix[]
  satellite: boolean
  /** Space covered by the header and the sheet, in points. */
  inset: { top: number; bottom: number }
  onSelect: (id: number) => void
}
export const PISTES = 'https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png'

/** Coordinates to show: people seen in the last three hours, or everyone if nobody was. */
export function placesOf(members: Member[]) {
  const places = members.flatMap((m) => (m.last ? [m.last] : []))
  const recent = places.filter((p) => Date.now() - p.t < 3 * 3600_000)
  return recent.length ? recent : places
}
