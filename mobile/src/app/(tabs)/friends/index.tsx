import { useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { router, useIsFocused } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Friend, LeaderRow, Member, Metric } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { ago, date, initials, km, kmh, metres } from '../../../lib/format'
import { FROM_ZERMATT, matterhorn } from '../../../lib/home'
import { airOf, lightAt, under } from '../../../lib/light'
import { isNear, letterOf, sceneOf, slopeAt, useGround, useMountain, useNow, useSlopes, useSpot, type Spot } from '../../../lib/place'
import { recorder } from '../../../lib/recorder'
import { whereabouts } from '../../../lib/session'
import { Mountain } from '../../../ui/Mountain'
import { Panel, type Detent } from '../../../ui/Panel'
import { Avatar, Button, FloatingButton, Group, Icon, Message, Row, T, tap, useC } from '../../../ui/parts'
import { Segments } from '../../../ui/Segments'
import { Shade } from '../../../ui/Sky'
import { SkiMap } from '../../../ui/SkiMap'
import { EDGE, TABS } from '../../../ui/theme'

const METRICS: [Metric, string, (v: number) => string][] = [['vertical', 'Down', (v) => `${metres(v)} m`], ['maxSpeed', 'Speed', (v) => `${kmh(v)} km/h`], ['distance', 'Far', (v) => `${km(v)} km`], ['runs', 'Runs', String], ['bestAir', 'Air', (v) => `${v.toFixed(1)} s`]]
const STATS = { runs: 0, distance: 0, vertical: 0, maxSpeed: 0, skiTime: 0, jumps: 0, bestAir: 0 }
const NOBODY: Friend[] = []

/** Where your friends are right now, on the mountain itself. Tap one and you fly there. */
export default function Friends() {
  const inset = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const focused = useIsFocused()
  const { data, error, reload } = useGet<Friend[]>('/friends', 15_000)
  const [metric, setMetric] = useState<Metric>('vertical')
  const board = useGet<LeaderRow[]>(`/leaderboard?metric=${metric}`)
  const format = METRICS.find((m) => m[0] === metric)![2]
  const { fix, day: rec } = recorder.useValue()
  const { spot: here, yours } = useSpot()
  const [picked, pick] = useState<number | null>(null)
  const [detent, setDetent] = useState<Detent>(0)
  const [cover, setCover] = useState(260)
  const [broken, setBroken] = useState(false)
  const me = account.login?.id ?? 0
  const all = data ?? NOBODY, out = all.filter((f) => f.live), one = out.find((f) => f.id === picked) ?? null

  // The mountain they are on. It stays the same place while they move around on it.
  const lead = one ?? out.find((f) => here && isNear(f.live!.last, here)) ?? out[0]
  const [kept, keep] = useState<Spot | null>(null)
  const last = lead?.live?.last, want = !last ? here : kept && isNear(kept, last) ? kept : here && isNear(here, last) ? here : yours?.find((m) => isNear(m, last)) ?? { lat: Math.round(last.lat * 50) / 50, lon: Math.round(last.lon * 50) / 50, name: null }
  if (want && last && want !== kept) keep(want)
  const spot = useMemo<Spot | undefined>(() => want && { lat: want.lat, lon: want.lon, name: want.name }, [want?.lat, want?.lon, want?.name])
  const { data: mountain } = useMountain(spot), ground = useGround(spot)
  const { slopes } = useSlopes(mountain)
  const step = Math.floor(useNow() / 600_000) * 600_000
  const air = useMemo(() => airOf(mountain?.weather), [mountain?.weather?.code, mountain?.weather?.wind])
  const light = useMemo(() => under(lightAt(step, spot?.lat ?? 46, spot?.lon ?? 7.7), air), [step, spot, air])

  const there = out.filter((f) => spot && isNear(f.live!.last, spot))
  const members = useMemo<Member[]>(() => [
    ...there.map((f) => ({ id: f.id, username: f.username, stats: STATS, phase: f.live!.phase, last: f.live!.last })),
    ...(rec && fix && spot && isNear(fix, spot) ? [{ id: me, username: account.login!.username, stats: STATS, phase: 'unknown' as const, last: fix }] : []),
  ], [there.map((f) => f.live!.last.t).join(), fix, rec, spot])
  // Everyone with some room around them. The camera only flies when who it holds changes, not with every step they take.
  const around = useMemo(() => {
    const some = one ? [one] : there
    if (!some.length) return slopes.length ? slopes.slice(0, 12).flatMap((s) => s.lines).flatMap((l) => l.filter((_, i) => i % 5 === 0).map(([lat, lon]) => ({ lat, lon, alt: null }))) : spot ? [{ ...spot, alt: null }] : undefined
    const room = one ? 0.007 : 0.011
    return some.flatMap((f) => { const { lat, lon } = f.live!.last; return [[1, 0], [-1, 0], [0, 1.4], [0, -1.4]].map(([a, b]) => ({ lat: lat + a! * room, lon: lon + b! * room, alt: null })) })
  }, [one?.id, there.map((f) => f.id).join(), spot, out.length ? null : slopes])

  const on = (f: Friend) => { const s = f.live && slopeAt(f.live.last, slopes); return f.live!.phase === 'up' ? 'Going up' : s ? `On ${letterOf(s.name).title}` : f.live!.phase === 'down' ? 'Skiing down' : 'On the mountain' }
  const show = (id: number | null) => { tap(); pick(id); setDetent(0) }
  const flat = !!spot && (broken || ground === null)
  const far = one && fix ? whereabouts({ id: one.id, username: one.username, stats: STATS, phase: one.live!.phase, last: one.live!.last }, fix) : ''
  return (
    <View style={[styles.fill, { backgroundColor: light.haze }]}>
      {focused && <StatusBar style="light" />}
      {flat ? <><SkiMap ref={null} members={members} meId={me} selected={picked ?? 0} talkers={[]} legs={[]} focus={null} cursor={null} resort={mountain?.resort ?? null} satellite scene={sceneOf(spot)} inset={{ top: inset.top + 70, bottom: cover }} around={around} onSelect={show} /><Shade width={width} height={inset.top + 130} /></>
        : <Mountain full width={width} height={height} terrain={spot ? ground : matterhorn()} from={spot ? undefined : FROM_ZERMATT} light={light} air={focused ? air : null} figure="" scene={spot ? sceneOf(spot) : 'home'} resort={mountain?.resort} members={members} meId={me}
          around={around} top={inset.top + 76} bottom={cover} onSelect={(id) => (id === me ? router.push('/ride') : show(id))} onFail={() => setBroken(true)} />}
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: inset.top + 6 }]}>
        <View pointerEvents="none" style={styles.fill}>
          <T kind="title" color="#ffffff" accessibilityRole="header">Friends</T>
          {data && <T kind="small" color="#ffffff" numberOfLines={1}>{out.length ? `${out.length} out now${mountain?.resort?.name ?? spot?.name ? `, ${spot?.name ?? mountain!.resort!.name}` : ''}` : all.length ? 'Nobody is out right now' : 'Better together'}</T>}
        </View>
        <FloatingButton icon={{ ios: 'person.badge.plus', android: 'person_add' }} label="Join friends" onPress={() => router.push('/join')} />
      </View>
      <Panel detent={detent} onDetent={setDetent} onCover={setCover} foot={TABS + inset.bottom} head={
        !data ? <Message retry={error ? reload : undefined}>{error ?? 'Loading…'}</Message>
        : !all.length ? <>
          <T kind="heading">Ski a day together</T>
          <T dim>Start a day and send its code to a friend, or type in theirs. While you both ski you see each other here and can talk through your headphones.</T>
          <Button title="New ski day" kind="tinted" onPress={() => router.push('/new-day')} /><Button title="I have a code" kind="plain" onPress={() => router.push('/join')} />
        </>
        : one ? <>
          <View style={styles.line}>
            <Avatar size={52} text={initials(one.username)} />
            <View style={styles.fill}><T kind="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{one.username}</T><T kind="small" dim numberOfLines={2}>{[on(one), far, ago(one.live!.last.t)].filter(Boolean).join(', ')}</T></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Back to everyone" hitSlop={6} onPress={() => show(null)} style={styles.round}><Icon name={{ ios: 'xmark', android: 'close' }} size={22} /></Pressable>
          </View>
          <View style={styles.line}>
            {one.live!.last.alt !== null && <View><T kind="number" style={styles.number}>{metres(one.live!.last.alt)}</T><T kind="note" dim>metres high</T></View>}
            {one.live!.phase === 'down' && <View><T kind="number" style={styles.number}>{kmh(one.live!.last.speed ?? 0)}</T><T kind="note" dim>km/h</T></View>}
            <View style={styles.fill} /><Button title="Open the day" onPress={() => router.push(`/day/${one.live!.dayId}`)} />
          </View>
        </>
        : <>
          {out.length > 0 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.faces}>
            {out.map((f) => <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={`${f.username}, ${on(f)}. Fly there`} onPress={() => show(f.id)} style={({ pressed }) => [styles.face, pressed && styles.pressed]}>
              <Avatar size={58} text={initials(f.username)} /><T kind="strong" numberOfLines={1}>{f.username}</T><T kind="note" dim numberOfLines={1}>{on(f)}</T>
            </Pressable>)}
          </ScrollView>
            : <><T kind="heading">Your friends show up here when they ski</T><Button title="New ski day" kind="tinted" onPress={() => router.push('/new-day')} /></>}
        </>
      }>
        {all.length > 0 && <Group title="Your friends" inset={70}>
          {[...out, ...all.filter((f) => !f.live)].map((f) => <Row key={f.id} left={<Avatar text={initials(f.username)} />} title={f.username} detail={f.live ? `${on(f)}, ${ago(f.live.last.t)}` : `Last on ${date(f.days[0]!.startedAt)}${f.days[0]!.location ? `, ${f.days[0]!.location}` : ''}`} value={`${f.days.length} ${f.days.length === 1 ? 'day' : 'days'}`} valueDetail="together" chevron onPress={() => router.push(`/friends/${f.id}`)} />)}
        </Group>}
        {all.length > 0 && !!board.data?.length && <View style={styles.board}>
          <T kind="heading" accessibilityRole="header" style={styles.title}>Side by side</T>
          <Segments<Metric> options={METRICS.map(([k, l]) => [k, l])} value={metric} onChange={setMetric} />
          <Group note="All ski days so far, everyone's own.">
            {board.data.map((r) => <Lane key={r.id} name={r.id === me ? 'You' : r.username} me={r.id === me} share={r.value / (board.data![0]!.value || 1)} value={format(r.value)} />)}
          </Group>
        </View>}
      </Panel>
    </View>
  )
}
function Lane({ name, me, share, value }: { name: string; me: boolean; share: number; value: string }) {
  const c = useC()
  return (
    <View accessible style={styles.lane}>
      <View style={styles.row}><T kind={me ? 'strong' : 'body'} numberOfLines={1} style={styles.fill}>{name}</T><T style={styles.figure} dim={!me}>{value}</T></View>
      <View style={[styles.track, { backgroundColor: c.fill }]}><View style={[styles.bar, { width: `${Math.max(1, share * 100)}%`, backgroundColor: me ? c.accent : c.dim }]} /></View>
    </View>
  )
}
const styles = StyleSheet.create({
  fill: { flex: 1 }, pressed: { opacity: 0.6 }, top: { position: 'absolute', left: 0, right: 0, top: 0, paddingLeft: EDGE, paddingRight: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  strip: { marginHorizontal: -EDGE }, faces: { paddingHorizontal: EDGE, gap: 18 }, face: { alignItems: 'center', width: 96, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 16 }, round: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, number: { fontSize: 40, lineHeight: 42, fontVariant: ['tabular-nums'] },
  board: { gap: 12 }, title: { paddingHorizontal: 4 }, lane: { paddingHorizontal: 16, paddingVertical: 11, gap: 7 }, row: { flexDirection: 'row', gap: 12 }, figure: { fontVariant: ['tabular-nums'] }, track: { height: 5, borderRadius: 3, overflow: 'hidden' }, bar: { height: 5, borderRadius: 3 },
})
