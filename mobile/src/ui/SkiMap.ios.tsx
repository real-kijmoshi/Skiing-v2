import { Fragment, memo, useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import { StyleSheet, useWindowDimensions } from 'react-native'
import MapView, { Marker, Polyline, UrlTile } from 'react-native-maps'
import type { Fix, Resort } from '@shared/types'
import { frame } from '../lib/camera'
import { initials } from '../lib/format'
import { Avatar, Cursor, T } from './parts'
import { evened, paceOf } from '../lib/pace'
import { framing, PISTE_COLORS, PISTES, SIGNAL, type MapHandle, type MapProps } from './map-types'

const at = (line: [number, number][]) => line.map(([latitude, longitude]) => ({ latitude, longitude }))
const coords = (points: Fix[]) => points.map((f) => ({ latitude: f.lat, longitude: f.lon }))
const Pistes = memo(function Pistes({ resort }: { resort: Resort }) {
  return <>
    {resort.lifts.map((l, i) => <Polyline key={`l${i}`} coordinates={at(l.line)} strokeColor="#ffffff90" strokeWidth={1} zIndex={1} />)}
    {resort.pistes.map((p, i) => <Polyline key={`p${i}`} coordinates={at(p.line)} strokeColor={PISTE_COLORS[p.difficulty] + '90'} strokeWidth={2} zIndex={1} lineJoin="round" />)}
  </>
})

/** Apple's 3D satellite map with the resort's pistes and lifts on top. */
export function SkiMap({ members, meId, selected, talkers, legs, focus, cursor, resort, satellite, scene, inset, around, onSelect, ref }: MapProps & { ref: Ref<MapHandle> }) {
  const map = useRef<MapView>(null)
  const ready = useRef(false)
  const placed = useRef<string | number | null>(null)
  const { width, height } = useWindowDimensions()
  const lines = useMemo(() => legs.filter((l) => l.points.length > 1).map((l) => ({ id: l.id, run: l.kind === 'run', at: coords(l.points), colors: l.kind === 'run' ? evened(l.points).map(paceOf) : undefined })), [legs])

  function show(animated: boolean) {
    const places = around ?? framing(members, legs, focus)
    if (!places.length || !ready.current) return false
    const v = frame(places, { width, height, top: inset.top + 40, right: 36, bottom: inset.bottom + 34, left: 36 })
    const camera = { center: { latitude: v.lat, longitude: v.lon }, heading: v.heading, pitch: v.pitch, altitude: v.distance * Math.cos((v.pitch * Math.PI) / 180) }
    if (animated) map.current?.animateCamera(camera, { duration: 1400 })
    else map.current?.setCamera(camera)
    return true
  }
  useImperativeHandle(ref, () => ({ showEveryone: () => { show(true) } }))
  // Flies to a new day as soon as its track is there.
  const first = () => { if (placed.current !== scene && show(placed.current !== null)) placed.current = scene }
  useEffect(first, [members, legs, scene, around])
  // Zooms to a chosen run, and back out again.
  useEffect(() => { if (placed.current !== null) show(true) }, [focus, around])

  return <>
    <MapView ref={map} style={StyleSheet.absoluteFill} mapType={satellite ? 'hybridFlyover' : 'standard'} showsCompass={false} pitchEnabled
      userInterfaceStyle="light" legalLabelInsets={{ top: 0, right: 0, bottom: inset.bottom + 4, left: 16 }} onMapReady={() => { ready.current = true; first() }}
      initialRegion={{ latitude: 46.5, longitude: 9.5, latitudeDelta: 6, longitudeDelta: 6 }}>
      {resort ? <Pistes resort={resort} /> : <UrlTile urlTemplate={PISTES} maximumZ={18} zIndex={1} />}
      {lines.map((l) => {
        const faint = focus !== null && focus !== l.id
        return <Fragment key={l.id}>
          {l.run ? <>
            {!faint && <Polyline coordinates={l.at} strokeColor="#ffffff" strokeWidth={focus ? 10 : 7} zIndex={3} lineJoin="round" />}
            <Polyline coordinates={l.at} strokeColor={SIGNAL + (faint ? '50' : 'ff')} strokeColors={faint ? undefined : l.colors} strokeWidth={focus && !faint ? 7 : 4.5} zIndex={4} lineJoin="round" />
          </> : <Polyline coordinates={l.at} strokeColor={faint ? '#ffffff40' : '#ffffffc0'} strokeWidth={2} lineDashPattern={[6, 5]} zIndex={2} />}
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
    <T kind="note" pointerEvents="none" style={[styles.credit, { bottom: inset.bottom + 6 }]}>{resort ? '© OpenStreetMap contributors' : '© OpenSnowMap, OpenStreetMap'}</T>
  </>
}
const styles = StyleSheet.create({ credit: { position: 'absolute', right: 16, fontSize: 10, lineHeight: 13, textShadowColor: 'rgba(11,21,40,0.9)', textShadowRadius: 4 } })
