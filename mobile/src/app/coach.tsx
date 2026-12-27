import { useState } from 'react'
import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { COACHES, LESSONS } from '@shared/coaches'
import { session } from '../lib/session'
import { settings } from '../lib/settings'
import { Avatar, Group, Icon, Row, T, tap, useC } from '../ui/parts'
import { Screen } from '../ui/Screen'
import { FONT } from '../ui/theme'

/** Ask your coach about today, or do a lesson. Open while its ski day is open. */
export default function CoachSheet() {
  const c = useC()
  const { turns, thinking, coachError } = session.useValue()
  const { coach } = settings.useValue()
  const [text, setText] = useState('')
  function ask() {
    if (!text.trim() || thinking) return
    tap()
    void session.ask(text.trim())
    setText('')
  }
  return (
    <Screen>
      <Group><Row title={COACHES[coach].name} detail={COACHES[coach].focus} value="Change" onPress={() => router.push('/voice')} left={<Avatar text={COACHES[coach].name[0]!} />} /></Group>
      {turns.length > 0 && <View style={styles.chat} accessibilityLiveRegion="polite">
        {turns.map((t, i) => (
          <View key={i} style={[styles.bubble, t.role === 'user' ? [styles.mine, { backgroundColor: c.accent }] : { backgroundColor: c.fill }]}><T color={t.role === 'user' ? c.onAccent : undefined}>{t.content}</T></View>
        ))}
      </View>}
      {thinking && <T dim>Thinking…</T>}
      {coachError && <T color={c.red} accessibilityRole="alert">{coachError}</T>}
      <View style={[styles.ask, { backgroundColor: c.fill }]}>
        <TextInput testID="Question for your coach" accessibilityLabel="Question for your coach" placeholder="What should I work on?" placeholderTextColor={c.dim} selectionColor={c.accent} value={text} onChangeText={setText}
          maxLength={500} multiline submitBehavior="blurAndSubmit" returnKeyType="send" onSubmitEditing={ask} style={[styles.askInput, { color: c.text }]} />
        <Pressable accessibilityRole="button" accessibilityLabel="Ask" disabled={!text.trim() || thinking} onPress={ask} style={[styles.send, { backgroundColor: c.accent, opacity: !text.trim() || thinking ? 0.35 : 1 }]}>
          <Icon name={{ ios: 'arrow.up', android: 'arrow_upward' }} size={18} color={c.onAccent} />
        </Pressable>
      </View>
      <Group title="Lessons" note="Read aloud one step at a time. Do them where you can stop safely.">
        {LESSONS.map((l) => <Row key={l.id} title={l.title} detail={`${l.level}, with ${COACHES[l.coach].name}`} chevron onPress={() => router.push(`/lesson/${l.id}`)} />)}
      </Group>
    </Screen>
  )
}

const styles = StyleSheet.create({
  chat: { gap: 8 }, bubble: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '88%', alignSelf: 'flex-start' }, mine: { alignSelf: 'flex-end' },
  ask: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: 28, padding: 6 }, askInput: { flex: 1, fontFamily: FONT.text, fontSize: 16, lineHeight: 22, paddingHorizontal: 14, paddingVertical: 10, maxHeight: 110 }, send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
})
