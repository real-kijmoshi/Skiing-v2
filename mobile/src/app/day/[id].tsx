import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { COACHES, LESSONS } from '@shared/coaches'
import type { Day, Fix, Member, Run } from '@shared/types'
import { account } from '../../lib/account'
import { get, post } from '../../lib/api'
import { clock, date, initials, km, kmh, metres, minutes, runs } from '../../lib/format'
import { lightAt } from '../../lib/mountain'
import { radio } from '../../lib/radio'
import { recorder } from '../../lib/recorder'
import { activityOf, myPlace, session, whereabouts } from '../../lib/session'
import { settings } from '../../lib/settings'
import { voice } from '../../lib/voice'
import type { MapHandle } from '../../ui/map-types'
import { Avatar, Button, Floating, FloatingButton, Group, Icon, Message, Row, Segments, Stats, T, tap, useC } from '../../ui/parts'
import { Panorama } from '../../ui/Panorama'
import { Profile } from '../../ui/Profile'
import { Sheet, type Detent } from '../../ui/Sheet'
import { SkiMap } from '../../ui/SkiMap'
import { TalkButton } from '../../ui/TalkButton'
import { useColors } from '../../ui/theme'

type Tab = 'friends' | 'runs' | 'coach'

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
const NO_TRAIL: Fix[] = []

export default function DayScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id)
  const { day, error, connected, news } = session.useValue()
  const rec = recorder.useValue()
  const talk = radio.useValue()
  const { satellite, map: showMap } = settings.useValue()
  const { width, height } = useWindowDimensions()
  const c = useColors()
  const inset = useSafeAreaInsets()
  const me = account.login?.id ?? 0
  const map = useRef<MapHandle>(null)
  const [detent, setDetent] = useState<Detent>(1)
  const [headerHeight, setHeaderHeight] = useState(150)
  const [tab, setTab] = useState<Tab>('friends')
  const [selected, setSelected] = useState(me)
  const [busy, setBusy] = useState(false)
  const [, tick] = useState(0)

  useEffect(() => {
    session.open(id)
    // Friends and voice carry on in the background while you track.
    return () => { if (recorder.state.day?.dayId !== id) session.close() }
  }, [id])
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t) }, [])
  const select = useCallback((userId: number) => { tap(); setSelected(userId) }, [])
  const person = day?.members.find((m) => m.id === selected) ?? day?.members.find((m) => m.id === me)
  const detail = useDetail(day, person?.id ?? me)
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'))

  if (!day || !person) {
    return (
      <View style={[styles.loading, { backgroundColor: c.bg, paddingTop: inset.top }]}>
        <Message>{error ?? 'Loading…'}</Message>
        <Button kind="plain" title="Back to ski days" onPress={back} />
      </View>
    )
  }

  const tracking = rec.day?.dayId === id
  async function toggleTracking() {
    if (tracking) {
      Alert.alert('Stop tracking?', 'Friends will no longer see you move.', [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Stop', style: 'destructive', onPress: () => { void recorder.stop(); voice.say('Tracking stopped.', { now: true }) } },
      ])
      return
    }
    setBusy(true)
    if (recorder.state.day) await recorder.stop()
    if (await recorder.start(id, day!.name)) {
      recorder.setStats(day!.mine)
      voice.say(`Tracking on. ${COACHES[settings.state.coach].name} is with you. Have a good one.`, { now: true })
    }
    setBusy(false)
  }
  const invite = () => void Share.share({ message: `Ski with me in "${day.name}". Code: ${day.code}\n${account.login!.server}/#/join/${day.code}` }).catch(() => {})

  // Never shorter than the space above the half-open sheet, so the mountain doesn't jump while dragging.
  const scene = Math.round(height - (detent === 0 ? headerHeight : height * 0.52) + 30)
  const speaking = day.members.filter((m) => talk.talkers.includes(m.id)).map((m) => m.username)
  const problem = rec.error ?? talk.error
  const notice = problem ?? (tracking && rec.offline ? 'No signal. Your track is saved and uploads later.' : null) ?? (!connected && !day.endedAt ? 'Reconnecting to your friends…' : null)

  const header = (
    <View style={[styles.header, detent === 0 && { paddingBottom: inset.bottom + 8 }]} onLayout={(e) => setHeaderHeight(Math.round(e.nativeEvent.layout.height) + 22)}>
      <View style={styles.figures}>
        <View accessible style={styles.grow}>
          <T kind="huge" maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>{tracking ? kmh(rec.fix?.speed ?? 0) : metres(day.mine.vertical)}</T>
          <T kind="note" dim>{tracking ? 'km/h' : 'm down'}</T>
        </View>
        {tracking && <View accessible><T kind="number">{metres(day.mine.vertical)}</T><T kind="note" dim>m down</T></View>}
        <View accessible><T kind="number">{day.mine.runs}</T><T kind="note" dim>{day.mine.runs === 1 ? 'run' : 'runs'}</T></View>
        <View accessible><T kind="number">{kmh(day.mine.maxSpeed)}</T><T kind="note" dim>km/h top</T></View>
      </View>
      {!day.endedAt && (
        <View style={styles.controls}>
          <Button title={tracking ? 'Stop' : 'Start'} kind={tracking ? 'tinted' : 'filled'} busy={busy} icon={tracking ? { ios: 'stop.fill', android: 'stop' } : { ios: 'play.fill', android: 'play_arrow' }}
            accessibilityLabel={tracking ? 'Stop tracking' : 'Start tracking'} style={styles.control} onPress={toggleTracking} />
          <TalkButton disabled={!connected} />
        </View>
      )}
      {notice && (
        <Pressable disabled={!problem} accessibilityRole={problem ? 'button' : undefined} accessibilityHint={problem ? 'Opens Settings' : undefined} onPress={() => void Linking.openSettings()}>
          <T kind="small" accessibilityLiveRegion="polite" color={problem ? c.red : c.dim}>{notice}</T>
        </Pressable>
      )}
      <Segments<Tab> options={[['friends', 'Friends'], ['runs', 'Runs'], ['coach', 'Coach']]} value={tab} onChange={(t) => { setTab(t); if (detent === 0) setDetent(1) }} />
    </View>
  )

  return (
    <View style={styles.fill}>
      <StatusBar style={!showMap || satellite ? 'light' : 'auto'} />
      {showMap ? (
        <SkiMap ref={map} members={day.members} meId={me} selected={person.id} talkers={talk.talkers} trail={detail?.trail ?? NO_TRAIL} satellite={satellite}
          inset={{ top: inset.top + 56, bottom: detent === 0 ? headerHeight : height * 0.52 }} onSelect={select} />
      ) : <>
        <Panorama width={width} height={scene} seed={day.id * 7 + 3} light={lightAt(day.endedAt ?? Date.now())} members={day.members} meId={me} selected={person.id} talkers={talk.talkers}
          trail={detail?.trail ?? NO_TRAIL} inset={{ top: inset.top + 130, bottom: 50 }} onSelect={select} />
        <View pointerEvents="none" style={[styles.title, { top: inset.top + 66 }]}>
          <T kind="display" color="#fff" numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">{day.name}</T>
          <T kind="strong" color="#fff">{[day.location, day.endedAt ? date(day.startedAt) : null].filter(Boolean).join(', ')}</T>
        </View>
      </>}
      <View pointerEvents="box-none" style={[styles.top, { top: inset.top + 6 }]}>
        <FloatingButton icon={{ ios: 'chevron.left', android: 'arrow_back' }} label="Back to ski days" onPress={back} />
        <View style={styles.topRight}>
          {!day.endedAt && <FloatingButton icon={{ ios: 'person.badge.plus', android: 'person_add' }} label={`Invite friends, code ${day.code.split('').join(' ')}`} title={day.code} onPress={invite} />}
          {showMap && process.env.EXPO_OS === 'ios' && <FloatingButton icon={{ ios: satellite ? 'map' : 'globe.europe.africa.fill', android: 'map' }} label={satellite ? 'Standard map' : 'Satellite map'} onPress={() => settings.change({ satellite: !satellite })} />}
          {showMap && <FloatingButton icon={{ ios: 'person.2.crop.square.stack', android: 'zoom_out_map' }} label="Show everyone on the map" onPress={() => map.current?.showEveryone()} />}
          <FloatingButton icon={showMap ? { ios: 'mountain.2.fill', android: 'landscape' } : { ios: 'map.fill', android: 'map' }} label={showMap ? 'Show the mountain' : 'Show the map'} onPress={() => settings.change({ map: !showMap })} />
        </View>
      </View>
      {(speaking.length > 0 || news) && (
        <Animated.View entering={FadeInUp.duration(200)} exiting={FadeOutUp.duration(150)} pointerEvents="none" style={[styles.news, { top: inset.top + 66 }]}>
          <Floating style={styles.newsBox}>
            {speaking.length > 0 && <Icon name={{ ios: 'waveform', android: 'graphic_eq' }} size={18} />}
            <T kind="small" accessibilityLiveRegion="polite" style={styles.newsText}>{speaking.length ? `${speaking.join(' and ')} talking` : news!}</T>
          </Floating>
        </Animated.View>
      )}
      <Sheet header={header} headerHeight={headerHeight} detent={detent} onDetent={setDetent} topInset={inset.top}>
        {tab === 'coach' ? <Coach bottom={inset.bottom} /> : (
          <ScrollView key={tab} contentContainerStyle={[styles.content, { paddingBottom: inset.bottom + 24 }]}>
            {tab === 'friends' ? <Friends day={day} me={me} selected={person.id} talkers={talk.talkers} onSelect={select} /> : <Runs day={day} me={me} person={person} detail={detail} onSelect={select} />}
          </ScrollView>
        )}
      </Sheet>
    </View>
  )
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
    {!alone && !day.endedAt && <Button kind="tinted" icon={{ ios: 'headphones', android: 'headphones' }} title="Tell me where everyone is" onPress={() => session.whereIsEveryone()} />}
    {day.creatorId === me && !day.endedAt && <Button kind="danger" title="End this ski day" onPress={end} />}
  </>
}

function Runs({ day, me, person, detail, onSelect }: { day: Day; me: number; person: Member; detail: { trail: Fix[]; runs: Run[] } | null; onSelect: (id: number) => void }) {
  const c = useC()
  const s = person.stats
  return <>
    {day.members.length > 1 && (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        {day.members.map((m) => (
          <Pressable key={m.id} accessibilityRole="button" accessibilityState={{ selected: m.id === person.id }} onPress={() => onSelect(m.id)}
            style={[styles.chip, { backgroundColor: m.id === person.id ? c.text : c.fill }]}><T kind="small" color={m.id === person.id ? c.bg : c.text}>{m.id === me ? 'You' : m.username}</T></Pressable>
        ))}
      </ScrollView>
    )}
    <Stats items={[
      ['Vertical', metres(s.vertical), 'm'], ['Distance', km(s.distance), 'km'], ['Top speed', String(kmh(s.maxSpeed)), 'km/h'],
      ['Runs', String(s.runs)], ['Skiing', minutes(s.skiTime)], ['Best air', s.jumps ? s.bestAir.toFixed(1) : '–', s.jumps ? 's' : undefined],
    ]} />
    {!!detail?.trail.length && <T kind="note" dim style={styles.hint}>On the mountain, bolder lines are faster.</T>}
    <Profile trail={detail?.trail ?? NO_TRAIL} name={person.id === me ? 'you' : person.username} />
    {detail?.runs.length ? (
      <Group title="Runs">
        {[...detail.runs].reverse().map((r) => (
          <Row key={r.n} title={`Run ${r.n}`} detail={`${clock(r.startedAt)}, average ${r.skiTime ? kmh(r.distance / r.skiTime) : 0} km/h`} value={`${kmh(r.maxSpeed)} km/h`} valueDetail={`${metres(r.vertical)} m down`} />
        ))}
      </Group>
    ) : <Message>No runs yet. A run counts once you've dropped 30 m.</Message>}
  </>
}

function Coach({ bottom }: { bottom: number }) {
  const c = useC()
  const { turns, thinking, coachError } = session.useValue()
  const { coach } = settings.useValue()
  const [text, setText] = useState('')
  function ask() {
    if (!text.trim() || thinking) return
    tap()
    void session.ask(text.trim())
    setText('')
  }
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + 24 }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets>
      <Group><Row title={COACHES[coach].name} detail={COACHES[coach].focus} value="Change" onPress={() => router.push('/voice')} left={<Avatar text={COACHES[coach].name[0]!} />} /></Group>
      {turns.length > 0 && <View style={styles.chat} accessibilityLiveRegion="polite">
        {turns.map((t, i) => (
          <View key={i} style={[styles.bubble, t.role === 'user' ? [styles.mine, { backgroundColor: c.tint }] : { backgroundColor: c.card }]}><T>{t.content}</T></View>
        ))}
      </View>}
      {thinking && <T dim>Thinking…</T>}
      {coachError && <T color={c.red} accessibilityRole="alert">{coachError}</T>}
      <View style={[styles.ask, { backgroundColor: c.card }]}>
        <TextInput testID="Question for your coach" accessibilityLabel="Question for your coach" placeholder="What should I work on?" placeholderTextColor={c.dim} selectionColor={c.accent} value={text} onChangeText={setText}
          maxLength={500} multiline submitBehavior="blurAndSubmit" returnKeyType="send" onSubmitEditing={ask} style={[styles.askInput, { color: c.text }]} />
        <Pressable accessibilityRole="button" accessibilityLabel="Ask" disabled={!text.trim() || thinking} onPress={ask} style={[styles.send, { backgroundColor: c.accent, opacity: !text.trim() || thinking ? 0.35 : 1 }]}>
          <Icon name={{ ios: 'arrow.up', android: 'arrow_upward' }} size={18} color={c.onAccent} />
        </Pressable>
      </View>
      <Group title="Lessons" note="Read aloud one step at a time. Do them where you can stop safely.">
        {LESSONS.map((l) => <Row key={l.id} title={l.title} detail={`${l.level}, with ${COACHES[l.coach].name}`} chevron onPress={() => router.push(`/lesson/${l.id}`)} />)}
      </Group>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#0c2a47' }, loading: { flex: 1, justifyContent: 'center' },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' }, topRight: { flexDirection: 'row', gap: 8 },
  news: { position: 'absolute', left: 16, right: 16, alignItems: 'center' }, newsBox: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12 }, newsText: { fontWeight: '600', flexShrink: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 10, gap: 12 }, figures: { flexDirection: 'row', alignItems: 'flex-end', gap: 22 }, title: { position: 'absolute', left: 20, right: 20 }, grow: { flex: 1 },
  controls: { flexDirection: 'row', gap: 10 }, control: { flex: 1, minHeight: 58, borderRadius: 29 },
  content: { padding: 16, paddingTop: 10, gap: 22 }, hint: { paddingHorizontal: 4 }, bleed: { marginHorizontal: -16 }, chips: { paddingHorizontal: 16, gap: 8 }, chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' },
  chat: { gap: 8 }, bubble: { borderRadius: 20, borderCurve: 'continuous', paddingHorizontal: 14, paddingVertical: 10, maxWidth: '88%', alignSelf: 'flex-start' }, mine: { alignSelf: 'flex-end' },
  ask: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: 24, borderCurve: 'continuous', padding: 5 }, askInput: { flex: 1, fontSize: 17, lineHeight: 22, paddingHorizontal: 12, paddingVertical: 8, maxHeight: 110 }, send: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
})
