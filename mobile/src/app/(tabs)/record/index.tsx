import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { router, useIsFocused } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { DaySummary } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { km, kmh, metres } from '../../../lib/format'
import { lightAt } from '../../../lib/mountain'
import { recorder } from '../../../lib/recorder'
import { session } from '../../../lib/session'
import { settings } from '../../../lib/settings'
import { confirmStop, startSkiing } from '../../../lib/start'
import { useResort, useTrack } from '../../../lib/track'
import { Button, ColorsContext, T, tap } from '../../../ui/parts'
import type { MapHandle } from '../../../ui/map-types'
import { Scene } from '../../../ui/Scene'
import { SkiMap } from '../../../ui/SkiMap'
import { TalkButton } from '../../../ui/TalkButton'
import { sceneColors } from '../../../ui/theme'

const NONE: DaySummary = { id: 0, name: '', location: null, startedAt: 0, endedAt: 0, creatorId: 0, memberCount: 0, mine: { runs: 0, distance: 0, vertical: 0, maxSpeed: 0, skiTime: 0, jumps: 0, bestAir: 0 } }

/** One big button. While you ski: the few numbers you can read with goggles on. */
export default function Record() {
  const { data, reload } = useGet<DaySummary[]>('/days')
  const { width, height } = useWindowDimensions()
  const inset = useSafeAreaInsets()
  const light = lightAt(Date.now())
  const c = sceneColors(light)
  const focused = useIsFocused()
  const rec = recorder.useValue()
  const { day, connected } = session.useValue()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const open = data?.find((d) => !d.endedAt)

  async function start() {
    tap()
    setBusy(true)
    setError('')
    try { await startSkiing(open); void reload() } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  const map = useRef<MapHandle>(null)
  const { satellite } = settings.useValue()
  const me = account.login?.id ?? 0
  // Where you are: live while tracking, before that where you last skied.
  const recent = data?.find((d) => d.id === rec.day?.dayId) ?? open ?? data?.find((d) => d.mine.distance > 0)
  const legs = useTrack(recent ?? NONE)
  const resort = useResort(recent?.id ?? 0, (recent?.mine.distance ?? 0) > 0)
  const live = day?.id === rec.day?.dayId ? day?.members : undefined
  const last = rec.fix ?? legs?.at(-1)?.points.at(-1) ?? null
  const people = live?.some((m) => m.last) ? live : last ? [{ id: me, username: account.login?.username ?? '', stats: (recent ?? NONE).mine, phase: 'unknown' as const, last }] : []
  const shown = people.length > 0
  const problem = rec.error ?? error
  const mine = day?.id === rec.day?.dayId ? day?.mine : undefined
  const phase = day?.members.find((m) => m.id === account.login?.id)?.phase

  return (
    <ColorsContext value={c}>
      {focused && <StatusBar style="light" />}
      <View style={[styles.page, { backgroundColor: c.bg }]}>
        {shown ? (
          <SkiMap ref={map} members={people} meId={me} selected={me} talkers={[]} legs={rec.day || open ? legs ?? [] : []} focus={null} cursor={null} resort={resort} satellite={satellite} inset={{ top: inset.top + 210, bottom: rec.day ? 400 : 320 }} onSelect={() => {}} />
        ) : <View style={StyleSheet.absoluteFill}><Scene width={width} height={height} seed={me * 31 + 3} light={light} summit={0.34} /></View>}
        {shown && <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={width} height={height}>
          <Defs><LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#081840" stopOpacity={0.94} /><Stop offset="0.24" stopColor="#081840" stopOpacity={0.8} /><Stop offset="0.36" stopColor="#081840" stopOpacity={0} /><Stop offset="0.58" stopColor="#081840" stopOpacity={0} /><Stop offset="0.8" stopColor="#081840" stopOpacity={0.88} /><Stop offset="1" stopColor="#081840" stopOpacity={0.96} /></LinearGradient></Defs>
          <Rect width={width} height={height} fill="url(#shade)" />
        </Svg>}
        <View pointerEvents="box-none" style={[styles.content, { paddingTop: inset.top + 16, paddingBottom: inset.bottom + 96 }]}>
          {rec.day ? <>
            <View pointerEvents="none">
              <View style={styles.head}><T kind="strong" color="#fff" numberOfLines={1} style={styles.fill}>{phase === 'down' ? `Run ${(mine?.runs ?? 0) || 1}` : phase === 'up' ? 'On the lift' : rec.day.name}</T><Elapsed since={rec.day.startedAt} /></View>
              <View accessible style={styles.speed}><T color="#fff" style={styles.giant} maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit>{kmh(rec.fix?.speed ?? 0)}</T><T kind="number" color="#fff" style={styles.unit}>km/h</T></View>
            </View>
            <View style={styles.bottom}>
              <View style={styles.grid}>
                <Figure value={metres(mine?.vertical ?? 0)} unit="m down" /><Figure value={String(mine?.runs ?? 0)} unit={mine?.runs === 1 ? 'run' : 'runs'} />
                <Figure value={String(kmh(mine?.maxSpeed ?? 0))} unit="km/h top" /><Figure value={km(mine?.distance ?? 0)} unit="km" />
              </View>
              {rec.offline && <T kind="small" color="#fff" accessibilityLiveRegion="polite">No signal. Your track is saved and uploads later.</T>}
              <View style={styles.row}><Button kind="filled" title="Stop" icon={{ ios: 'stop.fill', android: 'stop' }} accessibilityLabel="Stop tracking" style={styles.control} onPress={confirmStop} /><TalkButton disabled={!connected} /></View>
              <Button kind="tinted" title="Map and friends" icon={{ ios: 'map.fill', android: 'map' }} onPress={() => router.push(`/day/${rec.day!.dayId}`)} />
            </View>
          </> : <>
            <View pointerEvents="none">
              <T kind="display" color="#fff" accessibilityRole="header">Ready{'\n'}to ski?</T>
              {open && <T kind="strong" color="#fff">{open.name}{open.location ? `, ${open.location}` : ''}</T>}
            </View>
            <View style={styles.bottom}>
              {!!problem && <Pressable accessibilityRole={rec.error ? 'button' : 'alert'} disabled={!rec.error} onPress={() => void Linking.openSettings()} style={styles.problem}><T color="#fff" style={styles.center}>{problem}</T></Pressable>}
              <StartButton busy={busy} onPress={start} />
              <T color="#fff" style={styles.center}>Then put your phone away. Runs and lifts are found for you.</T>
              {!open && <View style={styles.row}><Button kind="tinted" title="Name the day" style={styles.fill} onPress={() => router.push('/new-day')} /><Button kind="tinted" title="Join friends" style={styles.fill} onPress={() => router.push('/join')} /></View>}
            </View>
          </>}
        </View>
      </View>
    </ColorsContext>
  )
}

function StartButton({ busy, onPress }: { busy: boolean; onPress: () => void }) {
  const t = useSharedValue(0)
  useEffect(() => { t.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1) }, [])
  const pulse = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - t.value), transform: [{ scale: 1 + t.value * 0.38 }] }))
  return (
    <View style={styles.startBox}>
      <Animated.View pointerEvents="none" style={[styles.start, styles.pulse, pulse]} />
      <Pressable accessibilityRole="button" accessibilityLabel="Start tracking" accessibilityState={{ busy }} disabled={busy} onPress={onPress} style={({ pressed }) => [styles.start, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
        {busy ? <ActivityIndicator color="#24060a" size="large" /> : <T kind="display" color="#24060a" maxFontSizeMultiplier={1} style={styles.startText}>Start</T>}
      </Pressable>
    </View>
  )
}
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const s = Math.max(0, Math.floor((now - since) / 1000)), two = (n: number) => String(n).padStart(2, '0')
  return <T kind="number" color="#fff" style={styles.tabular}>{Math.floor(s / 3600)}:{two(Math.floor(s / 60) % 60)}:{two(s % 60)}</T>
}
const Figure = ({ value, unit }: { value: string; unit: string }) => <View accessible style={styles.figure}><T kind="number" color="#fff" style={styles.big}>{value}</T><T kind="small" color="#fff">{unit}</T></View>

const styles = StyleSheet.create({
  page: { flex: 1 }, content: { flex: 1, paddingHorizontal: 20, justifyContent: 'space-between', width: '100%', maxWidth: 600, alignSelf: 'center' }, fill: { flex: 1 }, center: { textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 }, tabular: { fontVariant: ['tabular-nums'] }, speed: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 }, giant: { fontFamily: 'BigShoulders_900Black', fontSize: 150, lineHeight: 146, letterSpacing: -6 }, unit: { marginBottom: 20 },
  bottom: { gap: 14 }, grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, backgroundColor: 'rgba(8,24,64,0.82)', borderRadius: 28, borderCurve: 'continuous', padding: 18 }, figure: { width: '50%' }, big: { fontSize: 44, lineHeight: 46 },
  row: { flexDirection: 'row', gap: 10 }, control: { flex: 1, minHeight: 58, borderRadius: 29 }, problem: { backgroundColor: 'rgba(120,10,30,0.85)', borderRadius: 18, padding: 14 },
  startBox: { alignItems: 'center', marginBottom: 18 }, start: { width: 150, height: 150, borderRadius: 75, backgroundColor: '#ff6246', alignItems: 'center', justifyContent: 'center' }, pulse: { position: 'absolute' }, startText: { fontSize: 46, lineHeight: 48 },
})
