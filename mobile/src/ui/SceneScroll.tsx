import { useState, type ReactNode } from 'react'
import { RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import type { LightName } from '../lib/mountain'
import { ColorsContext } from './parts'
import { sceneColors, useColors } from './theme'

/** A page that starts with a full-width scene. The scene moves slower than the page and stretches when pulled. */
export function SceneScroll({ light, height, scene, over, refresh, children }: {
  light: LightName; height: number; scene: (width: number) => ReactNode; over: ReactNode; refresh?: () => Promise<unknown>; children: ReactNode
}) {
  const c = useColors()
  const { width } = useWindowDimensions()
  const [busy, setBusy] = useState(false)
  const y = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((e) => { y.value = e.contentOffset.y })
  const parallax = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value > 0 ? y.value * 0.35 : y.value * 0.5 }, { scale: y.value < 0 ? 1 - y.value / height : 1 }],
  }))
  return (
    <>
      <StatusBar style="light" />
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentInsetAdjustmentBehavior="never" showsVerticalScrollIndicator={false} style={{ backgroundColor: c.bg }}
        refreshControl={refresh && <RefreshControl tintColor="#ffffff" refreshing={busy} onRefresh={async () => { setBusy(true); await refresh(); setBusy(false) }} />}>
        <Animated.View style={[{ height }, parallax]}><ColorsContext value={sceneColors(light)}>{scene(width)}<View pointerEvents="box-none" style={styles.over}>{over}</View></ColorsContext></Animated.View>
        <View style={[styles.body, { backgroundColor: c.bg }]}>{children}</View>
      </Animated.ScrollView>
    </>
  )
}
const styles = StyleSheet.create({
  over: { ...StyleSheet.absoluteFill, paddingHorizontal: 20, justifyContent: 'space-between' },
  body: { padding: 16, paddingTop: 22, marginTop: -28, borderTopLeftRadius: 30, borderTopRightRadius: 30, borderCurve: 'continuous', minHeight: 500, paddingBottom: 130, gap: 28, width: '100%', maxWidth: 700, alignSelf: 'center' },
})
