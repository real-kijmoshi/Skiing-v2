import { COACHES } from '@shared/coaches'
import type { CoachId } from '@shared/types'
import { settings, type Settings } from '../lib/settings'
import { voice } from '../lib/voice'
import { Button, Group, Row, Toggle } from '../ui/parts'
import { Screen } from '../ui/Screen'

type Switches = 'runs' | 'coachTips' | 'friends' | 'quietWhileSkiing' | 'jumps'
const TOGGLES: [Switches & keyof Settings, string, string][] = [
  ['runs', 'My runs', 'Vertical and top speed after each run'], ['coachTips', 'Coach after each run', 'One thing to try next, on the lift'],
  ['friends', 'Friends', 'Their runs, jumps and who joined'], ['quietWhileSkiing', 'Quiet while skiing', 'Saves messages until you slow below 25 km/h'],
  ['jumps', 'Detect jumps', 'Measures airtime. Applies next time you start'],
]

export default function VoiceSettings() {
  const s = settings.useValue()
  return (
    <Screen sheet>
      <Group title="Your coach">
        {(Object.keys(COACHES) as CoachId[]).map((id) => <Row key={id} title={COACHES[id].name} detail={COACHES[id].focus} selected={s.coach === id} onPress={() => settings.change({ coach: id })} />)}
      </Group>
      <Group title="In your headphones" note="Keep your own music on. It turns down while a message plays.">
        {TOGGLES.map(([key, title, detail]) => <Toggle key={key} title={title} detail={detail} value={s[key]} onChange={(v) => settings.change({ [key]: v })} />)}
      </Group>
      <Button kind="tinted" icon={{ ios: 'speaker.wave.2.fill', android: 'volume_up' }} title="Test the voice" onPress={() => voice.say('Run 4. 520 metres down, top speed 61.', { now: true })} />
    </Screen>
  )
}
