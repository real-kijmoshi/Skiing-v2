'use no memo' // Draws outside React from refs, which the compiler can't follow.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, ZoomIn, type SharedValue } from 'react-native-reanimated'
import { heightAt, type Terrain } from '@shared/terrain'
import type { Fix, Member, Resort } from '@shared/types'
import { beyond, blend, chase, compose, lift, project, sees, skyline, slide, type View as Camera } from '../lib/camera'
import { initials, metres } from '../lib/format'
import { feel } from '../lib/haptics'
import { mix, type Air, type Light } from '../lib/light'
import { Relief, type Line } from '../lib/relief'
import { evened, paceOf } from '../lib/pace'
import type { Leg } from '../lib/timeline'
import type { Place } from '../lib/track'
import { framing, PISTE_COLORS, SIGNAL } from './map-types'
import { FloatingButton } from './parts'
import { NamePost, Post } from './Sign'
import { Drift, Shade, Sky } from './Sky'
import { Snowfall } from './Snowfall'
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
  /** Someone else on the same run, for a race. */
  rival?: { at: Fix; label: string; line: Fix[] } | null
  /** Snow, rain and cloud up there. */
  air?: Air | null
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
  /** The mountain is the whole screen, and moves under your fingers like a map. No figure, no page below. */
  full?: boolean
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
  const { terrain, light, figure, label, legs = NONE, places, resort, members = NONE, meId, talkers = NONE, focus = null, cursor = null, rival = null, air = null, from, marks = NONE, around, chosen, onSwipe, onSelect, onFocus, onTap, onFail } = leaving ? { ...kept.current, onSwipe: props.onSwipe } : props
  const { width, height, top, bottom, bare, creditAt, full } = props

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
  const goal = useRef<Fix | null>(null), other = useRef<Fix | null>(null)
  const [ready, setReady] = useState(false)
  const [rest, setRest] = useState<Camera | null>(null)
  const [moved, setMoved] = useState(false)
  const cam = useSharedValue<Camera | null>(null)
  const still = useReducedMotion()
  const sun = useSharedValue(0), skierX = useSharedValue(0), skierY = useSharedValue(0), skierOn = useSharedValue(0), rivalX = useSharedValue(-99), rivalY = useSharedValue(-99)

  const text = typeof figure === 'number' ? metres(figure) : figure
  const digits = text.replace(/\D/g, '').length || text.length, gaps = text.length - (text.replace(/\D/g, '').length || text.length)
  // Long figures get smaller, short ones don't grow past the sky.
  const size = !text ? 30 : Math.min(height * 0.27, top * 0.2 + 236, 300, (width - 40) / (digits * 0.418 + gaps * 0.13))
  const ridge = full ? top : top + size * 0.6
  const points = useMemo(() => around ?? framing(members, legs, focus), [members, legs, focus, around])
  const shown = points.length > 0
  const target = useMemo(() => {
    if (!terrain) return null
    if (from) return from
    return shown ? compose(points, terrain, { width, height, top: ridge + 26, bottom: full ? bottom + 30 : bottom, left: 34, right: 34 }, ridge, full) : null
  }, [scene, focus, terrain, shown, legs.length > 0, around, from, width, height, bottom, Math.round(ridge)])

  const against = rival?.line
  const lines = useMemo<Line[]>(() => linesOf(resort, legs, focus, chosen, against), [resort, legs, focus, chosen, against])
  const span = useMemo(() => { const r = legs.filter((l) => l.kind === 'run'); return r.length ? [r[0]!.startedAt, r.at(-1)!.endedAt] as const : null }, [legs])

  function draw() {
    const g = gl.current, v = now.current
    if (!v) return
    cam.value = v
    sun.value = turn(v.heading, light.sun[0])
    const c = goal.current
    if (c && terrain) { const s = project({ lat: c.lat, lon: c.lon, alt: heightAt(terrain, c.lat, c.lon) }, v, width, height); skierX.value = s.x; skierY.value = s.y }
    const o = other.current
    if (o && terrain) { const s = project({ lat: o.lat, lon: o.lon, alt: heightAt(terrain, o.lat, o.lon) }, v, width, height); rivalX.value = s.x; rivalY.value = s.y } else rivalX.value = -99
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
    relief.current.fog = air?.fog ?? 0
    draw()
    return () => { relief.current?.dispose(); relief.current = null }
  }, [ready, terrain])
  useEffect(() => { if (relief.current) { relief.current.fog = air?.fog ?? 0; relief.current.light(light) } draw() }, [light, air?.fog])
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

  useEffect(() => setMoved(false), [target])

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
  useEffect(() => { goal.current = cursor; other.current = rival?.at ?? null; until.current = cursor?.t ?? null; if (!following) draw() }, [cursor, rival?.at])
  useEffect(() => {
    if (!following || !terrain || !target || still) { skierOn.value = withTiming(following ? 1 : 0, { duration: 150 }); if (following) draw(); return }
    skierOn.value = withTiming(1, { duration: 150 })
    setRest(null)
    cancelAnimationFrame(frame.current)
    let n = 0, drop = now.current?.drop ?? target.drop
    // One run alone: the camera flies down behind you.
    const run = full && focus ? legs.find((l) => l.id === focus && l.points.length > 3)?.points : undefined, close = Math.max(1500, Math.min(2600, target.distance * 0.42))
    let behind: Camera | null = null
    const loop = () => {
      const v = now.current ?? target, c = goal.current
      if (c && run) {
        if (!behind || n % 2 === 0) behind = chase(run as (Fix & { alt: number })[], c.t, terrain, close)
        const next = blend(v, behind, 0.075)
        // It stands in the middle of what the panel leaves free.
        if (n % 4 === 0) drop = next.drop + Math.max(-160, Math.min(160, (top + height - bottom) / 2 + 20 - project({ lat: c.lat, lon: c.lon, alt: heightAt(terrain, c.lat, c.lon) }, next, width, height).y))
        now.current = { ...next, drop: v.drop + (drop - v.drop) * 0.12 }
        draw(); n++
      } else if (c) {
        const k = 0.07, near = focus ? 0.4 : 0.6, lat = target.lat + (c.lat - target.lat) * near, lon = target.lon + (c.lon - target.lon) * near
        const next = { ...v, lat: v.lat + (lat - v.lat) * k, lon: v.lon + (lon - v.lon) * k, distance: v.distance + (target.distance * (focus ? 0.94 : 0.72) - v.distance) * k * 0.6, heading: v.heading + turn(v.heading, target.heading + Math.sin(n / 420) * 9) * k * 0.4, pitch: v.pitch + (target.pitch - v.pitch) * k }
        if (n % 4 === 0) {
          // The ridge stays behind the number, and the skier stays above the page.
          const at = project({ lat: c.lat, lon: c.lon, alt: heightAt(terrain, c.lat, c.lon) }, next, width, height).y
          drop = full ? next.drop + Math.max(-160, Math.min(160, (top + height - bottom) / 2 - at)) : Math.max(-200, Math.min(260, next.drop + ridge - skyline(next, terrain, width, height).mean, next.drop + height - bottom - 34 - at))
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

  const own = () => { cancelAnimationFrame(frame.current); veil.current = 0; until.current = null; start.current = now.current; setMoved(true) }
  const slip = (ms: number, step: (k: number) => Camera) => animate(ms, (x) => { now.current = step(settle(x)) }, () => setRest(now.current))
  /** Never further past the edge of the map than it already was. */
  const allowed = (v: Camera) => { const out = beyond(v, terrain!, width, height); return out <= 0 || out <= beyond(now.current!, terrain!, width, height) }
  // As in Maps: one finger moves the mountain, two turn it, tilt it and bring it closer.
  const move = Gesture.Pan().runOnJS(true).enabled(!!full && !leaving && !following).maxPointers(1).minDistance(6).onStart(own)
    .onUpdate((e) => { if (start.current && terrain) { const next = slide(start.current, e.translationX, e.translationY, terrain, height); if (allowed(next)) now.current = next; draw() } })
    .onEnd((e) => { const a = now.current; if (a && terrain) slip(620, (k) => { const next = slide(a, e.velocityX * 0.16 * k, e.velocityY * 0.16 * k, terrain, height); return allowed(next) ? next : now.current! }) })
  const spin = Gesture.Rotation().runOnJS(true).enabled(!!full && !leaving && !following).onStart(own)
    .onUpdate((e) => { const a = start.current; if (a && now.current && terrain) { now.current = lift({ ...now.current, heading: (a.heading - (e.rotation * 180) / Math.PI + 720) % 360 }, terrain); draw() } }).onEnd(() => setRest(now.current))
  const tilt = Gesture.Pan().runOnJS(true).enabled(!!full && !leaving && !following).minPointers(2).activeOffsetY([-14, 14]).onStart(own)
    .onUpdate((e) => { const a = start.current; if (a && now.current && terrain) { now.current = lift({ ...now.current, pitch: Math.max(20, Math.min(80, a.pitch - e.translationY * 0.16)) }, terrain); draw() } }).onEnd(() => setRest(now.current))
  const back = () => { if (target && now.current) { setMoved(false); fly(target, 900) } }
  const grab = () => { cancelAnimationFrame(frame.current); veil.current = 0; until.current = null; start.current = now.current; setRest(null) }
  const reach = (d: number) => (target ? Math.max(target.distance * 0.4, Math.min(target.distance * 1.5, d)) : d)
  const walk = Gesture.Pan().runOnJS(true).enabled(!full && !leaving && !following).maxPointers(1).activeOffsetX([-8, 8]).activeOffsetY(onSwipe ? [-9999, 9999] : [-14, 14]).failOffsetY(onSwipe ? [-16, 16] : [-9999, 9999])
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
  const zoom = Gesture.Pinch().runOnJS(true).enabled(!leaving && !following).onStart(full ? own : grab)
    .onUpdate((e) => { const a = start.current; if (a && now.current && terrain) { const next = { ...now.current, distance: reach(a.distance / e.scale) }; now.current = full ? lift(next, terrain) : next; draw() } }).onEnd(() => setRest(now.current))
  const home = Gesture.Tap().runOnJS(true).numberOfTaps(2).onEnd(() => { if (target && now.current && !leaving) { feel.tick(); back() } })
  const pick = Gesture.Tap().runOnJS(true).enabled(!!onTap).onEnd((e) => {
    const v = now.current
    if (v && terrain) onTap?.((p) => { const s = project({ ...p, alt: heightAt(terrain, p.lat, p.lon) }, v, width, height); const d = Math.hypot(s.x - e.x, s.y - e.y); return d < 40 && sees(v, terrain, p.lat, p.lon) ? d : Infinity })
  })
  const taps = onTap ? Gesture.Exclusive(home, pick) : home
  const touch = full ? Gesture.Race(move, Gesture.Simultaneous(zoom, spin, tilt), taps) : Gesture.Race(zoom, walk, flick, taps)

  // The figure stands low enough for the ridge to cut into it, and high enough to be read.
  const sky = useMemo(() => { const v = rest ?? target; return v && terrain && !full ? skyline(v, terrain, width, height) : null }, [rest, target, terrain, width, height])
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

  const ground = (p: { lat: number; lon: number }): Spot => ({ lat: p.lat, lon: p.lon, alt: terrain ? heightAt(terrain, p.lat, p.lon) : null })
  const spot = (p: { lat: number; lon: number }) => rest && terrain ? project({ lat: p.lat, lon: p.lon, alt: heightAt(terrain, p.lat, p.lon) }, rest, width, height) : null
  const signs = useMemo(() => {
    if (!rest || !terrain || following) return []
    const half = (l: string) => (l.length > 3 ? Math.min(64, l.length * 3.4 + 12) : 17)
    const out: { id: string; label: string; color: string; x: number; y: number; at: Spot }[] = []
    const high = full ? 12 : 44
    // People stand in front of signs.
    const taken = members.flatMap((m) => (m.last ? [spot(m.last)!] : []))
    for (const m of marks) {
      if (out.length > 8) break
      const s = spot(m)
      if (!s || !sees(rest, terrain, m.lat, m.lon) || s.x < 20 || s.x > width - 20 || s.y > height - bottom + 8 || s.y < top + high || taken.some((o) => Math.abs(o.x - s.x) < half(m.label) + 22 && Math.abs(o.y - s.y) < 44) || s.x < half(m.label) + 6 || s.x > width - half(m.label) - 6 || out.some((o) => Math.abs(o.x - s.x) < half(o.label) + half(m.label) + 5 && Math.abs(o.y - s.y) < 34 + (o.label.length > 18 ? 14 : 0))) continue
      out.push({ id: m.id, label: m.label, color: m.color, x: s.x, y: s.y, at: ground(m) })
    }
    // The biggest runs get their sign first.
    for (const l of legs.filter((l) => l.kind === 'run' && (!focus || l.id === focus)).sort((a, b) => b.run!.vertical - a.run!.vertical)) {
      if (out.length > 6) break
      const place = places?.get(l.id)
      const p = l.points[Math.floor(l.points.length * 0.3)]
      const s = p && spot(p)
      const name = place?.sign ?? place?.name ?? String(l.run!.n)
      if (!s || !sees(rest, terrain, p.lat, p.lon) || s.x < half(name) + 4 || s.x > width - half(name) - 4 || s.y > height - bottom + 8 || s.y < top + (full ? 12 : size * 0.5) || taken.some((o) => Math.abs(o.x - s.x) < half(name) + 22 && Math.abs(o.y - s.y) < 44) || out.some((o) => o.label === name || (Math.abs(o.x - s.x) < half(o.label) + half(name) + 4 && Math.abs(o.y - s.y) < 34 + (o.label.length > 18 ? 14 : 0)))) continue
      out.push({ id: l.id, label: name, color: PISTE_COLORS[place?.difficulty ?? 'unknown'], x: s.x, y: s.y, at: ground(p) })
    }
    return out.sort((a, b) => a.y - b.y)
  }, [rest, terrain, legs, places, focus, following, marks, members])
  const ghost = useAnimatedStyle(() => ({ opacity: skierOn.value, transform: [{ translateX: rivalX.value - 15 }, { translateY: rivalY.value - 15 }] }))
  const skier = useAnimatedStyle(() => ({ opacity: skierOn.value, transform: [{ translateX: skierX.value - 13 }, { translateY: skierY.value - 13 }, { scale: 0.6 + 0.4 * skierOn.value }] }))

  return (
    <View style={{ width, height, overflow: 'hidden', backgroundColor: full ? light.haze : light.page }}>
      <Sky light={light} width={width} height={height} sun={sun} full={full} />
      {!full && <Animated.View accessible={!!label} accessibilityLabel={label} style={[styles.figure, standing]}>
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.digits, { fontSize: size, lineHeight: size * 1.2 }]}>{count === null ? text : metres(count)}</Text>
      </Animated.View>}
      <GestureDetector gesture={touch}>
        <View style={StyleSheet.absoluteFill}>
          <GLView style={StyleSheet.absoluteFill} msaaSamples={4} onContextCreate={(g) => { gl.current = g; setReady(true) }} />
        </View>
      </GestureDetector>
      {air && <Snowfall air={air} width={width} height={Math.round(height - (full ? bottom : 0))} />}
      {full && <Shade width={width} height={top + 60} />}
      {!bare && !full && <View pointerEvents="none" style={[styles.fade, { height: bottom + 90 }]}><Drift light={light} width={width} height={bottom + 90} /></View>}
      {signs.map((s, i) => (
        <Pin key={s.id} at={s.at} cam={cam} width={width} height={height} half={s.label.length > 3 ? 65 : 30} delay={i * 45}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Piste ${s.label}`} disabled={!onFocus} hitSlop={6} onPress={() => { feel.tick(); onFocus?.(s.id) }}>{s.label.length > 3 ? <NamePost name={s.label} color={s.color} /> : <Post label={s.label} color={s.color} />}</Pressable>
        </Pin>
      ))}
      {!following && members.map((m) => {
        const s = m.last && spot(m.last)
        return s && s.x > 0 && s.x < width && (full || s.y < height - bottom + 30) && (
          <Pin key={m.id} at={ground(m.last!)} cam={cam} width={width} height={height} half={30} delay={0} glide={!still}>
            <Pressable accessibilityRole="button" accessibilityLabel={m.username} onPress={() => onSelect?.(m.id)}><Post size={36} pole={34} label={initials(m.username)} color={m.id === meId ? SIGNAL : '#0d1b3a'} ring={talkers.includes(m.id) ? '#4ade80' : '#ffffff'} /></Pressable>
          </Pin>
        )
      })}
      {rival && <Animated.View pointerEvents="none" style={[styles.ghost, ghost]}><Text allowFontScaling={false} style={styles.who}>{rival.label}</Text></Animated.View>}
      <Animated.View pointerEvents="none" style={[styles.skier, skier]} />
      {!bare && creditAt !== null && resort && resort.pistes.length > 0 && <Text style={[styles.credit, full ? [styles.onSnow, { bottom: bottom + 6 }] : { bottom: creditAt ?? bottom - 26, color: light.ink }]}>© OpenStreetMap contributors</Text>}
      {full && moved && !following && <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={[styles.back, { bottom: bottom + 28 }]}><FloatingButton icon={{ ios: 'arrow.up.left.and.down.right.and.arrow.up.right.and.down.left', android: 'zoom_out_map' }} label="Back to the whole view" onPress={back} /></Animated.View>}
    </View>
  )
}

/** Something standing on the mountain. It stays on its spot while the mountain moves. */
function Pin({ at, cam, width, height, half, delay, glide, children }: { /** Moves to its next place instead of jumping there. */ glide?: boolean; at: Spot; cam: SharedValue<Camera | null>; width: number; height: number; half: number; delay: number; children: ReactNode }) {
  const y = useSharedValue(at.lat), x = useSharedValue(at.lon), z = useSharedValue(at.alt ?? 0)
  useEffect(() => { const go = (v: SharedValue<number>, to: number) => { v.value = glide ? withTiming(to, { duration: 1600, easing: Easing.inOut(Easing.quad) }) : to }; go(y, at.lat); go(x, at.lon); go(z, at.alt ?? 0) }, [at.lat, at.lon, at.alt, glide])
  const place = useAnimatedStyle(() => {
    const s = cam.value && project({ lat: y.value, lon: x.value, alt: z.value }, cam.value, width, height)
    return { transform: [{ translateX: s ? s.x - half : -999 }, { translateY: s ? s.y - 90 : -999 }] }
  }, [width, height, half])
  return <Animated.View pointerEvents="box-none" style={[styles.post, { width: half * 2 }, place]}><Animated.View entering={ZoomIn.delay(delay).springify().damping(15).stiffness(220)} exiting={FadeOut.duration(120)} pointerEvents="box-none" style={styles.foot}>{children}</Animated.View></Animated.View>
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

/** Pistes and lifts, and the runs on them. Behind your own runs the pistes step back, because there colour means speed. */
export function linesOf(resort: Resort | null | undefined, legs: Leg[], focus: string | null, chosen?: [number, number][][], against?: Fix[]): Line[] {
  const quiet = legs.some((l) => l.kind === 'run')
  return [
    ...(resort?.lifts ?? []).map((l) => ({ color: quiet ? '#8494b3' : '#4a5878', clear: 12, points: l.line.map(([lat, lon]) => ({ lat, lon, width: quiet ? 0.8 : 1.1 })) })),
    ...(resort?.pistes ?? []).map((p) => ({ color: quiet ? mix(PISTE_COLORS[p.difficulty], '#a9bbd8', 0.72) : PISTE_COLORS[p.difficulty], clear: 24, points: p.line.map(([lat, lon]) => ({ lat, lon, width: quiet ? 1.2 : 1.7 })) })),
    ...(against ? [{ color: '#0d1b3a', points: against.map((p) => ({ lat: p.lat, lon: p.lon, width: 2.6 })) }] : []),
    ...legs.filter((l) => l.kind === 'run' && (!focus || l.id === focus)).map((l) => ({ color: SIGNAL, track: true, points: broad(l.points, focus ? 1.5 : legs.length > 50 ? 0.75 : 1) })),
    ...(chosen ?? []).map((line) => ({ color: SIGNAL, track: true, points: line.map(([lat, lon]) => ({ lat, lon, width: 4.5 })) })),
  ]
}
/** The line takes its colour from how fast you were, and swells a little. */
function broad(points: Fix[], scale: number) {
  const speeds = evened(points)
  return points.map((p, i) => ({ lat: p.lat, lon: p.lon, t: p.t, color: paceOf(speeds[i]!), width: (3 + Math.min(1, speeds[i]! / 22) ** 1.5 * 4) * scale }))
}
const styles = StyleSheet.create({
  figure: { position: 'absolute', left: -40, right: -40, top: 0 }, digits: { fontFamily: FONT.sign, color: '#ffffff', textAlign: 'center', fontVariant: ['tabular-nums'] },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 }, post: { position: 'absolute', left: 0, top: 0, height: 90 }, foot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', transformOrigin: 'bottom' },
  onSnow: { right: 14, color: '#ffffff', opacity: 0.95, textShadowColor: 'rgba(13,27,58,0.9)', textShadowRadius: 4 }, back: { position: 'absolute', right: 14 },
  credit: { position: 'absolute', right: 24, fontSize: 10, opacity: 0.75 },
  ghost: { position: 'absolute', left: 0, top: 0, width: 30, height: 30, borderRadius: 15, backgroundColor: '#0d1b3a', borderWidth: 2, borderColor: '#ffffff', alignItems: 'center', justifyContent: 'center' }, who: { fontFamily: FONT.sign, fontSize: 17, lineHeight: 20, color: '#ffffff' },
  skier: { position: 'absolute', left: 0, top: 0, width: 26, height: 26, borderRadius: 13, backgroundColor: SIGNAL, borderWidth: 5, borderColor: '#ffffff' },
})
