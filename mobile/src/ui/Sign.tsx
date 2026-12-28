import { StyleSheet, Text, View } from 'react-native'
import { FONT } from './theme'

/** The round sign at the side of a piste: its colour and its number. */
export function Sign({ label, color, size = 28, ring = '#ffffff' }: { label: string; color: string; size?: number; ring?: string }) {
  return (
    <View style={[styles.sign, { width: size, height: size, borderRadius: size / 2, backgroundColor: color, borderColor: ring, borderWidth: Math.max(1.5, size / 16) }]}>
      <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: FONT.sign, fontSize: size * (label.length > 2 ? 0.5 : 0.66), lineHeight: size * 0.8, color: '#ffffff' }}>{label}</Text>
    </View>
  )
}
/** The same sign on its pole. The foot of the pole is the spot it marks. */
export function Post({ pole = 26, ...sign }: Parameters<typeof Sign>[0] & { pole?: number }) {
  return <View style={styles.post}><Sign {...sign} /><View style={[styles.pole, { height: pole }]} /></View>
}
/** A name on a pole, for pistes that have no number. */
export function NamePost({ name, color }: { name: string; color: string }) {
  return <View style={styles.post}><View style={[styles.plate, { backgroundColor: color }]}><Text allowFontScaling={false} numberOfLines={2} style={styles.name}>{name}</Text></View><View style={[styles.pole, { height: 20 }]} /></View>
}
const styles = StyleSheet.create({
  plate: { borderRadius: 11, borderWidth: 1.5, borderColor: '#ffffff', paddingHorizontal: 8, paddingVertical: 2, maxWidth: 128 }, name: { textAlign: 'center', fontSize: 12, lineHeight: 15, fontWeight: '600', color: '#ffffff' },
  sign: { alignItems: 'center', justifyContent: 'center' }, post: { alignItems: 'center' }, pole: { width: 2.5, marginTop: -1, backgroundColor: '#17181c', borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
})
