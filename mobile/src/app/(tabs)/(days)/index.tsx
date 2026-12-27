import { Pressable, StyleSheet, View } from 'react-native'
import { router, Stack } from 'expo-router'
import type { DaySummary } from '@shared/types'
import { useGet } from '../../../lib/api'
import { date, km, kmh, metres, runs } from '../../../lib/format'
import { seasons } from '../../../lib/timeline'
import { useResort, useTrack } from '../../../lib/track'
import { recorder } from '../../../lib/recorder'
import { Group, Icon, Message, Stats, T, tap, useC } from '../../../ui/parts'
import { Screen } from '../../../ui/Screen'
import { SkiMap } from '../../../ui/SkiMap'
import { TrackMap } from '../../../ui/TrackMap'

export default function Logbook() {
  const c = useC()
  const { data, error, reload } = useGet<DaySummary[]>('/days')
  const all = seasons(data ?? [])
  const latest = all[0]?.days[0]
  return <>
    <Stack.Screen options={{ headerRight: () => (
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel="Join friends" hitSlop={8} onPress={() => router.push('/join')} style={styles.action}><Icon name={{ ios: 'person.badge.plus', android: 'person_add' }} size={22} color={c.accentText} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="New ski day" hitSlop={8} onPress={() => router.push('/new-day')} style={styles.action}><Icon name={{ ios: 'plus', android: 'add' }} size={22} color={c.accentText} /></Pressable>
      </View>
    ) }} />
    <Screen refresh={reload}>
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <Message>No ski days yet. Go to Record and tap Start.</Message>}
      {all.map(({ name, days, total }) => (
        <View key={name} style={styles.season}>
          <T kind="heading" accessibilityRole="header" style={styles.heading}>{name}</T>
          <Stats items={[['Days', String(days.length)], ['Vertical', metres(total.vertical), 'm'], ['Distance', km(total.distance), 'km'], ['Runs', String(total.runs)], ['Top speed', String(kmh(total.maxSpeed)), 'km/h']]} />
          <Group>{days.map((d) => <DayRow key={d.id} day={d} large={d === latest} />)}</Group>
        </View>
      ))}
    </Screen>
  </>
}

/** The newest day opens with a real map, the others with the shape of their track. */
function DayRow({ day: d, large }: { day: DaySummary; large: boolean }) {
  const c = useC()
  const legs = useTrack(d)
  const resort = useResort(d.id, large && d.mine.distance > 0)
  const last = legs?.at(-1)?.points.at(-1)
  const { day: rec } = recorder.useValue()
  const status = rec?.dayId === d.id ? 'Tracking now' : d.endedAt ? date(d.startedAt) : 'Open'
  const map = large && !!last
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[d.name, d.location, status, runs(d.mine.runs), `${metres(d.mine.vertical)} metres down`].filter(Boolean).join(', ')}
      onPress={() => { tap(); router.push(`/day/${d.id}`) }} style={({ pressed }) => pressed && { backgroundColor: c.fill }}>
      {map && <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.map}>
        <SkiMap ref={null} members={[]} meId={0} selected={0} talkers={[]} legs={legs!} focus={null} cursor={null} resort={resort} satellite={false} inset={NO_INSET} onSelect={noop} />
      </View>}
      <View style={styles.row}>
      {!map && <TrackMap legs={legs} size={64} />}
      <View style={styles.main}>
        <T kind="strong" numberOfLines={1}>{d.name}</T>
        {d.location && <T kind="small" dim numberOfLines={1}>{d.location}</T>}
        <T kind="small" color={d.endedAt ? c.dim : c.accentText}>{status}</T>
      </View>
      <View style={styles.right}><T style={styles.tabular}>{metres(d.mine.vertical)} m</T><T kind="small" dim style={styles.tabular}>{runs(d.mine.runs)}</T></View>
      <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} size={13} color={c.dim} />
      </View>
    </Pressable>
  )
}
const NO_INSET = { top: -20, bottom: -15 }
const noop = () => {}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 14 }, action: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }, season: { gap: 12 }, heading: { paddingHorizontal: 16 },
  map: { height: 210, overflow: 'hidden' }, row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }, main: { flex: 1 }, right: { alignItems: 'flex-end' }, tabular: { fontVariant: ['tabular-nums'] },
})
