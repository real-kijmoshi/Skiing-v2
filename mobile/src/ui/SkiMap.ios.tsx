import { Fragment, memo, useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import { StyleSheet } from 'react-native'
import MapView, { Marker, Polyline, UrlTile } from 'react-native-maps'
import type { Resort } from '@shared/types'
import { initials } from '../lib/format'
import { Avatar, Cursor } from './parts'
import { framing, LEG_COLORS, PISTE_COLORS, PISTES, type MapHandle, type MapProps } from './map-types'

const at = (line: [number, number][]) => line.map(([latitude, longitude]) => ({ latitude, longitude }))
const Pistes = memo(function Pistes({ resort }: { resort: Resort }) {
  return <>
    {resort.lifts.map((l, i) => <Polyline key={`l${i}`} coordinates={at(l.line)} strokeColor="#3a4458" strokeWidth={1.5} zIndex={1} />)}
    {resort.pistes.map((p, i) => <Polyline key={`p${i}`} coordinates={at(p.line)} strokeColor={PISTE_COLORS[p.difficulty] + 'b0'} strokeWidth={2.5} zIndex={1} lineJoin="round" />)}
  </>
})

/** Apple Maps with the resort's pistes and lifts on top. */
export function SkiMap({ members, meId, selected, talkers, legs, focus, cursor, resort, satellite, inset, onSelect, ref }: MapProps & { ref: Ref<MapHandle> }) {
  const map = useRef<MapView>(null)
  const ready = useRef(false)
  const placed = useRef(false)
  const lines = useMemo(() => legs.filter((l) => l.points.length > 1).map((l) => ({ ...l, at: l.points.map((f) => ({ latitude: f.lat, longitude: f.lon })) })), [legs])

  function show(animated: boolean) {
    const places = framing(members, legs, focus)
    if (!places.length || !ready.current) return false
    if (places.length === 1) {
      map.current?.animateToRegion({ latitude: places[0]!.lat - 0.006, longitude: places[0]!.lon, latitudeDelta: 0.03, longitudeDelta: 0.03 }, animated ? 400 : 0)
    } else {
      map.current?.fitToCoordinates(places.map((p) => ({ latitude: p.lat, longitude: p.lon })), {
        animated, edgePadding: { top: inset.top + 50, bottom: inset.bottom + 40, left: 50, right: 50 },
      })
    }
    return true
  }
  useImperativeHandle(ref, () => ({ showEveryone: () => { show(true) } }))
  const first = () => { if (!placed.current) placed.current = show(false) }
  useEffect(first, [members, legs])
  // Zooms to a chosen run, and back out again.
  useEffect(() => { if (placed.current) show(true) }, [focus])

  return (
    <MapView ref={map} style={StyleSheet.absoluteFill} mapType={satellite ? 'hybridFlyover' : 'standard'} showsCompass={false} pitchEnabled
      mapPadding={{ top: inset.top, bottom: inset.bottom, left: 0, right: 0 }} onMapReady={() => { ready.current = true; first() }}
      initialRegion={{ latitude: 46.5, longitude: 9.5, latitudeDelta: 6, longitudeDelta: 6 }}>
      {resort ? <Pistes resort={resort} /> : <UrlTile urlTemplate={PISTES} maximumZ={18} zIndex={1} />}
      {lines.map((l) => {
        const faint = focus !== null && focus !== l.id
        const run = l.kind === 'run'
        return <Fragment key={l.id}>
          {run && !faint && <Polyline coordinates={l.at} strokeColor="#ffffff" strokeWidth={focus ? 9 : 6} zIndex={3} lineJoin="round" />}
          <Polyline coordinates={l.at} strokeColor={LEG_COLORS[l.kind] + (faint ? '40' : 'ff')} strokeWidth={run ? (focus && !faint ? 6 : 4) : 2.5} lineDashPattern={run ? undefined : [6, 5]} zIndex={run ? 4 : 2} lineJoin="round" />
        </Fragment>
      })}
      {cursor && <Marker coordinate={{ latitude: cursor.lat, longitude: cursor.lon }} anchor={{ x: 0.5, y: 0.5 }} zIndex={20}><Cursor /></Marker>}
      {members.map((m) => m.last && (
        <Marker key={m.id} coordinate={{ latitude: m.last.lat, longitude: m.last.lon }} anchor={{ x: 0.5, y: 0.5 }} zIndex={m.id === selected ? 10 : 5}
          accessibilityLabel={m.username} onPress={() => onSelect(m.id)}>
          <Avatar text={initials(m.username)} me={m.id === meId} selected={m.id === selected} talking={talkers.includes(m.id)} />
        </Marker>
      ))}
    </MapView>
  )
}
