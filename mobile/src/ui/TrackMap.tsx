import { memo, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import type { Fix } from '@shared/types'
import { bySpeed } from '../lib/speed'
import type { Leg } from '../lib/timeline'
import { useC } from './parts'

/** The shape of a day: a small drawing of your track, north up. */
export const TrackMap = memo(function TrackMap({ legs, size }: { legs: Leg[] | null; size: number }) {
  const c = useC()
  const drawn = useMemo(() => {
    const all = legs?.flatMap((l) => l.points) ?? []
    if (all.length < 2) return null
    const k = Math.cos((all[0]!.lat * Math.PI) / 180)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of all) { x0 = Math.min(x0, p.lon * k); x1 = Math.max(x1, p.lon * k); y0 = Math.min(y0, p.lat); y1 = Math.max(y1, p.lat) }
    const z = (size - 14) / Math.max(x1 - x0, y1 - y0, 1e-4)
    const path = (points: Fix[]) => points.map((p, i) =>
      `${i ? 'L' : 'M'}${(size / 2 + (p.lon * k - (x0 + x1) / 2) * z).toFixed(1)} ${(size / 2 - (p.lat - (y0 + y1) / 2) * z).toFixed(1)}`).join('')
    const runs = new Map<string, string>()
    for (const l of legs!) if (l.kind === 'run') for (const s of bySpeed(l.points)) runs.set(s.color, (runs.get(s.color) ?? '') + path(s.points))
    return [...runs]
  }, [legs, size])
  return (
    <View style={[styles.box, { width: size, height: size, backgroundColor: c.fill }]}>
      {drawn && <Svg width={size} height={size}>
        {drawn.map(([color, d]) => <Path key={color} d={d} fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />)}
      </Svg>}
    </View>
  )
})
const styles = StyleSheet.create({ box: { borderRadius: 16, borderCurve: 'continuous', overflow: 'hidden' } })
