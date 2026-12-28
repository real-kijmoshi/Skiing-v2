import { useEffect, useState, type ReactNode } from 'react'
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { feel } from '../lib/haptics'
import { Glass } from './Glass'
import { EDGE, GLASS, Lit } from './theme'

export type Detent = 0 | 1 | 2
const SPRING = { damping: 34, stiffness: 320, mass: 0.9 }
const STRIP = 10

/**
 * The panel that lies on the mountain, as in Maps: only its head, half the screen, or all of it.
 * Drag it anywhere. Once it is open the content scrolls, and pulling down from the top closes it again.
 */
export function Panel({ head, above, foot = 0, detent, onDetent, onCover, children }: {
  head: ReactNode
  /** Rides on top of the panel. */
  above?: ReactNode
  /** Covered at the bottom by a tab bar or buttons. */
  foot?: number
  detent: Detent; onDetent: (d: Detent) => void
  /** How much of the mountain is covered once the panel is still. */
  onCover: (points: number) => void
  children?: ReactNode
}) {
  const { height } = useWindowDimensions()
  const inset = useSafeAreaInsets()
  const still = useReducedMotion()
  const [headTall, setHead] = useState(0), [aboveTall, setAbove] = useState(0)
  const [top, setTop] = useState(true)
  const full = height - inset.top - 6
  const low = Math.min(full - 80, headTall + foot), mid = Math.min(full - 40, Math.max(low + 90, height * 0.54))
  const stops = children ? [low, mid, full] : [low, low, low]
  const shown = useSharedValue(0), from = useSharedValue(0)
  const goal = stops[detent]!
  useEffect(() => { if (headTall) shown.value = still || !shown.value ? goal : withSpring(goal, SPRING) }, [goal, headTall > 0])
  const cover = stops[Math.min(1, detent)]! + (aboveTall ? aboveTall + STRIP : 0)
  useEffect(() => { if (headTall) onCover(Math.round(cover)) }, [cover, headTall > 0])

  const settle = (to: Detent) => { if (to !== detent) feel.tick(); onDetent(to) }
  const drag = () => Gesture.Pan()
    .onStart(() => { from.value = shown.value })
    .onUpdate((e) => {
      const h = from.value - e.translationY, max = stops[2]!, min = stops[0]!
      // It gives a little beyond its ends.
      shown.value = h > max ? max + (h - max) * 0.12 : h < min ? min - (min - h) * 0.25 : h
    })
    .onEnd((e) => {
      const aim = shown.value - e.velocityY * 0.16
      let best = 0
      for (let i = 1; i < 3; i++) if (Math.abs(stops[i]! - aim) < Math.abs(stops[best]! - aim)) best = i
      shown.value = withSpring(stops[best]!, { ...SPRING, velocity: -e.velocityY })
      scheduleOnRN(settle, best as Detent)
    })
  const byHead = drag().activeOffsetY([-8, 8]).failOffsetX([-18, 18])
  const byBody = drag().activeOffsetY(detent === 2 ? [-9999, 10] : [-8, 8]).failOffsetX([-14, 14]).enabled(detent < 2 || top)
  const place = useAnimatedStyle(() => ({ opacity: shown.value ? 1 : 0, transform: [{ translateY: full - shown.value }] }))
  // What rides on top leaves before it reaches the status bar.
  const ride = useAnimatedStyle(() => ({ opacity: interpolate(shown.value, [mid, mid + (full - mid) * 0.5], [1, 0], 'clamp') }))
  // Closed, only the head shows. The rest comes up with your finger instead of peeking out from under the tab bar.
  const rest = useAnimatedStyle(() => ({ opacity: interpolate(shown.value, [low + 6, low + Math.min(90, (mid - low) * 0.7)], [0, 1], 'clamp') }), [low, mid])
  return (
    <Lit value={GLASS}>
      <Animated.View pointerEvents="box-none" style={[styles.place, { height: full }, place]}>
        {above && <Animated.View pointerEvents={detent === 2 ? 'none' : 'box-none'} onLayout={(e) => setAbove(Math.round(e.nativeEvent.layout.height))} style={[styles.above, ride]}>{above}</Animated.View>}
        <View style={styles.panel}>
          <Glass />
          <GestureDetector gesture={byHead}>
            <View onLayout={(e) => setHead(Math.round(e.nativeEvent.layout.height))}>
              {children && <View accessible accessibilityRole="adjustable" accessibilityLabel="Details" accessibilityValue={{ text: ['Closed', 'Half open', 'Open'][detent] }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                onAccessibilityAction={(e) => onDetent(Math.max(0, Math.min(2, detent + (e.nativeEvent.actionName === 'increment' ? 1 : -1))) as Detent)} style={styles.grab}><View style={styles.grabber} /></View>}
              <View style={[styles.head, !children && styles.alone]}>{head}</View>
            </View>
          </GestureDetector>
          {children && <GestureDetector gesture={byBody}>
            <Animated.View style={[styles.fill, rest]} accessibilityElementsHidden={detent === 0} importantForAccessibility={detent === 0 ? 'no-hide-descendants' : 'auto'}>
              <ScrollView scrollEnabled={detent === 2} bounces={false} overScrollMode="never" scrollEventThrottle={32} onScroll={(e) => setTop(e.nativeEvent.contentOffset.y < 2)} showsVerticalScrollIndicator={detent === 2} contentInsetAdjustmentBehavior="never"
                keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[styles.body, { paddingBottom: foot + 28 }]}>{children}</ScrollView>
            </Animated.View>
          </GestureDetector>}
        </View>
      </Animated.View>
    </Lit>
  )
}
const styles = StyleSheet.create({
  fill: { flex: 1 }, place: { position: 'absolute', left: 0, right: 0, bottom: 0, maxWidth: 640, marginHorizontal: 'auto' }, above: { position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: STRIP },
  panel: { flex: 1, borderTopLeftRadius: 34, borderTopRightRadius: 34, borderCurve: 'continuous', overflow: 'hidden' },
  grab: { height: 20, alignItems: 'center', justifyContent: 'center' }, grabber: { width: 38, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)' },
  head: { paddingHorizontal: EDGE, paddingBottom: 14, gap: 14 }, alone: { paddingTop: EDGE }, body: { paddingHorizontal: EDGE, paddingTop: 6, gap: 26 },
})
