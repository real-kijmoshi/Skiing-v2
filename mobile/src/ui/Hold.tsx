import { useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { feel } from '../lib/haptics'
import { T, useC } from './parts'

const TIME = 900
/** A button for gloves and wet screens: hold it until it is full. Brushing against it does nothing. */
export function Hold({ title, label, onDone }: { title: string; label: string; onDone: () => void }) {
  const c = useC()
  const full = useSharedValue(0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const bar = useAnimatedStyle(() => ({ width: `${full.value * 100}%` }))
  function stop(ms = 180) { timers.current.forEach(clearTimeout); timers.current = []; full.value = withTiming(0, { duration: ms }) }
  function start() {
    feel.drop()
    full.value = withTiming(1, { duration: TIME, easing: Easing.linear })
    timers.current = [setTimeout(feel.tick, TIME / 3), setTimeout(feel.tick, (TIME * 2) / 3), setTimeout(() => { feel.firm(); stop(400); onDone() }, TIME)]
  }
  return (
    // VoiceOver can't hold a button, so there a double tap is enough.
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={onDone} onPressIn={start} onPressOut={() => stop()} pressRetentionOffset={60} style={[styles.hold, { backgroundColor: c.fill }]}>
      <Animated.View style={[styles.full, { backgroundColor: c.accent }, bar]} />
      <View pointerEvents="none"><T kind="heading" maxFontSizeMultiplier={1.1} numberOfLines={1}>{title}</T></View>
    </Pressable>
  )
}
const styles = StyleSheet.create({ hold: { flex: 1, height: 72, borderRadius: 36, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, full: { position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0.55 } })
