import { useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated'
import type { DaySummary } from '@shared/types'
import { date, metres } from '../lib/format'
import { feel } from '../lib/haptics'
import { seasonOf } from '../lib/timeline'
import { T, useC } from './parts'
import { EDGE } from './theme'

const STEP = 26, GAP = 40
/** Every ski day hangs from one line, as long as you skied down. Newest on the left. Tap one, or slide along them. */
export function Icicles({ days, selected, onSelect, height = 74 }: { days: DaySummary[]; selected: number; onSelect?: (id: number) => void; height?: number }) {
  const c = useC()
  const list = useRef<ScrollViewInstance>(null)
  const offset = useRef(0)
  const [width, setWidth] = useState(useWindowDimensions().width)
  const most = Math.max(...days.map((d) => d.mine.vertical), 1)
  let x = EDGE
  const spots = days.map((day, i) => {
    const first = i === 0 || seasonOf(days[i - 1]!.startedAt) !== seasonOf(day.startedAt)
    if (first && i > 0) x += GAP
    const at = x
    x += STEP
    return { day, x: at, first }
  })
  const fits = x + 50 < width
  const chosen = spots.find((s) => s.day.id === selected)?.x ?? 0
  useEffect(() => {
    // Keeps the chosen day in view when it changes somewhere else.
    if (!fits && width && (chosen < offset.current + 40 || chosen > offset.current + width - 70)) list.current?.scrollTo({ x: Math.max(0, chosen - width / 2), animated: true })
  }, [chosen, width])
  function pick(px: number) {
    const near = spots.reduce((a, s) => (Math.abs(s.x + 9 - px) < Math.abs(a.x + 9 - px) ? s : a))
    if (near.day.id !== selected) { feel.tick(); onSelect?.(near.day.id) }
  }
  // With many days a plain drag scrolls, and holding first picks.
  const base = Gesture.Pan().runOnJS(true).enabled(!!onSelect)
  const slide = (fits ? base.activeOffsetX([-6, 6]) : base.activateAfterLongPress(180)).onStart((e) => pick(e.x)).onUpdate((e) => pick(e.x))
  return (
    <ScrollView ref={list} horizontal scrollEnabled={!fits} showsHorizontalScrollIndicator={false} scrollEventThrottle={32} onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.x }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <GestureDetector gesture={slide}>
        <View style={{ height: height + 24, width: Math.max(width, x + 60) }}>
          <View style={[styles.line, { backgroundColor: c.text }]} />
          {spots.map(({ day: d, x: left, first }) => (
            <Pressable key={d.id} disabled={!onSelect} accessibilityRole="button" accessibilityState={{ selected: d.id === selected }} accessibilityLabel={`${d.name}, ${date(d.startedAt)}, ${metres(d.mine.vertical)} metres down`}
              onPress={() => { feel.tick(); onSelect?.(d.id) }} style={[styles.day, { left, height: height + 24 }]}>
              <Ice on={d.id === selected} long={d.mine.vertical > 0 ? 9 + (d.mine.vertical / most) * (height - 9) : 5} accent={c.accent} ink={c.text} />
              {first && <T kind="note" dim maxFontSizeMultiplier={1.1} style={[styles.season, { top: height + 5 }]}>{seasonOf(d.startedAt)}</T>}
            </Pressable>
          ))}
        </View>
      </GestureDetector>
    </ScrollView>
  )
}
function Ice({ on, long, accent, ink }: { on: boolean; long: number; accent: string; ink: string }) {
  const grow = useAnimatedStyle(() => ({ height: withSpring(long, { damping: 18, stiffness: 160 }), width: withSpring(on ? 22 : 16, { damping: 15, stiffness: 260 }) }))
  return <Animated.View style={[styles.ice, { backgroundColor: on ? accent : ink, opacity: on ? 1 : 0.3 }, grow]} />
}
const styles = StyleSheet.create({
  line: { position: 'absolute', left: EDGE, right: EDGE, top: 0, height: 2.5 },
  day: { position: 'absolute', top: 0, width: STEP, alignItems: 'flex-start' }, ice: { borderBottomLeftRadius: 11, borderBottomRightRadius: 11 }, season: { position: 'absolute', left: 0, width: 70 },
})
