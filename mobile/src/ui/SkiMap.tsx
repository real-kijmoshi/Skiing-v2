import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import { Camera, GeoJSONSource, Layer, Map, Marker, RasterSource, type CameraRef } from '@maplibre/maplibre-react-native'
import { initials } from '../lib/format'
import { Avatar, Cursor } from './parts'
import { framing, LEG_COLORS, PISTE_COLORS, PISTES, type MapHandle, type MapProps } from './map-types'

/** OpenStreetMap with OpenSnowMap's pistes and lifts, for Android. Needs no Google key. */
const STYLE = {
  version: 8 as const,
  sources: {
    osm: { type: 'raster' as const, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors' },
  },
  layers: [{ id: 'osm', type: 'raster' as const, source: 'osm' }],
}

export function SkiMap({ members, meId, selected, talkers, legs, focus, cursor, resort, inset, onSelect, ref }: MapProps & { ref: Ref<MapHandle> }) {
  const camera = useRef<CameraRef>(null)
  const ready = useRef(false)
  const placed = useRef(false)
  const lines = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: legs.filter((l) => l.points.length > 1).map((l) => ({
      type: 'Feature' as const, properties: { run: l.kind === 'run', color: LEG_COLORS[l.kind], opacity: focus !== null && focus !== l.id ? 0.25 : 1 },
      geometry: { type: 'LineString' as const, coordinates: l.points.map((f) => [f.lon, f.lat]) },
    })),
  }), [legs, focus])

  const slopes = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: [
      ...(resort?.lifts ?? []).map((l) => ({ line: l.line, color: '#3a4458', width: 1.5 })),
      ...(resort?.pistes ?? []).map((p) => ({ line: p.line, color: PISTE_COLORS[p.difficulty], width: 3 })),
    ].map(({ line, ...properties }) => ({ type: 'Feature' as const, properties, geometry: { type: 'LineString' as const, coordinates: line.map(([lat, lon]) => [lon, lat]) } })),
  }), [resort])

  function show(duration: number) {
    const places = framing(members, legs, focus)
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
  useEffect(first, [members, legs])
  // Zooms to a chosen run, and back out again.
  useEffect(() => { if (placed.current) show(400) }, [focus])

  return (
    <Map style={StyleSheet.absoluteFill} mapStyle={STYLE} logo={false} attribution attributionPosition={{ top: inset.top + 64, left: 12 }}
      onDidFinishLoadingMap={() => { ready.current = true; first() }}>
      <Camera ref={camera} initialViewState={{ center: [9.5, 46.5], zoom: 6 }} />
      {resort ? (
        <GeoJSONSource id="slopes" data={slopes}>
          <Layer id="slopes" type="line" beforeId={lines.features.length > 0 ? 'lifts' : undefined} paint={{ 'line-color': ['get', 'color'], 'line-width': ['get', 'width'], 'line-opacity': 0.7 }} layout={{ 'line-join': 'round' }} />
        </GeoJSONSource>
      ) : <RasterSource id="pistes" tiles={[PISTES]} tileSize={256} maxzoom={18} attribution="© OpenSnowMap"><Layer id="pistes" type="raster" beforeId={lines.features.length > 0 ? 'lifts' : undefined} /></RasterSource>}
      {lines.features.length > 0 && (
        <GeoJSONSource id="legs" data={lines}>
          <Layer id="lifts" type="line" filter={['!', ['get', 'run']]} paint={{ 'line-color': ['get', 'color'], 'line-opacity': ['get', 'opacity'], 'line-width': 2.5, 'line-dasharray': [2, 1.6] }} />
          <Layer id="runs-case" type="line" filter={['get', 'run']} paint={{ 'line-color': '#ffffff', 'line-opacity': ['get', 'opacity'], 'line-width': 7 }} layout={{ 'line-join': 'round', 'line-cap': 'round' }} />
          <Layer id="runs" type="line" filter={['get', 'run']} paint={{ 'line-color': ['get', 'color'], 'line-opacity': ['get', 'opacity'], 'line-width': 4 }} layout={{ 'line-join': 'round', 'line-cap': 'round' }} />
        </GeoJSONSource>
      )}
      {cursor && <Marker id="cursor" lngLat={[cursor.lon, cursor.lat]}><Cursor /></Marker>}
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
