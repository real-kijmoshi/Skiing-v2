import { useId, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { FadeIn, useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import type { Light } from '../lib/light'

/** The last light stays underneath while the new one comes up. */
export function useDawn(light: Light) {
  const kept = useRef<{ id: number; light: Light }[]>([{ id: 0, light }])
  const top = kept.current.at(-1)!
  if (top.light !== light) kept.current = [top, { id: top.id + 1, light }]
  return kept.current
}
const DAWN = FadeIn.duration(600)
const STARS = Array.from({ length: 70 }, (_, i) => { const r = (n: number) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x) }; return { x: r(1), y: r(2) ** 1.4 * 0.42, r: 0.5 + r(3) ** 3 * 1.1, o: 0.3 + r(4) * 0.6 } })

export function Sky({ light, width, height, sun, full }: { /** Below the mountain lies the shade of the valley. */ full?: boolean; light: Light; width: number; height: number; /** How far the camera looks away from the sun, in degrees. */ sun: SharedValue<number> }) {
  return <>{useDawn(light).map((k) => (
    <Animated.View key={k.id} entering={k.id ? DAWN : undefined} style={StyleSheet.absoluteFill}><One light={k.light} width={width} height={height} sun={sun} full={full} /></Animated.View>
  ))}</>
}
function One({ light, width, height, sun, full }: Parameters<typeof Sky>[0]) {
  const id = useId().replace(/\W/g, '')
  const r = width * 1.25
  const glow = useAnimatedStyle(() => {
    const off = Math.max(-100, Math.min(100, sun.value))
    return { opacity: Math.max(0, 1 - Math.abs(off) / 100), transform: [{ translateX: width / 2 - r + (off / 45) * width }] }
  })
  // A low sun sits on the ridge, a high one above the screen.
  const y = height * Math.max(-0.12, 0.3 - light.sun[1] * 0.017)
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Defs><LinearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={light.sky[0]} /><Stop offset={full ? '0.3' : '0.44'} stopColor={light.sky[1]} /><Stop offset="0.6" stopColor={full ? light.shade : light.sky[1]} /></LinearGradient></Defs>
        <Rect width={width} height={height} fill={`url(#a${id})`} />
        {light.dark && STARS.map((s, i) => <Circle key={i} cx={s.x * width} cy={s.y * height} r={s.r} fill="#ffffff" opacity={s.o} />)}
      </Svg>
      <Animated.View style={[styles.glow, { top: y - r, width: r * 2, height: r * 2 }, glow]}>
        <Svg width={r * 2} height={r * 2}>
          <Defs><RadialGradient id={`g${id}`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={light.glow} stopOpacity={0.75} /><Stop offset="0.25" stopColor={light.glow} stopOpacity={0.34} /><Stop offset="1" stopColor={light.glow} stopOpacity={0} /></RadialGradient></Defs>
          <Circle cx={r} cy={r} r={r} fill={`url(#g${id})`} />
        </Svg>
      </Animated.View>
    </View>
  )
}
/** Drifted snow: the mountain runs out into the page. */
export function Drift({ light, width, height }: { light: Light; width: number; height: number }) {
  return <>{useDawn(light).map((k) => (
    <Animated.View key={k.id} entering={k.id ? DAWN : undefined} style={StyleSheet.absoluteFill}><Snow color={k.light.page} width={width} height={height} /></Animated.View>
  ))}</>
}
export function Snow({ color, width, height, solid = 0.62 }: { color: string; width: number; height: number; solid?: number }) {
  const id = useId().replace(/\W/g, '')
  return (
    <Svg width={width} height={height}>
      <Defs><LinearGradient id={`s${id}`} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={color} stopOpacity={0} /><Stop offset={solid * 0.35} stopColor={color} stopOpacity={0.22} /><Stop offset={solid * 0.7} stopColor={color} stopOpacity={0.82} /><Stop offset={solid} stopColor={color} />
      </LinearGradient></Defs>
      <Rect width={width} height={height} fill={`url(#s${id})`} />
    </Svg>
  )
}
/** Keeps the title readable when snow stands behind it. */
export function Shade({ width, height }: { width: number; height: number }) {
  const id = useId().replace(/\W/g, '')
  return (
    <Svg pointerEvents="none" width={width} height={height} style={styles.shade}>
      <Defs><LinearGradient id={`h${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0d1b3a" stopOpacity={0.55} /><Stop offset="0.55" stopColor="#0d1b3a" stopOpacity={0.3} /><Stop offset="1" stopColor="#0d1b3a" stopOpacity={0} /></LinearGradient></Defs>
      <Rect width={width} height={height} fill={`url(#h${id})`} />
    </Svg>
  )
}
const styles = StyleSheet.create({ glow: { position: 'absolute', left: 0 }, shade: { position: 'absolute', left: 0, top: 0 } })
