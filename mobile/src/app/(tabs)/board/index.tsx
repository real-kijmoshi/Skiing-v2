import { useState } from 'react'
import { StyleSheet } from 'react-native'
import type { LeaderRow, Metric } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { initials, km, kmh, metres } from '../../../lib/format'
import { Avatar, Group, Message, Row, Segments, T } from '../../../ui/parts'
import { Screen } from '../../../ui/Screen'

const METRICS: [Metric, string, (v: number) => string][] = [
  ['vertical', 'Vertical', (v) => `${metres(v)} m`], ['maxSpeed', 'Speed', (v) => `${kmh(v)} km/h`],
  ['distance', 'Distance', (v) => `${km(v)} km`], ['runs', 'Runs', String], ['bestAir', 'Air', (v) => `${v.toFixed(2)} s`],
]

export default function Friends() {
  const [metric, setMetric] = useState<Metric>('vertical')
  const { data, error, reload } = useGet<LeaderRow[]>(`/leaderboard?metric=${metric}`)
  const format = METRICS.find((m) => m[0] === metric)![2]
  const me = account.login?.id
  return (
    <Screen refresh={reload}>
      <Segments<Metric> options={METRICS.map(([id, label]) => [id, label])} value={metric} onChange={setMetric} />
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <Message>Nothing here yet. Track a run to get on the list.</Message>}
      {!!data?.length && (
        <Group note="You and everyone you've shared a ski day with.">
          {data.map((r, i) => <Row key={r.id} title={r.id === me ? `${r.username} (you)` : r.username} value={format(r.value)}
            left={<><T dim style={styles.place}>{i + 1}</T><Avatar text={initials(r.username)} me={r.id === me} size={36} /></>} />)}
        </Group>
      )}
    </Screen>
  )
}
const styles = StyleSheet.create({ place: { width: 18, textAlign: 'center', fontVariant: ['tabular-nums'] } })
