import { useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, { ZoomIn } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { LeaderRow, Metric } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { initials, km, kmh, metres } from '../../../lib/format'
import { lightAt } from '../../../lib/mountain'
import { Avatar, Group, Message, Row, T, tap } from '../../../ui/parts'
import { Scene } from '../../../ui/Scene'
import { SceneScroll } from '../../../ui/SceneScroll'

const METRICS: [Metric, string, (v: number) => string][] = [
  ['vertical', 'Vertical', (v) => `${metres(v)} m`], ['maxSpeed', 'Top speed', (v) => `${kmh(v)} km/h`],
  ['distance', 'Distance', (v) => `${km(v)} km`], ['runs', 'Runs', String], ['bestAir', 'Best air', (v) => `${v.toFixed(2)} s`],
]
/** Second, first, third: the order of a podium. */
const PLACES = [[1, 0.2], [0, 0.5], [2, 0.8]] as const

export default function Board() {
  const [metric, setMetric] = useState<Metric>('vertical')
  const { data, error, reload } = useGet<LeaderRow[]>(`/leaderboard?metric=${metric}`)
  const { width, height } = useWindowDimensions()
  const inset = useSafeAreaInsets()
  const light = lightAt(Date.now())
  const format = METRICS.find((m) => m[0] === metric)![2]
  const me = account.login?.id
  const hero = Math.round(Math.min(680, height * 0.74))
  const best = data?.[0]?.value || 1
  // Each peak is as high above the trees as its share of the best result.
  const top = useMemo(() => PLACES.flatMap(([i, x]) => {
    const row = data?.[i]
    return row ? [{ row, x: x * width, y: hero * (0.86 - 0.37 * (row.value / best)) }] : []
  }), [data, width, hero, best])
  const peaks = useMemo(() => (top.length ? top.map(({ x, y }) => ({ x, y })) : undefined), [top])
  return (
    <SceneScroll light={light} height={hero} refresh={reload}
      scene={(w) => <Scene width={w} height={hero} seed={METRICS.findIndex((m) => m[0] === metric) * 13 + 5} light={light} peaks={peaks} steep={2.1} summit={0.4} />}
      over={<>
        <View style={{ paddingTop: inset.top + 14, gap: 12 }}>
          <T kind="display" color="#fff" accessibilityRole="header">Who's on top</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
            {METRICS.map(([id, label]) => (
              <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: id === metric }} onPress={() => { tap(); setMetric(id) }}
                style={[styles.chip, { backgroundColor: id === metric ? '#ffffff' : 'rgba(5,20,60,0.35)' }]}><T kind="small" color={id === metric ? '#0c1c3a' : '#ffffff'} style={styles.strong}>{label}</T></Pressable>
            ))}
          </ScrollView>
        </View>
        {top.map(({ row, x, y }) => (
          <Animated.View key={`${metric}${row.id}`} entering={ZoomIn.springify().damping(13)} accessible style={[styles.person, { left: x - 60, top: y - 118, height: 116 }]}>
            <Avatar text={initials(row.username)} me={row.id === me} size={row === data![0] ? 58 : 48} />
            <View style={styles.label}><T kind="note" color="#fff" numberOfLines={1} style={styles.strong}>{row.id === me ? 'You' : row.username}</T><T color="#fff" style={styles.value} kind="number">{format(row.value)}</T></View>
          </Animated.View>
        ))}
      </>}>
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <Message>No peaks yet. Track a run and yours rises here.</Message>}
      {data && data.length > 3 && <Group>{data.slice(3).map((r, i) => <Row key={r.id} title={r.id === me ? `${r.username} (you)` : r.username} value={format(r.value)} left={<T dim>{i + 4}</T>} />)}</Group>}
      <T kind="note" dim>You and everyone you've shared a ski day with.</T>
    </SceneScroll>
  )
}
const styles = StyleSheet.create({
  bleed: { marginHorizontal: -20, flexGrow: 0 }, chips: { paddingHorizontal: 20, gap: 8 }, chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' }, strong: { fontWeight: '600' },
  person: { position: 'absolute', width: 120, alignItems: 'center', justifyContent: 'flex-end' }, label: { alignItems: 'center', backgroundColor: 'rgba(8,24,64,0.86)', borderRadius: 14, borderCurve: 'continuous', paddingHorizontal: 12, paddingVertical: 5, marginTop: 6 }, value: { fontSize: 24, lineHeight: 25 },
})
