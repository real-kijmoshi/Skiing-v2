import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated'
import { metres as format } from '../lib/format'
import { LANDMARKS } from '../lib/story'
import { T, useC } from './parts'
import { EDGE } from './theme'

/** Your day next to things of known height, all standing on the same ground at the same scale. */
export function Heights({ metres, height }: { metres: number; height: number }) {
  const c = useC()
  const known = LANDMARKS.filter((m) => m[0] <= 8849 && m[0] > metres * 0.05)
  const i = known.findLastIndex((m) => m[0] <= metres)
  // The one you passed, the one before it, and the next one up unless it would dwarf your day.
  const near = known.slice(Math.max(0, i - 1), i + 2).filter((m) => m[0] < metres * 2.2)
  const all = [{ name: 'You', h: metres, you: true }, ...near.map(([h, name]) => ({ name: name.split(',')[0]!, h, you: false }))]
  const top = Math.max(...all.map((a) => a.h)), room = height - 40
  return (
    <View accessible accessibilityLabel={all.map((a) => `${a.name}, ${Math.round(a.h)} metres`).join('; ')} style={[styles.row, { height }]}>
      {all.map((a, k) => (
        <View key={a.name} style={styles.one}>
          <T kind="strong" maxFontSizeMultiplier={1.1} style={styles.figure}>{format(a.h)}</T>
          <Bar at={k} long={Math.max(4, (a.h / top) * room)} color={a.you ? c.accent : c.text} faint={!a.you} />
          <T kind="note" dim={!a.you} maxFontSizeMultiplier={1.1} numberOfLines={1}>{a.name}</T>
        </View>
      ))}
      <View style={[styles.ground, { backgroundColor: c.text }]} />
    </View>
  )
}
function Bar({ at, long, color, faint }: { at: number; long: number; color: string; faint: boolean }) {
  const still = useReducedMotion()
  const h = useSharedValue(still ? long : 0)
  useEffect(() => { h.value = still ? long : withDelay(200 + at * 110, withSpring(long, { damping: 16, stiffness: 90 })) }, [long])
  const grow = useAnimatedStyle(() => ({ height: h.value }))
  return <Animated.View style={[styles.bar, { backgroundColor: color, opacity: faint ? 0.3 : 1 }, grow]} />
}
const styles = StyleSheet.create({
  row: { marginHorizontal: EDGE, flexDirection: 'row', alignItems: 'flex-end', gap: 18 }, one: { flex: 1, gap: 3 }, figure: { fontVariant: ['tabular-nums'] }, bar: { width: 30, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  ground: { position: 'absolute', left: 0, right: 0, bottom: 19, height: 2.5 },
})
