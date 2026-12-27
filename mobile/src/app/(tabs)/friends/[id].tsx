import { StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import type { Friend } from '@shared/types'
import { useGet } from '../../../lib/api'
import { ago, date, initials, metres, runs } from '../../../lib/format'
import { Page } from '../../../ui/Page'
import { Avatar, Group, Message, Row, Stats, T } from '../../../ui/parts'

/** What you two have done together. Nothing about the days you weren't there. */
export default function FriendPage() {
  const id = Number(useLocalSearchParams<{ id: string }>().id)
  const { data, error, reload } = useGet<Friend[]>('/friends')
  const f = data?.find((x) => x.id === id)
  if (!f) return <Page title=""><Message retry={error ? reload : undefined}>{error ?? (data ? 'You have no day together any more.' : 'Loading…')}</Message></Page>
  const first = f.days.at(-1)!
  return (
    <Page title="" refresh={reload}>
      <View style={styles.head}><Avatar size={72} text={initials(f.username)} /><View style={styles.grow}><T kind="title" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{f.username}</T><T dim>Skiing together since {new Date(first.startedAt).toLocaleDateString([], { month: 'long', year: 'numeric' })}</T></View></View>
      {f.live && <Group><Row title={`${f.username} is out now`} detail={`${f.live.phase === 'up' ? 'Going up' : f.live.phase === 'down' ? 'Skiing down' : 'On the mountain'}, ${ago(f.live.last.t)}`} chevron onPress={() => router.push(`/day/${f.live!.dayId}`)} /></Group>}
      <Stats items={[['Days together', String(f.days.length)], ['You, down', metres(f.days.reduce((a, d) => a + d.mine.vertical, 0)), 'm'], ['They, down', metres(f.days.reduce((a, d) => a + d.theirs.vertical, 0)), 'm']]} />
      <Group title="Your days together">
        {f.days.map((d) => <Row key={d.dayId} title={d.name} detail={[date(d.startedAt), d.location].filter(Boolean).join(', ')} value={runs(d.theirs.runs)} valueDetail={`you ${runs(d.mine.runs)}`} chevron onPress={() => router.push(`/day/${d.dayId}`)} />)}
      </Group>
    </Page>
  )
}
const styles = StyleSheet.create({ head: { flexDirection: 'row', alignItems: 'center', gap: 16 }, grow: { flex: 1 } })
