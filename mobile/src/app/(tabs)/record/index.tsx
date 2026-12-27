import { useEffect, useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { router, useIsFocused } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { DaySummary } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { km, kmh, metres, runs } from '../../../lib/format'
import { recorder } from '../../../lib/recorder'
import { session } from '../../../lib/session'
import { confirmStop, startSkiing } from '../../../lib/start'
import { useResort, useTrack } from '../../../lib/track'
import { Button, Floating, T, useC } from '../../../ui/parts'
import { Backdrop } from '../../../ui/Backdrop'
import { Shade } from '../../../ui/Shade'
import { SkiMap } from '../../../ui/SkiMap'
import { TalkButton } from '../../../ui/TalkButton'

const NONE: DaySummary = { id: 0, name: '', location: null, startedAt: 0, endedAt: 0, creatorId: 0, memberCount: 0, mine: { runs: 0, distance: 0, vertical: 0, maxSpeed: 0, skiTime: 0, jumps: 0, bestAir: 0 } }

/** The map and one button. While you ski: black, with numbers you can read in goggles. */
export default function Record() {
  const { data, reload } = useGet<DaySummary[]>('/days')
  const inset = useSafeAreaInsets()
  const c = useC()
  const focused = useIsFocused()
  const rec = recorder.useValue()
  const { day, connected } = session.useValue()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [panel, setPanel] = useState(260)
  const open = data?.find((d) => !d.endedAt)

  async function start() {
    setBusy(true)
    setError('')
    try { await startSkiing(open); void reload() } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }
  const me = account.login?.id ?? 0
  // Where you are: live while tracking, before that where you last skied.
  const recent = data?.find((d) => d.id === rec.day?.dayId) ?? open ?? data?.find((d) => d.mine.distance > 0)
  const legs = useTrack(recent ?? NONE)
  const resort = useResort(recent?.id ?? 0, (recent?.mine.distance ?? 0) > 0)
  const last = legs?.at(-1)?.points.at(-1) ?? null
  const people = last ? [{ id: me, username: account.login?.username ?? '', stats: (recent ?? NONE).mine, phase: 'unknown' as const, last }] : []
  const shown = people.length > 0
  const problem = rec.error ?? error
  const mine = day?.id === rec.day?.dayId ? day?.mine : undefined
  const phase = day?.members.find((m) => m.id === account.login?.id)?.phase

  if (rec.day) {
    return (
      <View style={[styles.page, styles.live, { paddingTop: inset.top + 14, paddingBottom: inset.bottom + 74 }]}>
        {focused && <StatusBar style="light" />}
        <View style={styles.head}><T kind="heading">{phase === 'down' ? 'Skiing' : phase === 'up' ? 'On the lift' : rec.day.name}</T><Elapsed since={rec.day.startedAt} /></View>
        <View accessible style={styles.speed}>
          <T style={styles.giant} maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit>{kmh(rec.fix?.speed ?? 0)}</T>
          <T kind="title" dim>km/h</T>
        </View>
        <View style={styles.grid}>
          <Figure color="#5ac8ff" value={metres(mine?.vertical ?? 0)} unit="metres down" /><Figure color="#ff6a5e" value={String(kmh(mine?.maxSpeed ?? 0))} unit="km/h top" />
          <Figure color="#ffd43b" value={String(mine?.runs ?? 0)} unit={mine?.runs === 1 ? 'run' : 'runs'} /><Figure color="#4ade80" value={km(mine?.distance ?? 0)} unit="km" />
        </View>
        {rec.offline && <T kind="small" dim accessibilityLiveRegion="polite">No signal. Your track is saved and uploads later.</T>}
        <View style={styles.actions}>
          <View style={styles.row}><Button kind="tinted" title="Stop" icon={{ ios: 'stop.fill', android: 'stop' }} accessibilityLabel="Stop tracking" style={styles.fill} onPress={confirmStop} /><TalkButton disabled={!connected} /></View>
          <Button title="Map and friends" icon={{ ios: 'mountain.2.fill', android: 'landscape' }} onPress={() => router.push(`/day/${rec.day!.dayId}`)} />
        </View>
      </View>
    )
  }
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      {focused && <StatusBar style="light" />}
      {last ? <SkiMap ref={null} members={people} meId={me} selected={me} talkers={[]} legs={legs ?? []} focus={null} cursor={null} resort={resort} satellite scene={recent?.id ?? 0}
        inset={{ top: inset.top + 40, bottom: panel }} onSelect={noop} /> : <Backdrop />}
      <Shade />
      <View onLayout={(e) => setPanel(Math.round(e.nativeEvent.layout.height) + 90)} style={[styles.side, { bottom: inset.bottom + 68 }]}>
        <Floating style={styles.panel}>
          <View>
            <T kind="title" accessibilityRole="header">{open ? open.name : 'Ready to ski'}</T>
            <T kind="small" dim>{open ? [open.location, runs(open.mine.runs), `${metres(open.mine.vertical)} m down`].filter(Boolean).join(', ') : 'Then put your phone away. Runs and lifts are found for you.'}</T>
          </View>
          {!!problem && <T color={c.red} accessibilityRole="alert" onPress={rec.error ? () => void Linking.openSettings() : undefined}>{problem}</T>}
          <Button title={open ? 'Keep skiing' : 'Start'} icon={{ ios: 'play.fill', android: 'play_arrow' }} accessibilityLabel="Start tracking" busy={busy} style={styles.start} onPress={start} />
          {!open && <Button kind="plain" title="Join friends with a code" onPress={() => router.push('/join')} />}
        </Floating>
      </View>
    </View>
  )
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const s = Math.max(0, Math.floor((now - since) / 1000)), two = (n: number) => String(n).padStart(2, '0')
  return <T kind="heading" dim style={styles.tabular}>{Math.floor(s / 3600)}:{two(Math.floor(s / 60) % 60)}:{two(s % 60)}</T>
}
const Figure = ({ value, unit, color }: { value: string; unit: string; color: string }) => (
  <View accessible style={styles.figure}><T color={color} style={styles.big} maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit>{value}</T><T kind="small" dim>{unit}</T></View>
)

const noop = () => {}

const styles = StyleSheet.create({
  page: { flex: 1 }, fill: { flex: 1 }, tabular: { fontVariant: ['tabular-nums'] },
  live: { backgroundColor: '#000000', paddingHorizontal: 20, justifyContent: 'space-between' }, head: { flexDirection: 'row', justifyContent: 'space-between' },
  speed: { alignItems: 'center' }, giant: { fontSize: 188, lineHeight: 192, fontWeight: '700', letterSpacing: -10, fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 }, figure: { width: '50%', paddingRight: 10 }, big: { fontSize: 46, lineHeight: 51, fontWeight: '700', letterSpacing: -1.8, fontVariant: ['tabular-nums'] },
  actions: { gap: 10 }, row: { flexDirection: 'row', gap: 10 }, side: { position: 'absolute', left: 12, right: 12 }, panel: { borderRadius: 34, padding: 20, gap: 16, width: '100%', maxWidth: 560, alignSelf: 'center' }, start: { minHeight: 64, borderRadius: 32 },
})
