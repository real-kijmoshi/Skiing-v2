import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { router } from 'expo-router'
import type { DaySummary, Friend } from '@shared/types'
import { useGet } from '../../../lib/api'
import { km, metres, runs, spoken } from '../../../lib/format'
import { recorder } from '../../../lib/recorder'
import { seasons } from '../../../lib/timeline'
import { useTrack } from '../../../lib/track'
import { Page } from '../../../ui/Page'
import { Button, Group, Message, T, tap, useC } from '../../../ui/parts'
import { TrackMap } from '../../../ui/TrackMap'

/** "with Alex and Maja" */
const names = (all: string[]) => (all.length < 3 ? all.join(' and ') : `${all.slice(0, 2).join(', ')} and ${all.length - 2} more`)

/** Every ski day: where it was, who came along, and the line you drew. */
export default function Logbook() {
  const { data, error, reload } = useGet<DaySummary[]>('/days')
  const { data: friends } = useGet<Friend[]>('/friends')
  const [words, setWords] = useState('')
  const withs = useMemo(() => {
    const by = new Map<number, string[]>()
    for (const f of friends ?? []) for (const d of f.days) by.set(d.dayId, [...(by.get(d.dayId) ?? []), f.username])
    return by
  }, [friends])
  const q = words.trim().toLowerCase()
  const all = (data ?? []).filter((d) => !q || `${d.name} ${d.location ?? ''} ${withs.get(d.id)?.join(' ') ?? ''}`.toLowerCase().includes(q))
  return (
    <Page large title="Logbook" refresh={reload} search={{ placeholder: 'Days, mountains, friends', onChange: setWords }}
      actions={[{ icon: { ios: 'person.badge.plus', android: 'person_add' }, label: 'Join friends', onPress: () => router.push('/join') }, { icon: { ios: 'plus', android: 'add' }, label: 'New ski day', onPress: () => router.push('/new-day') }]}>
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <View style={styles.empty}><T kind="heading">Nothing here yet</T><T dim>Press Start at the top of a lift. Runs, lifts and pistes find their own way into this book.</T><Button title="Plan a day with friends" kind="tinted" onPress={() => router.push('/new-day')} /></View>}
      {!!data?.length && !all.length && <Message>{`No day with “${words.trim()}”.`}</Message>}
      {seasons(all).map(({ name, days, total }) => (
        <View key={name} style={styles.season}>
          <View accessible accessibilityRole="header" style={styles.head}>
            <T kind="heading">Winter {name}</T>
            <T kind="small" dim>{days.length} {days.length === 1 ? 'day' : 'days'}, {metres(total.vertical)} m down, {km(total.distance)} km</T>
          </View>
          <Group inset={62}>{days.map((d) => <DayRow key={d.id} day={d} friends={withs.get(d.id) ?? []} />)}</Group>
        </View>
      ))}
    </Page>
  )
}

function DayRow({ day: d, friends }: { day: DaySummary; friends: string[] }) {
  const c = useC()
  const legs = useTrack(d)
  const { width } = useWindowDimensions()
  const { day: rec } = recorder.useValue()
  const at = new Date(d.startedAt)
  const status = rec?.dayId === d.id ? 'Tracking now' : d.endedAt ? null : 'Still open'
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[d.name, d.location, status, at.toLocaleDateString([], { day: 'numeric', month: 'long' }), friends.length && `with ${names(friends)}`, runs(d.mine.runs), `${spoken(d.mine.vertical)} metres down`].filter(Boolean).join(', ')}
      onPress={() => { tap(); router.push(`/day/${d.id}`) }} style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.fill }]}>
      <View style={styles.date}><T kind="heading" maxFontSizeMultiplier={1.1}>{at.getDate()}</T><T kind="note" dim maxFontSizeMultiplier={1.2}>{at.toLocaleDateString([], { month: 'short' })}</T></View>
      <View style={styles.main}>
        <T kind="strong" numberOfLines={2}>{d.name}</T>
        {(status || d.location) && <T kind="note" color={status ? c.accentText : c.dim} numberOfLines={1}>{status ?? d.location}</T>}
        {friends.length > 0 && <T kind="note" dim numberOfLines={1}>with {names(friends)}</T>}
      </View>
      {d.mine.runs > 0 ? <>{width > 350 && <TrackMap legs={legs} size={46} />}<View style={styles.right}><T kind="strong" style={styles.figure}>{metres(d.mine.vertical)} m</T><T kind="note" dim>{runs(d.mine.runs)}</T></View></> : <T kind="note" dim>No runs</T>}
    </Pressable>
  )
}
const styles = StyleSheet.create({
  empty: { gap: 12 }, season: { gap: 12 }, head: { paddingHorizontal: 4 }, figure: { fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 11, minHeight: 72 }, date: { width: 36 }, main: { flex: 1, gap: 1 }, right: { alignItems: 'flex-end', minWidth: 58 },
})
