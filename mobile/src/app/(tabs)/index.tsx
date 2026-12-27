import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { router, useFocusEffect, useIsFocused } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { DaySummary } from '@shared/types'
import { useGet } from '../../lib/api'
import { clock, date, kmh, metres, runs, spoken } from '../../lib/format'
import { feel } from '../../lib/haptics'
import { FROM_ZERMATT, matterhorn } from '../../lib/home'
import { lightAt } from '../../lib/light'
import { mood } from '../../lib/mood'
import { recorder } from '../../lib/recorder'
import { places, preload, useResort, useTerrain, useTrack } from '../../lib/track'
import { Icicles } from '../../ui/Icicles'
import type { MapHandle } from '../../ui/map-types'
import { Mountain } from '../../ui/Mountain'
import { Button, Icon, T, tap } from '../../ui/parts'
import { SkiMap } from '../../ui/SkiMap'
import { colorsIn, EDGE, Lit } from '../../ui/theme'

const NONE: DaySummary = { id: 0, name: '', location: null, startedAt: 0, endedAt: 0, creatorId: 0, memberCount: 0, mine: { runs: 0, distance: 0, vertical: 0, maxSpeed: 0, skiTime: 0, jumps: 0, bestAir: 0 } }

/** A day is a mountain with your metres behind it, in the light of your last run. */
export default function Days() {
  const inset = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const focused = useIsFocused()
  const { data, error, reload } = useGet<DaySummary[]>('/days')
  const [broken, setBroken] = useState(false)
  const [picked, setPicked] = useState(0)
  const map = useRef<MapHandle>(null)
  const { day: rec } = recorder.useValue()
  const days = [...(data ?? [])].sort((a, b) => b.startedAt - a.startedAt)
  const at = Math.max(0, days.findIndex((d) => d.id === picked))
  const day = days[at] ?? NONE
  const skied = day.mine.distance > 0
  const legs = useTrack(day)
  const resort = useResort(day.id, skied)
  const terrain = useTerrain(day.id, skied)
  const names = useMemo(() => places(legs ?? [], resort), [legs, resort])
  const last = legs?.findLast((l) => l.kind === 'run')?.points.at(-1) ?? legs?.at(-1)?.points.at(-1)
  // The page changes its light together with the mountain. Until a track is here, the old light stays.
  const [lit, setLit] = useState(() => lightAt(Date.now(), 46, 7.7))
  const known = !skied || !!legs
  const own = useMemo(() => (known ? lightAt(last?.t ?? (day.id ? day.startedAt : Date.now()), last?.lat ?? 46, last?.lon ?? 7.7) : null), [known, last?.t, day.id])
  const colors = useMemo(() => colorsIn(lit), [lit])
  useEffect(() => { mood.paint(colors) }, [colors])
  useFocusEffect(() => { mood.paint(colors) })
  // The days next to this one are ready before you get there.
  useEffect(() => { for (const d of [days[at - 1], days[at + 1]]) if (d && d.mine.distance > 0) preload(d) }, [day.id, days.length])

  const status = rec?.dayId === day.id ? 'Tracking now' : last ? `${date(last.t)}, ${clock(last.t)}` : date(day.startedAt)
  // Without elevation the ordinary map takes over.
  const flat = skied && (broken || terrain === null)
  const ice = height < 700 ? 44 : 74
  const bar = inset.bottom + 100
  const bottom = bar + (days.length ? ice + 24 + 18 + 70 : 150)
  const step = (by: 1 | -1) => { const next = days[at + by]; if (next) { feel.tick(); setPicked(next.id) } }
  const open = () => { tap(); router.push(`/day/${day.id}`) }
  return (
    <Lit value={colors}>
      <View style={[styles.page, { backgroundColor: colors.bg }]}>
        {focused && <StatusBar style="light" />}
        {flat ? <View style={{ height: height - bottom + 40, overflow: 'hidden' }}><SkiMap ref={map} members={[]} meId={0} selected={0} talkers={[]} legs={legs ?? []} focus={null} cursor={null} resort={resort} satellite scene={day.id} inset={{ top: inset.top + 66, bottom: 20 }} onSelect={() => {}} /></View> : <Mountain width={width} height={height} terrain={skied ? terrain : matterhorn()} from={skied ? undefined : FROM_ZERMATT} light={own ?? lit} scene={skied ? `day${day.id}` : 'home'}
          figure={skied ? day.mine.vertical : day.id ? 0 : 'Piste'} label={skied ? `${spoken(day.mine.vertical)} metres down` : undefined} legs={skied ? legs ?? [] : []} places={names} resort={resort}
          top={inset.top + 60} bottom={bottom + 16} onSwipe={days.length > 1 ? step : undefined} onLight={setLit} onFail={() => setBroken(true)} />}
        <View pointerEvents="box-none" style={[styles.top, { top: inset.top + 4 }]}>
          <View pointerEvents="none" style={styles.fill}>
            {day.id > 0 && <><T kind="strong" color={lit.onSky} numberOfLines={1}>{day.location ?? resort?.name ?? 'On the mountain'}</T><T kind="small" color={lit.onSky} numberOfLines={1}>{status}</T></>}
          </View>
          {([['person.badge.plus', 'person_add', 'Join friends', '/join'], ['plus', 'add', 'New ski day', '/new-day'], ['list.bullet', 'list', 'All ski days', '/all-days']] as const).map(([ios, android, label, to]) => (
            <Pressable key={to} accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); router.push(to) }} style={({ pressed }) => [styles.icon, pressed && styles.pressed]}><Icon name={{ ios, android }} size={22} color={lit.onSky} /></Pressable>
          ))}
        </View>
        <View pointerEvents="box-none" style={[styles.bottom, { bottom: bar }]}>
          {error && <View style={styles.side}><T>{error}</T><Button kind="plain" title="Try again" onPress={reload} /></View>}
          {data && !days.length && <View style={[styles.side, styles.words]}><T kind="title">Your first mountain is waiting</T><T>Press Start at the top of a lift. The metres you ski will stand behind the mountain you skied them on.</T></View>}
          {day.id > 0 && (
            <Pressable accessibilityRole="button" accessibilityLabel={`Open ${day.name}`} accessibilityHint={`${runs(day.mine.runs)}, top speed ${kmh(day.mine.maxSpeed)} km/h`} onPress={open} style={({ pressed }) => [styles.side, styles.row, pressed && styles.pressed]}>
              <Animated.View key={day.id} entering={FadeIn.duration(280)} exiting={FadeOut.duration(90)} style={styles.fill}>
                <T kind="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{day.name}</T>
                <T kind="small" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{day.mine.runs ? <>{flat && `${metres(day.mine.vertical)} `}metres down, {runs(day.mine.runs)}, up to {kmh(day.mine.maxSpeed)} km/h</> : day.endedAt ? 'No runs that day' : 'No runs yet'}</T>
              </Animated.View>
              <Icon name={{ ios: 'arrow.right', android: 'arrow_forward' }} size={26} color={colors.text} />
            </Pressable>
          )}
          {days.length > 0 && <Icicles days={days} selected={day.id} height={ice} onSelect={setPicked} />}
        </View>
      </View>
    </Lit>
  )
}
const styles = StyleSheet.create({
  page: { flex: 1 }, fill: { flex: 1 }, top: { position: 'absolute', left: EDGE, right: 12, flexDirection: 'row', alignItems: 'flex-start' }, icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, words: { gap: 6 },
  bottom: { position: 'absolute', left: 0, right: 0, gap: 18 }, side: { paddingHorizontal: EDGE }, row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 66 }, pressed: { opacity: 0.6 },
})
