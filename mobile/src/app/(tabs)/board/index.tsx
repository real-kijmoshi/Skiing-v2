import { useState } from 'react'
import { ScrollView, StyleSheet, Pressable, View } from 'react-native'
import type { LeaderRow, Metric } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { km, kmh, metres } from '../../../lib/format'
import { Message, T, tap, useC } from '../../../ui/parts'
import { Screen } from '../../../ui/Screen'
import { rounded } from '../../../ui/theme'

const METRICS: [Metric, string, (v: number) => string][] = [
  ['vertical', 'Vertical', (v) => `${metres(v)} m`], ['maxSpeed', 'Top speed', (v) => `${kmh(v)} km/h`],
  ['distance', 'Distance', (v) => `${km(v)} km`], ['runs', 'Runs', String], ['bestAir', 'Best air', (v) => `${v.toFixed(2)} s`],
]

export default function Board() {
  const c = useC()
  const [metric, setMetric] = useState<Metric>('vertical')
  const { data, error, reload } = useGet<LeaderRow[]>(`/leaderboard?metric=${metric}`)
  const format = METRICS.find((m) => m[0] === metric)![2]
  const me = account.login?.id
  return (
    <Screen refresh={reload}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chips}>
        {METRICS.map(([id, label]) => (
          <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: id === metric }} onPress={() => { tap(); setMetric(id) }}
            style={[styles.chip, { backgroundColor: id === metric ? c.text : c.fill }]}><T kind="small" color={id === metric ? c.bg : c.text} style={styles.strong}>{label}</T></Pressable>
        ))}
      </ScrollView>
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <Message>Nothing here yet. Track a run and it shows up.</Message>}
      {!!data?.length && <View style={[styles.card, { backgroundColor: c.card }]}>
        {data.map((r, i) => (
          <View key={r.id} accessible style={styles.row}>
            <View style={styles.line}>
              <T dim style={styles.rank}>{i + 1}</T>
              <T style={[styles.name, r.id === me && styles.strong]}>{r.username}{r.id === me && ' (you)'}</T>
              <T kind="strong" style={{ fontFamily: rounded, fontVariant: ['tabular-nums'] }}>{format(r.value)}</T>
            </View>
            <View style={[styles.track, { backgroundColor: c.fill }]}><View style={[styles.bar, { width: `${(r.value / data[0]!.value) * 100}%`, backgroundColor: r.id === me ? c.accent : c.dim }]} /></View>
          </View>
        ))}
      </View>}
      <T kind="note" dim style={styles.note}>You and everyone you've shared a ski day with.</T>
    </Screen>
  )
}
const styles = StyleSheet.create({
  bleed: { marginHorizontal: -16 }, chips: { paddingHorizontal: 16, gap: 8 }, chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' },
  card: { borderRadius: 20, borderCurve: 'continuous', paddingVertical: 8 }, row: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 }, line: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  rank: { minWidth: 22, fontVariant: ['tabular-nums'] }, name: { flex: 1 }, strong: { fontWeight: '600' }, track: { height: 6, borderRadius: 3, overflow: 'hidden' }, bar: { height: 6, borderRadius: 3 }, note: { paddingHorizontal: 16 },
})
