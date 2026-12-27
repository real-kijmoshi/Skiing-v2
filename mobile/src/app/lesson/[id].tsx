import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated'
import { COACHES, LESSONS } from '@shared/coaches'
import { feel } from '../../lib/haptics'
import { voice } from '../../lib/voice'
import { Button, Message, T, tap, useC } from '../../ui/parts'
import { Sheet } from '../../ui/Sheet'
import { Sign } from '../../ui/Sign'

/** One step at a time, down the hill. Big enough to read on a lift with goggles on. */
export default function LessonSheet() {
  const c = useC()
  const { height } = useWindowDimensions()
  const lesson = LESSONS.find((l) => l.id === useLocalSearchParams<{ id: string }>().id)
  const [step, setStep] = useState(0)
  useEffect(() => { if (lesson) voice.say(lesson.steps[step]!, { now: true }) }, [lesson, step])
  useEffect(() => () => voice.stop(), [])
  if (!lesson) return <Sheet title="Lesson"><Message>That lesson doesn't exist.</Message></Sheet>
  const last = step === lesson.steps.length - 1
  return (
    <Sheet title={lesson.title}>
      <T dim>{lesson.level}, with {COACHES[lesson.coach].name}</T>
      <View style={[styles.page, { minHeight: Math.max(230, height * 0.44) }]}>
        <View style={styles.way}>
          {lesson.steps.map((_, i) => (
            <View key={i} style={[styles.leg, i === lesson.steps.length - 1 && styles.end]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Step ${i + 1}`} accessibilityState={{ selected: i === step }} hitSlop={8} onPress={() => { tap(); setStep(i) }}><Sign size={i === step ? 44 : 32} label={String(i + 1)} color={i === step ? c.accent : i < step ? c.text : '#8b97b5'} /></Pressable>
              {i < lesson.steps.length - 1 && <View style={[styles.line, { backgroundColor: i < step ? c.text : c.line }]} />}
            </View>
          ))}
        </View>
        <Animated.View key={step} entering={FadeInDown.duration(260)} exiting={FadeOut.duration(90)} style={styles.grow}><T kind="title" accessibilityLiveRegion="polite">{lesson.steps[step]!}</T></Animated.View>
      </View>
      <View style={styles.actions}>
        <Button kind="tinted" icon={{ ios: 'speaker.wave.2.fill', android: 'volume_up' }} title="Again" style={styles.grow} onPress={() => voice.say(lesson.steps[step]!, { now: true })} />
        <Button title={last ? 'Done' : 'Next step'} style={styles.wide} onPress={() => { if (last) { feel.done(); router.back() } else setStep(step + 1) }} />
      </View>
    </Sheet>
  )
}
const styles = StyleSheet.create({
  page: { flexDirection: 'row', gap: 20 }, way: { width: 44, alignItems: 'center' }, leg: { flex: 1, alignItems: 'center' }, end: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' }, line: { flex: 1, width: 3, marginVertical: 4 }, grow: { flex: 1 }, wide: { flex: 1.5 },
  actions: { flexDirection: 'row', gap: 10 },
})
