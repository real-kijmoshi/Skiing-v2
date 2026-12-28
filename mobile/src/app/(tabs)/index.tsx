import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { router, useIsFocused } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { middle, sameName } from '../../lib/slopes'
import type { DaySummary, Friend, Member } from '@shared/types'
import { account } from '../../lib/account'
import { useGet } from '../../lib/api'
import { ago, date, initials, metres, people, runs } from '../../lib/format'
import { FROM_ZERMATT, matterhorn } from '../../lib/home'
import { airOf, lightAt, under } from '../../lib/light'
import { clockIn, isNear, isNight, letterOf, offsetOf, place, sceneOf, skyOf, slopeAt, sunnyOf, turnOf, useGround, useMountain, useNow, useSlopes, useSpot } from '../../lib/place'
import { recorder } from '../../lib/recorder'
import { onSign } from '../../lib/track'
import type { MapHandle } from '../../ui/map-types'
import { PISTE_COLORS } from '../../ui/map-types'
import { Mountain, type Mark } from '../../ui/Mountain'
import { Avatar, Button, FloatingButton, Group, Icon, Message, Row, T, tap } from '../../ui/parts'
import { Panel, type Detent } from '../../ui/Panel'
import { RideBar } from '../../ui/RideBar'
import { Sign } from '../../ui/Sign'
import { Shade } from '../../ui/Sky'
import { SkiMap } from '../../ui/SkiMap'
import { EDGE, TABS } from '../../ui/theme'

const STATS = { runs: 0, distance: 0, vertical: 0, maxSpeed: 0, skiTime: 0, jumps: 0, bestAir: 0 }
const NOBODY: Friend[] = [], NO_DAYS: DaySummary[] = []

/** The mountain as it is right now: its light, its weather, who is out there, and what you know of it. */
export default function MountainTab() {
  const inset = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const focused = useIsFocused()
  const map = useRef<MapHandle>(null)
  const { spot, yours } = useSpot()
  const { data, failed } = useMountain(spot)
  const ground = useGround(spot)
  const { slope: open } = place.useValue()
  const { slopes, visits } = useSlopes(data)
  const friends = useGet<Friend[]>('/friends', 15_000).data ?? NOBODY
  const days = useGet<DaySummary[]>('/days').data ?? NO_DAYS
  const { day: rec, fix } = recorder.useValue()
  const [broken, setBroken] = useState(false)
  const [detent, setDetent] = useState<Detent>(0)
  const [panel, setCover] = useState(250)
  const now = useNow(), step = Math.floor(now / 600_000) * 600_000
  const me = account.login?.id ?? 0

  // Wherever a piste is picked, the mountain comes back into view above its sheet.
  useEffect(() => { if (open) setDetent(0) }, [open])
  const air = useMemo(() => airOf(data?.weather), [data?.weather?.code, data?.weather?.wind])
  const light = useMemo(() => under(lightAt(step, spot?.lat ?? 46, spot?.lon ?? 7.7), air), [step, spot, air])
  const chosen = useMemo(() => slopes.find((s) => open && sameName(s.name, open)), [slopes, open])
  const around = useMemo(() => {
    const some = chosen ? [chosen] : slopes.filter((s) => { const m = middle(s); return Math.hypot(m.lat - spot!.lat, (m.lon - spot!.lon) * 0.7) < 0.045 })
    const points = (some.length ? some : slopes).flatMap((s) => s.lines).flatMap((l) => l.map(([lat, lon]) => ({ lat, lon, alt: null })))
    return points.length ? points : undefined
  }, [slopes, chosen, spot])
  const marks = useMemo<Mark[]>(() => {
    // The pistes you know best come first, then the long ones.
    const worth = (s: (typeof slopes)[number]) => (visits.get(s.name)?.filter((v) => v.userId === me).length ?? 0) * 40 + s.lines.reduce((a, l) => a + l.length, 0)
    return (chosen ? [chosen] : [...slopes].sort((a, b) => worth(b) - worth(a)).slice(0, 40)).map((s) => ({ ...middle(s), alt: null, id: s.name, label: onSign(s.name).sign ?? s.name, color: PISTE_COLORS[s.difficulty] }))
  }, [slopes, visits, chosen, me])
  const out = friends.filter((f) => f.live && spot && isNear(f.live.last, spot))
  const members = useMemo<Member[]>(() => [
    ...out.map((f) => ({ id: f.id, username: f.username, stats: STATS, phase: f.live!.phase, last: f.live!.last })),
    ...(rec && fix && spot && isNear(fix, spot) ? [{ id: me, username: account.login!.username, stats: STATS, phase: 'unknown' as const, last: fix }] : []),
  ], [out.map((f) => f.live!.last.t).join(), fix, rec, spot])
  const sunny = useMemo(() => (ground && slopes.length ? sunnyOf(slopes, ground, step) : null), [ground, slopes, step])

  const turn = useMemo(() => (spot ? turnOf(spot, step) : null), [spot, step])
  const offset = spot ? offsetOf(spot, data) : 0
  const weather = data?.weather
  const mine = data?.visits.filter((v) => v.userId === me) ?? []
  const done = slopes.filter((s) => visits.get(s.name)?.some((v) => v.userId === me)).length
  const seen = new Set(data?.visits.map((v) => v.dayId))
  const here = days.filter((d) => seen.has(d.id)).sort((a, b) => b.startedAt - a.startedAt)
  const show = (name: string) => {
    tap()
    // With the sheet open, another tap on the mountain changes what is in it.
    const there = !!place.state.slope
    place.show(name)
    if (!there) router.push('/slope')
  }
  const flat = !!spot && (broken || ground === null)
  const cover = open ? height * 0.46 : panel
  const lead = out.length ? { text: `${out.slice(0, 2).map((f) => f.username).join(' and ')}${out.length > 2 ? ` and ${out.length - 2} more` : ''} ${out.length > 1 ? 'are' : 'is'} out there`, go: () => router.push(`/day/${out[0]!.live!.dayId}`) }
    : sunny?.list[0] ? { text: `${letterOf(sunny.list[0].slope.name).title} ${sunny.up ? `has sun until ${clockIn(sunny.list[0].to, offset)}` : `gets the first sun, ${clockIn(sunny.list[0].from, offset)}`}`, go: () => show(sunny.list[0]!.slope.name) } : null
  return (
    <View style={[styles.fill, { backgroundColor: light.haze }]}>
      {focused && <StatusBar style="light" />}
      {flat ? <><SkiMap ref={map} members={members} meId={me} selected={0} talkers={[]} legs={[]} focus={null} cursor={null} resort={data?.resort ?? null} satellite scene={sceneOf(spot)} inset={{ top: inset.top + 70, bottom: cover }} around={around} onSelect={() => {}} /><Shade width={width} height={inset.top + 130} /></>
        : <Mountain full width={width} height={height} terrain={spot ? ground : matterhorn()} from={spot ? undefined : FROM_ZERMATT} light={light} figure="" air={focused ? air : null} scene={spot ? sceneOf(spot) : 'home'} resort={data?.resort} members={members} meId={me}
          around={around ?? (spot && failed ? [{ ...spot, alt: null }] : undefined)} chosen={chosen?.lines} marks={marks} top={inset.top + 76} bottom={cover} onFocus={show} onSelect={(id) => { const f = out.find((o) => o.id === id); router.push(f ? `/day/${f.live!.dayId}` : '/ride') }}
          onTap={(near) => {
            let best = 26, hit: string | null = null
            for (const s of slopes) for (const l of s.lines) for (const [lat, lon] of l) { const d = near({ lat, lon }); if (d < best) { best = d; hit = s.name } }
            if (hit) show(hit)
          }} onFail={() => setBroken(true)} />}
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: inset.top + 6 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${spot?.name ?? data?.resort?.name ?? 'Mountain'}, choose another mountain`} onPress={() => { tap(); router.push('/places') }} style={({ pressed }) => [styles.fill, pressed && styles.pressed]}>
          <View style={styles.name}><T kind="title" color="#ffffff" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.shrink}>{spot?.name ?? data?.resort?.name ?? (spot ? 'Your mountain' : 'Piste')}</T><Icon name={{ ios: 'chevron.down', android: 'keyboard_arrow_down' }} size={18} color="#ffffff" /></View>
          {spot && <T kind="small" color="#ffffff" numberOfLines={1}>{[clockIn(now, offset), !weather && turn && `${turn.day ? 'sunset' : 'sunrise'} ${clockIn(turn.at, offset)}`, weather && `${Math.round(weather.temp)}° ${skyOf(weather.code)[0].toLowerCase()}`, weather && weather.fresh > 0 && `${weather.fresh} cm new`].filter(Boolean).join(', ')}</T>}
        </Pressable>
        <FloatingButton icon={{ ios: 'magnifyingglass', android: 'search' }} label="Search pistes and lifts" onPress={() => router.push('/pistes')} />
      </View>
      <Panel detent={detent} onDetent={setDetent} onCover={setCover} foot={TABS + inset.bottom} head={<>
        {rec ? <RideBar solid /> : <Button title="Start skiing" accessibilityLabel="Start skiing" icon={{ ios: 'figure.skiing.downhill', android: 'downhill_skiing' }} onPress={() => router.push('/ride?go=1')} />}
        {lead && <Pressable accessibilityRole="button" onPress={() => { tap(); lead.go() }} style={({ pressed }) => [styles.lead, pressed && styles.pressed]}>
          {out.length ? <View style={styles.faces}>{out.slice(0, 3).map((f, i) => <View key={f.id} style={i > 0 && styles.face}><Avatar size={30} text={initials(f.username)} /></View>)}</View> : <Icon name={{ ios: 'sun.max.fill', android: 'sunny' }} size={20} color="#ffd12e" />}
          <T style={styles.fill} numberOfLines={1}>{lead.text}</T><Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} size={13} />
        </Pressable>}
      </>}>
        {failed && !data && <Message>No connection to your server. The mountain comes back when you have signal.</Message>}
        {out.length > 0 && <Group title="Out there now" inset={70}>
          {out.map((f) => {
              const on = slopeAt(f.live!.last, slopes)
              return <Row key={f.id} left={<Avatar text={initials(f.username)} />} title={f.username} detail={`${f.live!.phase === 'up' ? 'Going up' : on ? `On ${on.name}` : 'On the mountain'}, ${ago(f.live!.last.t)}`} value={f.live!.last.alt === null ? undefined : `${metres(f.live!.last.alt)} m`} chevron onPress={() => router.push(`/day/${f.live!.dayId}`)} />
            })}
          </Group>}
        {weather && <Group title="Up there" note={`At ${metres(weather.elevation)} m. Weather by Open-Meteo.com`}>
            <View style={styles.weather}>
              <T kind="number">{Math.round(weather.temp)}°</T>
              <View style={styles.fill}><T kind="strong">{skyOf(weather.code)[0]}</T><T kind="small" dim>{Math.round(weather.wind * 3.6)} km/h wind, gusts {Math.round(weather.gusts * 3.6)}</T></View>
              <View style={styles.snow}><T kind="number">{weather.fresh}</T><T kind="note" dim>cm new snow</T></View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hours}>
            {weather.hours.map((h) => { const [word, icon] = skyOf(h.code, isNight(spot!, h.t)); return <View key={h.t} accessible accessibilityLabel={`${clockIn(h.t, offset)}, ${word}, ${Math.round(h.temp)} degrees`} style={styles.hour}><T kind="note" dim>{clockIn(h.t, offset).replace(':00', '')}</T><Icon name={icon} size={20} /><T kind="small">{Math.round(h.temp)}°</T></View> })}
            </ScrollView>
          {turn && <Row title={turn.day ? 'Sunset' : 'Sunrise'} value={clockIn(turn.at, offset)} />}
          {weather.coming > 0 && <Row title={`${weather.coming} cm more by this time tomorrow`} />}
          </Group>}
        {!!sunny?.list.length && <Group title={sunny.up ? 'In the sun now' : 'First in the sun'} inset={66}>
          {sunny.list.slice(0, 3).map(({ slope: s, from, to }) => <Row key={s.name} left={<Sign size={38} label={letterOf(s.name).sign} color={PISTE_COLORS[s.difficulty]} />} title={letterOf(s.name).title} value={sunny.up ? `until ${clockIn(to, offset)}` : `from ${clockIn(from, offset)}`} chevron onPress={() => show(s.name)} />)}
          </Group>}
        {slopes.length > 0 && <Group title="Pistes and lifts">
            <Row title={done ? `${done} of ${slopes.length} pistes skied` : `${slopes.length} pistes to discover`} detail={data?.resort?.lifts.length ? 'Search, or see what you have left' : undefined} chevron onPress={() => router.push('/pistes')} />
          </Group>}
        {here.length > 0 && <Group title="Your days here" note={`${runs(mine.length)}, ${metres(mine.reduce((a, v) => a + v.vertical, 0))} metres down on this mountain.`}>
          {here.slice(0, 3).map((d) => <Row key={d.id} title={d.name} detail={`${date(d.startedAt)}${d.memberCount > 1 ? `, ${people(d.memberCount)}` : ''}`} value={`${metres(d.mine.vertical)} m`} valueDetail={runs(d.mine.runs)} chevron onPress={() => router.push(`/day/${d.id}`)} />)}
          {here.length > 3 && <Row title={`All ${here.length} days`} chevron onPress={() => router.navigate('/logbook')} />}
          </Group>}
        {data && !here.length && <T dim>{yours?.length ? 'You haven’t skied here yet. Turn it, tap a piste, and look around.' : 'You can look around before you ski. Turn the mountain, tap a piste, or pick another one at the top.'}</T>}
      </Panel>
    </View>
  )
}
const styles = StyleSheet.create({
  fill: { flex: 1 }, shrink: { flexShrink: 1 }, pressed: { opacity: 0.6 },
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingLeft: EDGE, paddingRight: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 10 }, name: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lead: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34 }, faces: { flexDirection: 'row' }, face: { marginLeft: -9 },
  weather: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 }, snow: { alignItems: 'flex-end' }, hours: { paddingHorizontal: 8, paddingVertical: 12 }, hour: { width: 52, alignItems: 'center', gap: 6 },
})
