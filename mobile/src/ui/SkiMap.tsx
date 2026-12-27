import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native'
import { Camera, GeoJSONSource, Layer, Map, Marker, RasterSource, type CameraRef } from '@maplibre/maplibre-react-native'
import { frame } from '../lib/camera'
import { initials } from '../lib/format'
import { Avatar, Cursor } from './parts'
import { evened, paceOf } from '../lib/pace'
import type { Leg } from '../lib/timeline'
import { framing, PISTE_COLORS, PISTES, type MapHandle, type MapProps } from './map-types'

/** OpenStreetMap with OpenSnowMap's pistes and lifts, for Android. Needs no Google key. */
const STYLE = {
  version: 8 as const,
  sources: {
    osm: { type: 'raster' as const, tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors' },
  },
  layers: [{ id: 'osm', type: 'raster' as const, source: 'osm' }],
}

/** A run in short pieces, each in the colour of its speed. */
function byPace(points: Leg['points']) {
  const speeds = evened(points), pieces = []
  for (let i = 0; i < points.length - 1; i += 5) pieces.push({ color: paceOf(speeds[Math.min(points.length - 1, i + 2)]!), points: points.slice(i, i + 6) })
  return pieces
}
export function SkiMap({ members, meId, selected, talkers, legs, focus, cursor, resort, scene, inset, around, onSelect, ref }: MapProps & { ref: Ref<MapHandle> }) {
  const camera = useRef<CameraRef>(null)
  const ready = useRef(false)
  const placed = useRef<string | number | null>(null)
  const { width, height } = useWindowDimensions()
  const lines = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: legs.filter((l) => l.points.length > 1).flatMap((l) => (l.kind === 'run' ? byPace(l.points) : [{ color: '#5b6579', points: l.points }]).map((s) => ({
      type: 'Feature' as const, properties: { run: l.kind === 'run', color: s.color, opacity: focus !== null && focus !== l.id ? 0.25 : 1 },
      geometry: { type: 'LineString' as const, coordinates: s.points.map((f) => [f.lon, f.lat]) },
    }))),
  }), [legs, focus])

  const slopes = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: [
      ...(resort?.lifts ?? []).map((l) => ({ line: l.line, color: '#3a4458', width: 1.5 })),
      ...(resort?.pistes ?? []).map((p) => ({ line: p.line, color: PISTE_COLORS[p.difficulty], width: 3 })),
    ].map(({ line, ...properties }) => ({ type: 'Feature' as const, properties, geometry: { type: 'LineString' as const, coordinates: line.map(([lat, lon]) => [lon, lat]) } })),
  }), [resort])

  function show(duration: number) {
    const places = around ?? framing(members, legs, focus)
    if (!places.length || !ready.current) return false
    const v = frame(places, { width, height, top: inset.top + 40, right: 36, bottom: inset.bottom + 34, left: 36 }, 45)
    // MapLibre measures distance in zoom levels.
    const zoom = Math.log2((40_075_017 * Math.cos((v.lat * Math.PI) / 180) * height) / (512 * 2 * v.distance * Math.tan(Math.PI / 12)))
    const stop = { center: [v.lon, v.lat] as [number, number], zoom, bearing: v.heading, pitch: v.pitch }
    if (duration) camera.current?.flyTo({ ...stop, duration })
    else camera.current?.jumpTo(stop)
    return true
  }
  useImperativeHandle(ref, () => ({ showEveryone: () => { show(400) } }))
  // Flies to a new day as soon as its track is there.
  const first = () => { if (placed.current !== scene && show(placed.current === null ? 0 : 1400)) placed.current = scene }
  useEffect(first, [members, legs, scene, around])
  // Zooms to a chosen run, and back out again.
  useEffect(() => { if (placed.current !== null) show(900) }, [focus, around])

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
