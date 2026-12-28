import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import Animated, { FadeIn, FadeInUp, FadeOut, FadeOutUp } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Day, Difficulty, Fix, Resort, Run, Visit } from '@shared/types'
import { account } from '../../lib/account'
import { get, post } from '../../lib/api'
import { clock, date, hours, initials, km, kmh, metres, people, runs } from '../../lib/format'
import { feel } from '../../lib/haptics'
import { FROM_ZERMATT, matterhorn } from '../../lib/home'
import { lightAt } from '../../lib/light'
import { goNear, place as mountainOf, useMountain } from '../../lib/place'
import { PACES } from '../../lib/pace'
import { leadText, race, rivals, type Race } from '../../lib/race'
import { radio } from '../../lib/radio'
import { recorder } from '../../lib/recorder'
import { activityOf, myPlace, session, whereabouts } from '../../lib/session'
import { settings } from '../../lib/settings'
import { confirmStop, startTracking } from '../../lib/start'
import { fallen, timeline, type Leg } from '../../lib/timeline'
import { places, useResort, useTerrain, type Place } from '../../lib/track'
import { Descent } from '../../ui/Descent'
import { PISTE_COLORS, type MapHandle } from '../../ui/map-types'
import { Mountain } from '../../ui/Mountain'
import { Avatar, Button, Floating, Group, Icon, Message, Row, Stats, T, tap } from '../../ui/parts'
import { Panel, type Detent } from '../../ui/Panel'
import { Segments } from '../../ui/Segments'
import { Sign } from '../../ui/Sign'
import { SkiMap } from '../../ui/SkiMap'
import { Shade, Snow } from '../../ui/Sky'
import { TalkButton } from '../../ui/TalkButton'
import { EDGE, GLASS, Lit } from '../../ui/theme'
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

/** Someone to race on this run: who could be raced, and the one you picked, starting together with you. */
function useRivals(dayId: number, person: number, leg: Leg | undefined, place: Place | undefined) {
  const at = leg?.points[0]
  const spot = useMemo(() => (at && place ? { lat: Math.round(at.lat * 50) / 50, lon: Math.round(at.lon * 50) / 50, name: null } : undefined), [leg?.id, !!place])
  const { data } = useMountain(spot)
  const list = useMemo(() => (leg?.run && place && data ? rivals(data.visits, place.all, person, { dayId, userId: person, n: leg.run.n, distance: leg.run.distance }) : []), [data?.visits, leg?.id, place, person, dayId])
  const [who, pick] = useState<number | null>(null)
  const [state, setState] = useState<{ who: number; of: Visit | null; race: Race | null; line: Fix[] } | null>(null)
  useEffect(() => { pick(null) }, [leg?.id])
  useEffect(() => {
    const runs = list.find((l) => l[0]!.userId === who)
    if (!runs || !leg?.run) { setState(null); return }
    let stale = false
    const load = (day: number, user: number, r: { startedAt: number; endedAt: number }) => get<{ trail: Fix[] }>(`/days/${day}/members/${user}?from=${r.startedAt}&to=${r.endedAt}`).then((d) => d.trail.filter((p) => p.t >= r.startedAt && p.t <= r.endedAt))
    const find = async (run: Run) => {
      const mine = await load(dayId, person, run)
      for (const of of runs) {
        const line = await load(of.dayId, of.userId, of), found = race(mine, line)
        if (stale) return
        if (found) return setState({ who: who!, of, race: found, line })
      }
      setState({ who: who!, of: null, race: null, line: [] })
    }
    find(leg.run).catch(() => { if (!stale) { pick(null); Alert.alert('Could not load that run', 'Try again when you have signal.') } })
    return () => { stale = true }
  }, [who])
  const now = who !== null && state?.who === who ? state : null
  return { list, who, pick, of: now?.of, race: now ? now.race : undefined, line: now?.line }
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
  const [tab, setTab] = useState<Tab>('runs')
  const [selected, setSelected] = useState(me)
  const [busy, setBusy] = useState(false)
  const [focus, setFocus] = useState<string | null>(null)
  const [cursor, setCursor] = useState<Fix | null>(null)
  const [playing, setPlaying] = useState(false)
  const [broken, setBroken] = useState(false)
  const [detent, setDetent] = useState<Detent>(1)
  const [cover, setCover] = useState(height * 0.54)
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
  const versus = useRivals(id, person?.id ?? me, one, one && names.get(one.id))
  const nameOf = (v: Visit) => (v.userId === (person?.id ?? me) ? (v.userId === me ? 'your best' : 'their best') : v.userId === me ? 'you' : v.username)
  const whom = versus.of && nameOf(versus.of)
  const last = legs.findLast((l) => l.kind === 'run')?.points.at(-1) ?? person?.last
  // Five minutes of sun at a time is as fine as the eye can see.
  const moment = Math.round((cursor?.t ?? one?.startedAt ?? (tracking ? now : day && last ? (day.startedAt + last.t) / 2 : undefined) ?? now) / 300_000) * 300_000
  const light = useMemo(() => lightAt(moment, last?.lat ?? 46, last?.lon ?? 7.7), [moment, last?.lat])
  const ghost = useMemo(() => (versus.of && versus.race && versus.line ? { at: versus.race.at(cursor?.t ?? one!.startedAt), label: initials(versus.of.username), line: versus.line } : null), [versus.race, versus.line, cursor])
  const c = GLASS
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))
  const show = (leg: string | null) => { setPlaying(false); setFocus(leg); setDetent(1) }
  // Half open, so that the mountain it plays on is in sight.
  const play = () => { if (!playing && detent === 2) setDetent(1); setPlaying(!playing) }
  const skiedLegs = legs.filter((l) => l.kind === 'run'), place_ = skiedLegs.findIndex((l) => l.id === focus)
  const hop = (by: 1 | -1) => { const next = skiedLegs[place_ + by]; if (next) { feel.drop(); setPlaying(false); setFocus(next.id) } }

  if (!day || !person) {
    return (
      <Lit value={c}><Stack.Screen options={{ ...HEADER, headerTintColor: c.text, headerStyle: CLEAR, headerTitle: '' }} /><View style={[styles.loading, { backgroundColor: c.bg, paddingTop: inset.top }]}>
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
  const down = cursor ? fallen(one ? [one] : legs, cursor) : one?.run ? one.run.vertical : s.vertical
  const place = one && names.get(one.id)
  // Without elevation the ordinary map takes over.
  const flat = skied && (plain || broken || terrain === null)
  /** Out of the day and onto the mountain itself, at one piste if there is a name for it. */
  const visit = (slope?: string) => {
    if (!last) return
    goNear({ lat: last.lat, lon: last.lon, name: resort?.name ?? day!.location })
    router.dismissTo('/')
    if (slope) { mountainOf.show(slope); router.push('/slope') }
  }
  const buttons = day.endedAt ? 0 : inset.bottom + 70

  return (
    <Lit value={c}><View style={[styles.fill, { backgroundColor: light.haze }]}>
      <StatusBar style="light" />
      <Stack.Screen options={{
        ...HEADER, headerTintColor: '#ffffff', headerStyle: CLEAR,
        headerTitle: () => <View style={styles.sky}><T kind="strong" color="#ffffff" numberOfLines={1}>{day.location ?? resort?.name ?? 'On the mountain'}</T><T kind="note" color="#ffffff">{cursor ? clock(cursor.t) : date(day.startedAt)}</T></View>,
        headerRight: () => <>
          {!day.endedAt && <HeaderButton icon={{ ios: 'person.badge.plus', android: 'person_add' }} label={`Invite friends, code ${day.code.split('').join(' ')}`} color="#ffffff" onPress={invite} />}
          {skied && terrain !== null && !broken && <HeaderButton icon={{ ios: plain ? 'mountain.2.fill' : 'map', android: plain ? 'landscape' : 'map' }} label={plain ? 'Show the mountain' : 'Show the map'} color="#ffffff" onPress={() => settings.change({ flat: !plain })} />}
        </>,
      }} />
      {flat ? <><SkiMap ref={map} members={day.members} meId={me} selected={person.id} talkers={talk.talkers} legs={legs} focus={focus} cursor={cursor} resort={resort} satellite scene={person.id} inset={{ top: inset.top + 50, bottom: cover }} onSelect={select} /><Shade width={width} height={inset.top + 130} /></>
        : <Mountain full width={width} height={height} terrain={skied ? terrain : matterhorn()} from={skied ? undefined : FROM_ZERMATT} light={light} figure="" legs={skied ? legs : NO_LEGS} places={names} resort={resort} members={day.endedAt || !skied ? undefined : day.members} meId={me} talkers={talk.talkers}
          focus={focus} cursor={cursor} rival={ghost} scene={!skied ? 'home' : person.id === me ? `day${id}` : `day${id}-${person.id}`} top={inset.top + 56} bottom={cover} onSelect={select} onFocus={show} onFail={() => setBroken(true)} />}
      <Panel detent={detent} onDetent={setDetent} onCover={setCover} foot={buttons || inset.bottom} head={<>
          <View style={styles.title}>
            <Animated.View key={cursor ? 'at' : focus ?? 'day'} entering={FadeIn.duration(180)} exiting={FadeOut.duration(80)} style={[styles.grow, styles.row]}>
              {cursor ? <Now lead={versus.race && whom && cursor.t >= versus.race.from ? leadText(versus.race.lead(cursor.t), whom) + (cursor.t > versus.race.to ? ' at the end' : '') : undefined} at={cursor} leg={legs.find((l) => cursor.t >= l.startedAt && cursor.t <= l.endedAt)} names={names} /> : one?.run ? <>
                <Pressable disabled={!place} accessibilityRole="button" accessibilityLabel={place && `About ${place.name}`} onPress={() => { tap(); visit(place!.all[0]) }} style={({ pressed }) => pressed && styles.off}><Sign size={56} label={place?.sign ?? (place ? place.name[0]! : String(one.run.n))} color={PISTE_COLORS[place?.difficulty ?? 'unknown']} /></Pressable>
                <View style={styles.grow}><T kind="title"  numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{place?.name ?? `Run ${one.run.n}`}</T><T kind="small" numberOfLines={1}>Run {one.run.n}, {clock(one.startedAt)}</T></View>
              </> : <View style={styles.grow}><T kind="title" numberOfLines={day.name.length > 26 ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityRole="header">{day.name}</T><T kind="small" numberOfLines={1}>{s.runs ? [person.id !== me && person.username, `${hours(s.skiTime).join(' ')} on skis`, day.members.length > 1 && people(day.members.length)].filter(Boolean).join(', ') : day.endedAt ? 'No runs that day' : 'No runs yet'}</T></View>}
            </Animated.View>
            {!cursor && one && <Pressable accessibilityRole="button" accessibilityLabel="Back to the whole day" hitSlop={6} onPress={() => { tap(); show(null) }} style={styles.round}><Icon name={{ ios: 'xmark', android: 'close' }} size={22} /></Pressable>}
          </View>
          {s.runs > 0 && <View style={styles.figures}>
            {(one?.run ? [[metres(down), 'm down'], [km(one.run.distance), 'km'], [String(kmh(one.run.maxSpeed)), 'km/h top']] : [[metres(down), 'm down'], [String(s.runs), s.runs === 1 ? 'run' : 'runs'], [String(kmh(s.maxSpeed)), 'km/h top'], [km(s.distance), 'km']]).map(([v, unit]) => <View key={unit} accessible><T kind="number" style={styles.figure}>{v}</T><T kind="note" dim>{unit}</T></View>)}
          </View>}
        </>}>
          {notice && (
            <Pressable disabled={!problem} accessibilityRole={problem ? 'button' : undefined} accessibilityHint={problem ? 'Opens Settings' : undefined} onPress={() => void Linking.openSettings()}>
              <T kind="small" accessibilityLiveRegion="polite" color={problem ? c.red : c.dim}>{notice}</T>
            </Pressable>
          )}
          {skiedLegs.length > 0 && <View style={styles.chart}>
            <Descent legs={legs} places={names} focus={one ? focus : null} playing={playing} onCursor={setCursor} onFocus={(leg) => { setPlaying(false); setFocus(leg) }} onEnd={() => setPlaying(false)} />
            <Paces />
            <View style={styles.tools}>
              <Tool icon={playing ? { ios: 'pause.fill', android: 'pause' } : { ios: 'play.fill', android: 'play_arrow' }} title={playing ? 'Pause' : 'Relive it'} label={playing ? 'Pause the replay' : one ? 'Replay this run on the mountain' : 'Replay the day on the mountain'} onPress={play} />
              {one ? <View style={styles.hops}>
                <Pressable accessibilityRole="button" accessibilityLabel="Run before" disabled={place_ < 1} onPress={() => hop(-1)} style={[styles.round, place_ < 1 && styles.off]}><Icon name={{ ios: 'chevron.left', android: 'chevron_left' }} size={22} /></Pressable>
                <T kind="strong" style={styles.of}>{place_ + 1} of {skiedLegs.length}</T>
                <Pressable accessibilityRole="button" accessibilityLabel="Next run" disabled={place_ >= skiedLegs.length - 1} onPress={() => hop(1)} style={[styles.round, place_ >= skiedLegs.length - 1 && styles.off]}><Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} size={22} /></Pressable>
              </View> : person.id === me && !tracking && <Tool icon={{ ios: 'book.fill', android: 'auto_stories' }} title="Your day in short" label="Your day in short" onPress={() => router.push(`/summary/${id}`)} />}
            </View>
            {one && versus.list.length > 0 && <View style={styles.race}>
              <T kind="strong">Race</T>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rivals}>
                {versus.list.map((runs) => { const v = runs[0]!, on = v.userId === versus.who, name = nameOf(v).replace(/^[yt]/, (x) => (v.userId === me || v.userId === person.id ? x.toUpperCase() : x)), at = on && versus.of ? versus.of : v; return (
                  <Pressable key={v.userId} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Race ${name}`} onPress={() => { tap(); setPlaying(false); versus.pick(on ? null : v.userId) }} style={[styles.rival, on && styles.chosen]}><T kind="strong">{name}</T><T kind="note" dim>{date(at.startedAt)}</T></Pressable>
                ) })}
              </ScrollView>
            </View>}
            {versus.race === null && <T kind="small" dim>None of those runs share enough of the way for a race.</T>}
            {versus.race && whom && <T kind="small" accessibilityLiveRegion="polite">{`${leadText(versus.race.lead(versus.race.to), whom)} at the end. Press Relive it to watch.`}</T>}
            {person.id === me && skied && terrain && (one || !tracking) && <Button kind="tinted" icon={{ ios: 'film', android: 'movie' }} title={one ? 'Make a video of this run' : 'Make a video of the day'} onPress={() => { setPlaying(false); router.push(one ? `/film/${id}?leg=${one.id}` : `/film/${id}`) }} />}
          </View>}
          <Segments<Tab> options={[['runs', 'Pistes'], ['friends', day.members.length > 1 ? `Friends ${day.members.length - 1}` : 'Friends']]} value={tab} onChange={setTab} />
          {tab === 'friends' ? <Friends day={day} me={me} selected={person.id} talkers={talk.talkers} onSelect={(m) => { select(m); setDetent(1) }} /> : <>
            {legs.length ? <Timeline legs={legs} places={names} focus={focus} onFocus={show} /> : <Message>{day.endedAt ? 'No runs on this day. That happens, and the day still counts.' : 'No runs yet. A run counts once you have dropped 30 metres.'}</Message>}
            {skiedLegs.length > 0 && <Stats items={[['On skis', ...hours(s.skiTime)], ['Jumps', String(s.jumps)], ['Best air', s.jumps ? s.bestAir.toFixed(1) : '–', s.jumps ? 's' : undefined]]} />}
            {resort && resort.pistes.length > 0 && <ResortCard resort={resort} names={names} onOpen={() => visit()} />}
            <Button kind="tinted" icon={{ ios: 'headphones', android: 'headphones' }} title="Ask your coach" onPress={() => router.push('/coach')} />
          </>}
      </Panel>
      {(speaking.length > 0 || news) && (
        <Animated.View entering={FadeInUp.duration(200)} exiting={FadeOutUp.duration(150)} pointerEvents="none" style={[styles.news, { top: inset.top + 58 }]}>
          <Floating style={styles.newsBox}>
            {speaking.length > 0 && <Icon name={{ ios: 'waveform', android: 'graphic_eq' }} size={18} />}
            <T kind="strong" accessibilityLiveRegion="polite" style={styles.newsText}>{speaking.length ? `${speaking.join(' and ')} talking` : news!}</T>
          </Floating>
        </Animated.View>
      )}
      {!day.endedAt && (
        <View style={[styles.controls, { paddingBottom: inset.bottom + 8 }]}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}><Snow color={GLASS.bg} width={width} height={inset.bottom + 100} /></View>
          <TalkButton disabled={!connected} />
          <Button title={tracking ? 'Stop' : 'Start'} kind={tracking ? 'tinted' : 'filled'} busy={busy} accessibilityLabel={tracking ? 'Stop tracking' : 'Start tracking'} style={styles.control} onPress={toggleTracking} />
        </View>
      )}
    </View></Lit>
  )
}
/** What the colours of the line mean. */
function Paces() {
  return <View accessible accessibilityLabel="The line goes from green where you were slow to red where you were fast" style={styles.paces}><T kind="note" dim>slow</T>{PACES.map((p) => <View key={p} style={[styles.pace, { backgroundColor: p }]} />)}<T kind="note" dim>fast</T></View>
}
/** Where the replay is, in the place of the title. */
function Now({ at, leg, names, lead }: { /** How the race stands. */ lead?: string; at: Fix; leg?: Leg; names: Map<string, Place> }) {
  const run = leg?.kind === 'run'
  return <>
    <View style={styles.grow}><T kind="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{leg ? names.get(leg.id)?.name ?? (run ? `Run ${leg.run!.n}` : leg.kind === 'lift' ? 'Lift' : 'Break') : 'Break'}</T><T kind="small" style={styles.tabular} numberOfLines={1}>{lead ?? `${clock(at.t)}, ${metres(at.alt ?? 0)} metres high`}</T></View>
    {run && <View style={styles.speed}><T kind="number" style={styles.tabular}>{kmh(at.speed ?? 0)}</T><T kind="note" dim>km/h</T></View>}
  </>
}
function Tool({ icon, title, label, onPress }: { icon: React.ComponentProps<typeof Icon>['name']; title: string; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={{ left: 8, right: 8 }} onPress={() => { tap(); onPress() }} style={({ pressed }) => [styles.tool, pressed && styles.off]}><Icon name={icon} size={16} /><T kind="strong">{title}</T></Pressable>
}
const CLEAR = { backgroundColor: 'transparent' }
const HEADER = { headerTransparent: true, headerShadowVisible: false, headerTitleAlign: 'center', headerBackButtonDisplayMode: 'minimal' } as const
function HeaderButton({ color, ...b }: { icon: React.ComponentProps<typeof Icon>['name']; label: string; color: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={b.label} hitSlop={4} onPress={() => { tap(); b.onPress() }} style={({ pressed }) => [styles.icon, pressed && styles.off]}><Icon name={b.icon} size={21} color={color} /></Pressable>
}

function Friends({ day, me, selected, talkers, onSelect }: { day: Day; me: number; selected: number; talkers: number[]; onSelect: (id: number) => void }) {
  const here = myPlace(day)
  const alone = day.members.length === 1
  function end() {
    Alert.alert('End this ski day?', 'It ends for everyone and tracking stops.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'End the day', style: 'destructive', onPress: () => { post(`/days/${day.id}/end`).then(() => { session.reconnect(); feel.done(); router.push(`/summary/${day.id}`) }, (e: Error) => Alert.alert('Could not end the day', e.message)) } },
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
function ResortCard({ resort, names, onOpen }: { resort: Resort; names: Map<string, Place>; onOpen: () => void }) {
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
      <Group><Row title="Look around this mountain" chevron onPress={onOpen} /></Group>
      <T kind="note" dim accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}>Piste data © OpenStreetMap contributors</T>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 }, grow: { flex: 1 }, loading: { flex: 1, justifyContent: 'center' }, title: { flexDirection: 'row', alignItems: 'center', minHeight: 60 }, figures: { flexDirection: 'row', justifyContent: 'space-between' }, figure: { fontSize: 40, lineHeight: 42, fontVariant: ['tabular-nums'] }, paces: { flexDirection: 'row', alignItems: 'center', gap: 4 }, pace: { width: 16, height: 4, borderRadius: 2 }, row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  chart: { gap: 10 }, tools: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, tool: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: 22, paddingHorizontal: 16, backgroundColor: GLASS.fill }, hops: { flexDirection: 'row', alignItems: 'center', marginRight: -10 }, of: { minWidth: 64, textAlign: 'center' }, off: { opacity: 0.35 }, speed: { alignItems: 'flex-end' }, tabular: { fontVariant: ['tabular-nums'] },
  race: { flexDirection: 'row', alignItems: 'center', gap: 12 }, rivals: { gap: 8, paddingRight: EDGE }, rival: { minHeight: 48, justifyContent: 'center', borderRadius: 18, paddingHorizontal: 14, backgroundColor: GLASS.fill, borderWidth: 2, borderColor: 'transparent' }, chosen: { borderColor: '#ffffff' },
  sky: { alignItems: 'center' }, icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }, round: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  news: { position: 'absolute', left: 16, right: 16, alignItems: 'center' }, newsBox: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 13 }, newsText: { flexShrink: 1 },
  controls: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: EDGE, paddingTop: 32 }, control: { flex: 1 },
  resort: { gap: 6 }, signs: { flexDirection: 'row', gap: 20, paddingVertical: 6 }, sign: { alignItems: 'center', gap: 4 },
})
