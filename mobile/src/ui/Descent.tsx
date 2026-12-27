import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg'
import type { Fix } from '@shared/types'
import { clock, kmh, metres } from '../lib/format'
import type { Leg } from '../lib/timeline'
import type { Place } from '../lib/track'
import { PISTE_COLORS } from './map-types'
import { Icon, T, tap, useC } from './parts'
import { FONT } from './theme'

const H = 176, TOP = 14, LEFT = 42, WIDE = { run: 1, lift: 0.6, break: 0.25 }
const NAMED = { green: 'Green', blue: 'Blue', red: 'Red', black: 'Black', freeride: 'Freeride', unknown: 'Unmarked' }

/** The day as falls: down the page is down the mountain, at true height. Slide along it and the sun, your line and the metres follow. */
export function Descent({ legs, places, onCursor }: { legs: Leg[]; places: Map<string, Place>; onCursor: (at: Fix | null) => void }) {
  const c = useC()
  const [width, setWidth] = useState(0)
  const [at, setAt] = useState<Fix | null>(null)
  const [playing, setPlaying] = useState(false)
  const place = useRef(0)
  const d = useMemo(() => {
    const all = legs.flatMap((l) => l.points).filter((p) => p.alt !== null)
    if (all.length < 2 || !width) return null
    let lo = Infinity, hi = -Infinity
    for (const p of all) { lo = Math.min(lo, p.alt!); hi = Math.max(hi, p.alt!) }
    const y = (a: number) => TOP + ((hi - a) / Math.max(100, hi - lo)) * (H - TOP - 6)
    const unit = (width - LEFT) / legs.reduce((a, l) => a + WIDE[l.kind], 0)
    let x = LEFT
    const parts = legs.map((l) => {
      const from = x, w = WIDE[l.kind] * unit, time = Math.max(1, l.endedAt - l.startedAt)
      x += w
      const pts = l.points.filter((p) => p.alt !== null)
      const px = (p: Fix) => from + ((p.t - l.startedAt) / time) * w
      const few = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 40)) === 0 || i === pts.length - 1)
      let path = ''
      if (l.kind === 'run') {
        // Thick where you were fast.
        const half = (p: Fix) => 1.2 + Math.min(1, (p.speed ?? 0) / 20) * Math.min(5, unit * 0.22)
        path = few.map((p, i) => `${i ? 'L' : 'M'}${(px(p) - half(p)).toFixed(1)} ${y(p.alt!).toFixed(1)}`).join('') + [...few].reverse().map((p) => `L${(px(p) + half(p)).toFixed(1)} ${y(p.alt!).toFixed(1)}`).join('') + 'Z'
      } else path = few.map((p, i) => `${i ? 'L' : 'M'}${px(p).toFixed(1)} ${y(p.alt!).toFixed(1)}`).join('')
      return { leg: l, from, w, path, pts, px }
    })
    const step = [100, 200, 500, 1000].find((s) => (hi - lo) / s < 5) ?? 2000
    const rules: number[] = []
    for (let a = Math.ceil(lo / step) * step; a <= hi; a += step) rules.push(a)
    return { y, parts, rules }
  }, [legs, width])

  function seek(px: number) {
    if (!d) return
    place.current = Math.max(LEFT, Math.min(width - 0.01, px))
    const part = d.parts.find((p) => place.current < p.from + p.w && p.pts.length) ?? d.parts.at(-1)!
    const t = part.leg.startedAt + ((place.current - part.from) / part.w) * (part.leg.endedAt - part.leg.startedAt)
    setAt(part.pts.find((p) => p.t >= t) ?? part.pts.at(-1) ?? null)
  }
  useEffect(() => { onCursor(at) }, [at])
  useEffect(() => () => onCursor(null), [])
  useEffect(() => {
    if (!playing) return
    // The whole day in about 25 seconds.
    const timer = setInterval(() => { if (place.current + width / 500 >= width) { setPlaying(false); setAt(null); place.current = LEFT } else seek(place.current + width / 500) }, 50)
    return () => clearInterval(timer)
  }, [playing, d])
  const pan = Gesture.Pan().runOnJS(true).activeOffsetX([-6, 6]).failOffsetY([-12, 12])
    .onStart((e) => { tap(); setPlaying(false); seek(e.x) }).onUpdate((e) => seek(e.x)).onFinalize(() => setAt(null))
  const part = at && d ? d.parts.find((p) => at.t >= p.leg.startedAt && at.t <= p.leg.endedAt && p.pts.length) : null
  const x = part && at ? part.px(at) : 0
  const spot = part ? places.get(part.leg.id) : null

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause the replay' : 'Replay the day on the mountain'} hitSlop={8} onPress={() => { tap(); setPlaying(!playing) }} style={styles.play}>
          <Icon name={playing ? { ios: 'pause.fill', android: 'pause' } : { ios: 'play.fill', android: 'play_arrow' }} size={20} color={c.accent} />
          <T kind="strong">{playing ? 'Pause' : 'Relive it'}</T>
        </Pressable>
        <T kind="small" numberOfLines={1} style={styles.now}>{at ? [clock(at.t), spot?.name ?? (part?.leg.kind === 'lift' ? 'Lift' : part?.leg.kind === 'break' ? 'Break' : 'Run'), part?.leg.kind === 'run' && `${kmh(at.speed ?? 0)} km/h`].filter(Boolean).join(', ') : ''}</T>
      </View>
      <GestureDetector gesture={pan}>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: H }} accessible accessibilityRole="image"
          accessibilityLabel={`Your runs in order: ${legs.filter((l) => l.kind === 'run').map((l) => `${places.get(l.id)?.name ?? `run ${l.run!.n}`}, ${NAMED[places.get(l.id)?.difficulty ?? 'unknown']}, ${metres(l.run!.vertical)} metres`).join('; ')}`}>
          {d && <Svg width={width} height={H}>
            {d.rules.map((a) => <Line key={a} x1={LEFT} x2={width} y1={d.y(a)} y2={d.y(a)} stroke={c.line} strokeWidth={1} />)}
            {d.parts.map((p) => (p.leg.kind === 'run'
              ? <Path key={p.leg.id} d={p.path} fill={PISTE_COLORS[places.get(p.leg.id)?.difficulty ?? 'unknown']} opacity={at && at.t < p.leg.startedAt ? 0.25 : 1} stroke={c.dark ? c.dim : 'none'} strokeWidth={c.dark ? 0.6 : 0} />
              : <Path key={p.leg.id} d={p.path} fill="none" stroke={c.text} strokeWidth={1} strokeDasharray={p.leg.kind === 'break' ? '2 3' : undefined} opacity={at && at.t < p.leg.startedAt ? 0.15 : 0.45} />))}
            {d.rules.map((a) => <SvgText key={a} x={0} y={d.y(a) + 5} fontFamily={FONT.sign} fontSize={16} fill={c.text}>{metres(a)}</SvgText>)}
            {part && at && <><Line x1={x} x2={x} y1={0} y2={H} stroke={c.accent} strokeWidth={2} /><Circle cx={x} cy={d.y(at.alt ?? 0)} r={8} fill={c.accent} stroke="#ffffff" strokeWidth={3} /></>}
          </Svg>}
        </View>
      </GestureDetector>
    </View>
  )
}
const styles = StyleSheet.create({ box: { gap: 8 }, head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 }, play: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 }, now: { flexShrink: 1, fontVariant: ['tabular-nums'] } })
