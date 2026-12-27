import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { kmh, metres, runs } from '../lib/format'
import { recorder } from '../lib/recorder'
import { session } from '../lib/session'
import { Icon, T, tap } from './parts'

/** The day you are in the middle of. */
export function RideBar({ solid }: { /** Without the system's bar around it. */ solid?: boolean }) {
  const { fix } = recorder.useValue()
  const { day } = session.useValue()
  const ink = solid ? '#ffffff' : undefined
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Show the ride" onPress={() => { tap(); router.push('/ride') }} style={[styles.bar, solid && styles.solid]}>
      <Icon name={{ ios: 'figure.skiing.downhill', android: 'downhill_skiing' }} size={22} color={ink ?? '#f23a0f'} />
      <View style={styles.main}><T kind="strong" color={ink} numberOfLines={1}>{kmh(fix?.speed ?? 0)} km/h</T><T kind="note" color={ink} numberOfLines={1}>{day?.mine.runs ? `${runs(day.mine.runs)}, ${metres(day.mine.vertical)} m down` : 'Tracking, waiting for your first run'}</T></View>
      <Icon name={{ ios: 'chevron.up', android: 'keyboard_arrow_up' }} size={16} color={ink} />
    </Pressable>
  )
}
const styles = StyleSheet.create({ bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 48 }, solid: { backgroundColor: '#f23a0f', borderRadius: 22, minHeight: 60 }, main: { flex: 1 } })
