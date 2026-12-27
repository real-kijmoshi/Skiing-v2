import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import { COACHES, LESSONS } from '@shared/coaches'
import { voice } from '../../lib/voice'
import { Button, Message, T, useC } from '../../ui/parts'
import { Screen } from '../../ui/Screen'

export default function LessonSheet() {
  const lesson = LESSONS.find((l) => l.id === useLocalSearchParams<{ id: string }>().id)
  const [step, setStep] = useState(0)
  useEffect(() => { if (lesson) voice.say(lesson.steps[step]!, { now: true }) }, [lesson, step])
  useEffect(() => () => voice.stop(), [])
  if (!lesson) return <Screen sheet><Message>That lesson doesn't exist.</Message></Screen>
  const last = step === lesson.steps.length - 1
  return (
    <Screen sheet>
      <Stack.Screen options={{ title: lesson.title }} />
      <Dots count={lesson.steps.length} step={step} />
      <View style={styles.text}>
        <T kind="note" dim>Step {step + 1} of {lesson.steps.length}, with {COACHES[lesson.coach].name}</T>
        <T kind="title">{lesson.steps[step]!}</T>
      </View>
      <View style={styles.actions}>
        <Button kind="tinted" title="Back" disabled={!step} style={styles.grow} onPress={() => setStep(step - 1)} />
        <Button kind="tinted" title="Repeat" style={styles.grow} onPress={() => voice.say(lesson.steps[step]!, { now: true })} />
        <Button title={last ? 'Finish' : 'Next'} style={styles.grow} onPress={() => (last ? router.back() : setStep(step + 1))} />
      </View>
    </Screen>
  )
}
function Dots({ count, step }: { count: number; step: number }) {
  const c = useC()
  return <View style={styles.dots}>{Array.from({ length: count }, (_, i) => <View key={i} style={[styles.dot, { backgroundColor: i <= step ? c.accent : c.fill }]} />)}</View>
}
const styles = StyleSheet.create({ dots: { flexDirection: 'row', gap: 6 }, dot: { flex: 1, height: 5, borderRadius: 3 }, text: { gap: 8 }, actions: { flexDirection: 'row', gap: 8 }, grow: { flex: 1, paddingHorizontal: 8 } })
