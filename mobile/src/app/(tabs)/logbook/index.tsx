import { useEffect, useMemo, useState } from 'react'
import { FlatList, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native'
import { router, Stack, useIsFocused } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { DaySummary, Friend } from '@shared/types'
import { useGet } from '../../../lib/api'
import { date, km, kmh, metres, runs, spoken } from '../../../lib/format'
import { FROM_ZERMATT, matterhorn } from '../../../lib/home'
import { lightAt } from '../../../lib/light'
import { recorder } from '../../../lib/recorder'
import { settings } from '../../../lib/settings'
import { seasons } from '../../../lib/timeline'
import { places, preload, useResort, useTerrain, useTrack } from '../../../lib/track'
import { Mountain } from '../../../ui/Mountain'
import { Panel, type Detent } from '../../../ui/Panel'
import { Button, Floating, FloatingButton, Group, Icon, Message, T, tap, useC } from '../../../ui/parts'
import { Shade } from '../../../ui/Sky'
import { SkiMap } from '../../../ui/SkiMap'
import { EDGE, TABS } from '../../../ui/theme'
import { TrackMap } from '../../../ui/TrackMap'

/** "with Alex and Maja" */
const names = (all: string[]) => (all.length < 3 ? all.join(' and ') : `${all.slice(0, 2).join(', ')} and ${all.length - 2} more`)
const NONE: DaySummary = { id: 0, name: '', location: null, startedAt: 0, endedAt: 0, creatorId: 0, memberCount: 0, mine: { runs: 0, distance: 0, vertical: 0, maxSpeed: 0, skiTime: 0, jumps: 0, bestAir: 0 } }
const STRIP = 148 + 8

/** Your days on the mountains they happened on. Pick one and you are there; pull the panel up for all of them. */
export default function Logbook() {
  const { data, error, reload } = useGet<DaySummary[]>('/days')
  const { data: friends } = useGet<Friend[]>('/friends')
  const { width, height } = useWindowDimensions()
  const inset = useSafeAreaInsets()
  const focused = useIsFocused()
  const { flat: plain } = settings.useValue()
  const { day: rec } = recorder.useValue()
  const [words, setWords] = useState('')
  const [picked, setPicked] = useState(0)
  const [detent, setDetent] = useState<Detent>(0)
  const [cover, setCover] = useState(360)
  const [broken, setBroken] = useState(false)
  const withs = useMemo(() => {
    const by = new Map<number, string[]>()
    for (const f of friends ?? []) for (const d of f.days) by.set(d.dayId, [...(by.get(d.dayId) ?? []), f.username])
    return by
  }, [friends])
  const days = useMemo(() => [...(data ?? [])].sort((a, b) => b.startedAt - a.startedAt), [data])
  const day = days.find((d) => d.id === picked) ?? days.find((d) => d.mine.distance > 0) ?? days[0]
  const at = days.findIndex((d) => d === day)
  // The next ones over are ready before you get there.
  useEffect(() => { for (const d of [days[at + 1], days[at - 1]]) if (d?.mine.distance) preload(d) }, [day?.id])
  const skied = (day?.mine.distance ?? 0) > 0
  const legs = useTrack(day ?? NONE), resort = useResort(day?.id ?? 0, skied), terrain = useTerrain(day?.id ?? 0, skied)
  const signs = useMemo(() => places(legs ?? [], resort), [legs, resort])
  const last = legs?.findLast((l) => l.kind === 'run')?.points.at(-1)
  // The light from the middle of your day, the same as when you open it.
  const noon = Math.round((day && last ? (day.startedAt + last.t) / 2 : day?.startedAt ?? Date.now()) / 300_000) * 300_000
  const light = useMemo(() => lightAt(noon, last?.lat ?? 46, last?.lon ?? 7.7), [noon, last?.lat])
  const status = (d: DaySummary) => (rec?.dayId === d.id ? 'Tracking now' : d.endedAt ? date(d.startedAt) : 'Still open')
  const open = (d: DaySummary) => { tap(); router.push(`/day/${d.id}`) }

  const q = words.trim().toLowerCase()
  const found = days.filter((d) => !q || `${d.name} ${d.location ?? ''} ${withs.get(d.id)?.join(' ') ?? ''}`.toLowerCase().includes(q))
  const season = seasons(days)[0]
  const flat = skied && (plain || broken || terrain === null)
  return (
    <View style={[styles.fill, { backgroundColor: light.haze }]}>
      <Stack.Screen options={{ headerShown: false }} />
      {focused && <StatusBar style="light" />}
      {flat ? <><SkiMap ref={null} members={[]} meId={0} selected={0} talkers={[]} legs={legs ?? []} focus={null} cursor={null} resort={resort} satellite scene={day!.id} inset={{ top: inset.top + 76, bottom: cover }} onSelect={() => {}} /><Shade width={width} height={inset.top + 130} /></>
        : <Mountain full width={width} height={height} terrain={skied ? terrain : matterhorn()} from={skied ? undefined : FROM_ZERMATT} light={light} figure="" legs={skied && legs ? legs : undefined} places={signs} resort={skied ? resort : null}
          scene={skied ? `day${day!.id}` : 'home'} top={inset.top + 76} bottom={cover} onTap={skied ? () => open(day!) : undefined} onFail={() => setBroken(true)} />}
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: inset.top + 6 }]}>
        <View pointerEvents="none" style={styles.fill}>
          <T kind="title" color="#ffffff" accessibilityRole="header">Logbook</T>
          {season && <T kind="small" color="#ffffff" numberOfLines={1}>{season.days.length} {season.days.length === 1 ? 'day' : 'days'}, {metres(season.total.vertical)} m down in {season.name}</T>}
        </View>
        <FloatingButton icon={{ ios: 'person.badge.plus', android: 'person_add' }} label="Join friends" onPress={() => router.push('/join')} />
        <FloatingButton icon={{ ios: 'plus', android: 'add' }} label="New ski day" onPress={() => router.push('/new-day')} />
      </View>
      {error && !data && <Panel detent={0} onDetent={() => {}} onCover={setCover} foot={TABS + inset.bottom} head={<Message retry={reload}>{error}</Message>} />}
      {data && !day && <Panel detent={0} onDetent={() => {}} onCover={setCover} foot={TABS + inset.bottom} head={<>
        <T kind="heading">Your first day goes here</T><T dim>Press Start at the top of a lift. Runs, lifts and pistes find their own way into this book, on the mountain they happened on.</T>
        <Button title="Plan a day with friends" kind="tinted" onPress={() => router.push('/new-day')} />
      </>} />}
      {day && <Panel detent={detent} onDetent={setDetent} onCover={setCover} foot={TABS + inset.bottom}
        above={days.length > 1 && <FlatList horizontal data={days} keyExtractor={(d) => String(d.id)} extraData={day.id} showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.cards} getItemLayout={(_, i) => ({ length: STRIP, offset: STRIP * i, index: i })}
          renderItem={({ item: d }) => (
            <Pressable accessibilityRole="button" accessibilityState={{ selected: d === day }} accessibilityLabel={`${d.name}, ${status(d)}, ${spoken(d.mine.vertical)} metres down`} onPress={() => { tap(); setPicked(d.id) }}>
              <Floating style={[styles.mini, d === day && styles.on]}>
                <T kind="small" numberOfLines={1} style={styles.bold}>{d.name}</T><T kind="note" dim numberOfLines={1}>{status(d)}</T>
                <T kind="heading">{d.mine.runs ? `${metres(d.mine.vertical)} m` : 'No runs'}</T>
              </Floating>
            </Pressable>
          )} />}
        head={<Pressable accessibilityRole="button" accessibilityLabel={`Open ${day.name}`} onPress={() => open(day)} style={({ pressed }) => [styles.day, pressed && styles.pressed]}>
          <View style={styles.line}>
            <View style={styles.fill}><T kind="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{day.name}</T><T kind="small" dim numberOfLines={1}>{[day.location, withs.get(day.id)?.length && `with ${names(withs.get(day.id)!)}`].filter(Boolean).join(', ') || status(day)}</T></View>
            <View style={styles.go}><Icon name={{ ios: 'arrow.right', android: 'arrow_forward' }} size={20} color="#ffffff" /></View>
          </View>
          <View style={styles.line}>
            {[[metres(day.mine.vertical), 'metres down'], [String(day.mine.runs), day.mine.runs === 1 ? 'run' : 'runs'], [String(kmh(day.mine.maxSpeed)), 'km/h top']].map(([v, unit]) => <View key={unit}><T kind="number" style={styles.number}>{v}</T><T kind="note" dim>{unit}</T></View>)}
          </View>
        </Pressable>}>
        <Search value={words} onChange={setWords} onFocus={() => setDetent(2)} />
        {!found.length && <Message>{`No day with “${words.trim()}”.`}</Message>}
        {seasons(found).map(({ name, days, total }) => (
          <View key={name} style={styles.season}>
            <View accessible accessibilityRole="header" style={styles.head}>
              <T kind="heading">Winter {name}</T>
              <T kind="small" dim>{days.length} {days.length === 1 ? 'day' : 'days'}, {metres(total.vertical)} m down, {km(total.distance)} km</T>
            </View>
            <Group inset={62}>{days.map((d) => <DayRow key={d.id} day={d} friends={withs.get(d.id) ?? []} />)}</Group>
          </View>
        ))}
      </Panel>}
    </View>
  )
}
function Search({ value, onChange, onFocus }: { value: string; onChange: (v: string) => void; onFocus: () => void }) {
  const c = useC()
  return (
    <View style={[styles.search, { backgroundColor: c.fill }]}>
      <Icon name={{ ios: 'magnifyingglass', android: 'search' }} size={18} color={c.dim} />
      <TextInput accessibilityLabel="Search your days" placeholder="Days, mountains, friends" placeholderTextColor={c.dim} selectionColor={c.accent} keyboardAppearance="dark" value={value} onChangeText={onChange} onFocus={onFocus} autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" style={[styles.words, { color: c.text }]} />
    </View>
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
  fill: { flex: 1 }, pressed: { opacity: 0.7 }, bold: { fontWeight: '600' }, top: { position: 'absolute', left: 0, right: 0, top: 0, paddingLeft: EDGE, paddingRight: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  strip: { flexGrow: 0 }, cards: { paddingHorizontal: 12, gap: 8 }, mini: { width: 148, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 10 }, on: { borderColor: '#ffffff', borderWidth: 2, paddingHorizontal: 12, paddingVertical: 8 },
  day: { gap: 10 }, line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }, go: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f23a0f' }, number: { fontSize: 40, lineHeight: 42 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingHorizontal: 12, height: 44 }, words: { flex: 1, fontSize: 17, height: 44 },
  season: { gap: 12 }, head: { paddingHorizontal: 4 }, figure: { fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 11, minHeight: 72 }, date: { width: 36 }, main: { flex: 1, gap: 1 }, right: { alignItems: 'flex-end', minWidth: 58 },
})
