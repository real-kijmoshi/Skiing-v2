import { useEffect, type ReactNode } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { SheetContext } from './parts'
import { useColors } from './theme'

const SPRING = { damping: 32, stiffness: 320, mass: 0.9 }
export type Detent = 0 | 1 | 2

/** A sheet that stays over the map, like the one in Find My. Drag the top part; the content scrolls by itself. */
export function Sheet({ header, headerHeight, detent, onDetent, topInset, children }: {
  header: ReactNode; headerHeight: number; detent: Detent; onDetent: (d: Detent) => void; topInset: number; children: ReactNode
}) {
  const c = useColors(true)
  const { height } = useWindowDimensions()
  const heights = [headerHeight, Math.max(headerHeight + 160, height * 0.52), height - topInset - 8]
  const shown = useSharedValue(heights[detent]!)
  const from = useSharedValue(0)
  useEffect(() => { shown.value = withSpring(heights[detent]!, SPRING) }, [detent, headerHeight, height])

  const pan = Gesture.Pan().activeOffsetY([-8, 8])
    .onStart(() => { from.value = shown.value })
    .onUpdate((e) => {
      const h = from.value - e.translationY
      const max = heights[2]!, min = heights[0]!
      // Resist beyond the ends.
      shown.value = h > max ? max + (h - max) * 0.15 : h < min ? min - (min - h) * 0.3 : h
    })
    .onEnd((e) => {
      const aim = shown.value - e.velocityY * 0.15
      let best = 0
      for (let i = 1; i < 3; i++) if (Math.abs(heights[i]! - aim) < Math.abs(heights[best]! - aim)) best = i
      shown.value = withSpring(heights[best]!, { ...SPRING, velocity: -e.velocityY })
      scheduleOnRN(onDetent, best as Detent)
    })
  const style = useAnimatedStyle(() => ({ height: shown.value }))

  return (
    <SheetContext value={true}>
      <Animated.View style={[styles.sheet, { backgroundColor: c.bg }, style]}>
        <GestureDetector gesture={pan}>
          <View>
            <View accessible accessibilityRole="adjustable" accessibilityLabel="Details" accessibilityValue={{ text: ['Collapsed', 'Half open', 'Open'][detent] }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => onDetent(Math.max(0, Math.min(2, detent + (e.nativeEvent.actionName === 'increment' ? 1 : -1))) as Detent)} style={styles.grab}>
              <View style={[styles.grabber, { backgroundColor: c.dim }]} />
            </View>
            {header}
          </View>
        </GestureDetector>
        <View style={styles.body}>{children}</View>
      </Animated.View>
    </SheetContext>
  )
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 32, borderTopRightRadius: 32, borderCurve: 'continuous', overflow: 'hidden', boxShadow: '0 -2px 16px rgba(0,0,0,0.16)', maxWidth: 640, marginHorizontal: 'auto' },
  grab: { height: 22, alignItems: 'center', justifyContent: 'center' }, grabber: { width: 38, height: 5, borderRadius: 3, opacity: 0.45 },
  body: { flex: 1, minHeight: 0 },
})
