import { Pressable, StyleSheet, View } from 'react-native'
import { COACHES } from '@shared/coaches'
import type { CoachId } from '@shared/types'
import { settings, type Settings } from '../lib/settings'
import { voice } from '../lib/voice'
import { Button, Group, T, tap, Toggle, useC } from '../ui/parts'
import { Sheet } from '../ui/Sheet'
import { Sign } from '../ui/Sign'

type Switches = 'runs' | 'coachTips' | 'friends' | 'quietWhileSkiing' | 'jumps'
const TOGGLES: [Switches & keyof Settings, string, string][] = [
  ['runs', 'My runs', 'Vertical and top speed after each run'], ['coachTips', 'Coach after each run', 'One thing to try next, on the lift'],
  ['friends', 'Friends', 'Their runs, jumps and who joined'], ['quietWhileSkiing', 'Quiet while skiing', 'Saves messages until you slow below 25 km/h'],
  ['jumps', 'Detect jumps', 'Measures airtime. Applies next time you start'],
]

export default function VoiceSettings() {
  const c = useC()
  const s = settings.useValue()
  return (
    <Sheet title="Voice and coach">
      <View style={styles.block}>
        <View accessibilityRole="radiogroup" style={styles.coaches}>
          {(Object.keys(COACHES) as CoachId[]).map((id) => {
            const on = s.coach === id
            return (
              <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${COACHES[id].name}, ${COACHES[id].focus}`} onPress={() => { tap(); settings.change({ coach: id }) }} style={styles.coach}>
                <Sign size={72} label={COACHES[id].name[0]!} color={on ? c.accent : c.dark ? '#3a4a80' : '#0d1b3a'} />
                <T kind="heading" color={on ? c.text : c.dim}>{COACHES[id].name}</T>
              </Pressable>
            )
          })}
        </View>
        <T><T kind="strong">{COACHES[s.coach].focus}.</T> “{COACHES[s.coach].tips[0]}”</T>
        <Button kind="tinted" icon={{ ios: 'speaker.wave.2.fill', android: 'volume_up' }} title="Hear a run" onPress={() => voice.say('Run 4. 520 metres down, top speed 61.', { now: true })} />
      </View>
      <Group title="In your headphones" note="Keep your own music on. It turns down while a message plays.">
        {TOGGLES.map(([key, title, detail]) => <Toggle key={key} title={title} detail={detail} value={s[key]} onChange={(v) => { tap(); settings.change({ [key]: v }) }} />)}
      </Group>
    </Sheet>
  )
}
const styles = StyleSheet.create({ block: { gap: 18 }, coaches: { flexDirection: 'row', gap: 26 }, coach: { alignItems: 'center', gap: 6 } })
