import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import type { DaySummary } from '@shared/types'
import { useGet } from '../lib/api'
import { date, km, kmh, metres, runs } from '../lib/format'
import { seasons } from '../lib/timeline'
import { useTrack } from '../lib/track'
import { recorder } from '../lib/recorder'
import { Group, Icon, Message, Stats, T, tap, useC } from '../ui/parts'
import { Screen } from '../ui/Screen'
import { TrackMap } from '../ui/TrackMap'

/** Every day by season. */
export default function AllDays() {
  const { data, error, reload } = useGet<DaySummary[]>('/days')
  return (
    <Screen refresh={reload}>
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <Message>No ski days yet. Press Start on the first screen.</Message>}
      {seasons(data ?? []).map(({ name, days, total }) => (
        <View key={name} style={styles.season}>
          <T kind="title" accessibilityRole="header">{name}</T>
          <Stats items={[['Days', String(days.length)], ['Metres down', metres(total.vertical)], ['Distance', km(total.distance), 'km'], ['Runs', String(total.runs)], ['Top speed', String(kmh(total.maxSpeed)), 'km/h']]} />
          <Group>{days.map((d) => <DayRow key={d.id} day={d} />)}</Group>
        </View>
      ))}
    </Screen>
  )
}

function DayRow({ day: d }: { day: DaySummary }) {
  const c = useC()
  const legs = useTrack(d)
  const { day: rec } = recorder.useValue()
  const status = rec?.dayId === d.id ? 'Tracking now' : d.endedAt ? date(d.startedAt) : 'Open'
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[d.name, d.location, status, runs(d.mine.runs), `${metres(d.mine.vertical)} metres down`].filter(Boolean).join(', ')}
      onPress={() => { tap(); router.back(); router.push(`/day/${d.id}`) }} style={({ pressed }) => pressed && { backgroundColor: c.fill }}>
      <View style={styles.row}>
      <TrackMap legs={legs} size={68} />
      <View style={styles.main}>
        <T kind="heading" numberOfLines={1}>{d.name}</T>
        {d.location && <T kind="small" dim numberOfLines={1}>{d.location}</T>}
        <T kind="small" color={d.endedAt ? c.dim : c.accentText}>{status}</T>
      </View>
      <View style={styles.right}><T kind="heading">{metres(d.mine.vertical)}</T><T kind="small" dim style={styles.tabular}>{runs(d.mine.runs)}</T></View>
      <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} size={13} color={c.dim} />
      </View>
    </Pressable>
  )
}
const styles = StyleSheet.create({
  season: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }, main: { flex: 1 }, right: { alignItems: 'flex-end' }, tabular: { fontVariant: ['tabular-nums'] },
})
