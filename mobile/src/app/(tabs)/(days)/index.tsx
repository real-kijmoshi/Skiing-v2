import { StyleSheet, Pressable, View } from 'react-native'
import { router } from 'expo-router'
import type { DaySummary } from '@shared/types'
import { useGet } from '../../../lib/api'
import { date, metres, people, runs } from '../../../lib/format'
import { recorder } from '../../../lib/recorder'
import { Button, Group, Icon, Message, Row, T, tap, useC } from '../../../ui/parts'
import { Screen } from '../../../ui/Screen'

export default function Days() {
  const { data, error, reload } = useGet<DaySummary[]>('/days')
  const { day: tracking } = recorder.useValue()
  const active = data?.filter((d) => !d.endedAt) ?? []
  const past = data?.filter((d) => d.endedAt) ?? []
  return (
    <Screen refresh={reload}>
      {active.map((d) => <ActiveDay key={d.id} day={d} tracking={tracking?.dayId === d.id} />)}
      <View style={styles.actions}>
        <Button title="New ski day" icon={{ ios: 'plus', android: 'add' }} kind={active.length ? 'tinted' : 'filled'} style={styles.grow} onPress={() => router.push('/new-day')} />
        <Button title="Join friends" icon={{ ios: 'person.2.fill', android: 'group' }} kind="tinted" style={styles.grow} onPress={() => router.push('/join')} />
      </View>
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <Message>Start a ski day and invite your friends, or join theirs with a code.</Message>}
      {past.length > 0 && (
        <Group title="Past days">
          {past.map((d) => (
            <Row key={d.id} title={d.name} detail={[date(d.startedAt), d.location].filter(Boolean).join(', ')} value={runs(d.mine.runs)} valueDetail={`${metres(d.mine.vertical)} m down`}
              chevron onPress={() => router.push(`/day/${d.id}`)} />
          ))}
        </Group>
      )}
    </Screen>
  )
}

function ActiveDay({ day, tracking }: { day: DaySummary; tracking: boolean }) {
  const c = useC()
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens the map" onPress={() => { tap(); router.push(`/day/${day.id}`) }}
      style={({ pressed }) => [styles.active, { opacity: pressed ? 0.85 : 1 }]}>
      <View style={styles.activeTop}>
        <T kind="note" color="#b9c9c4">{tracking ? 'Tracking now' : `Started ${date(day.startedAt)}`}</T>
        <Icon name={{ ios: 'map.fill', android: 'map' }} color={c.accent} />
      </View>
      <T kind="title" color="#ffffff">{day.name}</T>
      <T color="#b9c9c4">{[day.location, people(day.memberCount), day.mine.runs ? runs(day.mine.runs) : null].filter(Boolean).join(', ')}</T>
    </Pressable>
  )
}
const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' }, grow: { flexGrow: 1, flexBasis: 150 },
  active: { backgroundColor: '#10241f', borderRadius: 26, borderCurve: 'continuous', padding: 20, gap: 4 }, activeTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
})
