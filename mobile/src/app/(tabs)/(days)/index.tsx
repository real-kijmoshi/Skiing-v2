import { useState } from 'react'
import { FlatList, Pressable, StyleSheet, View } from 'react-native'
import { router, useIsFocused } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { DaySummary } from '@shared/types'
import { useGet } from '../../../lib/api'
import { date, kmh, metres, runs } from '../../../lib/format'
import { recorder } from '../../../lib/recorder'
import { seasons } from '../../../lib/timeline'
import { useResort, useTrack } from '../../../lib/track'
import { Backdrop } from '../../../ui/Backdrop'
import { Button, Floating, FloatingButton, Icon, Message, T, tap, useC } from '../../../ui/parts'
import { Shade } from '../../../ui/Shade'
import { SkiMap } from '../../../ui/SkiMap'

const NONE: DaySummary = { id: 0, name: '', location: null, startedAt: 0, endedAt: 0, creatorId: 0, memberCount: 0, mine: { runs: 0, distance: 0, vertical: 0, maxSpeed: 0, skiTime: 0, jumps: 0, bestAir: 0 } }
const noop = () => {}

/** Your days on the mountain itself. Pick one below and the map flies there. */
export default function Logbook() {
  const c = useC()
  const inset = useSafeAreaInsets()
  const focused = useIsFocused()
  const { data, error, reload } = useGet<DaySummary[]>('/days')
  const [picked, setPicked] = useState(0)
  const [panel, setPanel] = useState(330)
  const { day: rec } = recorder.useValue()
  const days = [...(data ?? [])].sort((a, b) => b.startedAt - a.startedAt)
  const day = days.find((d) => d.id === picked) ?? days[0]
  const legs = useTrack(day ?? NONE)
  const resort = useResort(day?.id ?? 0, (day?.mine.distance ?? 0) > 0)
  const season = seasons(days)[0]
  const status = (d: DaySummary) => (rec?.dayId === d.id ? 'Tracking now' : d.endedAt ? date(d.startedAt) : 'Open')

  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      {focused && <StatusBar style="light" />}
      {day?.mine.distance ? <SkiMap ref={null} members={[]} meId={0} selected={0} talkers={[]} legs={legs ?? []} focus={null} cursor={null} resort={resort} satellite scene={day.id} inset={{ top: inset.top + 80, bottom: panel }} onSelect={noop} /> : <Backdrop />}
      <Shade />
      <View pointerEvents="box-none" style={[styles.top, { top: inset.top + 8 }]}>
        <View pointerEvents="none" style={styles.fill}>
          <T kind="display" accessibilityRole="header">Logbook</T>
          {season && <T kind="small" numberOfLines={1}>{season.days.length} {season.days.length === 1 ? 'day' : 'days'}, {metres(season.total.vertical)} m down in {season.name}</T>}
        </View>
        <FloatingButton icon={{ ios: 'person.badge.plus', android: 'person_add' }} label="Join friends" onPress={() => router.push('/join')} />
        <FloatingButton icon={{ ios: 'plus', android: 'add' }} label="New ski day" onPress={() => router.push('/new-day')} />
      </View>
      <View pointerEvents="box-none" onLayout={(e) => setPanel(Math.round(e.nativeEvent.layout.height))} style={[styles.bottom, { paddingBottom: inset.bottom + 68 }]}>
        {error && <Floating style={styles.message}><Message retry={reload}>{error}</Message></Floating>}
        {data?.length === 0 && <Floating style={styles.empty}><T kind="title">Your first ski day</T><T dim>Go to Record and tap Start. Your runs are drawn on the mountain here.</T><Button title="Go to Record" onPress={() => router.navigate('/record')} /></Floating>}
        {days.length > 1 && (
          <FlatList horizontal data={days} keyExtractor={(d) => String(d.id)} showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.stripContent}
            ListFooterComponent={<Pressable accessibilityRole="button" onPress={() => { tap(); router.push('/all-days') }}><Floating style={[styles.mini, styles.all]}><Icon name={{ ios: 'list.bullet', android: 'list' }} /><T kind="small" style={styles.bold}>All days</T></Floating></Pressable>}
            renderItem={({ item: d }) => (
              <Pressable accessibilityRole="button" accessibilityState={{ selected: d === day }} accessibilityLabel={`${d.name}, ${status(d)}, ${metres(d.mine.vertical)} metres down`} onPress={() => { tap(); setPicked(d.id) }}>
                <Floating style={[styles.mini, d === day && styles.on]}>
                  <T kind="small" numberOfLines={1} style={styles.bold}>{d.name}</T><T kind="note" dim>{status(d)}</T>
                  <T kind="heading" style={styles.tabular}>{metres(d.mine.vertical)} m</T>
                </Floating>
              </Pressable>
            )} />
        )}
        {day && (
          <Pressable accessibilityRole="button" accessibilityHint="Opens the ski day" accessibilityLabel={[`Open ${day.name}`, day.location, status(day), runs(day.mine.runs), `${metres(day.mine.vertical)} metres down`].filter(Boolean).join(', ')}
            onPress={() => { tap(); router.push(`/day/${day.id}`) }} style={({ pressed }) => [styles.side, pressed && styles.pressed]}>
            <Floating style={styles.card}>
              <View style={styles.row}>
                <View style={styles.fill}><T kind="title" numberOfLines={1}>{day.name}</T><T kind="small" dim numberOfLines={1}>{[day.location, status(day)].filter(Boolean).join(', ')}</T></View>
                <View style={[styles.go, { backgroundColor: c.accent }]}><Icon name={{ ios: 'arrow.right', android: 'arrow_forward' }} size={20} color={c.onAccent} /></View>
              </View>
              <View style={styles.row}>
                {([[metres(day.mine.vertical), 'metres down'], [String(day.mine.runs), day.mine.runs === 1 ? 'run' : 'runs'], [String(kmh(day.mine.maxSpeed)), 'km/h top']] as const).map(([v, unit]) => <View key={unit}><T kind="number">{v}</T><T kind="note" dim>{unit}</T></View>)}
              </View>
            </Floating>
          </Pressable>
        )}
      </View>
    </View>
  )
}
const styles = StyleSheet.create({
  page: { flex: 1 }, fill: { flex: 1 }, bold: { fontWeight: '600' }, tabular: { fontVariant: ['tabular-nums'], letterSpacing: -0.4 },
  top: { position: 'absolute', left: 20, right: 16, flexDirection: 'row', alignItems: 'flex-start', gap: 8 }, bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 10 },
  strip: { flexGrow: 0 }, stripContent: { paddingHorizontal: 12, gap: 8 }, mini: { width: 142, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 12, gap: 1 }, on: { borderColor: '#ffffff', borderWidth: 2, paddingHorizontal: 14, paddingVertical: 10 }, all: { flex: 1, width: 112, alignItems: 'center', justifyContent: 'center', gap: 6 },
  side: { paddingHorizontal: 12, width: '100%', maxWidth: 560, alignSelf: 'center' }, pressed: { opacity: 0.8 }, card: { borderRadius: 34, padding: 20, gap: 16 }, row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, go: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  message: { marginHorizontal: 12 }, empty: { marginHorizontal: 12, borderRadius: 34, padding: 22, gap: 12 },
})
