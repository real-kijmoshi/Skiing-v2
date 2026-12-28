import { useMemo, useState } from 'react'
import { Pressable, Share, StyleSheet, useWindowDimensions, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { DaySummary } from '@shared/types'
import { useGet } from '../../lib/api'
import { date, kmh, metres, runs, spoken } from '../../lib/format'
import { feel } from '../../lib/haptics'
import { FROM_ZERMATT, matterhorn } from '../../lib/home'
import { lightAt } from '../../lib/light'
import { storyOf } from '../../lib/story'
import { seasonOf } from '../../lib/timeline'
import { places, useResort, useTerrain, useTrack } from '../../lib/track'
import { Heights } from '../../ui/Heights'
import { Icicles } from '../../ui/Icicles'
import { PISTE_COLORS } from '../../ui/map-types'
import { Mountain } from '../../ui/Mountain'
import { Button, Icon, Message, T, tap } from '../../ui/parts'
import { Sign } from '../../ui/Sign'
import { colorsIn, EDGE, Lit } from '../../ui/theme'

/** What the day was, told on the mountain itself: one thing at a time, from the top to the bottom. */
export default function Summary() {
  const id = Number(useLocalSearchParams<{ id: string }>().id)
  const { width, height } = useWindowDimensions()
  const inset = useSafeAreaInsets()
  const { data, error, reload } = useGet<DaySummary[]>('/days')
  const day = data?.find((d) => d.id === id)
  const skied = (day?.mine.runs ?? 0) > 0
  const legs = useTrack(day ?? { ...EMPTY, id: 0 })
  const resort = useResort(id, skied)
  const terrain = useTerrain(id, skied)
  const names = useMemo(() => places(legs ?? [], resort), [legs, resort])
  const [at, setAt] = useState(0)
  const [broken, setBroken] = useState(false)
  const story = useMemo(() => (day && data && (legs || !skied) ? storyOf(day, data, legs ?? [], names) : []), [day, data, legs, names])
  const page = story[Math.min(at, story.length - 1)]
  const leg = legs?.find((l) => l.id === page?.leg)
  const last = legs?.findLast((l) => l.kind === 'run')?.points.at(-1)
  // Each chapter has the light of its own hour.
  const t = leg?.startedAt ?? last?.t ?? day?.startedAt ?? Date.now()
  const light = useMemo(() => lightAt(t, last?.lat ?? 46, last?.lon ?? 7.7), [t, last?.lat])
  const c = useMemo(() => colorsIn(light), [light])
  const end = at >= story.length - 1
  const close = () => { feel.done(); if (router.canGoBack()) router.back(); else router.replace('/') }
  const go = (by: 1 | -1) => { if (by > 0 && end) return; if (by < 0 && !at) return; feel.drop(); setAt(at + by) }
  const share = () => void Share.share({ message: `${day!.name}${day!.location ? `, ${day!.location}` : ''}: ${metres(day!.mine.vertical)} metres down in ${runs(day!.mine.runs)}, up to ${kmh(day!.mine.maxSpeed)} km/h. Tracked with Piste.` }).catch(() => {})
  const season = (data ?? []).filter((d) => day && seasonOf(d.startedAt) === seasonOf(day.startedAt) && d.startedAt <= day.startedAt).sort((a, b) => b.startedAt - a.startedAt)
  const low = height < 700
  // The same for every chapter, so the camera only moves when the place does.
  const bottom = inset.bottom + (low ? 236 : 276)
  const place = leg && names.get(leg.id)

  if (!page || !day) return <Lit value={c}><View style={[styles.fill, styles.wait, { backgroundColor: c.bg }]}>{error && <Message retry={reload}>{error}</Message>}{(error || (data && !day)) && <Button kind="plain" title="Back to your days" onPress={() => router.replace('/')} />}</View></Lit>
  return (
    <Lit value={c}><View style={[styles.fill, { backgroundColor: c.bg }]}>
      <StatusBar style="light" />
      <Mountain width={width} height={height} terrain={skied ? (broken ? null : terrain) : matterhorn()} from={skied ? undefined : FROM_ZERMATT} light={light} figure={page.figure} label={`${spoken(page.figure)} ${page.unit}`} legs={legs ?? []} places={names} resort={resort}
        focus={page.leg} scene={skied ? `day${id}` : 'home'} top={inset.top + 60} bottom={bottom} creditAt={null} onSwipe={go} onFail={() => setBroken(true)} />
      <View pointerEvents="box-none" style={[styles.top, { top: inset.top + 4 }]}>
        <View pointerEvents="none" style={styles.fill}><T kind="strong" color={light.onSky} numberOfLines={1}>{day.name}</T><T kind="small" color={light.onSky}>{date(day.startedAt)}</T></View>
        {skied && !!terrain && !broken && <Pressable accessibilityRole="button" accessibilityLabel="Make a video of the day" onPress={() => { tap(); router.push(`/film/${id}`) }} style={styles.icon}><Icon name={{ ios: 'film', android: 'movie' }} size={22} color={light.onSky} /></Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel="Share this day" onPress={() => { tap(); share() }} style={styles.icon}><Icon name={{ ios: 'square.and.arrow.up', android: 'share' }} size={22} color={light.onSky} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => { tap(); close() }} style={styles.icon}><Icon name={{ ios: 'xmark', android: 'close' }} size={22} color={light.onSky} /></Pressable>
      </View>
      <View pointerEvents="box-none" style={[styles.bottom, { paddingBottom: inset.bottom + 14 }]}>
        <Animated.View key={page.id} entering={FadeInDown.duration(420).delay(120)} exiting={FadeOut.duration(120)} pointerEvents="none" style={styles.words}>
          <View style={[styles.unit, styles.side]}><T kind="strong">{page.unit}</T>{!!resort?.pistes.length && <T kind="note" style={styles.credit} maxFontSizeMultiplier={1}>© OpenStreetMap contributors</T>}</View>
          <View style={[styles.row, styles.side]}>
            {leg && <Sign size={52} label={place?.sign ?? (place ? place.name[0]! : String(leg.run!.n))} color={PISTE_COLORS[place?.difficulty ?? 'unknown']} />}
            <T kind="title" accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.fill}>{page.title}</T>
          </View>
          {page.id === 'height' && <Animated.View entering={FadeIn.duration(500).delay(250)}><Heights metres={day.mine.vertical} height={low ? 72 : 112} /></Animated.View>}
          {page.id === 'season' && <Animated.View entering={FadeIn.duration(500).delay(250)}><Icicles days={season} selected={id} height={low ? 44 : 84} /></Animated.View>}
          <T style={styles.side}>{page.text}</T>
        </Animated.View>
        <View style={[styles.actions, styles.side]}>
          <View accessible accessibilityLabel={`Page ${at + 1} of ${story.length}`} style={styles.dots}>{story.map((s, i) => <View key={s.id} style={[styles.dot, { backgroundColor: i <= at ? c.accent : c.line }]} />)}</View>
          <Button title={end ? 'Done' : 'Next'} style={styles.next} onPress={() => (end ? close() : go(1))} />
        </View>
      </View>
    </View></Lit>
  )
}
const EMPTY: DaySummary = { id: 0, name: '', location: null, startedAt: 0, endedAt: 0, creatorId: 0, memberCount: 0, mine: { runs: 0, distance: 0, vertical: 0, maxSpeed: 0, skiTime: 0, jumps: 0, bestAir: 0 } }
const styles = StyleSheet.create({
  fill: { flex: 1 }, wait: { padding: EDGE, justifyContent: 'center' }, top: { position: 'absolute', left: EDGE, right: 12, flexDirection: 'row' }, icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 16 }, words: { gap: 8 }, unit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, credit: { fontSize: 10, opacity: 0.75 }, side: { marginHorizontal: EDGE }, row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20 }, dots: { flexDirection: 'row', gap: 6, flex: 1 }, dot: { flex: 1, maxWidth: 34, height: 4 }, next: { minWidth: 148 },
})
