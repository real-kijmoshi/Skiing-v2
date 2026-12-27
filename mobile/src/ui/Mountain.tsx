import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { heightAt, type Terrain } from '@shared/terrain'
import type { Fix, Member, Resort } from '@shared/types'
import { compose, project, sees, skyline, type View as Camera } from '../lib/camera'
import { initials } from '../lib/format'
import type { Light } from '../lib/light'
import { Relief, type Line } from '../lib/relief'
import type { Leg } from '../lib/timeline'
import type { Place } from '../lib/track'
import { framing, PISTE_COLORS, SIGNAL } from './map-types'
import { Post } from './Sign'
import { FONT } from './theme'

interface Props {
  width: number
  height: number
  terrain: Terrain | null | undefined
  light: Light
  /** What stands behind the ridge. */
  figure: string
  label?: string
  legs?: Leg[]
  places?: Map<string, Place>
  resort?: Resort | null
  members?: Member[]
  meId?: number
  talkers?: number[]
  focus?: string | null
  /** Where a replay is. Your line is drawn only up to here. */
  cursor?: Fix | null
  /** What is shown, for example a day. The camera flies when this changes. */
  scene: string | number
  /** Where to stand when there is no track. */
  from?: Camera
  /** Room for the title above, and for whatever covers the bottom. */
  top: number
  bottom: number
  onSelect?: (member: number) => void
  onFocus?: (leg: string) => void
  /** How far from the bottom the map credit stands. */
  credit?: number
  /** 3D isn't available on this phone. */
  onFail?: () => void
}
const NONE: never[] = []
const FLIGHT = 1500

/** Real terrain in the light of the day, with a figure standing behind the ridge. Drag sideways to walk around it. */
export function Mountain({ width, height, terrain, light, figure, label, legs = NONE, places, resort, members = NONE, meId, talkers = NONE, focus = null, cursor = null, scene, from, top, bottom, onSelect, onFocus, onFail, credit = bottom + 6 }: Props) {
  const gl = useRef<ExpoWebGLRenderingContext | null>(null)
  const relief = useRef<Relief | null>(null)
  const now = useRef<Camera | null>(null)
  const flight = useRef(0)
  const until = useRef<number | null>(null)
  const start = useRef(0)
  const [ready, setReady] = useState(false)
  const [rest, setRest] = useState<Camera | null>(null)
  const still = useReducedMotion()
  const id = useId().replace(/\W/g, '')

  // Digits are 0.4 em wide. Long figures get smaller, short ones don't grow past the sky.
  const parts = figure.split(',')
  const size = Math.min(height * 0.36, 300, (width - 20) / (figure.replaceAll(',', '').length * 0.402 + (parts.length - 1) * 0.09))
  const ridge = top + size * 0.58
  const points = useMemo(() => framing(members, legs, focus), [members, legs, focus])
  const shown = points.length > 0
  const target = useMemo(() => {
    if (!terrain) return null
    if (from) return from
    return shown ? compose(points, terrain, { width, height, top: ridge + 26, bottom, left: 34, right: 34 }, ridge) : null
  }, [scene, focus, terrain, shown, from, width, height, bottom])

  const lines = useMemo<Line[]>(() => [
    ...(resort?.lifts ?? []).map((l) => ({ color: '#4a5878', points: l.line.map(([lat, lon]) => ({ lat, lon, width: 1.2 })) })),
    ...(resort?.pistes ?? []).map((p) => ({ color: PISTE_COLORS[p.difficulty], points: p.line.map(([lat, lon]) => ({ lat, lon, width: 1.7 })) })),
    ...legs.filter((l) => l.kind === 'run' && (!focus || l.id === focus)).map((l) => ({ color: SIGNAL, track: true, points: broad(l.points, focus ? 1.5 : 1) })),
  ], [resort, legs, focus])

  function draw() {
    const g = gl.current
    if (!g || !relief.current || !now.current) return
    relief.current.draw(now.current, width, height, g.drawingBufferWidth / width, until.current)
    g.endFrameEXP()
  }
  function open(g: ExpoWebGLRenderingContext) { gl.current = g; setReady(true) }

  useEffect(() => {
    if (!ready || !terrain) return
    try { relief.current = new Relief(gl.current as unknown as WebGL2RenderingContext, terrain) } catch (e) { console.warn('Relief:', e); onFail?.(); return }
    relief.current.light(light)
    relief.current.lines(lines)
    draw()
    return () => { relief.current?.dispose(); relief.current = null }
  }, [ready, terrain])
  useEffect(() => { relief.current?.light(light); draw() }, [light])
  useEffect(() => { relief.current?.lines(lines); draw() }, [lines])
  useEffect(() => { until.current = cursor?.t ?? null; draw() }, [cursor])
  useEffect(() => {
    if (!target || !ready) return
    const a = now.current, began = Date.now()
    if (!a || still) { now.current = target; setRest(target); draw(); return }
    setRest(null)
    const turn = ((target.heading - a.heading + 540) % 360) - 180
    const step = () => {
      const x = Math.min(1, (Date.now() - began) / FLIGHT), k = x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2, f = (p: number, q: number) => p + (q - p) * k
      now.current = { lat: f(a.lat, target.lat), lon: f(a.lon, target.lon), heading: a.heading + turn * k, pitch: f(a.pitch, target.pitch), distance: a.distance * (target.distance / a.distance) ** k * (1 + 0.25 * Math.sin(Math.PI * k)), ground: f(a.ground, target.ground), drop: f(a.drop, target.drop) }
      draw()
      if (x < 1) flight.current = requestAnimationFrame(step)
      else { now.current = target; setRest(target) }
    }
    flight.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(flight.current)
  }, [target, ready])

  const walk = Gesture.Pan().runOnJS(true).enabled(!!rest || !!now.current).activeOffsetX([-10, 10]).failOffsetY([-14, 14])
    .onStart(() => { cancelAnimationFrame(flight.current); start.current = now.current?.heading ?? 0; setRest(null) })
    .onUpdate((e) => { if (now.current) { now.current = { ...now.current, heading: (start.current - e.translationX * 0.22 + 720) % 360 }; draw() } })
    .onFinalize(() => setRest(now.current))

  // The figure stands low enough for the ridge to cut into it, and high enough to be read.
  const sky = useMemo(() => (target && terrain ? skyline(target, terrain, width, height) : null), [target, terrain, width, height])
  const foot = sky ? Math.max(top + size * 0.655, Math.min(sky.mean + size * 0.12, sky.top + size * (from ? 0.22 : 0.34))) : top + size * 0.655
  const y = useSharedValue(foot)
  useEffect(() => { y.value = still ? foot : withTiming(foot, { duration: FLIGHT, easing: Easing.inOut(Easing.cubic) }) }, [foot])
  const standing = useAnimatedStyle(() => ({ transform: [{ translateY: y.value - size * 0.9 }] }))

  const spot = (p: { lat: number; lon: number }) => rest && terrain ? project({ lat: p.lat, lon: p.lon, alt: heightAt(terrain, p.lat, p.lon) }, rest, width, height) : null
  const signs = useMemo(() => {
    if (!rest || !terrain || cursor) return []
    const out: { id: string; label: string; color: string; x: number; y: number }[] = []
    for (const l of legs) {
      const place = places?.get(l.id)
      if (l.kind !== 'run' || (focus && l.id !== focus) || out.length > 7) continue
      const p = l.points[Math.floor(l.points.length * 0.3)]
      const s = p && spot(p)
      const text = place?.sign ?? (place ? place.name[0]! : String(l.run!.n))
      if (!s || !sees(rest, terrain, p.lat, p.lon) || s.x < 16 || s.x > width - 16 || s.y > height - bottom + 8 || out.some((o) => o.label === text || Math.hypot(o.x - s.x, o.y - s.y) < 34)) continue
      out.push({ id: l.id, label: text, color: PISTE_COLORS[place?.difficulty ?? 'unknown'], x: s.x, y: s.y })
    }
    return out.sort((a, b) => a.y - b.y)
  }, [rest, terrain, legs, places, focus, !cursor])
  const skier = cursor && spot(cursor)

  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: light.sky[1] }}>
      <Svg style={StyleSheet.absoluteFill} width={width} height={height}>
        <Defs><LinearGradient id={`sky${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={light.sky[0]} /><Stop offset="0.5" stopColor={light.sky[1]} /></LinearGradient></Defs>
        <Rect width={width} height={height} fill={`url(#sky${id})`} />
      </Svg>
      <Animated.View accessible={!!label} accessibilityLabel={label} style={[styles.figure, standing]}>
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.digits, { fontSize: size, lineHeight: size * 1.2 }]}>
          {parts.map((p, i) => <Text key={i}>{i > 0 && <Text style={{ fontSize: size * 0.4 }}>{' '}</Text>}{p}</Text>)}
        </Text>
      </Animated.View>
      <GestureDetector gesture={walk}>
        <View style={StyleSheet.absoluteFill}>
          <GLView style={StyleSheet.absoluteFill} msaaSamples={4} onContextCreate={open} />
          <Svg pointerEvents="none" style={[styles.fade, { height: bottom + 60 }]} width={width} height={bottom + 60}>
            <Defs><LinearGradient id={`snow${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={light.page} stopOpacity={0} /><Stop offset="0.4" stopColor={light.page} stopOpacity={0.88} /><Stop offset="0.62" stopColor={light.page} /></LinearGradient></Defs>
            <Rect width={width} height={bottom + 60} fill={`url(#snow${id})`} />
          </Svg>
        </View>
      </GestureDetector>
      {signs.map((s) => (
        <Animated.View key={s.id} entering={FadeIn.duration(250)} style={[styles.post, { left: s.x - 30, top: s.y - 80 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Piste ${s.label}`} disabled={!onFocus} hitSlop={6} onPress={() => onFocus?.(s.id)}><Post label={s.label} color={s.color} /></Pressable>
        </Animated.View>
      ))}
      {!cursor && members.map((m) => {
        const s = m.last && spot(m.last)
        return s && s.x > 0 && s.x < width && s.y < height - bottom + 30 && (
          <Animated.View key={m.id} entering={FadeIn.duration(250)} style={[styles.post, { left: s.x - 30, top: s.y - 80 }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={m.username} onPress={() => onSelect?.(m.id)}><Post size={36} pole={34} label={initials(m.username)} color={m.id === meId ? SIGNAL : '#0d1b3a'} ring={talkers.includes(m.id) ? '#4ade80' : '#ffffff'} /></Pressable>
          </Animated.View>
        )
      })}
      {skier && <View pointerEvents="none" style={[styles.skier, { left: skier.x - 11, top: skier.y - 11 }]} />}
      {resort && resort.pistes.length > 0 && <Text style={[styles.credit, { bottom: credit, color: light.ink }]}>© OpenStreetMap contributors</Text>}
    </View>
  )
}

/** The line swells where you were fast. */
function broad(points: Fix[], scale: number) {
  return points.map((p, i) => {
    let v = 0, n = 0
    for (let k = Math.max(0, i - 6); k <= Math.min(points.length - 1, i + 6); k++) { v += points[k]!.speed ?? 0; n++ }
    return { lat: p.lat, lon: p.lon, t: p.t, width: (1.8 + Math.min(1, v / n / 22) ** 1.5 * 8) * scale }
  })
}
const styles = StyleSheet.create({
  figure: { position: 'absolute', left: -40, right: -40, top: 0 }, digits: { fontFamily: FONT.sign, color: '#ffffff', textAlign: 'center', letterSpacing: -2 },
  fade: { position: 'absolute', left: 0, bottom: 0 }, post: { position: 'absolute', width: 60, height: 80, alignItems: 'center', justifyContent: 'flex-end' },
  credit: { position: 'absolute', right: 14, fontFamily: FONT.text, fontSize: 10, opacity: 0.75 },
  skier: { position: 'absolute', width: 22, height: 22, borderRadius: 11, backgroundColor: SIGNAL, borderWidth: 4, borderColor: '#ffffff' },
})
