import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import { StyleSheet } from 'react-native'
import MapView, { Marker, Polyline, UrlTile } from 'react-native-maps'
import { initials } from '../lib/format'
import { Avatar } from './parts'
import { PISTES, placesOf, type MapHandle, type MapProps } from './map-types'

/** Apple Maps with OpenSnowMap's pistes and lifts on top. */
export function SkiMap({ members, meId, selected, talkers, trail, satellite, inset, onSelect, ref }: MapProps & { ref: Ref<MapHandle> }) {
  const map = useRef<MapView>(null)
  const ready = useRef(false)
  const placed = useRef(false)
  const line = useMemo(() => trail.map((f) => ({ latitude: f.lat, longitude: f.lon })), [trail])

  function show(animated: boolean) {
    const places = placesOf(members)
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
  useEffect(first, [members])

  return (
    <MapView ref={map} style={StyleSheet.absoluteFill} mapType={satellite ? 'hybridFlyover' : 'standard'} showsCompass={false} pitchEnabled
      mapPadding={{ top: inset.top, bottom: inset.bottom, left: 0, right: 0 }} onMapReady={() => { ready.current = true; first() }}
      initialRegion={{ latitude: 46.5, longitude: 9.5, latitudeDelta: 6, longitudeDelta: 6 }}>
      <UrlTile urlTemplate={PISTES} maximumZ={18} zIndex={1} />
      {line.length > 1 && <Polyline coordinates={line} strokeColor="#ffffff" strokeWidth={7} zIndex={2} lineJoin="round" />}
      {line.length > 1 && <Polyline coordinates={line} strokeColor="#ff5a1f" strokeWidth={4} zIndex={3} lineJoin="round" />}
      {members.map((m) => m.last && (
        <Marker key={m.id} coordinate={{ latitude: m.last.lat, longitude: m.last.lon }} anchor={{ x: 0.5, y: 0.5 }} zIndex={m.id === selected ? 10 : 5}
          accessibilityLabel={m.username} onPress={() => onSelect(m.id)}>
          <Avatar text={initials(m.username)} me={m.id === meId} selected={m.id === selected} talking={talkers.includes(m.id)} />
        </Marker>
      ))}
    </MapView>
  )
}
