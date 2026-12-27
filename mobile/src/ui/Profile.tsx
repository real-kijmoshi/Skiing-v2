import { useEffect, useMemo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg'
import type { Fix } from '@shared/types'
import { clock, kmh, metres } from '../lib/format'
import { bySpeed, SPEED_COLORS } from '../lib/speed'
import { Icon, T, tap, useC } from './parts'

const H = 96, TOP = 10

/** Altitude over the day for one person. Slide a finger along it, or play it, and the map follows. */
export function Profile({ trail, name, onCursor }: { trail: Fix[]; name: string; onCursor: (at: Fix | null) => void }) {
  const c = useC()
  const [width, setWidth] = useState(0)
  const [touch, setTouch] = useState<number | null>(null)
  const p = useMemo(() => {
    const pts = trail.filter((f): f is Fix & { alt: number } => f.alt !== null)
    if (pts.length < 2 || !width) return null
    const t0 = pts[0]!.t, t1 = pts.at(-1)!.t
    let lo = Infinity, hi = -Infinity
    for (const f of pts) { lo = Math.min(lo, f.alt); hi = Math.max(hi, f.alt) }
    const span = Math.max(50, hi - lo)
    const x = (t: number) => ((t - t0) / (t1 - t0)) * width
    const y = (a: number) => TOP + (1 - (a - lo) / span) * (H - TOP - 2)
    const xy = (f: { t: number; alt: number }) => `${x(f.t).toFixed(1)} ${y(f.alt).toFixed(1)}`
    const lines = bySpeed(pts).map((s) => ({ color: s.color, d: s.points.map((f, i) => `${i ? 'L' : 'M'}${xy(f)}`).join('') }))
    return { pts, t0, t1, lo, hi, x, y, lines, d: pts.map((f, i) => `${i ? 'L' : 'M'}${x(f.t).toFixed(1)} ${y(f.alt).toFixed(1)}`).join('') }
  }, [trail, width])
  const [playing, setPlaying] = useState(false)
  const count = p?.pts.length ?? 0
  // The whole day in about 30 seconds.
  useEffect(() => {
    if (!playing || !count) return
    const step = Math.max(1, count / 600)
    const timer = setInterval(() => setTouch((i) => { const next = (i ?? 0) + step; if (next >= count - 1) { setPlaying(false); return null } return next }), 50)
    return () => clearInterval(timer)
  }, [playing, count])
  const at = p && touch !== null ? p.pts[Math.min(Math.floor(touch), p.pts.length - 1)]! : null

  function move(px: number) {
    if (!p) return
    const t = p.t0 + (Math.max(0, Math.min(width, px)) / width) * (p.t1 - p.t0)
    let a = 0, b = p.pts.length - 1
    while (b - a > 1) { const m = (a + b) >> 1; if (p.pts[m]!.t < t) a = m; else b = m }
    const best = t - p.pts[a]!.t < p.pts[b]!.t - t ? a : b
    setTouch(best)
  }
  const pan = Gesture.Pan().runOnJS(true).activeOffsetX([-6, 6]).failOffsetY([-12, 12])
    .onStart((e) => { tap(); setPlaying(false); move(e.x) }).onUpdate((e) => move(e.x)).onFinalize(() => setTouch(null))

  useEffect(() => { onCursor(at) }, [at])
  useEffect(() => () => onCursor(null), [])

  if (trail.length < 2) return null
  return (
    <View style={styles.box}>
      <View style={styles.line}>
        <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause the replay' : 'Replay the day on the map'} hitSlop={6} onPress={() => { tap(); setPlaying(!playing) }} style={[styles.play, { backgroundColor: c.fill }]}>
          <Icon name={playing ? { ios: 'pause.fill', android: 'pause' } : { ios: 'play.fill', android: 'play_arrow' }} size={15} />
          <T kind="small" style={styles.strong}>{playing ? 'Pause' : 'Replay'}</T>
        </Pressable>
        {!at && <T kind="note" dim style={styles.name}>{name}</T>}
        {p && (at ? <T kind="note"><T kind="note" style={styles.strong}>{metres(at.alt)} m</T>, {kmh(at.speed ?? 0)} km/h at {clock(at.t)}</T> : <T kind="note" dim>{metres(p.lo)} to {metres(p.hi)} m</T>)}
      </View>
      <GestureDetector gesture={pan}>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: H }} accessible accessibilityRole="image"
          accessibilityLabel={p ? `Altitude from ${clock(p.t0)} to ${clock(p.t1)}, between ${metres(p.lo)} and ${metres(p.hi)} metres` : 'Altitude'}>
          {p && <Svg width={width} height={H}>
            <Defs><LinearGradient id="alt" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={c.accentText} stopOpacity={0.22} /><Stop offset="1" stopColor={c.accentText} stopOpacity={0.02} /></LinearGradient></Defs>
            <Path d={`${p.d}L${width} ${H}L0 ${H}Z`} fill="url(#alt)" />
            {p.lines.map((s, i) => <Path key={i} d={s.d} fill="none" stroke={s.color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />)}
            {at && <Line x1={p.x(at.t)} x2={p.x(at.t)} y1={0} y2={H} stroke={c.text} strokeWidth={1} />}
            {at && <Circle cx={p.x(at.t)} cy={p.y(at.alt)} r={5} fill={c.text} stroke={c.bg} strokeWidth={2} />}
          </Svg>}
        </View>
      </GestureDetector>
      {p && <View style={styles.line}><T kind="note" dim>{clock(p.t0)}</T><SpeedKey /><T kind="note" dim>{clock(p.t1)}</T></View>}
    </View>
  )
}
/** What the colours mean. */
const SpeedKey = () => (
  <View accessible accessibilityLabel="Colours show speed, from blue for slow to red for fast" style={styles.key}>
    <T kind="note" dim>slow</T>{SPEED_COLORS.map((color) => <View key={color} style={[styles.step, { backgroundColor: color }]} />)}<T kind="note" dim>fast</T>
  </View>
)
const styles = StyleSheet.create({ key: { flexDirection: 'row', alignItems: 'center', gap: 3 }, step: { width: 12, height: 5, borderRadius: 3 }, box: { gap: 8 }, line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }, name: { flex: 1 }, play: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 14, borderRadius: 19 }, strong: { fontWeight: '600' } })
