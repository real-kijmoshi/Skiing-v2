'use no memo' // Draws outside React from refs, which the compiler can't follow.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { Easing, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, ZoomIn } from 'react-native-reanimated'
import { heightAt, type Terrain } from '@shared/terrain'
import type { Fix, Member, Resort } from '@shared/types'
import { compose, project, sees, skyline, type View as Camera } from '../lib/camera'
import { initials, metres } from '../lib/format'
import { feel } from '../lib/haptics'
import type { Light } from '../lib/light'
import { Relief, type Line } from '../lib/relief'
import type { Leg } from '../lib/timeline'
import type { Place } from '../lib/track'
import { framing, PISTE_COLORS, SIGNAL } from './map-types'
import { NamePost, Post } from './Sign'
import { Drift, Sky } from './Sky'
import { FONT } from './theme'

interface Spot { lat: number; lon: number; alt: number | null }
export interface Mark extends Spot { id: string; label: string; color: string }
interface Props {
  width: number
  height: number
  terrain: Terrain | null | undefined
  light: Light
  /** What stands behind the ridge: metres, which count up and down, or a word. */
  figure: number | string
  label?: string
  legs?: Leg[]
  places?: Map<string, Place>
  resort?: Resort | null
  members?: Member[]
  meId?: number
  talkers?: number[]
  focus?: string | null
  /** Where a replay is. Your line is drawn only up to here, and the camera goes along. */
  cursor?: Fix | null
  /** What is shown, for example a day. When it changes, one mountain dissolves and the next one rises. */
  scene: string | number
  /** Places on the mountain with a sign of their own. */
  marks?: Mark[]
  /** What the camera should hold, when that isn't the track. A new list makes it fly there. */
  around?: Spot[]
  /** A piste to bring out from the others. */
  chosen?: [number, number][][]
  /** Where to stand when there is no track. */
  from?: Camera
  /** Room for the title above, and for whatever covers the bottom. */
  top: number
  bottom: number
  /** Where the line for OpenStreetMap stands, from the bottom. Null if the page shows it itself. */
  creditAt?: number | null
  /** The page's own snow covers the bottom. */
  bare?: boolean
  /** Vertical swipes: 1 for up. Without it they tilt the mountain. */
  onSwipe?: (direction: 1 | -1) => void
  onSelect?: (member: number) => void
  onFocus?: (leg: string) => void
  /** A tap on the snow, as a way to tell which of your places is under the finger. */
  onTap?: (near: (p: { lat: number; lon: number }) => number) => void
  /** Called when another light takes over, so the page around it can change at the same moment. */
  onLight?: (light: Light) => void
  /** 3D isn't available on this phone. */
  onFail?: () => void
}
const NONE: never[] = []
const FLIGHT = 1300, OUT = 380, IN = 1900
const smooth = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2)
const settle = (x: number) => 1 - (1 - x) ** 3
const turn = (from: number, to: number) => ((to - from + 540) % 360) - 180

/** The camera of the last mountain, so the next screen can start from the same picture. */
let handover: { scene: string | number; view: Camera; height: number } | null = null
/** The same picture on a canvas of another height, measured from the top. */
const taken = (scene: string | number, height: number): Camera | null => handover?.scene === scene
  ? { ...handover.view, distance: (handover.view.distance * height) / handover.height, drop: handover.view.drop + (handover.height - height) / 2 } : null

/** Real terrain in the light of the day, with a figure standing behind the ridge. Drag to walk around it, pinch to come closer. */
export function Mountain(props: Props) {
  // While one mountain leaves, everything about it stays as it was.
  const kept = useRef(props)
  const [scene, setScene] = useState(props.scene)
  const leaving = props.scene !== scene
  if (!leaving) kept.current = props
  const { terrain, light, figure, label, legs = NONE, places, resort, members = NONE, meId, talkers = NONE, focus = null, cursor = null, from, marks = NONE, around, chosen, onSwipe, onSelect, onFocus, onTap, onFail } = leaving ? { ...kept.current, onSwipe: props.onSwipe } : props
  const { width, height, top, bottom, bare, creditAt } = props

  useEffect(() => { props.onLight?.(light) }, [light])

  const gl = useRef<ExpoWebGLRenderingContext | null>(null)
  const relief = useRef<Relief | null>(null)
  const first = useRef(true)
  const now = useRef<Camera | null>(null)
  if (first.current) { first.current = false; now.current = taken(props.scene, props.height) }
  /** Set when this mountain continues the picture of the screen before. */
  const entered = useRef(!!now.current)
  const frame = useRef(0)
  const veil = useRef(entered.current ? 0 : 1)
  const until = useRef<number | null>(null)
  const start = useRef<Camera | null>(null)
  const goal = useRef<Fix | null>(null)
  const [ready, setReady] = useState(false)
  const [rest, setRest] = useState<Camera | null>(null)
  const still = useReducedMotion()
  const sun = useSharedValue(0), skierX = useSharedValue(0), skierY = useSharedValue(0), skierOn = useSharedValue(0)

  const text = typeof figure === 'number' ? metres(figure) : figure
  const digits = text.replace(/\D/g, '').length || text.length, gaps = text.length - (text.replace(/\D/g, '').length || text.length)
  // Long figures get smaller, short ones don't grow past the sky.
  const size = !text ? 30 : Math.min(height * 0.27, top * 0.2 + 236, 300, (width - 40) / (digits * 0.418 + gaps * 0.13))
  const ridge = top + size * 0.6
  const points = useMemo(() => around ?? framing(members, legs, focus), [members, legs, focus, around])
  const shown = points.length > 0
  const target = useMemo(() => {
    if (!terrain) return null
    if (from) return from
    return shown ? compose(points, terrain, { width, height, top: ridge + 26, bottom, left: 34, right: 34 }, ridge) : null
  }, [scene, focus, terrain, shown, legs.length > 0, around, from, width, height, bottom, Math.round(ridge)])

  const lines = useMemo<Line[]>(() => [
    ...(resort?.lifts ?? []).map((l) => ({ color: '#4a5878', points: l.line.map(([lat, lon]) => ({ lat, lon, width: 1.1 })) })),
    ...(resort?.pistes ?? []).map((p) => ({ color: PISTE_COLORS[p.difficulty], points: p.line.map(([lat, lon]) => ({ lat, lon, width: 1.7 })) })),
    ...legs.filter((l) => l.kind === 'run' && (!focus || l.id === focus)).map((l) => ({ color: SIGNAL, track: true, points: broad(l.points, focus ? 1.5 : legs.length > 50 ? 0.75 : 1) })),
    ...(chosen ?? []).map((line) => ({ color: SIGNAL, track: true, points: line.map(([lat, lon]) => ({ lat, lon, width: 4.5 })) })),
  ], [resort, legs, focus, chosen])
  const span = useMemo(() => { const r = legs.filter((l) => l.kind === 'run'); return r.length ? [r[0]!.startedAt, r.at(-1)!.endedAt] as const : null }, [legs])

  function draw() {
    const g = gl.current, v = now.current
    if (!v) return
    sun.value = turn(v.heading, light.sun[0])
    const c = goal.current
    if (c && terrain) { const s = project({ lat: c.lat, lon: c.lon, alt: heightAt(terrain, c.lat, c.lon) }, v, width, height); skierX.value = s.x; skierY.value = s.y }
    if (!g || !relief.current) return
    relief.current.draw(v, width, height, g.drawingBufferWidth / width, until.current, veil.current)
    g.endFrameEXP()
  }
  /** Runs `step` with 0 to 1 over some time, in place of whatever was moving. */
  function animate(ms: number, step: (x: number) => void, end?: () => void) {
    cancelAnimationFrame(frame.current)
    const began = Date.now()
    const tick = () => { const x = Math.min(1, (Date.now() - began) / ms); step(x); draw(); if (x < 1) frame.current = requestAnimationFrame(tick); else end?.() }
    tick()
  }
  function fly(to: Camera, ms: number, ease = smooth, extra?: (x: number) => void) {
    const a = now.current!, by = turn(a.heading, to.heading)
    setRest(null)
    animate(ms, (x) => {
      const k = ease(x), f = (p: number, q: number) => p + (q - p) * k
      now.current = { lat: f(a.lat, to.lat), lon: f(a.lon, to.lon), heading: a.heading + by * k, pitch: f(a.pitch, to.pitch), distance: a.distance * (to.distance / a.distance) ** k * (1 + (ease === smooth ? 0.18 * Math.sin(Math.PI * k) : 0)), ground: f(a.ground, to.ground), drop: f(a.drop, to.drop) }
      extra?.(x)
    }, () => { now.current = to; setRest(to) })
  }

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

  // Out: the number sinks, the mountain dissolves and steps back.
  useEffect(() => {
    if (!leaving) return
    setRest(null)
    const a = now.current
    rise.value = withTiming(0, { duration: OUT * 0.8, easing: Easing.in(Easing.cubic) })
    if (!a || !terrain || still) { veil.current = 1; now.current = null; entered.current = false; const t = setTimeout(() => setScene(props.scene), still ? 0 : OUT); return () => clearTimeout(t) }
    animate(OUT, (x) => { veil.current = Math.max(veil.current, x); now.current = { ...a, distance: a.distance * (1 + 0.16 * x * x) } }, () => { now.current = null; entered.current = false; setScene(props.scene) })
    return () => cancelAnimationFrame(frame.current)
  }, [leaving, props.scene])

  // In: it comes out of the haze, your line draws itself, and the number rises behind the ridge.
  useEffect(() => {
    if (!target || !ready || leaving) return
    const a = now.current
    if (still) { now.current = target; veil.current = 0; entered.current = true; setRest(target); draw(); return }
    if (!a || !entered.current) {
      entered.current = true
      now.current = { ...target, distance: target.distance * 1.4, heading: target.heading - 16, pitch: Math.min(84, target.pitch + 3) }
      const grow = span && !from && !goal.current ? span : null
      if (grow) until.current = grow[0]
      fly(target, IN, settle, (x) => {
        veil.current = Math.max(0, 1 - x * 2.6)
        if (grow && !goal.current) until.current = x < 1 ? grow[0] + (grow[1] - grow[0]) * smooth(Math.max(0, (x - 0.15) / 0.85)) : null
      })
    } else { veil.current = 0; if (!goal.current) { until.current = null; fly(target, FLIGHT) } }
    return () => cancelAnimationFrame(frame.current)
  }, [target, ready, leaving])

  // Along: the camera leans in over the skier and keeps the ridge where it was.
  const following = !!cursor
  useEffect(() => { goal.current = cursor; until.current = cursor?.t ?? null; if (!following) draw() }, [cursor])
  useEffect(() => {
    if (!following || !terrain || !target || still) { skierOn.value = withTiming(following ? 1 : 0, { duration: 150 }); if (following) draw(); return }
    skierOn.value = withTiming(1, { duration: 150 })
    setRest(null)
    cancelAnimationFrame(frame.current)
    let n = 0, drop = now.current?.drop ?? target.drop
    const loop = () => {
      const v = now.current ?? target, c = goal.current
      if (c) {
        const k = 0.07, near = focus ? 0.4 : 0.6, lat = target.lat + (c.lat - target.lat) * near, lon = target.lon + (c.lon - target.lon) * near
        const next = { ...v, lat: v.lat + (lat - v.lat) * k, lon: v.lon + (lon - v.lon) * k, distance: v.distance + (target.distance * (focus ? 0.94 : 0.72) - v.distance) * k * 0.6, heading: v.heading + turn(v.heading, target.heading + Math.sin(n / 420) * 9) * k * 0.4, pitch: v.pitch + (target.pitch - v.pitch) * k }
        if (n % 4 === 0) {
          // The ridge stays behind the number, and the skier stays above the page.
          const at = project({ lat: c.lat, lon: c.lon, alt: heightAt(terrain, c.lat, c.lon) }, next, width, height).y
          drop = Math.max(-200, Math.min(260, next.drop + ridge - skyline(next, terrain, width, height).mean, next.drop + height - bottom - 34 - at))
        }
        now.current = { ...next, drop: next.drop + (drop - next.drop) * 0.16 }
        draw(); n++
      }
      frame.current = requestAnimationFrame(loop)
    }
    loop()
    return () => {
      cancelAnimationFrame(frame.current); skierOn.value = withTiming(0, { duration: 200 }); until.current = null
      if (relief.current && now.current) fly(target, FLIGHT)
    }
  }, [following, target, terrain])

  useEffect(() => { if (rest) handover = { scene, view: rest, height } }, [rest, scene, height])
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const grab = () => { cancelAnimationFrame(frame.current); veil.current = 0; until.current = null; start.current = now.current; setRest(null) }
  const reach = (d: number) => (target ? Math.max(target.distance * 0.4, Math.min(target.distance * 1.5, d)) : d)
  const walk = Gesture.Pan().runOnJS(true).enabled(!leaving && !following).maxPointers(1).activeOffsetX([-8, 8]).activeOffsetY(onSwipe ? [-9999, 9999] : [-14, 14]).failOffsetY(onSwipe ? [-16, 16] : [-9999, 9999])
    .onStart(grab)
    .onUpdate((e) => { const a = start.current; if (a) { now.current = { ...a, heading: (a.heading - e.translationX * 0.22 + 720) % 360, pitch: onSwipe ? a.pitch : Math.max(48, Math.min(82, a.pitch - e.translationY * 0.08)) }; draw() } })
    .onEnd((e) => {
      const a = now.current
      if (!a) return
      // It keeps turning for a moment, like something heavy.
      const far = Math.max(-40, Math.min(40, -e.velocityX * 0.22 * 0.22))
      animate(700, (x) => { now.current = { ...a, heading: (a.heading + far * settle(x) + 720) % 360 } }, () => setRest(now.current))
    })
  const flick = Gesture.Pan().runOnJS(true).enabled(!!onSwipe && !leaving).maxPointers(1).activeOffsetY([-18, 18]).failOffsetX([-16, 16]).onEnd((e) => { if (Math.abs(e.translationY) > 30) onSwipe?.(e.translationY < 0 ? 1 : -1) })
  const zoom = Gesture.Pinch().runOnJS(true).enabled(!leaving && !following).onStart(grab)
    .onUpdate((e) => { const a = start.current; if (a) { now.current = { ...a, distance: reach(a.distance / e.scale) }; draw() } }).onEnd(() => setRest(now.current))
  const home = Gesture.Tap().runOnJS(true).numberOfTaps(2).onEnd(() => { if (target && now.current && !leaving) { feel.tick(); fly(target, 900) } })
  const pick = Gesture.Tap().runOnJS(true).enabled(!!onTap).onEnd((e) => {
    const v = now.current
    if (v && terrain) onTap?.((p) => { const s = project({ ...p, alt: heightAt(terrain, p.lat, p.lon) }, v, width, height); const d = Math.hypot(s.x - e.x, s.y - e.y); return d < 40 && sees(v, terrain, p.lat, p.lon) ? d : Infinity })
  })
  const touch = Gesture.Race(zoom, walk, flick, onTap ? Gesture.Exclusive(home, pick) : home)

  // The figure stands low enough for the ridge to cut into it, and high enough to be read.
  const sky = useMemo(() => { const v = rest ?? target; return v && terrain ? skyline(v, terrain, width, height) : null }, [rest, target, terrain, width, height])
  const foot = sky ? Math.max(top + size * 0.655, Math.min(sky.mean + size * 0.12, sky.top + size * (from ? 0.22 : 0.33))) : top + size * 0.655
  const y = useSharedValue(foot), rise = useSharedValue(entered.current || still ? 1 : 0)
  useEffect(() => { y.value = still ? foot : withTiming(foot, { duration: 700, easing: Easing.inOut(Easing.cubic) }) }, [foot])
  const up = !leaving && (!!target || terrain === null)
  useEffect(() => {
    if (!up || rise.value === 1) return
    rise.value = still ? 1 : withDelay(380, withTiming(1, { duration: 720, easing: Easing.out(Easing.back(1.15)) }))
    const t = still || typeof figure === 'string' ? null : setTimeout(feel.land, 950)
    return () => { if (t) clearTimeout(t) }
  }, [up])
  const standing = useAnimatedStyle(() => ({ opacity: Math.min(1, rise.value * 3), transform: [{ translateY: y.value - size * 0.9 + (1 - rise.value) * size * 0.75 }] }))
  const count = useCount(typeof figure === 'number' ? figure : null, following || leaving || still, scene)

  const spot = (p: { lat: number; lon: number }) => rest && terrain ? project({ lat: p.lat, lon: p.lon, alt: heightAt(terrain, p.lat, p.lon) }, rest, width, height) : null
  const signs = useMemo(() => {
    if (!rest || !terrain || following) return []
    const half = (l: string) => (l.length > 3 ? Math.min(62, l.length * 3.4 + 12) : 17)
    const out: { id: string; label: string; color: string; x: number; y: number }[] = []
    // People stand in front of signs.
    const taken = members.flatMap((m) => (m.last ? [spot(m.last)!] : []))
    for (const m of marks) {
      if (out.length > 8) break
      const s = spot(m)
      if (!s || !sees(rest, terrain, m.lat, m.lon) || s.x < 20 || s.x > width - 20 || s.y > height - bottom + 8 || s.y < top + 44 || taken.some((o) => Math.abs(o.x - s.x) < half(m.label) + 22 && Math.abs(o.y - s.y) < 44) || s.x < half(m.label) + 6 || s.x > width - half(m.label) - 6 || out.some((o) => Math.abs(o.x - s.x) < half(o.label) + half(m.label) + 5 && Math.abs(o.y - s.y) < 34)) continue
      out.push({ id: m.id, label: m.label, color: m.color, x: s.x, y: s.y })
    }
    // The biggest runs get their sign first.
    for (const l of legs.filter((l) => l.kind === 'run' && (!focus || l.id === focus)).sort((a, b) => b.run!.vertical - a.run!.vertical)) {
      if (out.length > 6) break
      const place = places?.get(l.id)
      const p = l.points[Math.floor(l.points.length * 0.3)]
      const s = p && spot(p)
      const name = place?.sign ?? place?.name ?? String(l.run!.n)
      if (!s || !sees(rest, terrain, p.lat, p.lon) || s.x < half(name) + 4 || s.x > width - half(name) - 4 || s.y > height - bottom + 8 || s.y < top + size * 0.5 || out.some((o) => o.label === name || (Math.abs(o.x - s.x) < half(o.label) + half(name) + 4 && Math.abs(o.y - s.y) < 34))) continue
      out.push({ id: l.id, label: name, color: PISTE_COLORS[place?.difficulty ?? 'unknown'], x: s.x, y: s.y })
    }
    return out.sort((a, b) => a.y - b.y)
  }, [rest, terrain, legs, places, focus, following, marks, members])
  const skier = useAnimatedStyle(() => ({ opacity: skierOn.value, transform: [{ translateX: skierX.value - 13 }, { translateY: skierY.value - 13 }, { scale: 0.6 + 0.4 * skierOn.value }] }))

  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: light.page }}>
      <Sky light={light} width={width} height={height} sun={sun} />
      <Animated.View accessible={!!label} accessibilityLabel={label} style={[styles.figure, standing]}>
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.digits, { fontSize: size, lineHeight: size * 1.2 }]}>{count === null ? text : metres(count)}</Text>
      </Animated.View>
      <GestureDetector gesture={touch}>
        <View style={StyleSheet.absoluteFill}>
          <GLView style={StyleSheet.absoluteFill} msaaSamples={4} onContextCreate={(g) => { gl.current = g; setReady(true) }} />
        </View>
      </GestureDetector>
      {!bare && <View pointerEvents="none" style={[styles.fade, { height: bottom + 90 }]}><Drift light={light} width={width} height={bottom + 90} /></View>}
      {signs.map((s, i) => (
        <Animated.View key={s.id} entering={ZoomIn.delay(i * 45).springify().damping(15).stiffness(220)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={[styles.post, s.label.length > 3 && styles.wide, { left: s.x - (s.label.length > 3 ? 65 : 30), top: s.y - 80 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Piste ${s.label}`} disabled={!onFocus} hitSlop={6} onPress={() => { feel.tick(); onFocus?.(s.id) }}>{s.label.length > 3 ? <NamePost name={s.label} color={s.color} /> : <Post label={s.label} color={s.color} />}</Pressable>
        </Animated.View>
      ))}
      {!following && members.map((m) => {
        const s = m.last && spot(m.last)
        return s && s.x > 0 && s.x < width && s.y < height - bottom + 30 && (
          <Animated.View key={m.id} entering={ZoomIn.springify().damping(15).stiffness(220)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={[styles.post, { left: s.x - 30, top: s.y - 80 }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={m.username} onPress={() => onSelect?.(m.id)}><Post size={36} pole={34} label={initials(m.username)} color={m.id === meId ? SIGNAL : '#0d1b3a'} ring={talkers.includes(m.id) ? '#4ade80' : '#ffffff'} /></Pressable>
          </Animated.View>
        )
      })}
      <Animated.View pointerEvents="none" style={[styles.skier, skier]} />
      {!bare && creditAt !== null && resort && resort.pistes.length > 0 && <Text style={[styles.credit, { bottom: creditAt ?? bottom - 26, color: light.ink }]}>© OpenStreetMap contributors</Text>}
    </View>
  )
}

/** Counts from the last number to the next one. A new scene starts with its number in place. */
function useCount(to: number | null, now: boolean, scene: unknown) {
  const at = useRef({ value: to, scene })
  const [value, set] = useState(to)
  useEffect(() => {
    const from = at.current.value
    if (now || to === null || from === null || at.current.scene !== scene) { at.current = { value: to, scene }; set(to); return }
    const began = Date.now()
    let id = 0
    const tick = () => { const x = Math.min(1, (Date.now() - began) / 650); at.current.value = Math.round(from + (to - from) * settle(x)); set(at.current.value); if (x < 1) id = requestAnimationFrame(tick) }
    tick()
    return () => cancelAnimationFrame(id)
  }, [to, now, scene])
  return now ? to : value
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
  figure: { position: 'absolute', left: -40, right: -40, top: 0 }, digits: { fontFamily: FONT.sign, color: '#ffffff', textAlign: 'center', fontVariant: ['tabular-nums'] },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 }, post: { position: 'absolute', width: 60, height: 80, alignItems: 'center', justifyContent: 'flex-end', transformOrigin: 'bottom' },
  wide: { width: 130 },
  credit: { position: 'absolute', right: 24, fontSize: 10, opacity: 0.75 },
  skier: { position: 'absolute', left: 0, top: 0, width: 26, height: 26, borderRadius: 13, backgroundColor: SIGNAL, borderWidth: 5, borderColor: '#ffffff' },
})
