import { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import Svg, { Circle, ClipPath, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg'
import { distance } from '@shared/geo'
import type { Fix } from '@shared/types'
import { kmh, metres } from '../lib/format'
import { feel } from '../lib/haptics'
import { paceOf } from '../lib/pace'
import { between, calm, type Leg } from '../lib/timeline'
import type { Place } from '../lib/track'
import { PISTE_COLORS, SIGNAL } from './map-types'
import { useC } from './parts'
import { EDGE, FONT } from './theme'

const H = 190, TOP = 12, FOOT = 10, LEFT = EDGE + 40
const WIDE = { run: 1, lift: 0.55, break: 0.3 }
const NAMED = { green: 'Green', blue: 'Blue', red: 'Red', black: 'Black', freeride: 'Freeride', unknown: 'Unmarked' }
/** `far` is how much of the way was behind you at each point. Only for one run alone. */
interface Part { far: number[] | null; leg: Leg; from: number; w: number; pts: Fix[]; top: number; low: number }

function along(pts: Fix[]) {
  let sum = 0
  const far = pts.map((p, i) => (sum += i ? distance(pts[i - 1]!, p) : 0))
  return far.map((f) => f / Math.max(1, sum))
}
/** The time at a place along the chart, from 0 to 1. */
function timeAt(p: Part, k: number) {
  const a = p.pts[0]!.t, b = p.pts.at(-1)!.t
  if (!p.far) return a + k * (b - a)
  const i = Math.max(1, p.far.findIndex((f) => f >= k)), f0 = p.far[i - 1]!, f1 = p.far[i]!
  return p.pts[i - 1]!.t + (f1 > f0 ? Math.min(1, (k - f0) / (f1 - f0)) : 0) * (p.pts[i]!.t - p.pts[i - 1]!.t)
}
/** The place along the chart at a time. */
function placeAt(p: Part, t: number) {
  const a = p.pts[0]!.t, b = p.pts.at(-1)!.t
  if (!p.far) return (t - a) / Math.max(1, b - a)
  const i = Math.max(1, p.pts.findIndex((q) => q.t >= t)), q = p.pts[i - 1]!, r = p.pts[i] ?? q
  return p.far[i - 1]! + ((p.far[i] ?? 1) - p.far[i - 1]!) * (r.t > q.t ? Math.max(0, Math.min(1, (t - q.t) / (r.t - q.t))) : 0)
}

/**
 * Every run hangs at its true height, from where you started to where you stopped, with the lifts between them.
 * Slide along it and the mountain above follows. Tap a run to go there. One run alone opens up into its own slope.
 */
export function Descent({ legs, places, focus, playing, onCursor, onFocus, onEnd }: {
  legs: Leg[]; places: Map<string, Place>; focus: string | null; playing: boolean
  onCursor: (at: Fix | null) => void; onFocus: (leg: string | null) => void; onEnd: () => void
}) {
  const c = useC()
  const [width, setWidth] = useState(0)
  const [at, setAt] = useState<{ fix: Fix; x: number; leg: string } | null>(null)
  const place = useRef(0)
  const under = useRef<string | null>(null)
  const right = width - EDGE
  const d = useMemo(() => {
    const some = legs.filter((l) => !focus || l.id === focus).map((leg) => ({ leg, pts: calm(leg.points) })).filter((l) => l.pts.length > 1)
    if (!some.length || !width) return null
    let lo = Infinity, hi = -Infinity
    for (const { pts } of some) for (const p of pts) { lo = Math.min(lo, p.alt!); hi = Math.max(hi, p.alt!) }
    const y = (a: number) => TOP + ((hi - a) / Math.max(80, hi - lo)) * (H - TOP - FOOT)
    const unit = (right - LEFT) / some.reduce((a, l) => a + WIDE[l.leg.kind], 0)
    let x = LEFT
    const parts = some.map<Part>(({ leg, pts }) => { const from = x, w = WIDE[leg.kind] * unit; x += w; return { far: focus ? along(pts) : null, leg, from, w, pts, top: Math.max(...pts.map((p) => p.alt!)), low: Math.min(...pts.map((p) => p.alt!)) } })
    const step = [20, 50, 100, 200, 500, 1000].find((s) => Math.max(80, hi - lo) / s < 5) ?? 2000
    const rules: number[] = []
    for (let a = Math.ceil(lo / step) * step; a <= hi; a += step) rules.push(a)
    return { y, parts, rules, bar: Math.max(2.5, Math.min(18, unit * 0.66)) }
  }, [legs, focus, width])
  // The slope of one run: thick where you were fast, over the ground it fell through.
  const slope = useMemo(() => {
    const p = focus && d?.parts[0]
    if (!p) return null
    const n = Math.max(12, Math.min(110, p.pts.length))
    const few = Array.from({ length: n }, (_, i) => { const f = between(p.pts, timeAt(p, i / (n - 1))); return { x: p.from + (i / (n - 1)) * p.w, y: d.y(f.alt!), v: f.speed ?? 0 } })
    const v = few.map((_, i) => { let s = 0, k = 0; for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) { s += few[j]!.v; k++ } return s / k })
    const half = v.map((s) => 1.5 + Math.min(1, s / 24) * 5.5)
    const go = (q: { x: number; y: number }, i: number, dy: number) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${(q.y + dy).toFixed(1)}`
    const raw = few.map((q) => q.v), top = raw.indexOf(Math.max(...raw)), peak = few[top]!
    return {
      paces: v.map(paceOf),
      peak: { x: peak.x, y: peak.y, v: p.leg.run?.maxSpeed ?? v[top]!, text: peak.x > right - 90 ? { x: right, y: Math.min(...few.filter((q) => q.x > right - 86).map((q) => q.y)) - 14, end: true } : { x: peak.x + 14, y: peak.y - 8, end: false } },
      line: few.map((q, i) => go(q, i, -half[i]!)).join('') + few.map((q, i) => ({ q, i })).reverse().map(({ q, i }) => go(q, 1, half[i]!)).join('') + 'Z',
      ground: few.map((q, i) => go(q, i, 0)).join('') + `L${few.at(-1)!.x} ${H}L${few[0]!.x} ${H}Z`,
    }
  }, [d, focus])

  function seek(px: number) {
    if (!d) return
    place.current = Math.max(LEFT, Math.min(right - 0.01, px))
    const part = d.parts.find((p) => place.current < p.from + p.w) ?? d.parts.at(-1)!
    const fix = between(part.pts, timeAt(part, (place.current - part.from) / part.w))
    if (under.current !== part.leg.id) { if (part.leg.kind === 'run') feel.drop(); else if (under.current) feel.tick(); under.current = part.leg.id }
    setAt({ fix, x: place.current, leg: part.leg.id })
    onCursor(fix)
  }
  function let_go() { under.current = null; setAt(null); onCursor(null) }
  useEffect(() => { place.current = 0; let_go() }, [focus])
  useEffect(() => {
    if (!playing || !d) return
    // A day takes half a minute at most. One run goes by about sixteen times as fast as it was, so slow stays slow and fast stays fast.
    const one = focus ? d.parts[0]! : null, t0 = one?.pts[0]!.t ?? 0, long = (one?.pts.at(-1)!.t ?? 0) - t0
    const ms = one ? Math.max(9000, Math.min(24_000, long / 16)) : Math.min(30_000, 6000 + d.parts.length * 900)
    const from = place.current > LEFT && place.current < right - 2 ? place.current : LEFT, far = (from - LEFT) / (right - LEFT)
    const began = Date.now() - (one ? (timeAt(one, far) - t0) / Math.max(1, long) : far) * ms
    let id = 0, drawn = 0
    const tick = () => {
      const k = (Date.now() - began) / ms
      // Thirty times a second is enough here. The camera moves on its own at full speed.
      if (k < 1 && Date.now() - drawn < 30) { id = requestAnimationFrame(tick); return }
      drawn = Date.now()
      if (k >= 1) { place.current = 0; let_go(); feel.land(); onEnd(); return }
      seek(LEFT + (one ? placeAt(one, t0 + k * long) : k) * (right - LEFT))
      id = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(id)
  }, [playing, d])

  const pan = Gesture.Pan().runOnJS(true).activeOffsetX([-5, 5]).failOffsetY([-12, 12]).onStart((e) => { onEnd(); seek(e.x) }).onUpdate((e) => seek(e.x)).onFinalize((_, ok) => { if (ok) { place.current = 0; let_go() } })
  const press = Gesture.Tap().runOnJS(true).onEnd((e) => {
    const near = d?.parts.filter((p) => p.leg.kind === 'run').reduce<Part | null>((a, p) => (!a || Math.abs(p.from + p.w / 2 - e.x) < Math.abs(a.from + a.w / 2 - e.x) ? p : a), null)
    feel.tick()
    onEnd()
    onFocus(focus ? null : near?.leg.id ?? null)
  })
  const passed = (l: Leg) => !at || at.fix.t >= l.startedAt
  return (
    <GestureDetector gesture={Gesture.Exclusive(pan, press)}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.box} accessible accessibilityRole="image"
        accessibilityLabel={`Your runs in order: ${legs.filter((l) => l.kind === 'run').map((l) => `${places.get(l.id)?.name ?? `run ${l.run!.n}`}, ${NAMED[places.get(l.id)?.difficulty ?? 'unknown']}, ${metres(l.run!.vertical)} metres`).join('; ')}`}>
        {d && <Animated.View key={focus ?? 'day'} entering={FadeIn.duration(260)} exiting={FadeOut.duration(140)} style={StyleSheet.absoluteFill}>
          <Svg width={width} height={H}>
            {d.rules.map((a) => <Line key={a} x1={LEFT - 8} x2={width} y1={d.y(a)} y2={d.y(a)} stroke={c.line} strokeWidth={1} />)}
            {slope ? <>
              <Defs><LinearGradient id="pace" gradientUnits="userSpaceOnUse" x1={LEFT} y1={0} x2={right} y2={0}>{slope.paces.map((p, i) => <Stop key={i} offset={i / (slope.paces.length - 1)} stopColor={p} />)}</LinearGradient><ClipPath id="done"><Rect x={0} y={0} width={at?.x ?? width} height={H} /></ClipPath></Defs>
              <Path d={slope.ground} fill={c.fill} />
              <Path d={slope.line} fill={c.text} opacity={0.22} />
              <G clipPath="url(#done)"><Path d={slope.line} fill="url(#pace)" /></G>
              {!at && <><Circle cx={slope.peak.x} cy={slope.peak.y} r={4} fill="#ffffff" /><SvgText x={slope.peak.text.x} y={Math.max(24, slope.peak.text.y)} textAnchor={slope.peak.text.end ? 'end' : 'start'} fontFamily={FONT.sign} fontSize={26} fill={c.text}>{`${kmh(slope.peak.v)} km/h`}</SvgText></>}
            </> : d.parts.map((p) => {
              if (p.leg.kind !== 'run') return <Line key={p.leg.id} x1={p.from} x2={p.from + p.w} y1={d.y(p.pts[0]!.alt!)} y2={d.y(p.pts.at(-1)!.alt!)} stroke={c.text} strokeWidth={1.25} strokeLinecap="round" strokeDasharray={p.leg.kind === 'break' ? '1 4' : undefined} opacity={passed(p.leg) ? 0.45 : 0.15} />
              const y = d.y(p.top), h = Math.max(d.bar, d.y(p.low) - y)
              return <Rect key={p.leg.id} x={p.from + (p.w - d.bar) / 2} y={y} width={d.bar} height={h} rx={d.bar / 2} fill={places.size ? PISTE_COLORS[places.get(p.leg.id)?.difficulty ?? 'unknown'] : SIGNAL} stroke={c.dark ? '#ffffff' : 'none'} strokeOpacity={0.35} strokeWidth={c.dark ? 1 : 0} opacity={passed(p.leg) ? 1 : 0.22} />
            })}
            {d.rules.map((a) => <SvgText key={a} x={EDGE} y={d.y(a) + 5.5} fontFamily={FONT.sign} fontSize={17} fill={c.text} opacity={0.75}>{metres(a)}</SvgText>)}
            {at && <><Line x1={at.x} x2={at.x} y1={0} y2={H} stroke={c.accent} strokeWidth={2} /><Circle cx={at.x} cy={d.y(at.fix.alt!)} r={9} fill={c.accent} stroke="#ffffff" strokeWidth={3} /></>}
          </Svg>
        </Animated.View>}
      </View>
    </GestureDetector>
  )
}
const styles = StyleSheet.create({ box: { height: H, marginHorizontal: -EDGE } })
