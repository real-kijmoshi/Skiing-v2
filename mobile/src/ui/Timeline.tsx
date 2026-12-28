import { Pressable, StyleSheet, View } from 'react-native'
import { clock, km, kmh, metres } from '../lib/format'
import type { Leg } from '../lib/timeline'
import type { Place } from '../lib/track'
import { PISTE_COLORS } from './map-types'
import { T, tap, useC } from './parts'
import { Sign } from './Sign'

const span = (ms: number) => { const m = Math.max(1, Math.round(ms / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }

/** The pistes you skied, as the signs you skied past. Tapping one flies there. */
export function Timeline({ legs, places, focus, onFocus }: { focus: string | null; legs: Leg[]; places: Map<string, Place>; onFocus: (id: string) => void }) {
  const c = useC()
  return (
    <View>
      {legs.map((l) => {
        const { run } = l
        const place = places.get(l.id)
        const took = span(l.endedAt - l.startedAt)
        if (!run) return (
          <View key={l.id} accessible style={styles.between}>
            <View style={[styles.cable, { backgroundColor: c.line }]} />
            <T kind="small" dim numberOfLines={2} style={styles.main}>{place?.name ?? (l.kind === 'lift' ? 'Lift' : 'Break')}, {took}</T>
            {l.gain > 0 && <T kind="small" dim>{metres(l.gain)} m up</T>}
          </View>
        )
        const title = place?.name ?? `Run ${run.n}`
        return (
          <Pressable key={l.id} accessibilityRole="button" accessibilityHint="Shows it on the mountain"
            accessibilityLabel={[title, place?.difficulty && `${place.difficulty} piste`, `Run ${run.n}`, clock(l.startedAt), took, `${metres(run.vertical)} metres down, ${kmh(run.maxSpeed)} km/h top speed`].filter(Boolean).join(', ')}
            onPress={() => { tap(); onFocus(l.id) }} accessibilityState={{ selected: l.id === focus }} style={({ pressed }) => [styles.run, pressed && styles.pressed]}>
            <Sign size={46} label={place?.sign ?? (place ? place.name[0]! : String(run.n))} color={PISTE_COLORS[place?.difficulty ?? 'unknown']} />
            <View style={styles.main}><T kind="heading" color={l.id === focus ? c.accent : undefined} numberOfLines={2}>{title}</T><T kind="note" dim numberOfLines={1}>{clock(l.startedAt)}, {km(run.distance)} km in {took}</T></View>
            <View style={styles.right}><T kind="heading">{metres(run.vertical)}</T><T kind="note" dim>{kmh(run.maxSpeed)} km/h</T></View>
          </Pressable>
        )
      })}
    </View>
  )
}
const styles = StyleSheet.create({
  run: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 }, pressed: { opacity: 0.5 }, main: { flex: 1 }, right: { alignItems: 'flex-end' },
  between: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingRight: 0 }, cable: { width: 2, height: 38, marginLeft: 22, marginRight: 22 },
})
