import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import type { DaySummary } from '@shared/types'
import { date, metres } from '../lib/format'
import { seasonOf } from '../lib/timeline'
import { T, tap, useC } from './parts'

const H = 74
/** Every ski day hangs from one line, as long as you skied down. Newest on the left. */
export function Icicles({ days, selected, onSelect }: { days: DaySummary[]; selected: number; onSelect: (id: number) => void }) {
  const c = useC()
  const [width, setWidth] = useState(0)
  const most = Math.max(...days.map((d) => d.mine.vertical), 1)
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} contentContainerStyle={[styles.row, { minWidth: width }]}>
      <View style={[styles.line, { backgroundColor: c.text }]} />
      {days.map((d, i) => {
        const on = d.id === selected, first = i === 0 || seasonOf(days[i - 1]!.startedAt) !== seasonOf(d.startedAt)
        return (
          <Pressable key={d.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${d.name}, ${date(d.startedAt)}, ${metres(d.mine.vertical)} metres down`}
            onPress={() => { tap(); onSelect(d.id) }} style={[styles.day, first && i > 0 && styles.gap]}>
            <View style={[styles.ice, { height: 8 + (d.mine.vertical / most) * (H - 8), backgroundColor: on ? c.accent : c.text, opacity: on ? 1 : 0.3 }]} />
            {first && <T kind="note" dim style={styles.season}>{seasonOf(d.startedAt)}</T>}
          </Pressable>
        )
      })}
    </ScrollView>
  )
}
const styles = StyleSheet.create({
  row: { height: H + 24, paddingHorizontal: 24 }, line: { position: 'absolute', left: 24, right: 24, top: 0, height: 2.5 },
  day: { width: 26, height: H + 24, alignItems: 'flex-start' }, gap: { marginLeft: 40 }, ice: { width: 18, borderBottomLeftRadius: 9, borderBottomRightRadius: 9 }, season: { position: 'absolute', left: 0, bottom: 2, width: 70 },
})
