import { StyleSheet, View } from 'react-native'
import { metres as format } from '../lib/format'
import { LANDMARKS } from '../lib/story'
import { T, useC } from './parts'

const H = 340

/** All your vertical as one fall, drawn to scale against things of known height. */
export function Fall({ metres }: { metres: number }) {
  const c = useC()
  const marks: [number, string, number][] = []
  for (const [h, name] of LANDMARKS.filter((m) => m[0] < metres).reverse()) {
    const y = (1 - h / metres) * H
    if (y > 26 && y < H - 26 && (!marks.length || y - marks.at(-1)![2] > 34)) marks.push([h, name, y])
  }
  const above = LANDMARKS.filter((m) => m[0] < metres && m[0] > 800).at(-1)
  return (
    <View>
      <View accessible><T kind="huge" maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit>{format(metres)}</T><T kind="strong">{metres > 0 ? 'metres down, all your days together' : 'metres down. They start with your first run.'}</T></View>
      {metres > 0 && <View style={styles.scale} accessible accessibilityLabel={above ? `One run that long would start above this height: ${above[1]}, ${format(above[0])} metres` : 'Your fall to scale'}>
        <View style={[styles.line, { backgroundColor: c.accent }]} />
        {marks.map(([h, name, y]) => (
          <View key={h} style={[styles.mark, { top: y - 18 }]}><View style={[styles.tick, { backgroundColor: c.text }]} /><T kind="heading" maxFontSizeMultiplier={1.1}>{format(h)}</T><T kind="small" dim numberOfLines={1} style={styles.name}>{name}</T></View>
        ))}
        <View style={[styles.ground, { backgroundColor: c.text }]} />
      </View>}
    </View>
  )
}
const styles = StyleSheet.create({
  scale: { height: H, marginTop: 14 }, line: { position: 'absolute', left: 4, top: 0, bottom: 0, width: 14, borderTopLeftRadius: 7, borderTopRightRadius: 7 }, ground: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2.5 },
  mark: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }, tick: { width: 44, height: 2 }, name: { flexShrink: 1 },
})
