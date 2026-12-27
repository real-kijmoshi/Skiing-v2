import { memo, useMemo } from 'react'
import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import type { Fix } from '@shared/types'
import type { Leg } from '../lib/timeline'
import { SIGNAL } from './map-types'

/** The shape of a day: a small drawing of your track, north up. */
export const TrackMap = memo(function TrackMap({ legs, size }: { legs: Leg[] | null; size: number }) {
  const drawn = useMemo(() => {
    const all = legs?.flatMap((l) => l.points) ?? []
    if (all.length < 2) return null
    const k = Math.cos((all[0]!.lat * Math.PI) / 180)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of all) { x0 = Math.min(x0, p.lon * k); x1 = Math.max(x1, p.lon * k); y0 = Math.min(y0, p.lat); y1 = Math.max(y1, p.lat) }
    const z = (size - 14) / Math.max(x1 - x0, y1 - y0, 1e-4)
    const path = (points: Fix[]) => points.map((p, i) =>
      `${i ? 'L' : 'M'}${(size / 2 + (p.lon * k - (x0 + x1) / 2) * z).toFixed(1)} ${(size / 2 - (p.lat - (y0 + y1) / 2) * z).toFixed(1)}`).join('')
    return legs!.filter((l) => l.kind === 'run').map((l) => path(l.points)).join('')
  }, [legs, size])
  return (
    <View style={{ width: size, height: size }}>
      {drawn && <Svg width={size} height={size}>
        <Path d={drawn} fill="none" stroke={SIGNAL} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
      </Svg>}
    </View>
  )
})
