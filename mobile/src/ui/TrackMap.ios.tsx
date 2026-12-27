import { memo, useMemo } from 'react'
import { View } from 'react-native'
import MapView, { Polyline } from 'react-native-maps'
import type { Resort } from '@shared/types'
import type { Leg } from '../lib/timeline'
import { LEG_COLORS } from './map-types'
import { useC } from './parts'

/** Your track on a still Apple map. */
export const TrackMap = memo(function TrackMap({ legs, width, height }: { legs: Leg[] | null; resort: Resort | null; width: number; height: number }) {
  const c = useC()
  const view = useMemo(() => {
    const lines = (legs ?? []).filter((l) => l.kind !== 'break' && l.points.length > 1).map((l) => ({ id: l.id, kind: l.kind, at: l.points.map((p) => ({ latitude: p.lat, longitude: p.lon })) }))
    const all = lines.flatMap((l) => l.at)
    if (!all.length) return null
    let n = -90, s = 90, e = -180, w = 180
    for (const p of all) { n = Math.max(n, p.latitude); s = Math.min(s, p.latitude); e = Math.max(e, p.longitude); w = Math.min(w, p.longitude) }
    return { lines, region: { latitude: (n + s) / 2, longitude: (e + w) / 2, latitudeDelta: (n - s) * 1.35 + 0.002, longitudeDelta: (e - w) * 1.35 + 0.002 } }
  }, [legs])
  return (
    <View pointerEvents="none" accessibilityElementsHidden style={{ width, height, backgroundColor: c.fill }}>
      {view && (
        <MapView style={{ width, height }} region={view.region} scrollEnabled={false} zoomEnabled={false} rotateEnabled={false} pitchEnabled={false} showsPointsOfInterests={false} showsCompass={false}>
          {view.lines.map((l) => <Polyline key={l.id} coordinates={l.at} strokeColor={LEG_COLORS[l.kind]} strokeWidth={l.kind === 'run' ? 3 : 1.5} lineDashPattern={l.kind === 'run' ? undefined : [5, 4]} zIndex={l.kind === 'run' ? 2 : 1} lineJoin="round" />)}
        </MapView>
      )}
    </View>
  )
})
