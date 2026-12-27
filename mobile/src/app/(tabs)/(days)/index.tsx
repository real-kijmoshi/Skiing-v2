import { useState } from 'react'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { DaySummary, Stats } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { date, km, kmh, metres, people, runs } from '../../../lib/format'
import { lightAt } from '../../../lib/mountain'
import { recorder } from '../../../lib/recorder'
import { seasonOf, seasons } from '../../../lib/timeline'
import { useResort, useTrack } from '../../../lib/track'
import { Button, Icon, Message, T, tap, useC } from '../../../ui/parts'
import { Scene } from '../../../ui/Scene'
import { SceneScroll } from '../../../ui/SceneScroll'
import { TrackMap } from '../../../ui/TrackMap'

export default function Logbook() {
  const { data, error, reload } = useGet<DaySummary[]>('/days')
  const inset = useSafeAreaInsets()
  const [shown, setShown] = useState(8)
  const all = seasons(data ?? [])
  const visible = seasons([...(data ?? [])].sort((a, b) => b.startedAt - a.startedAt).slice(0, shown))
  const now = all.find((s) => s.name === seasonOf(Date.now()))
  const light = lightAt(Date.now())
  const hero = inset.top + 190
  return (
    <SceneScroll light={light} height={hero} refresh={reload}
      scene={(w) => <Scene width={w} height={hero} seed={(account.login?.id ?? 1) * 31 + 3} light={light} summit={0.5} />}
      over={(
        <View style={[styles.hero, { paddingTop: inset.top + 10 }]}>
          <View><T kind="strong" color="#fff">Season {seasonOf(Date.now())}</T><T kind="display" color="#fff" accessibilityRole="header">Logbook</T></View>
        </View>
      )}>
      <Totals days={now?.days.length ?? 0} s={now?.total} />
      <View style={styles.actions}>
        <Button title="New ski day" kind="tinted" icon={{ ios: 'plus', android: 'add' }} style={styles.grow} onPress={() => router.push('/new-day')} />
        <Button title="Join friends" kind="tinted" icon={{ ios: 'person.2.fill', android: 'group' }} style={styles.grow} onPress={() => router.push('/join')} />
      </View>
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <Message>Your ski days will be here. Go to Record and tap Start.</Message>}
      {visible.map((s) => (
        <View key={s.name} style={styles.season}>
          {s.name !== now?.name && <T kind="heading" accessibilityRole="header">Season {s.name}</T>}
          {s.days.map((d) => <DayCard key={d.id} day={d} />)}
        </View>
      ))}
      {/* Every card holds a map, so they come a few at a time. */}
      {(data?.length ?? 0) > shown && <Button kind="tinted" title="Show earlier days" onPress={() => setShown(shown + 8)} />}
    </SceneScroll>
  )
}

function Totals({ days, s }: { days: number; s: Stats | undefined }) {
  const c = useC()
  return (
    <View style={[styles.totals, { backgroundColor: c.card }]}>
      {([[String(days), days === 1 ? 'day' : 'days'], [String(s?.runs ?? 0), s?.runs === 1 ? 'run' : 'runs'], [metres(s?.vertical ?? 0), 'm down'], [km(s?.distance ?? 0), 'km']] as const).map(([v, unit]) => (
        <View key={unit} accessible><T kind="number">{v}</T><T kind="note" dim>{unit}</T></View>
      ))}
    </View>
  )
}

function DayCard({ day: d }: { day: DaySummary }) {
  const c = useC()
  const { width } = useWindowDimensions()
  const legs = useTrack(d)
  const resort = useResort(d.id, d.mine.distance > 0)
  const { day: rec } = recorder.useValue()
  const live = !d.endedAt
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${d.name}, ${date(d.startedAt)}, ${runs(d.mine.runs)}, ${metres(d.mine.vertical)} metres down${live ? ', still open' : ''}`}
      onPress={() => { tap(); router.push(`/day/${d.id}`) }} style={({ pressed }) => [styles.card, { backgroundColor: c.card, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      <TrackMap legs={legs} resort={resort} width={Math.min(width, 700) - 32} height={170} />
      {live && <View style={[styles.live, { backgroundColor: c.accent }]}><T kind="note" color={c.onAccent} style={styles.bold}>{rec?.dayId === d.id ? 'Tracking now' : 'Today'}</T></View>}
      <View style={styles.text}>
        <View style={styles.title}>
          <View style={styles.fill}><T kind="title" numberOfLines={1} adjustsFontSizeToFit>{d.name}</T><T kind="small" dim numberOfLines={1}>{[d.location, date(d.startedAt)].filter(Boolean).join(', ')}</T></View>
          {d.memberCount > 1 && <View accessible accessibilityLabel={people(d.memberCount)} style={styles.people}><Icon name={{ ios: 'person.2.fill', android: 'group' }} size={16} color={c.dim} /><T kind="small" dim>{d.memberCount}</T></View>}
        </View>
        <View style={styles.numbers}>
          {([[metres(d.mine.vertical), 'm down'], [String(d.mine.runs), d.mine.runs === 1 ? 'run' : 'runs'], [String(kmh(d.mine.maxSpeed)), 'km/h top'], [km(d.mine.distance), 'km']] as const).map(([v, unit]) => (
            <View key={unit}><T kind="number" style={styles.value}>{v}</T><T kind="note" dim>{unit}</T></View>
          ))}
        </View>
      </View>
    </Pressable>
  )
}
const styles = StyleSheet.create({
  hero: { flex: 1, justifyContent: 'space-between', paddingBottom: 38 }, totals: { flexDirection: 'row', justifyContent: 'space-between', borderRadius: 24, borderCurve: 'continuous', padding: 16 },
  actions: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' }, grow: { flexGrow: 1, flexBasis: 150 }, season: { gap: 16 }, fill: { flex: 1 }, bold: { fontWeight: '700' },
  card: { borderRadius: 26, borderCurve: 'continuous', overflow: 'hidden', boxShadow: '0 4px 18px rgba(20,50,110,0.10)' }, live: { position: 'absolute', top: 12, left: 12, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  text: { padding: 16, gap: 12 }, title: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 }, people: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  numbers: { flexDirection: 'row', justifyContent: 'space-between' }, value: { fontSize: 28, lineHeight: 30 },
})
