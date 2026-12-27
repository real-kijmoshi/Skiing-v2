import { Alert } from 'react-native'
import { router } from 'expo-router'
import { COACHES } from '@shared/coaches'
import type { Day, DaySummary } from '@shared/types'
import { post } from './api'
import { feel } from './haptics'
import { recorder } from './recorder'
import { session } from './session'
import { settings } from './settings'
import { voice } from './voice'

export async function startTracking(day: DaySummary) {
  if (recorder.state.day) await recorder.stop()
  if (!await recorder.start(day.id, day.name)) return false
  session.open(day.id)
  recorder.setStats(day.mine)
  voice.say(`Tracking on. ${COACHES[settings.state.coach].name} is with you. Have a good one.`, { now: true })
  return true
}
/** One tap from the slope: makes a day if there isn't one yet. */
export async function startSkiing(open: DaySummary | undefined) {
  const day = open ?? await post<Day>('/days', { name: new Date().toLocaleDateString('en', { weekday: 'long' }), location: '' })
  return startTracking(day)
}
/** Stops, then shows what the day was. */
export async function stopTracking() {
  const id = recorder.state.day?.dayId
  if (!id) return
  voice.say('Tracking stopped.', { now: true })
  // Without signal the upload waits, but you don't have to.
  await Promise.race([recorder.stop(), new Promise((r) => setTimeout(r, 2500))])
  feel.done()
  router.replace(`/summary/${id}`)
}
export function confirmStop() {
  Alert.alert('Stop tracking?', 'Friends will no longer see you move.', [
    { text: 'Keep going', style: 'cancel' }, { text: 'Stop', style: 'destructive', onPress: () => void stopTracking() },
  ])
}
