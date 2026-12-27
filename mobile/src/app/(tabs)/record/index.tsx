import { useEffect, useRef, useState } from 'react'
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
import { settings } from '../../../lib/settings'
import { confirmStop, startSkiing } from '../../../lib/start'
import { useResort, useTrack } from '../../../lib/track'
import { Button, FloatingButton, T, useC } from '../../../ui/parts'
import type { MapHandle } from '../../../ui/map-types'
import { SkiMap } from '../../../ui/SkiMap'
import { TalkButton } from '../../../ui/TalkButton'

const NONE: DaySummary = { id: 0, name: '', location: null, startedAt: 0, endedAt: 0, creatorId: 0, memberCount: 0, mine: { runs: 0, distance: 0, vertical: 0, maxSpeed: 0, skiTime: 0, jumps: 0, bestAir: 0 } }

/** The map, and one button. */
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

  const tracking = !!rec.day
  return (
    <View style={[styles.page, { backgroundColor: c.fill }]}>
      {focused && <StatusBar style={satellite && shown ? 'light' : 'auto'} />}
      {shown && <SkiMap ref={map} members={people} meId={me} selected={me} talkers={[]} legs={tracking || open ? legs ?? [] : []} focus={null} cursor={null} resort={resort} satellite={satellite}
        inset={{ top: inset.top + 50, bottom: panel }} onSelect={() => {}} />}
      <View pointerEvents="box-none" style={[styles.top, { top: inset.top + 6 }]}>
        {process.env.EXPO_OS === 'ios' && shown && <FloatingButton icon={{ ios: satellite ? 'map' : 'globe.europe.africa.fill', android: 'map' }} label={satellite ? 'Standard map' : 'Satellite map'} onPress={() => settings.change({ satellite: !satellite })} />}
      </View>
      <View onLayout={(e) => setPanel(Math.round(e.nativeEvent.layout.height))} style={[styles.panel, { backgroundColor: c.dark ? c.card : '#ffffff', paddingBottom: inset.bottom + 74 }]}>
        {tracking ? <>
          <View style={styles.head}>
            <View accessible style={styles.speed}><T kind="huge" maxFontSizeMultiplier={1}>{kmh(rec.fix?.speed ?? 0)}</T><T kind="heading" dim style={styles.unit}>km/h</T></View>
            <View style={styles.side}><T kind="strong">{phase === 'down' ? 'Skiing' : phase === 'up' ? 'On the lift' : 'Tracking'}</T><Elapsed since={rec.day!.startedAt} /></View>
          </View>
          <View style={styles.figures}>
            <Figure value={metres(mine?.vertical ?? 0)} unit="m down" /><Figure value={String(mine?.runs ?? 0)} unit={mine?.runs === 1 ? 'run' : 'runs'} />
            <Figure value={String(kmh(mine?.maxSpeed ?? 0))} unit="km/h top" /><Figure value={km(mine?.distance ?? 0)} unit="km" />
          </View>
          {rec.offline && <T kind="small" dim accessibilityLiveRegion="polite">No signal. Your track is saved and uploads later.</T>}
          <View style={styles.row}><Button kind="tinted" title="Stop" icon={{ ios: 'stop.fill', android: 'stop' }} accessibilityLabel="Stop tracking" style={styles.fill} onPress={confirmStop} /><TalkButton disabled={!connected} /></View>
          <Button kind="plain" title="Timeline and friends" onPress={() => router.push(`/day/${rec.day!.dayId}`)} />
        </> : <>
          <View>
            <T kind="title" accessibilityRole="header">{open ? open.name : 'Ready to ski'}</T>
            <T kind="small" dim>{open ? [open.location, runs(open.mine.runs), `${metres(open.mine.vertical)} m down`].filter(Boolean).join(', ') : 'Runs and lifts are found automatically.'}</T>
          </View>
          {!!problem && <T color={c.red} accessibilityRole="alert" onPress={rec.error ? () => void Linking.openSettings() : undefined}>{problem}</T>}
          <Button title={open ? 'Continue' : 'Start'} accessibilityLabel="Start tracking" busy={busy} onPress={start} />
          {!open && <Button kind="plain" title="Join friends with a code" onPress={() => router.push('/join')} />}
        </>}
      </View>
    </View>
  )
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const s = Math.max(0, Math.floor((now - since) / 1000)), two = (n: number) => String(n).padStart(2, '0')
  return <T dim style={styles.tabular}>{Math.floor(s / 3600)}:{two(Math.floor(s / 60) % 60)}:{two(s % 60)}</T>
}
const Figure = ({ value, unit }: { value: string; unit: string }) => <View accessible><T kind="number">{value}</T><T kind="note" dim>{unit}</T></View>

const styles = StyleSheet.create({
  page: { flex: 1 }, fill: { flex: 1 }, top: { position: 'absolute', right: 16 }, tabular: { fontVariant: ['tabular-nums'] },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderCurve: 'continuous', padding: 16, gap: 14, boxShadow: '0 -1px 10px rgba(0,0,0,0.14)' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, speed: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 }, unit: { marginBottom: 12 }, side: { alignItems: 'flex-end' },
  figures: { flexDirection: 'row', justifyContent: 'space-between' }, row: { flexDirection: 'row', gap: 10 },
})
