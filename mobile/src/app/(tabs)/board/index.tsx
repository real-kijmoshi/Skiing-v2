import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import type { LeaderRow, Metric } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { initials, km, kmh, metres } from '../../../lib/format'
import { Avatar, Message, Segments, T, useC } from '../../../ui/parts'
import { Screen } from '../../../ui/Screen'

const METRICS: [Metric, string, (v: number) => string][] = [
  ['vertical', 'Vertical', (v) => `${metres(v)} m`], ['maxSpeed', 'Speed', (v) => `${kmh(v)} km/h`],
  ['distance', 'Distance', (v) => `${km(v)} km`], ['runs', 'Runs', String], ['bestAir', 'Air', (v) => `${v.toFixed(2)} s`],
]

export default function Friends() {
  const [metric, setMetric] = useState<Metric>('vertical')
  const { data, error, reload } = useGet<LeaderRow[]>(`/leaderboard?metric=${metric}`)
  const format = METRICS.find((m) => m[0] === metric)![2]
  const best = data?.[0]?.value || 1
  const c = useC()
  const me = account.login?.id
  return (
    <Screen refresh={reload}>
      <Segments<Metric> options={METRICS.map(([id, label]) => [id, label])} value={metric} onChange={setMetric} />
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <Message>Nothing here yet. Track a run to get on the list.</Message>}
      {!!data?.length && (
        <View style={styles.list}>
          {data.map((r, i) => (
            <View key={r.id} accessible accessibilityLabel={`${i + 1}, ${r.username}${r.id === me ? ', you' : ''}, ${format(r.value)}`} style={[styles.row, { backgroundColor: r.id === me ? c.fill : c.card }]}>
              <Avatar text={initials(r.username)} me={r.id === me} size={i ? 44 : 56} />
              <View style={styles.fill}>
                <View style={styles.line}><T kind="strong" numberOfLines={1} style={styles.fill}>{r.id === me ? 'You' : r.username}</T><T kind={i ? 'heading' : 'number'} style={styles.tabular}>{format(r.value)}</T></View>
                <View style={[styles.bar, { backgroundColor: c.fill }]}><View style={[styles.value, { width: `${Math.max(2, (r.value / best) * 100)}%`, backgroundColor: i ? '#8fb4e8' : '#ffffff' }]} /></View>
              </View>
            </View>
          ))}
          <T kind="note" dim style={styles.note}>You and everyone you've shared a ski day with.</T>
        </View>
      )}
    </Screen>
  )
}
const styles = StyleSheet.create({
  list: { gap: 10 }, row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 26, borderCurve: 'continuous' }, fill: { flex: 1 }, line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  value: { height: 6, borderRadius: 3 }, bar: { height: 6, borderRadius: 3, marginTop: 6 }, tabular: { fontVariant: ['tabular-nums'] }, note: { paddingHorizontal: 16 },
})
