import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native'
import { initials } from '../lib/format'
import { Avatar } from './parts'
import { PISTES, placesOf, type MapHandle, type MapProps } from './map-types'

/** OpenStreetMap with OpenSnowMap's pistes and lifts, for Android. Needs no Google key. */
const STYLE = {
  version: 8 as const,
  sources: {
    osm: { type: 'raster' as const, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors' },
    pistes: { type: 'raster' as const, tiles: [PISTES], tileSize: 256, maxzoom: 18, attribution: '© OpenSnowMap' },
  },
  layers: [{ id: 'osm', type: 'raster' as const, source: 'osm' }, { id: 'pistes', type: 'raster' as const, source: 'pistes' }],
}

export function SkiMap({ members, meId, selected, talkers, trail, inset, onSelect, ref }: MapProps & { ref: Ref<MapHandle> }) {
  const camera = useRef<CameraRef>(null)
  const ready = useRef(false)
  const placed = useRef(false)
  const line = useMemo(() => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: trail.map((f) => [f.lon, f.lat]) } }), [trail])

  function show(duration: number) {
    const places = placesOf(members)
    if (!places.length || !ready.current) return false
    const padding = { top: inset.top + 50, bottom: inset.bottom + 40, left: 50, right: 50 }
    if (places.length === 1) camera.current?.easeTo({ center: [places[0]!.lon, places[0]!.lat], zoom: 14, padding, duration })
    else {
      const lat = places.map((p) => p.lat), lon = places.map((p) => p.lon)
      camera.current?.fitBounds([Math.min(...lon), Math.min(...lat), Math.max(...lon), Math.max(...lat)], { padding, duration })
    }
    return true
  }
  useImperativeHandle(ref, () => ({ showEveryone: () => { show(400) } }))
  const first = () => { if (!placed.current) placed.current = show(0) }
  useEffect(first, [members])

  return (
    <Map style={StyleSheet.absoluteFill} mapStyle={STYLE} logo={false} attribution attributionPosition={{ top: inset.top + 64, left: 12 }}
      onDidFinishLoadingMap={() => { ready.current = true; first() }}>
      <Camera ref={camera} initialViewState={{ center: [9.5, 46.5], zoom: 6 }} />
      {trail.length > 1 && (
        <GeoJSONSource id="trail" data={line}>
          <Layer id="trail-case" type="line" paint={{ 'line-color': '#ffffff', 'line-width': 7 }} layout={{ 'line-join': 'round', 'line-cap': 'round' }} />
          <Layer id="trail-line" type="line" paint={{ 'line-color': '#ff5a1f', 'line-width': 4 }} layout={{ 'line-join': 'round', 'line-cap': 'round' }} />
        </GeoJSONSource>
      )}
      {members.map((m) => m.last && (
        <Marker key={m.id} id={String(m.id)} lngLat={[m.last.lon, m.last.lat]}>
          <Pressable accessibilityRole="button" accessibilityLabel={m.username} onPress={() => onSelect(m.id)}>
            <Avatar text={initials(m.username)} me={m.id === meId} selected={m.id === selected} talking={talkers.includes(m.id)} />
          </Pressable>
        </Marker>
      ))}
    </Map>
  )
}
