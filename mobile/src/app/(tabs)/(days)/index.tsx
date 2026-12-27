import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Day, DaySummary, Fix } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { date, kmh, metres, people, runs } from '../../../lib/format'
import { lightAt, LIGHTS, type LightName } from '../../../lib/mountain'
import { recorder } from '../../../lib/recorder'
import { Panorama } from '../../../ui/Panorama'
import { Button, Message, T, tap } from '../../../ui/parts'
import { Scene } from '../../../ui/Scene'
import { SceneScroll } from '../../../ui/SceneScroll'

export default function Days() {
  const { data, error, reload } = useGet<DaySummary[]>('/days')
  const { height } = useWindowDimensions()
  const inset = useSafeAreaInsets()
  const active = data?.filter((d) => !d.endedAt) ?? []
  const past = data?.filter((d) => d.endedAt) ?? []
  const light = lightAt(Date.now())
  const now = active[0]
  const hero = Math.round(Math.min(640, height * 0.68))
  return (
    <SceneScroll light={light} height={hero} refresh={reload}
      scene={(w) => (now ? <Now day={now} width={w} height={hero} light={light} /> : <Scene width={w} height={hero} seed={(account.login?.id ?? 1) * 31 + 3} light={light} summit={0.36} />)}
      over={now ? <NowText day={now} top={inset.top} /> : (
        <View style={{ paddingTop: inset.top + 20 }}><T kind="display" color="#fff" accessibilityRole="header">Where are{'\n'}we skiing?</T></View>
      )}>
      <View style={styles.actions}>
        <Button title="New ski day" icon={{ ios: 'plus', android: 'add' }} kind={now ? 'tinted' : 'filled'} style={styles.grow} onPress={() => router.push('/new-day')} />
        <Button title="Join friends" icon={{ ios: 'person.2.fill', android: 'group' }} kind="tinted" style={styles.grow} onPress={() => router.push('/join')} />
      </View>
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <Message>Start a day and share the code. Every day you ski becomes a poster here.</Message>}
      <Posters days={[...active.slice(1), ...past]} />
    </SceneScroll>
  )
}

const NO_TRAIL: Fix[] = []
function Now({ day, width, height, light }: { day: DaySummary; width: number; height: number; light: LightName }) {
  const me = account.login?.id ?? 0
  const { data } = useGet<Day>(`/days/${day.id}`)
  const { data: mine } = useGet<{ trail: Fix[] }>(`/days/${day.id}/members/${me}`)
  return <Panorama width={width} height={height} seed={day.id * 7 + 3} light={light} members={data?.members ?? []} meId={me} trail={mine?.trail ?? NO_TRAIL} inset={{ top: 190, bottom: 110 }} />
}

function NowText({ day, top }: { day: DaySummary; top: number }) {
  const { day: rec } = recorder.useValue()
  const open = () => { tap(); router.push(`/day/${day.id}`) }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${day.name}, ${runs(day.mine.runs)}, ${metres(day.mine.vertical)} metres down`} accessibilityHint="Opens the live mountain" onPress={open} style={[styles.now, { paddingTop: top + 14 }]}>
      <View>
        <T kind="strong" color="#fff">{rec?.dayId === day.id ? 'Tracking now' : 'Today'}{day.location ? `, ${day.location}` : ''}</T>
        <T kind="display" color="#fff" numberOfLines={2} adjustsFontSizeToFit>{day.name}</T>
      </View>
      <View style={styles.figures}>
        <Figure value={metres(day.mine.vertical)} unit="m down" />
        <Figure value={String(day.mine.runs)} unit={day.mine.runs === 1 ? 'run' : 'runs'} />
        <Figure value={String(kmh(day.mine.maxSpeed))} unit="km/h top" />
      </View>
    </Pressable>
  )
}
const Figure = ({ value, unit }: { value: string; unit: string }) => <View><T color="#fff" style={styles.figure} kind="number">{value}</T><T kind="note" color="#fff">{unit}</T></View>

/** Past days as ski posters: the light of the hour you started, and one track for every run. */
function Posters({ days }: { days: DaySummary[] }) {
  const { width } = useWindowDimensions()
  const full = Math.min(width, 700) - 32, half = Math.floor((full - 12) / 2), h = Math.round(half * 1.42)
  return (
    <View style={styles.posters}>
      {days.map((d, i) => {
        // With an odd number, the latest gets the whole width.
        const w = i === 0 && days.length % 2 ? full : half
        const light = lightAt(d.startedAt)
        return (
          <Pressable key={d.id} accessibilityRole="button" accessibilityLabel={`${d.name}, ${date(d.startedAt)}, ${runs(d.mine.runs)}, ${metres(d.mine.vertical)} metres down, ${people(d.memberCount)}`}
            onPress={() => { tap(); router.push(`/day/${d.id}`) }} style={({ pressed }) => [styles.poster, { width: w, height: h, backgroundColor: LIGHTS[light].sky[0], transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
            <Scene width={w} height={h} seed={d.id * 7 + 3} light={light} runs={d.mine.runs} summit={0.36} />
            <View style={styles.posterText}>
              <View><T kind="poster" color="#fff" numberOfLines={2}>{d.name}</T><T kind="note" color="#fff" numberOfLines={1}>{d.location ?? date(d.startedAt)}</T></View>
              <View><T kind="number" color="#fff">{metres(d.mine.vertical)} m</T><T kind="note" color="#fff">{date(d.startedAt)}</T></View>
            </View>
          </Pressable>
        )
      })}
    </View>
  )
}
const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' }, grow: { flexGrow: 1, flexBasis: 150 },
  now: { flex: 1, justifyContent: 'space-between', paddingBottom: 14 }, figures: { flexDirection: 'row', gap: 30 }, figure: { fontSize: 46, lineHeight: 46 },
  posters: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, poster: { borderRadius: 22, borderCurve: 'continuous', overflow: 'hidden' },
  posterText: { position: 'absolute', top: 14, left: 14, right: 14, bottom: 10, justifyContent: 'space-between' },
})
