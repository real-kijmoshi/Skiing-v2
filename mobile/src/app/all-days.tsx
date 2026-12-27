import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import type { DaySummary } from '@shared/types'
import { useGet } from '../lib/api'
import { km, metres, runs, spoken } from '../lib/format'
import { recorder } from '../lib/recorder'
import { seasons } from '../lib/timeline'
import { useTrack } from '../lib/track'
import { Message, T, tap, useC } from '../ui/parts'
import { Sheet } from '../ui/Sheet'
import { TrackMap } from '../ui/TrackMap'

/** Every day by season, each with the line you drew that day. */
export default function AllDays() {
  const { data, error, reload } = useGet<DaySummary[]>('/days')
  return (
    <Sheet title="All ski days">
      {error && <Message retry={reload}>{error}</Message>}
      {data?.length === 0 && <Message>No ski days yet. Press Start on the first screen.</Message>}
      {seasons(data ?? []).map(({ name, days, total }) => (
        <View key={name} style={styles.season}>
          <View accessible accessibilityRole="header">
            <T kind="strong" dim>Winter {name}</T>
            <T kind="display" maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>{metres(total.vertical)}</T>
            <T kind="small" dim>metres down, {days.length} {days.length === 1 ? 'day' : 'days'}, {runs(total.runs)}, {km(total.distance)} km</T>
          </View>
          <View>{days.map((d) => <DayRow key={d.id} day={d} />)}</View>
        </View>
      ))}
    </Sheet>
  )
}

function DayRow({ day: d }: { day: DaySummary }) {
  const c = useC()
  const legs = useTrack(d)
  const { day: rec } = recorder.useValue()
  const at = new Date(d.startedAt)
  const status = rec?.dayId === d.id ? 'Tracking now' : d.endedAt ? null : 'Open'
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[d.name, d.location, status, at.toLocaleDateString([], { day: 'numeric', month: 'long' }), runs(d.mine.runs), `${spoken(d.mine.vertical)} metres down`].filter(Boolean).join(', ')}
      onPress={() => { tap(); router.back(); router.push(`/day/${d.id}`) }} style={({ pressed }) => [styles.row, { borderColor: c.line, opacity: pressed ? 0.5 : 1 }]}>
      <View style={styles.date}><T kind="heading" maxFontSizeMultiplier={1.1}>{at.getDate()}</T><T kind="note" dim maxFontSizeMultiplier={1.2}>{at.toLocaleDateString([], { month: 'short' })}</T></View>
      <View style={styles.main}>
        <T kind="strong" numberOfLines={2}>{d.name}</T>
        {(status || d.location) && <T kind="small" color={status ? c.accentText : c.dim} numberOfLines={1}>{status ?? d.location}</T>}
      </View>
      {d.mine.runs > 0 ? <><TrackMap legs={legs} size={52} /><View style={styles.right}><T kind="heading" maxFontSizeMultiplier={1.1}>{metres(d.mine.vertical)}</T><T kind="note" dim>{runs(d.mine.runs)}</T></View></> : <T kind="small" dim>No runs</T>}
    </Pressable>
  )
}
const styles = StyleSheet.create({
  season: { gap: 14 }, row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 76, borderTopWidth: 1 }, date: { width: 38 }, main: { flex: 1, gap: 2 }, right: { alignItems: 'flex-end', minWidth: 62 },
})
