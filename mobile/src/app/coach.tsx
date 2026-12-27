import { useState } from 'react'
import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { COACHES, LESSONS } from '@shared/coaches'
import { feel } from '../lib/haptics'
import { session } from '../lib/session'
import { settings } from '../lib/settings'
import { PISTE_COLORS } from '../ui/map-types'
import { Button, Group, Icon, Row, T, tap, useC } from '../ui/parts'
import { Sheet } from '../ui/Sheet'
import { Sign } from '../ui/Sign'
import { FONT } from '../ui/theme'

const LEVEL: Record<string, string> = { 'First days': PISTE_COLORS.green, 'Easy runs': PISTE_COLORS.blue, Confident: PISTE_COLORS.red }
const ASK = ['How was my last run?', 'What should I work on?', 'Should I take a break?']
/** Ask your coach about today, or do a lesson. Open while its ski day is open. */
export default function CoachSheet() {
  const c = useC()
  const { turns, thinking, coachError } = session.useValue()
  const { coach } = settings.useValue()
  const [text, setText] = useState('')
  const who = COACHES[coach]
  function ask(question = text.trim()) {
    if (!question || thinking) return
    feel.drop()
    void session.ask(question)
    setText('')
  }
  return (
    <Sheet title={who.name} sign={<Sign size={56} label={who.name[0]!} color="#0d1b3a" />}>
      <View style={styles.who}><T dim style={styles.grow}>{who.focus}. Knows your runs from today.</T><Button kind="plain" title="Change" style={styles.change} onPress={() => router.push('/voice')} /></View>
      {turns.map((t, i) => (
        <Animated.View key={i} entering={FadeInDown.duration(240)} accessibilityLiveRegion="polite" style={t.role === 'user' ? [styles.mine, { backgroundColor: c.fill }] : [styles.said, { borderColor: c.accent }]}>
          {t.role === 'user' ? <T kind="strong">{t.content}</T> : <T style={styles.answer}>{t.content}</T>}
        </Animated.View>
      ))}
      {thinking && <View style={[styles.said, { borderColor: c.line }]}><T dim>Looking at your runs…</T></View>}
      {coachError && <T color={c.red} accessibilityRole="alert">{coachError}</T>}
      <View style={styles.block}>
        {!turns.length && !thinking && <View style={styles.asks}>{ASK.map((q) => <Pressable key={q} accessibilityRole="button" onPress={() => ask(q)} style={({ pressed }) => [styles.chip, { backgroundColor: c.fill, opacity: pressed ? 0.6 : 1 }]}><T kind="strong">{q}</T></Pressable>)}</View>}
        <View style={[styles.ask, { backgroundColor: c.fill }]}>
          <TextInput testID="Question for your coach" accessibilityLabel="Question for your coach" placeholder="Ask anything about your skiing" placeholderTextColor={c.dim} selectionColor={c.accent} value={text} onChangeText={setText}
            maxLength={500} multiline submitBehavior="blurAndSubmit" returnKeyType="send" onSubmitEditing={() => ask()} style={[styles.askInput, { color: c.text }]} />
          <Pressable accessibilityRole="button" accessibilityLabel="Ask" disabled={!text.trim() || thinking} onPress={() => { tap(); ask() }} style={[styles.send, { backgroundColor: text.trim() && !thinking ? c.accent : c.dim }]}>
            <Icon name={{ ios: 'arrow.up', android: 'arrow_upward' }} size={18} color={c.onAccent} />
          </Pressable>
        </View>
      </View>
      <Group title="Lessons" note="Read aloud one step at a time. Do them where you can stop safely.">
        {LESSONS.map((l, i) => <Row key={l.id} title={l.title} detail={`${l.level}, with ${COACHES[l.coach].name}`} chevron onPress={() => router.push(`/lesson/${l.id}`)} left={<Sign size={40} label={String(i + 1)} color={LEVEL[l.level] ?? PISTE_COLORS.freeride} />} />)}
      </Group>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -12 }, grow: { flex: 1 }, change: { minHeight: 44, paddingHorizontal: 0, paddingVertical: 8 },
  mine: { alignSelf: 'flex-end', maxWidth: '86%', borderRadius: 22, paddingHorizontal: 18, paddingVertical: 12 }, said: { borderLeftWidth: 4, paddingLeft: 16 }, answer: { fontSize: 18, lineHeight: 26 },
  block: { gap: 10 }, asks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, chip: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center' },
  ask: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: 28, padding: 6 }, askInput: { flex: 1, fontFamily: FONT.text, fontSize: 16, lineHeight: 22, paddingHorizontal: 14, paddingVertical: 10, maxHeight: 110 }, send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
})
