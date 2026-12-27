import { useEffect, useMemo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming, ZoomIn } from 'react-native-reanimated'
import { Line, Path } from 'react-native-svg'
import type { Fix, Member } from '@shared/types'
import { initials, metres } from '../lib/format'
import type { LightName, Point } from '../lib/mountain'
import { placesOf } from './map-types'
import { Avatar, T } from './parts'
import { Scene } from './Scene'

const AnimatedPath = Animated.createAnimatedComponent(Path)

/**
 * The day seen from the valley: your real track on the face, everyone at the altitude they're at now.
 * Left to right follows the ground, up is altitude. Needs no map tiles, so it works without signal.
 */
export function Panorama({ width: w, height: h, seed, light, members, meId, selected, talkers = [], trail, inset, onSelect }: {
  width: number; height: number; seed: number; light: LightName; members: Member[]; meId: number; selected?: number; talkers?: number[]; trail: Fix[]
  inset: { top: number; bottom: number }; onSelect?: (id: number) => void
}) {
  const view = useMemo(() => {
    const step = Math.max(1, Math.floor(trail.length / 700))
    const track = trail.filter((p, i): p is Fix & { alt: number } => p.alt !== null && i % step === 0)
    const fresh = new Set(placesOf(members))
    const people = members.flatMap((m) => (m.last?.alt != null && fresh.has(m.last) ? [{ m, at: m.last as Fix & { alt: number } }] : []))
    const all = [...track, ...people.map((p) => p.at)]
    if (!all.length) return { lines: null, people: [], cover: '' }
    // Look at the mountain from the side that shows the most ground.
    const k = Math.cos((all[0]!.lat * Math.PI) / 180)
    const range = (v: number[]) => [Math.min(...v), Math.max(...v)] as const
    // Rounded outwards, so the view holds still while people move.
    const snap = ([a, b]: readonly [number, number], to: number) => [Math.floor(a / to) * to, Math.ceil(b / to) * to] as const
    const [w0, w1] = snap(range(all.map((p) => p.lon * k)), 0.002), [s0, s1] = snap(range(all.map((p) => p.lat)), 0.002)
    const along = w1 - w0 > s1 - s0 ? (p: Fix) => (p.lon * k - w0) / (w1 - w0 || 1) : (p: Fix) => 1 - (p.lat - s0) / (s1 - s0 || 1)
    const [lo, hi] = snap(range(all.map((p) => p.alt)), 50)
    const span = Math.max(150, hi - lo)
    const top = inset.top + 70, bottom = h - inset.bottom - 26
    const xy = (p: Fix & { alt: number }): Point => ({ x: w * (0.14 + along(p) * 0.72), y: bottom - ((p.alt - lo) / span) * (bottom - top) })

    // Three weights of line: the faster, the bolder. Lifts are thin and dashed.
    const lines = ['', '', '', '']
    let level = -1
    track.forEach((p, i) => {
      const before = track[Math.max(0, i - 2)]!, after = track[Math.min(track.length - 1, i + 2)]!
      const next = after.alt > before.alt + 1 ? 3 : (p.speed ?? 0) > 13 ? 2 : (p.speed ?? 0) > 8 ? 1 : 0
      const a = xy(p)
      if (next !== level && i) { const b = xy(track[i - 1]!); lines[next] += `M${b.x.toFixed(1)} ${b.y.toFixed(1)}` }
      lines[next] += `${i ? 'L' : 'M'}${a.x.toFixed(1)} ${a.y.toFixed(1)}`
      level = next
    })
    // Avatars float above their exact spot and move apart when they'd overlap.
    const pins = people.map(({ m, at }) => ({ m, at, spot: xy(at), x: xy(at).x })).sort((a, b) => a.x - b.x)
    for (let i = 1; i < pins.length; i++) pins[i]!.x = Math.max(pins[i]!.x, pins[i - 1]!.x + 66)
    const over = (pins.at(-1)?.x ?? 0) - (w - 34)
    if (over > 0) for (const p of pins) p.x -= over
    // The highest point in each of 24 columns shapes the skyline. As text, so an unchanged mountain isn't painted again.
    const columns: number[] = []
    for (const p of all) { const { x, y } = xy(p), i = Math.floor((x / w) * 24); columns[i] = Math.min(columns[i] ?? Infinity, Math.floor(y / 8) * 8) }
    return { lines, people: pins, cover: JSON.stringify(columns.flatMap((y, i) => [{ x: ((i + 0.5) / 24) * w, y }])) }
  }, [trail, members, w, h, inset.top, inset.bottom])

  const cover = useMemo(() => (view.cover ? JSON.parse(view.cover) as Point[] : undefined), [view.cover])
  const drawn = useSharedValue(0)
  const has = !!view.lines && trail.length > 1
  useEffect(() => { if (has) drawn.value = withDelay(200, withTiming(1, { duration: 1800, easing: Easing.out(Easing.cubic) })) }, [has])
  const LENGTH = 30_000
  const draw = useAnimatedProps(() => ({ strokeDashoffset: LENGTH * (1 - drawn.value) }))

  return (
    <View style={{ width: w, height: h }}>
      <Scene width={w} height={h} seed={seed} light={light} cover={cover} summit={(inset.top + 40) / h}>
        {() => <>
          {view.lines && <Path d={view.lines[3]} fill="none" stroke="#2f5fa8" strokeOpacity={0.55} strokeWidth={1.2} strokeDasharray="2 4" />}
          {view.lines?.slice(0, 3).map((d, i) => !!d && (
            <AnimatedPath key={i} animatedProps={draw} d={d} fill="none" stroke={['#ff9d87', '#ff7a5e', '#ff4527'][i]!} strokeWidth={[1.4, 2, 3][i]!}
              strokeLinejoin="round" strokeLinecap="round" strokeDasharray={[LENGTH, LENGTH]} />
          ))}
          {view.people.map((p) => <Line key={p.m.id} x1={p.x} y1={p.spot.y - 30} x2={p.spot.x} y2={p.spot.y} stroke="#0c1c3a" strokeWidth={2} />)}
        </>}
      </Scene>
      {view.people.map(({ m, at, spot, x }, i) => (
        <Animated.View key={m.id} entering={ZoomIn.delay(500 + i * 90).springify().damping(14)} style={[styles.pin, { left: x - 40, top: spot.y - 68 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${m.username}, at ${metres(at.alt)} metres`} disabled={!onSelect} onPress={() => onSelect?.(m.id)} style={styles.press}>
            <Avatar text={initials(m.username)} me={m.id === meId} selected={m.id === selected} talking={talkers.includes(m.id)} size={42} />
            <View style={styles.tag}><T kind="note" color="#ffffff" maxFontSizeMultiplier={1.2} style={styles.tagText}>{metres(at.alt)} m</T></View>
          </Pressable>
        </Animated.View>
      ))}
    </View>
  )
}
const styles = StyleSheet.create({
  pin: { position: 'absolute', width: 80, alignItems: 'center' }, press: { alignItems: 'center' },
  tag: { backgroundColor: '#0c1c3a', borderRadius: 9, paddingHorizontal: 7, marginTop: -8 }, tagText: { fontSize: 11, lineHeight: 17, fontWeight: '700' },
})
