import { memo, useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { cancelAnimation, Easing, FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import Svg, { Circle, Line } from 'react-native-svg'
import type { Air } from '../lib/light'

const rnd = (i: number, n: number) => { const x = Math.sin(i * 91.7 + n * 47.3) * 43758.5453; return x - Math.floor(x) }
/** Far flakes are small and slow, near ones big and fast. */
const LAYERS = [{ n: 70, size: 1.1, fall: 15_000, o: 0.7 }, { n: 42, size: 1.9, fall: 9500, o: 0.8 }, { n: 16, size: 3.2, fall: 6000, o: 0.75 }]

/** Snow or rain in front of the mountain. Each layer is one drawing that slides by, so it costs next to nothing. It ends above the panel, whose glass would otherwise have to be worked out anew all the time. */
export const Snowfall = memo(function Snowfall({ air, width, height }: { air: Air; width: number; height: number }) {
  const still = useReducedMotion(), much = Math.max(air.snow, air.rain)
  if (!much || still) return null
  return (
    <Animated.View entering={FadeIn.duration(900)} exiting={FadeOut.duration(400)} pointerEvents="none" accessible={false} style={[styles.box, { width, height }]}>
      {LAYERS.map((l, i) => <Layer key={i} seed={i} many={Math.round(l.n * (0.35 + 0.65 * much))} size={l.size} fall={air.rain ? l.fall / 9 : l.fall / (0.8 + air.drift * 0.6)} opacity={air.rain ? l.o * 0.45 : l.o} drift={air.drift} rain={air.rain > 0} width={width} height={height} />)}
    </Animated.View>
  )
})
function Layer({ seed, many, size, fall, opacity, drift, rain, width, height }: { seed: number; many: number; size: number; fall: number; opacity: number; drift: number; rain: boolean; width: number; height: number }) {
  const go = useSharedValue(0)
  useEffect(() => { go.value = 0; go.value = withRepeat(withTiming(1, { duration: fall, easing: Easing.linear }), -1); return () => cancelAnimation(go) }, [fall])
  // The drawing repeats upwards and to the side the wind comes from, so its end meets its beginning.
  const side = Math.round(height * (rain ? 0.1 + drift * 0.3 : 0.12 + drift * 0.7)), across = width + side
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: (go.value - 1) * height }, { translateX: (go.value - 1) * side }] }))
  const one = Array.from({ length: Math.round(many * (1 + (side * 2) / width)) }, (_, i) => ({ x: rnd(i, seed + 1) * (across + side) - side, y: rnd(i, seed + 5) * height, r: size * (0.7 + rnd(i, seed + 9) * 0.7) }))
  return (
    <Animated.View style={[styles.layer, { width: across, height: height * 2, opacity }, slide]}>
      <View><Svg width={across} height={height * 2}>
        {[0, 1].flatMap((k) => one.map((f, i) => {
          // The lower copy stands where the upper one will be after one round.
          const x = f.x + k * side, y = f.y + k * height
          return rain ? <Line key={`${k}${i}`} x1={x} y1={y} x2={x + 14 * size * (side / height)} y2={y + 14 * size} stroke="#ffffff" strokeWidth={0.8} /> : <Circle key={`${k}${i}`} cx={x} cy={y} r={f.r} fill="#ffffff" />
        }))}
      </Svg></View>
    </Animated.View>
  )
}
const styles = StyleSheet.create({ box: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' }, layer: { position: 'absolute', left: 0, top: 0 } })
