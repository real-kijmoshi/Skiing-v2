import { Pressable, StyleSheet, View } from 'react-native'
import { clock, km, kmh, metres } from '../lib/format'
import type { Leg } from '../lib/timeline'
import type { Place } from '../lib/track'
import { PISTE_COLORS } from './map-types'
import { Icon, T, tap, useC } from './parts'

const span = (ms: number) => { const m = Math.max(1, Math.round(ms / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }

/** Runs and lifts in the order they happened. Tapping one shows it alone on the map. */
export function Timeline({ legs, places, focus, onFocus }: { legs: Leg[]; places: Map<string, Place>; focus: string | null; onFocus: (id: string | null) => void }) {
  const c = useC()
  return (
    <View style={styles.list}>
      {legs.map((l) => {
        const on = l.id === focus
        const { run } = l
        const place = places.get(l.id)
        const title = place?.name ?? (run ? `Run ${run.n}` : l.kind === 'lift' ? 'Lift' : 'Break')
        const took = span(l.endedAt - l.startedAt)
        const about = run ? [place && `Run ${run.n}`, clock(l.startedAt), `${km(run.distance)} km`, took] : [clock(l.startedAt), took]
        return (
          <Pressable key={l.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityHint="Shows it on the map"
            accessibilityLabel={[title, place?.difficulty && `${place.difficulty} piste`, ...about, run ? `${metres(run.vertical)} metres down, ${kmh(run.maxSpeed)} km/h top speed` : l.gain ? `${metres(l.gain)} metres up` : null].filter(Boolean).join(', ')}
            onPress={() => { tap(); onFocus(on ? null : l.id) }} style={({ pressed }) => [styles.row, (on || pressed) && { backgroundColor: c.fill }]}>
            <View style={styles.mark}>
              {run ? <View style={[styles.piste, { backgroundColor: PISTE_COLORS[place?.difficulty ?? 'unknown'], borderColor: c.dim }]} />
                : <Icon size={14} color={c.dim} name={l.kind === 'lift' ? { ios: 'arrow.up', android: 'arrow_upward' } : { ios: 'pause', android: 'pause' }} />}
            </View>
            <View style={[styles.text, { borderBottomColor: c.line }]}>
              <View style={styles.main}>
                <T kind={run ? 'body' : 'small'} dim={!run} numberOfLines={1}>{title}</T>
                <T kind="note" dim numberOfLines={1}>{about.filter(Boolean).join(' · ')}</T>
              </View>
              {run ? <View style={styles.right}><T style={styles.tabular}>{metres(run.vertical)} m</T><T kind="note" dim style={styles.tabular}>{kmh(run.maxSpeed)} km/h</T></View>
                : l.gain > 0 && <T kind="small" dim style={styles.tabular}>{metres(l.gain)} m</T>}
            </View>
          </Pressable>
        )
      })}
    </View>
  )
}
const styles = StyleSheet.create({
  list: { marginHorizontal: -16 }, row: { flexDirection: 'row', paddingLeft: 16 }, mark: { width: 28, justifyContent: 'center' }, piste: { width: 14, height: 14, borderRadius: 7, borderWidth: StyleSheet.hairlineWidth },
  text: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingRight: 16, borderBottomWidth: StyleSheet.hairlineWidth }, main: { flex: 1 }, right: { alignItems: 'flex-end' }, tabular: { fontVariant: ['tabular-nums'] },
})
