import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import type { Friend, LeaderRow, Metric } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { ago, date, initials, km, kmh, metres } from '../../../lib/format'
import { Page } from '../../../ui/Page'
import { Avatar, Button, Group, Message, Row, T, useC } from '../../../ui/parts'
import { Segments } from '../../../ui/Segments'

const METRICS: [Metric, string, (v: number) => string][] = [['vertical', 'Down', (v) => `${metres(v)} m`], ['maxSpeed', 'Speed', (v) => `${kmh(v)} km/h`], ['distance', 'Far', (v) => `${km(v)} km`], ['runs', 'Runs', String], ['bestAir', 'Air', (v) => `${v.toFixed(1)} s`]]

/** The people you ski with. Who is out comes first. */
export default function Friends() {
  const { data, error, reload } = useGet<Friend[]>('/friends')
  const [metric, setMetric] = useState<Metric>('vertical')
  const board = useGet<LeaderRow[]>(`/leaderboard?metric=${metric}`)
  const format = METRICS.find((m) => m[0] === metric)![2]
  const out = data?.filter((f) => f.live) ?? []
  const me = account.login?.id
  return (
    <Page large title="Friends" refresh={async () => { await Promise.all([reload(), board.reload()]) }} actions={[{ icon: { ios: 'person.badge.plus', android: 'person_add' }, label: 'Join friends', onPress: () => router.push('/join') }]}>
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <View style={styles.empty}>
        <T kind="heading">Ski a day together</T>
        <T dim>Start a day and send its code to a friend, or type in theirs. While you both ski you see each other on the mountain and can talk through your headphones. After that they stay here.</T>
        <Button title="New ski day" kind="tinted" onPress={() => router.push('/new-day')} /><Button title="I have a code" kind="plain" onPress={() => router.push('/join')} />
      </View>}
      {out.length > 0 && <Group title="Skiing now" inset={70}>
        {out.map((f) => <Row key={f.id} left={<Avatar text={initials(f.username)} />} title={f.username} detail={`${f.live!.phase === 'up' ? 'Going up' : f.live!.phase === 'down' ? 'Skiing down' : 'On the mountain'}, ${ago(f.live!.last.t)}`} value={f.live!.last.alt === null ? undefined : `${metres(f.live!.last.alt)} m`} chevron onPress={() => router.push(`/day/${f.live!.dayId}`)} />)}
      </Group>}
      {!!data?.length && <Group title="You have skied with" inset={70}>
        {data.map((f) => <Row key={f.id} left={<Avatar text={initials(f.username)} />} title={f.username} detail={`Last on ${date(f.days[0]!.startedAt)}${f.days[0]!.location ? `, ${f.days[0]!.location}` : ''}`} value={`${f.days.length} ${f.days.length === 1 ? 'day' : 'days'}`} chevron onPress={() => router.push(`/friends/${f.id}`)} />)}
      </Group>}
      {!!data?.length && !!board.data?.length && <View style={styles.board}>
        <T kind="heading" accessibilityRole="header" style={styles.title}>Side by side</T>
        <Segments<Metric> options={METRICS.map(([k, l]) => [k, l])} value={metric} onChange={setMetric} />
        <Group note="All ski days so far, everyone's own.">
          {board.data.map((r) => <Lane key={r.id} name={r.id === me ? 'You' : r.username} me={r.id === me} share={r.value / (board.data![0]!.value || 1)} value={format(r.value)} />)}
        </Group>
      </View>}
    </Page>
  )
}
function Lane({ name, me, share, value }: { name: string; me: boolean; share: number; value: string }) {
  const c = useC()
  return (
    <View accessible style={styles.lane}>
      <View style={styles.line}><T kind={me ? 'strong' : 'body'} numberOfLines={1} style={styles.grow}>{name}</T><T style={styles.figure} dim={!me}>{value}</T></View>
      <View style={[styles.track, { backgroundColor: c.fill }]}><View style={[styles.bar, { width: `${Math.max(1, share * 100)}%`, backgroundColor: me ? c.accent : c.dim }]} /></View>
    </View>
  )
}
const styles = StyleSheet.create({
  empty: { gap: 12 }, board: { gap: 12 }, title: { paddingHorizontal: 4 }, lane: { paddingHorizontal: 16, paddingVertical: 11, gap: 7 }, line: { flexDirection: 'row', gap: 12 }, grow: { flex: 1 }, figure: { fontVariant: ['tabular-nums'] }, track: { height: 5, borderRadius: 3, overflow: 'hidden' }, bar: { height: 5, borderRadius: 3 },
})
