import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useIsFocused } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated'
import type { LeaderRow, Metric } from '@shared/types'
import { account } from '../../lib/account'
import { useGet } from '../../lib/api'
import { initials, km, kmh, metres } from '../../lib/format'
import { Avatar, Message, T, useC, Words } from '../../ui/parts'
import { Screen } from '../../ui/Screen'

const METRICS: [Metric, string, string, (v: number) => string][] = [
  ['vertical', 'Down', 'metres', metres], ['maxSpeed', 'Fast', 'km/h', (v) => String(kmh(v))], ['distance', 'Far', 'km', km], ['runs', 'Runs', 'runs', String], ['bestAir', 'Air', 'seconds', (v) => v.toFixed(2)],
]
const DEEP = 330

/** Everyone starts from the same ridge. Whoever hangs lowest has skied the most. */
export default function Friends() {
  const focused = useIsFocused()
  const c = useC()
  const [metric, setMetric] = useState<Metric>('vertical')
  const { data, error, reload } = useGet<LeaderRow[]>(`/leaderboard?metric=${metric}`)
  const [, , unit, format] = METRICS.find((m) => m[0] === metric)!
  const best = data?.[0]?.value || 1
  const me = account.login?.id
  return (
    <Screen refresh={reload} title="Friends">
      {focused && <StatusBar style="dark" />}
      <Words<Metric> options={METRICS.map(([id, label]) => [id, label])} value={metric} onChange={setMetric} />
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <Message>Nobody has skied yet. Press Start and be the first.</Message>}
      {!!data?.length && <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.drops}>
          <View style={[styles.ridge, { backgroundColor: c.text }]} />
          {data.map((r, i) => <Drop key={r.id} few={data.length < 4} row={r} me={r.id === me} at={i} share={r.value / best} value={format(r.value)} unit={unit} />)}
        </ScrollView>
        <T kind="note" dim>You and everyone you've shared a ski day with.</T>
      </>}
    </Screen>
  )
}

function Drop({ few, row, me, at, share, value, unit }: { few: boolean; row: LeaderRow; me: boolean; at: number; share: number; value: string; unit: string }) {
  const c = useC()
  const still = useReducedMotion()
  const long = 24 + share * (DEEP - 24)
  const h = useSharedValue(still ? long : 0)
  useEffect(() => { h.value = still ? long : withDelay(at * 70, withSpring(long, { damping: 15, stiffness: 90 })) }, [long])
  const line = useAnimatedStyle(() => ({ height: h.value }))
  return (
    <View accessible accessibilityLabel={`${at + 1}, ${me ? 'you' : row.username}, ${value} ${unit}`} style={[styles.drop, few && styles.wide]}>
      <Animated.View style={[styles.line, { backgroundColor: me ? c.accent : c.text }, line]} />
      <View style={styles.end}><Avatar text={initials(row.username)} me={me} size={52} /></View>
      <T kind="number" maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>{value}</T>
      <T kind="strong" numberOfLines={1}>{me ? 'You' : row.username}</T>
    </View>
  )
}
const styles = StyleSheet.create({
  bleed: { marginHorizontal: -24 }, drops: { minWidth: '100%', paddingHorizontal: 24, height: DEEP + 140 }, ridge: { position: 'absolute', left: 0, right: 0, top: 0, height: 2.5 },
  wide: { flexGrow: 1, flexShrink: 0 }, drop: { width: 118, alignItems: 'flex-start' }, line: { width: 12, marginLeft: 20 }, end: { marginTop: -14, marginBottom: 6 },
})
