import { StyleSheet, Pressable, View } from 'react-native'
import { clock, km, kmh, metres } from '../lib/format'
import type { Leg } from '../lib/timeline'
import type { Place } from '../lib/track'
import { PISTE_COLORS } from './map-types'
import { Icon, T, tap, useC } from './parts'

const span = (ms: number) => { const s = Math.round(ms / 1000); return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` }

/** Runs and lifts in the order they happened. Tapping one shows it alone on the map. */
export function Timeline({ legs, places, focus, onFocus }: { legs: Leg[]; places: Map<string, Place>; focus: string | null; onFocus: (id: string | null) => void }) {
  const c = useC()
  const best = Math.max(0, ...legs.map((l) => l.run?.maxSpeed ?? 0))
  let lift = 0
  return (
    <View>
      {legs.map((l, i) => {
        const on = l.id === focus
        const run = l.run
        const blue = c.dark ? '#7fb2ff' : '#2f6fd0'
        if (l.kind === 'lift') lift++
        const place = places.get(l.id)
        const title = run ? `Run ${run.n}` : l.kind === 'lift' ? place?.name ?? `Lift ${lift}` : 'Break'
        const right = run ? `${kmh(run.maxSpeed)} km/h` : l.kind === 'lift' ? `${metres(l.gain)} m up` : span(l.endedAt - l.startedAt)
        const fastest = !!run && run.maxSpeed === best && legs.length > 3
        const label = `${title}, ${run && place ? `${place.name}, ${place.difficulty} piste, ` : ''}${clock(l.startedAt)}, ${span(l.endedAt - l.startedAt)}, ${right}${run ? `, ${metres(run.vertical)} metres down${fastest ? ', fastest today' : ''}` : ''}`
        return (
          <Pressable key={l.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label} accessibilityHint="Shows it on the map"
            onPress={() => { tap(); onFocus(on ? null : l.id) }} style={styles.item}>
            <View style={styles.rail}>
              <View style={[styles.line, { backgroundColor: i ? c.line : 'transparent' }]} />
              <View style={[styles.dot, run ? { backgroundColor: c.accent } : { backgroundColor: c.bg, borderWidth: 2, borderColor: l.kind === 'lift' ? blue : c.dim }]}>
                <Icon size={run ? 17 : 13} color={run ? c.onAccent : l.kind === 'lift' ? blue : c.dim}
                  name={run ? { ios: 'figure.skiing.downhill', android: 'downhill_skiing' } : l.kind === 'lift' ? { ios: 'arrow.up', android: 'arrow_upward' } : { ios: 'cup.and.saucer.fill', android: 'local_cafe' }} />
              </View>
              <View style={[styles.line, { backgroundColor: i < legs.length - 1 ? c.line : 'transparent' }]} />
            </View>
            {run ? (
              <View style={[styles.run, { backgroundColor: c.card, borderColor: on ? c.accent : 'transparent' }]}>
                <View style={styles.top}>
                  <T kind="strong">{title}</T>
                  {fastest && <View style={[styles.badge, { backgroundColor: c.tint }]}><T kind="note" style={styles.bold}>Fastest</T></View>}
                  <T kind="note" dim style={styles.time}>{clock(l.startedAt)}</T>
                </View>
                {place && <View style={styles.place}><View style={[styles.piste, { backgroundColor: PISTE_COLORS[place.difficulty ?? 'unknown'] }]} /><T kind="small" numberOfLines={1} style={styles.fill}>{place.name}</T></View>}
                <View style={styles.numbers}>
                  <Number value={String(kmh(run.maxSpeed))} unit="km/h" /><Number value={metres(run.vertical)} unit="m down" /><Number value={km(run.distance)} unit="km" /><Number value={span(l.endedAt - l.startedAt)} unit="min" />
                </View>
              </View>
            ) : (
              <View style={[styles.lift, on && { backgroundColor: c.fill }]}>
                <T kind="small" dim style={styles.fill}>{title}{l.kind === 'lift' && `, ${span(l.endedAt - l.startedAt)} min`}</T><T kind="small" dim>{right}</T>
              </View>
            )}
          </Pressable>
        )
      })}
    </View>
  )
}
const Number = ({ value, unit }: { value: string; unit: string }) => <View style={styles.fill}><T kind="number" style={styles.value}>{value}</T><T kind="note" dim>{unit}</T></View>

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: 10 }, rail: { width: 34, alignItems: 'center' }, line: { width: 2, flex: 1 }, dot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  run: { flex: 1, borderRadius: 20, borderCurve: 'continuous', borderWidth: 2, padding: 14, gap: 8, marginVertical: 5 }, top: { flexDirection: 'row', alignItems: 'center', gap: 8 }, time: { marginLeft: 'auto' },
  place: { flexDirection: 'row', alignItems: 'center', gap: 8 }, piste: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: '#ffffff' },
  badge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 1 }, bold: { fontWeight: '600' }, numbers: { flexDirection: 'row' }, value: { fontSize: 26, lineHeight: 28 }, fill: { flex: 1 },
  lift: { flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, borderRadius: 14 },
})
