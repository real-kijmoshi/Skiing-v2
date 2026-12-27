import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Day, Difficulty, Fix, Resort, Run } from '@shared/types'
import { account } from '../../lib/account'
import { get, post } from '../../lib/api'
import { clock, date, hours, initials, km, kmh, metres, runs } from '../../lib/format'
import { lightAt } from '../../lib/light'
import { radio } from '../../lib/radio'
import { recorder } from '../../lib/recorder'
import { activityOf, myPlace, session, whereabouts } from '../../lib/session'
import { settings } from '../../lib/settings'
import { confirmStop, startTracking } from '../../lib/start'
import { timeline, type Leg } from '../../lib/timeline'
import { places, useResort, useTerrain, type Place } from '../../lib/track'
import { Descent } from '../../ui/Descent'
import { PISTE_COLORS, type MapHandle } from '../../ui/map-types'
import { Mountain } from '../../ui/Mountain'
import { Avatar, Button, Floating, FloatingButton, Group, Icon, Message, Row, Stats, T, tap, Words } from '../../ui/parts'
import { Sign } from '../../ui/Sign'
import { SkiMap } from '../../ui/SkiMap'
import { TalkButton } from '../../ui/TalkButton'
import { colorsIn, Lit } from '../../ui/theme'
import { Timeline } from '../../ui/Timeline'

type Tab = 'runs' | 'friends'

/** Trail and runs of one person, refreshed at most every 10 s while they move. */
function useDetail(day: Day | null, userId: number) {
  const [detail, setDetail] = useState<{ userId: number; trail: Fix[]; runs: Run[] } | null>(null)
  const loaded = useRef({ id: 0, at: 0 })
  const lastT = day?.members.find((m) => m.id === userId)?.last?.t ?? 0
  const dayId = day?.id
  useEffect(() => {
    if (!dayId) return
    let stale = false
    const wait = loaded.current.id === userId ? Math.max(0, loaded.current.at + 10_000 - Date.now()) : 0
    const timer = setTimeout(() => {
      loaded.current = { id: userId, at: Date.now() }
      get<{ trail: Fix[]; runs: Run[] }>(`/days/${dayId}/members/${userId}`).then((d) => { if (!stale) setDetail({ userId, ...d }) }, () => { loaded.current.at = 0 })
    }, wait)
    return () => { stale = true; clearTimeout(timer) }
  }, [dayId, userId, Math.floor(lastT / 10_000), day?.endedAt])
  return detail?.userId === userId ? detail : null
}
const NO_LEGS: Leg[] = []

/** Metres skied down before a moment, counting the run in progress. */
function fallen(legs: Leg[], at: Fix) {
  let sum = 0
  for (const l of legs) {
    if (!l.run || l.startedAt > at.t) continue
    if (l.endedAt <= at.t) sum += l.run.vertical
    else sum += Math.max(0, Math.min(l.run.vertical, (l.points.find((p) => p.alt !== null)?.alt ?? 0) - (at.alt ?? 0)))
  }
  return sum
}

export default function DayScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id)
  const { day, error, connected, news } = session.useValue()
  const rec = recorder.useValue()
  const talk = radio.useValue()
  const { flat: plain } = settings.useValue()
  const { width, height } = useWindowDimensions()
  const inset = useSafeAreaInsets()
  const me = account.login?.id ?? 0
  const map = useRef<MapHandle>(null)
  const page = useRef<ScrollViewInstance>(null)
  const [tab, setTab] = useState<Tab>('runs')
  const [selected, setSelected] = useState(me)
  const [busy, setBusy] = useState(false)
  const [focus, setFocus] = useState<string | null>(null)
  const [cursor, setCursor] = useState<Fix | null>(null)
  const [broken, setBroken] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [now, tick] = useState(Date.now)

  useEffect(() => {
    session.open(id)
    // Friends and voice carry on in the background while you track.
    return () => { if (recorder.state.day?.dayId !== id) session.close() }
  }, [id])
  useEffect(() => { const t = setInterval(() => tick(Date.now()), 30_000); return () => clearInterval(t) }, [])
  const select = useCallback((userId: number) => { tap(); setFocus(null); setSelected(userId) }, [])
  const person = day?.members.find((m) => m.id === selected) ?? day?.members.find((m) => m.id === me)
  const detail = useDetail(day, person?.id ?? me)
  const legs = useMemo(() => (detail ? timeline(detail.trail, detail.runs) : NO_LEGS), [detail])
  const skied = (day?.mine.distance ?? 0) > 0
  const resort = useResort(id, skied)
  const terrain = useTerrain(id, skied)
  const names = useMemo(() => places(legs, resort), [legs, resort])
  const tracking = rec.day?.dayId === id
  const one = legs.find((l) => l.id === focus)
  const last = legs.findLast((l) => l.kind === 'run')?.points.at(-1) ?? person?.last
  // Five minutes of sun at a time is as fine as the eye can see.
  const moment = Math.round((cursor?.t ?? one?.startedAt ?? (tracking ? now : last?.t) ?? now) / 300_000) * 300_000
  const light = useMemo(() => lightAt(moment, last?.lat ?? 46, last?.lon ?? 7.7), [moment, last?.lat])
  const c = useMemo(() => colorsIn(light), [light])
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const show = (leg: string) => { setFocus(leg); page.current?.scrollTo({ y: 0, animated: true }) }

  if (!day || !person) {
    return (
      <Lit value={c}><View style={[styles.loading, { backgroundColor: c.bg, paddingTop: inset.top }]}>
        <Message>{error ?? 'Loading…'}</Message>
        <Button kind="plain" title="Back to your days" onPress={back} />
      </View></Lit>
    )
  }

  async function toggleTracking() {
    if (tracking) return confirmStop()
    setBusy(true)
    await startTracking(day!)
    setBusy(false)
  }
  const invite = () => void Share.share({ message: `Ski with me in "${day.name}". Code: ${day.code}\n${account.login!.server}/#/join/${day.code}` }).catch(() => {})
  const speaking = day.members.filter((m) => talk.talkers.includes(m.id)).map((m) => m.username)
  const problem = rec.error ?? talk.error
  const notice = problem ?? (tracking && rec.offline ? 'No signal. Your track is saved and uploads later.' : null) ?? (!connected && !day.endedAt ? 'Reconnecting to your friends…' : null)
  const s = person.stats
  const down = cursor ? fallen(legs, cursor) : one?.run ? one.run.vertical : s.vertical
  const place = one && names.get(one.id)
  // Without elevation the ordinary map takes over.
  const flat = plain || broken || terrain === null
  const tall = Math.round(height * 0.64), clear = inset.top + 66

  return (
    <Lit value={c}><View style={[styles.fill, { backgroundColor: c.bg }]}>
      <StatusBar style={scrolled && !light.dark ? 'dark' : 'light'} />
      <ScrollView ref={page} scrollEventThrottle={32} onScroll={(e) => setScrolled(e.nativeEvent.contentOffset.y > height * 0.5)} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: inset.bottom + (day.endedAt ? 40 : 120) }}>
        {flat ? (
          <View style={{ height: tall, overflow: 'hidden' }}>
            <SkiMap ref={map} members={day.members} meId={me} selected={person.id} talkers={talk.talkers} legs={legs} focus={focus} cursor={cursor} resort={resort} satellite scene={person.id} inset={{ top: clear, bottom: 20 }} onSelect={select} />
          </View>
        ) : (
          <Mountain width={width} height={tall} terrain={terrain} light={light} figure={metres(down)} label={`${metres(down)} metres down`} legs={legs} places={names} resort={resort} members={day.endedAt ? undefined : day.members} meId={me} talkers={talk.talkers}
            focus={focus} cursor={cursor} scene={person.id} top={clear} bottom={56} onSelect={select} onFocus={show} onFail={() => setBroken(true)} />
        )}
        <View style={styles.page}>
          {one?.run ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Back to the whole day" onPress={() => { tap(); setFocus(null) }} style={styles.title}>
              <Sign size={60} label={place?.sign ?? (place ? place.name[0]! : String(one.run.n))} color={PISTE_COLORS[place?.difficulty ?? 'unknown']} />
              <View style={styles.grow}><T kind="title" numberOfLines={1}>{place?.name ?? `Run ${one.run.n}`}</T><T kind="small">{clock(one.startedAt)}, {flat ? `${metres(one.run.vertical)} metres down` : `${km(one.run.distance)} km`}, {kmh(one.run.maxSpeed)} km/h at the fastest</T></View>
              <Icon name={{ ios: 'xmark', android: 'close' }} size={22} />
            </Pressable>
          ) : (
            <View><T kind="title" numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">{day.name}</T><T kind="small" numberOfLines={1}>{[person.id !== me && person.username, `${flat ? `${metres(s.vertical)} ` : ''}metres down in ${runs(s.runs)}`, `${kmh(s.maxSpeed)} km/h at the fastest`].filter(Boolean).join(', ')}</T></View>
          )}
          {notice && (
            <Pressable disabled={!problem} accessibilityRole={problem ? 'button' : undefined} accessibilityHint={problem ? 'Opens Settings' : undefined} onPress={() => void Linking.openSettings()}>
              <T kind="small" accessibilityLiveRegion="polite" color={problem ? c.red : c.dim}>{notice}</T>
            </Pressable>
          )}
          {legs.length > 0 && <Descent legs={legs} places={names} onCursor={setCursor} />}
          <Words<Tab> options={[['runs', 'Pistes'], ['friends', day.members.length > 1 ? `Friends ${day.members.length - 1}` : 'Friends']]} value={tab} onChange={setTab} />
          {tab === 'friends' ? <Friends day={day} me={me} selected={person.id} talkers={talk.talkers} onSelect={(m) => { select(m); page.current?.scrollTo({ y: 0, animated: true }) }} /> : <>
            {legs.length ? <Timeline legs={legs} places={names} onFocus={show} /> : <Message>No runs yet. A run counts once you've dropped 30 m.</Message>}
            {legs.length > 0 && <Stats items={[['Distance', km(s.distance), 'km'], ['Skiing', ...hours(s.skiTime)], ['Best air', s.jumps ? s.bestAir.toFixed(1) : '–', s.jumps ? 's' : undefined]]} />}
            {resort && resort.pistes.length > 0 && <ResortCard resort={resort} names={names} />}
            <Button kind="tinted" icon={{ ios: 'headphones', android: 'headphones' }} title="Ask your coach" onPress={() => router.push('/coach')} />
          </>}
        </View>
      </ScrollView>
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: inset.top + 4 }, scrolled && { backgroundColor: c.bg }]}>
        <Round icon={{ ios: 'chevron.left', android: 'arrow_back' }} label="Back to your days" solid={flat && !scrolled} color={scrolled ? c.text : light.onSky} onPress={back} />
        <View pointerEvents="none" style={styles.grow}>{scrolled ? <T kind="heading" numberOfLines={1}>{day.name}</T> : !flat && <><T kind="strong" color={light.onSky} numberOfLines={1}>{day.location ?? 'On the mountain'}</T><T kind="small" color={light.onSky}>{cursor ? clock(cursor.t) : `${date(day.startedAt)}${last ? `, ${clock(moment)}` : ''}`}</T></>}</View>
        {!day.endedAt && <Round icon={{ ios: 'person.badge.plus', android: 'person_add' }} label={`Invite friends, code ${day.code.split('').join(' ')}`} solid={flat && !scrolled} color={scrolled ? c.text : light.onSky} onPress={invite} />}
        {terrain !== null && !broken && <Round icon={{ ios: plain ? 'mountain.2.fill' : 'globe.europe.africa.fill', android: plain ? 'landscape' : 'map' }} label={plain ? 'Show the mountain' : 'Show the map'} solid={flat && !scrolled} color={scrolled ? c.text : light.onSky} onPress={() => settings.change({ flat: !plain })} />}
      </View>
      {(speaking.length > 0 || news) && (
        <Animated.View entering={FadeInUp.duration(200)} exiting={FadeOutUp.duration(150)} pointerEvents="none" style={[styles.news, { top: inset.top + 58 }]}>
          <Floating style={styles.newsBox}>
            {speaking.length > 0 && <Icon name={{ ios: 'waveform', android: 'graphic_eq' }} size={18} />}
            <T kind="strong" accessibilityLiveRegion="polite" style={styles.newsText}>{speaking.length ? `${speaking.join(' and ')} talking` : news!}</T>
          </Floating>
        </Animated.View>
      )}
      {!day.endedAt && (
        <View style={[styles.controls, { backgroundColor: c.bg, paddingBottom: inset.bottom + 8 }]}>
          <TalkButton disabled={!connected} />
          <Button title={tracking ? 'Stop' : 'Start'} kind={tracking ? 'tinted' : 'filled'} busy={busy} accessibilityLabel={tracking ? 'Stop tracking' : 'Start tracking'} style={styles.control} onPress={toggleTracking} />
        </View>
      )}
    </View></Lit>
  )
}
/** A button on the sky. Over a map it needs something to stand on. */
function Round({ solid, color, ...b }: { solid: boolean; color: string } & Parameters<typeof FloatingButton>[0]) {
  if (solid) return <FloatingButton {...b} />
  return <Pressable accessibilityRole="button" accessibilityLabel={b.label} onPress={() => { tap(); b.onPress() }} style={styles.round}><Icon name={b.icon} size={22} color={color} /></Pressable>
}

function Friends({ day, me, selected, talkers, onSelect }: { day: Day; me: number; selected: number; talkers: number[]; onSelect: (id: number) => void }) {
  const here = myPlace(day)
  const alone = day.members.length === 1
  function end() {
    Alert.alert('End this ski day?', 'It ends for everyone and tracking stops.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'End the day', style: 'destructive', onPress: () => { post(`/days/${day.id}/end`).then(() => session.reconnect(), (e: Error) => Alert.alert('Could not end the day', e.message)) } },
    ])
  }
  return <>
    <Group note={alone && !day.endedAt ? `You're the only one here. Friends join with the code ${day.code}.` : undefined}>
      {[...day.members].sort((a, b) => Number(b.id === me) - Number(a.id === me)).map((m) => (
        <Row key={m.id} title={m.id === me ? `${m.username} (you)` : m.username} detail={talkers.includes(m.id) ? 'Talking' : activityOf(m)} selected={m.id === selected && !alone}
          value={whereabouts(m, here) || runs(m.stats.runs)} valueDetail={`${metres(m.stats.vertical)} m down`} onPress={() => onSelect(m.id)}
          left={<Avatar text={initials(m.username)} me={m.id === me} talking={talkers.includes(m.id)} />} />
      ))}
    </Group>
    {!alone && !day.endedAt && <Button kind="tinted" icon={{ ios: 'location.fill', android: 'near_me' }} title="Tell me where everyone is" onPress={() => session.whereIsEveryone()} />}
    {day.creatorId === me && !day.endedAt && <Button kind="danger" title="End this ski day" onPress={end} />}
  </>
}

const SIGNS: [Difficulty, string][] = [['green', 'Green'], ['blue', 'Blue'], ['red', 'Red'], ['black', 'Black'], ['freeride', 'Freeride']]
/** How much of the resort this person has skied today. */
function ResortCard({ resort, names }: { resort: Resort; names: Map<string, Place> }) {
  const done = new Set([...names.values()].filter((p) => p.difficulty).flatMap((p) => p.all))
  const signs = SIGNS.map(([d, label]) => {
    const all = new Set(resort.pistes.flatMap((p) => (p.difficulty === d && p.name ? [p.name] : [])))
    return { d, label, all: all.size, done: [...all].filter((n) => done.has(n)).length }
  }).filter((s) => s.all)
  const total = signs.reduce((a, s) => a + s.all, 0)
  if (!total) return null
  return (
    <View style={styles.resort}>
      <T kind="heading" accessibilityRole="header">{resort.name ?? 'This ski area'}</T>
      <T kind="small" dim>{signs.reduce((a, s) => a + s.done, 0)} of {total} pistes skied</T>
      <View style={styles.signs}>
        {signs.map((s) => (
          <View key={s.d} accessible accessibilityLabel={`${s.label}: ${s.done} of ${s.all} skied`} style={styles.sign}>
            <Sign size={46} label={String(s.done)} color={PISTE_COLORS[s.d]} /><T kind="note" dim>of {s.all}</T>
          </View>
        ))}
      </View>
      <T kind="note" dim accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}>Piste data © OpenStreetMap contributors</T>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 }, grow: { flex: 1 }, loading: { flex: 1, justifyContent: 'center' }, page: { paddingHorizontal: 24, gap: 24, marginTop: -28 }, title: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingLeft: 10, paddingRight: 12, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }, round: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  news: { position: 'absolute', left: 16, right: 16, alignItems: 'center' }, newsBox: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 13 }, newsText: { flexShrink: 1 },
  controls: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 10 }, control: { flex: 1 },
  resort: { gap: 6 }, signs: { flexDirection: 'row', gap: 20, paddingVertical: 6 }, sign: { alignItems: 'center', gap: 4 },
})
