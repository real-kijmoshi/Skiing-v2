import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native'
import { router, usePathname } from 'expo-router'
import { TabList, Tabs, TabSlot, TabTrigger } from 'expo-router/ui'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { kmh } from '../../lib/format'
import { mood } from '../../lib/mood'
import { recorder } from '../../lib/recorder'
import { T, tap, useC } from '../../ui/parts'
import { FONT, type Colors } from '../../ui/theme'

/** Three words and the button that matters. */
export default function Bar() {
  const inset = useSafeAreaInsets()
  const plain = useC()
  const home = usePathname() === '/'
  const { colors } = mood.useValue()
  const { day, fix } = recorder.useValue()
  const c = home ? colors : plain
  return (
    <Tabs>
      <TabSlot />
      <TabList style={styles.hidden}>
        <TabTrigger name="days" href="/" /><TabTrigger name="friends" href="/friends" /><TabTrigger name="you" href="/you" />
      </TabList>
      <View pointerEvents="box-none" accessibilityRole="tablist" style={[styles.bar, { backgroundColor: home ? 'transparent' : c.bg, paddingBottom: inset.bottom + 8 }]}>
        <TabTrigger name="days" asChild><Word c={c}>Days</Word></TabTrigger>
        <TabTrigger name="friends" asChild><Word c={c}>Friends</Word></TabTrigger>
        <TabTrigger name="you" asChild><Word c={c}>You</Word></TabTrigger>
        <Pressable accessibilityRole="button" accessibilityLabel={day ? 'Show the ride' : 'Start skiing'} onPress={() => { tap(); router.push(day ? '/ride' : '/ride?go=1') }}
          style={({ pressed }) => [styles.start, { backgroundColor: c.accent, transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
          <Text allowFontScaling={false} style={[styles.startText, day && styles.speed]}>{day ? kmh(fix?.speed ?? 0) : 'Start'}</Text>
        </Pressable>
      </View>
    </Tabs>
  )
}
function Word({ children, isFocused, c, ...rest }: { children: string; isFocused?: boolean; c: Colors } & PressableProps) {
  return (
    <Pressable {...rest} accessibilityRole="tab" accessibilityState={{ selected: !!isFocused }} hitSlop={{ top: 6, bottom: 10, left: 6, right: 6 }} style={styles.word}>
      <T kind="heading" maxFontSizeMultiplier={1.15} color={isFocused ? c.text : c.dim}>{children}</T>
      <View style={[styles.mark, isFocused && { backgroundColor: c.accent }]} />
    </Pressable>
  )
}
const styles = StyleSheet.create({
  hidden: { display: 'none' }, bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 24, paddingTop: 6, flexDirection: 'row', alignItems: 'center', columnGap: 16 },
  word: { minHeight: 44, justifyContent: 'center' }, mark: { height: 4 },
  start: { marginLeft: 'auto', width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' }, startText: { fontFamily: FONT.sign, fontSize: 30, lineHeight: 34, color: '#ffffff' }, speed: { fontSize: 44, lineHeight: 48 },
})
