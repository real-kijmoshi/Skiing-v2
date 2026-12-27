import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { router, useFocusEffect, useIsFocused } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { DaySummary } from '@shared/types'
import { useGet } from '../../lib/api'
import { clock, date, kmh, metres, runs } from '../../lib/format'
import { FROM_ZERMATT, matterhorn } from '../../lib/home'
import { lightAt } from '../../lib/light'
import { mood } from '../../lib/mood'
import { recorder } from '../../lib/recorder'
import { places, useResort, useTerrain, useTrack } from '../../lib/track'
import { Icicles } from '../../ui/Icicles'
import type { MapHandle } from '../../ui/map-types'
import { Mountain } from '../../ui/Mountain'
import { Button, Icon, T, tap } from '../../ui/parts'
import { SkiMap } from '../../ui/SkiMap'
import { colorsIn, Lit } from '../../ui/theme'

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
  const day = days.find((d) => d.id === picked) ?? days[0] ?? NONE
  const skied = day.mine.distance > 0
  const legs = useTrack(day)
  const resort = useResort(day.id, skied)
  const terrain = useTerrain(day.id, skied)
  const names = useMemo(() => places(legs ?? [], resort), [legs, resort])
  const last = legs?.findLast((l) => l.kind === 'run')?.points.at(-1) ?? legs?.at(-1)?.points.at(-1)
  const light = useMemo(() => lightAt(last?.t ?? Date.now(), last?.lat ?? 46, last?.lon ?? 7.7), [last?.t])
  const colors = useMemo(() => colorsIn(light), [light])
  useEffect(() => { mood.paint(colors) }, [colors])
  useFocusEffect(() => { mood.paint(colors) })

  const status = rec?.dayId === day.id ? 'Tracking now' : last ? `${date(last.t)}, ${clock(last.t)}` : date(day.startedAt)
  // Without elevation the ordinary map takes over.
  const flat = skied && (broken || terrain === null)
  const bottom = inset.bottom + (days.length ? 306 : 250)
  return (
    <Lit value={colors}>
      <View style={[styles.page, { backgroundColor: colors.bg }]}>
        {focused && <StatusBar style="light" />}
        {flat ? <View style={{ height: height - bottom + 40, overflow: 'hidden' }}><SkiMap ref={map} members={[]} meId={0} selected={0} talkers={[]} legs={legs ?? []} focus={null} cursor={null} resort={resort} satellite scene={day.id} inset={{ top: inset.top + 66, bottom: 20 }} onSelect={() => {}} /></View> : <Mountain width={width} height={height} terrain={skied ? terrain : matterhorn()} from={skied ? undefined : FROM_ZERMATT} light={light} scene={skied ? day.id : 'home'}
          figure={skied ? metres(day.mine.vertical) : 'Piste'} label={skied ? `${metres(day.mine.vertical)} metres down` : undefined} legs={skied ? legs ?? [] : []} places={names} resort={resort}
          top={inset.top + 66} bottom={bottom} credit={bottom - 30} onFail={() => setBroken(true)} />}
        <View pointerEvents="box-none" style={[styles.top, { top: inset.top + 6 }]}>
          <View pointerEvents="none" style={styles.fill}>
            {day.id > 0 && <><T kind="strong" color={light.onSky} numberOfLines={1}>{day.location ?? resort?.name ?? 'On the mountain'}</T><T kind="small" color={light.onSky} numberOfLines={1}>{status}</T></>}
          </View>
          {([['person.badge.plus', 'person_add', 'Join friends', '/join'], ['plus', 'add', 'New ski day', '/new-day'], ['list.bullet', 'list', 'All ski days', '/all-days']] as const).map(([ios, android, label, to]) => (
            <Pressable key={to} accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); router.push(to) }} style={styles.icon}><Icon name={{ ios, android }} size={22} color={light.onSky} /></Pressable>
          ))}
        </View>
        <View pointerEvents="box-none" style={[styles.bottom, { bottom: inset.bottom + 96 }]}>
          {error && <View style={styles.side}><T>{error}</T><Button kind="plain" title="Try again" onPress={reload} /></View>}
          {data && !days.length && <View style={styles.side}><T kind="title">Your first mountain is waiting</T><T>Press Start at the top of a lift. The metres you ski will stand behind the mountain you skied them on.</T></View>}
          {day.id > 0 && (
            <Pressable accessibilityRole="button" accessibilityLabel={`Open ${day.name}`} accessibilityHint={`${runs(day.mine.runs)}, top speed ${kmh(day.mine.maxSpeed)} km/h`} onPress={() => { tap(); router.push(`/day/${day.id}`) }}
              style={({ pressed }) => [styles.side, styles.row, pressed && styles.pressed]}>
              <View style={styles.fill}><T kind="title" numberOfLines={1}>{day.name}</T><T kind="small" numberOfLines={1}>{flat && `${metres(day.mine.vertical)} `}metres down in {runs(day.mine.runs)}, {kmh(day.mine.maxSpeed)} km/h at the fastest</T></View>
              <Icon name={{ ios: 'arrow.right', android: 'arrow_forward' }} size={26} color={colors.text} />
            </Pressable>
          )}
          {days.length > 0 && <Icicles days={days} selected={day.id} onSelect={setPicked} />}
        </View>
      </View>
    </Lit>
  )
}
const styles = StyleSheet.create({
  page: { flex: 1 }, fill: { flex: 1 }, top: { position: 'absolute', left: 24, right: 12, flexDirection: 'row', alignItems: 'flex-start' }, icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bottom: { position: 'absolute', left: 0, right: 0, gap: 16 }, side: { paddingHorizontal: 24 }, row: { flexDirection: 'row', alignItems: 'center', gap: 16 }, pressed: { opacity: 0.6 },
})
