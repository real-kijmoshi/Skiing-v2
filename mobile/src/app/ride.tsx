import { useEffect, useRef, useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { distance } from '@shared/geo'
import type { DaySummary, Fix } from '@shared/types'
import { account } from '../lib/account'
import { useGet } from '../lib/api'
import { kmh, metres, runs } from '../lib/format'
import { feel } from '../lib/haptics'
import { recorder } from '../lib/recorder'
import { session } from '../lib/session'
import { startSkiing, stopTracking } from '../lib/start'
import { Hold } from '../ui/Hold'
import { Button, Icon, T, tap } from '../ui/parts'
import { Post } from '../ui/Sign'
import { TalkButton } from '../ui/TalkButton'
import { colorsIn, EDGE, FONT, Lit } from '../ui/theme'

const SNOW = colorsIn({ page: '#ffffff', ink: '#0d1b3a', dark: false })

/** The slope you are on, at its real angle, with your speed standing behind it. */
export default function Ride() {
  const inset = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const { go } = useLocalSearchParams<{ go?: string }>()
  const { data, error: offline } = useGet<DaySummary[]>('/days')
  const rec = recorder.useValue()
  const { day, connected } = session.useValue()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const began = useRef(false)
  const angle = useAngle(rec.fix)
  const open = data?.find((d) => !d.endedAt)

  async function start() {
    setBusy(true)
    setError('')
    try { await startSkiing(open) } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  useEffect(() => {
    if (!go || began.current || rec.day || !data) return
    began.current = true
    void start()
  }, [go, data])

  const mine = day?.id === rec.day?.dayId ? day?.mine : undefined
  const phase = day?.members.find((m) => m.id === account.login?.id)?.phase
  const up = phase === 'up'
  const tracking = !!rec.day
  const ground = height * (height < 700 ? 0.42 : 0.47)
  // You feel in your pocket when a run begins and when the lift takes over.
  useEffect(() => { if (tracking && phase) feel.firm() }, [phase])
  const still = useReducedMotion()
  const tilt = useSharedValue(0)
  const lean = tracking ? Math.max(-32, Math.min(32, up ? -Math.abs(angle) : Math.abs(angle))) : 9
  useEffect(() => { tilt.value = still ? lean : withTiming(lean, { duration: 900 }) }, [lean])
  const slope = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value}deg` }] }))
  const upright = useAnimatedStyle(() => ({ transform: [{ rotate: `${-tilt.value}deg` }] }))
  const problem = rec.error ?? (error || (go && !rec.day ? offline : null))
  const speed = String(kmh(rec.fix?.speed ?? 0)), size = Math.min(ground * 1.04, width * (speed.length > 2 ? 0.8 : 1.02))
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))

  return (
    <Lit value={SNOW}><View style={[styles.page, { backgroundColor: up ? '#1f74dc' : '#f23a0f' }]}>
      <StatusBar style="light" />
      <Text accessibilityLabel={tracking ? `${speed} kilometres an hour` : undefined} allowFontScaling={false} numberOfLines={1} style={[styles.speed, tracking ? { fontSize: size, lineHeight: size * 1.2, top: ground - size * 0.83 } : { fontSize: 160, lineHeight: 192, top: ground - 158 }]}>{tracking ? speed : busy ? 'Go' : 'Ready'}</Text>
      <Animated.View style={[styles.slope, { top: ground, width: width * 3, left: -width, height: height * 1.4 }, slope]}>
        {tracking && <Animated.View style={[styles.marker, upright]}><Post size={52} pole={36} label={String((mine?.runs ?? 0) + (up ? 0 : 1))} color={up ? '#1267d8' : '#0d1b3a'} /></Animated.View>}
        {tracking && Math.abs(angle) > 2 && <T kind="title" color={up ? '#1267d8' : '#c42a05'} maxFontSizeMultiplier={1} accessibilityLabel={`${Math.round(Math.abs(angle))} degrees ${up ? 'up' : 'steep'}`} style={styles.steep}>{Math.round(Math.abs(angle))}°</T>}
      </Animated.View>
      <View style={[styles.head, { top: inset.top + 4 }]}>
        <View style={styles.fill}>{tracking ? <><T kind="heading" color="#ffffff" numberOfLines={1}>{phase === 'down' ? 'km/h' : up ? 'km/h, on the lift' : 'km/h'}</T><Elapsed since={rec.day!.startedAt} /></> : <T kind="heading" color="#ffffff">Piste</T>}</View>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => { tap(); back() }} style={styles.close}><Icon name={{ ios: 'chevron.down', android: 'keyboard_arrow_down' }} size={26} color="#ffffff" /></Pressable>
      </View>
      <View style={[styles.foot, { paddingBottom: inset.bottom + 10 }]}>
        {tracking ? <>
          <View accessible><T kind="huge" maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit style={height < 700 && styles.lower}>{metres(mine?.vertical ?? 0)}</T><T kind="heading" maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>metres down, {runs(mine?.runs ?? 0)}, up to {kmh(mine?.maxSpeed ?? 0)} km/h</T></View>
          {rec.offline && <T kind="strong" accessibilityLiveRegion="polite">No signal. Your track is safe and uploads later.</T>}
          <View style={styles.row}><TalkButton big disabled={!connected} /><Hold title="Hold to stop" label="Stop tracking" onDone={() => void stopTracking()} /></View>
          <Button kind="plain" title="Mountain and friends" onPress={() => router.push(`/day/${rec.day!.dayId}`)} />
        </> : <>
          <T kind="title">{problem ? 'Not started' : busy ? 'Finding you on the mountain' : open ? open.name : 'Then put your phone away'}</T>
          <T color={problem ? SNOW.red : undefined} accessibilityRole={problem ? 'alert' : undefined} onPress={rec.error ? () => void Linking.openSettings() : undefined}>{problem ?? 'Runs and lifts are found for you. Your coach talks in your headphones.'}</T>
          <Button title="Start" accessibilityLabel="Start tracking" busy={busy} style={styles.start} onPress={start} />
          <Button kind="plain" title="Join friends with a code" onPress={() => router.push('/join')} />
        </>}
      </View>
    </View></Lit>
  )
}

/** Steepness of the last 60 metres or so, in degrees. GPS altitude is too rough for less. */
function useAngle(fix: Fix | null) {
  const [angle, setAngle] = useState(0)
  const recent = useRef<Fix[]>([])
  useEffect(() => {
    if (!fix || fix.alt === null) return
    recent.current = [...recent.current.filter((f) => fix.t - f.t < 25_000), fix]
    const from = recent.current.findLast((f) => distance(f, fix) > 60)
    if (from) setAngle(Math.atan2(from.alt! - fix.alt, distance(from, fix)) * 180 / Math.PI)
  }, [fix])
  return angle
}
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const s = Math.max(0, Math.floor((now - since) / 1000)), two = (n: number) => String(n).padStart(2, '0')
  return <T kind="strong" color="#ffffff" style={styles.tabular}>{Math.floor(s / 3600)}:{two(Math.floor(s / 60) % 60)}:{two(s % 60)}</T>
}
const styles = StyleSheet.create({
  page: { flex: 1, overflow: 'hidden' }, fill: { flex: 1 }, tabular: { fontVariant: ['tabular-nums'] },
  start: { minHeight: 72, borderRadius: 36 }, lower: { fontSize: 92, lineHeight: 94 }, steep: { position: 'absolute', left: '36%', top: 8 }, speed: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: FONT.sign, color: '#ffffff', letterSpacing: -6 },
  slope: { position: 'absolute', backgroundColor: '#ffffff', transformOrigin: 'top' }, marker: { position: 'absolute', left: '59%', top: -84, transformOrigin: 'bottom' },
  head: { position: 'absolute', left: EDGE, right: EDGE, flexDirection: 'row' }, close: { width: 48, height: 48, alignItems: 'flex-end', justifyContent: 'center' },
  foot: { position: 'absolute', left: EDGE, right: EDGE, bottom: 0, gap: 12 }, row: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
})
