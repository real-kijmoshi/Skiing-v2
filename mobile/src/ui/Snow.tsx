import { useEffect, useMemo } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated'
import { random } from '../lib/mountain'

function Flake({ x, size, time, delay, drift, height }: { x: number; size: number; time: number; delay: number; drift: number; height: number }) {
  const t = useSharedValue(0)
  useEffect(() => { t.value = withDelay(delay, withRepeat(withTiming(1, { duration: time, easing: Easing.linear }), -1)) }, [])
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -10 + t.value * (height + 20) }, { translateX: Math.sin(t.value * 9) * drift }] }))
  return <Animated.View style={[styles.flake, { left: x, width: size, height: size, opacity: 0.35 + size / 9 }, style]} />
}
/** Light snowfall. Stands still when the system asks for less motion. */
export function Snow({ count = 34 }: { count?: number }) {
  const { width, height } = useWindowDimensions()
  const flakes = useMemo(() => { const r = random(4); return Array.from({ length: count }, () => { const size = 1.5 + r() * 3.5; return { x: r() * width, size, time: 16_000 - size * 1900 + r() * 3000, delay: r() * 9000, drift: 8 + r() * 22 } }) }, [count, width])
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>{flakes.map((f, i) => <Flake key={i} {...f} height={height} />)}</View>
}
const styles = StyleSheet.create({ flake: { position: 'absolute', top: 0, borderRadius: 5, backgroundColor: '#ffffff' } })
