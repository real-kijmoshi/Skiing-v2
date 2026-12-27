import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui'
import { font, foregroundStyle, monospacedDigit, padding } from '@expo/ui/swift-ui/modifiers'
import { createLiveActivity, type LiveActivity } from 'expo-widgets'
import type { ActivityProps } from './activity'

export type { ActivityProps }

/** Lock Screen and Dynamic Island. Runs in the widget process, so it can only use what's inside it. */
const factory = createLiveActivity<ActivityProps>('SkiActivity', (p) => {
  'widget'
  const orange = '#f23a0f'
  const big = [font({ size: 34, weight: 'semibold', design: 'rounded' }), monospacedDigit()]
  const mid = [font({ size: 20, weight: 'semibold', design: 'rounded' }), monospacedDigit()]
  const small = [font({ size: 13 }), foregroundStyle({ type: 'hierarchical', style: 'secondary' })]
  const time = <Text date={new Date(p.startedAt)} dateStyle="timer" modifiers={mid} />
  return {
    banner: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ all: 16 })]}>
        <HStack spacing={6}>
          <Image systemName="figure.skiing.downhill" color={orange} size={16} />
          <Text modifiers={small}>{p.day}</Text>
          <Spacer />
          {time}
        </HStack>
        <HStack alignment="firstTextBaseline" spacing={4}>
          <Text modifiers={big}>{String(p.speed)}</Text>
          <Text modifiers={small}>km/h</Text>
          <Spacer />
          <Text modifiers={mid}>{String(p.runs)}</Text>
          <Text modifiers={small}>{p.runs === 1 ? 'run' : 'runs'}</Text>
          <Spacer />
          <Text modifiers={mid}>{String(p.vertical)}</Text>
          <Text modifiers={small}>m down</Text>
        </HStack>
      </VStack>
    ),
    compactLeading: <Image systemName="figure.skiing.downhill" color={orange} size={16} />,
    compactTrailing: <Text modifiers={[font({ size: 15, weight: 'semibold', design: 'rounded' }), monospacedDigit()]}>{String(p.speed)}</Text>,
    minimal: <Text modifiers={[font({ size: 13, weight: 'semibold', design: 'rounded' }), monospacedDigit()]}>{String(p.speed)}</Text>,
    expandedLeading: (
      <VStack alignment="leading"><Text modifiers={big}>{String(p.speed)}</Text><Text modifiers={small}>km/h</Text></VStack>
    ),
    expandedTrailing: (
      <VStack alignment="trailing"><Text modifiers={mid}>{`${p.runs} ${p.runs === 1 ? 'run' : 'runs'}`}</Text><Text modifiers={small}>{`${p.vertical} m down`}</Text></VStack>
    ),
    expandedBottom: <HStack><Text modifiers={small}>{p.day}</Text><Spacer />{time}</HStack>,
  }
})

let current: LiveActivity<ActivityProps> | null = null
let updatedAt = 0
let shown = ''
// iOS fades the activity out if the app dies and stops updating it.
const stale = () => new Date(Date.now() + 10 * 60_000)

export const activity = {
  start(props: ActivityProps) {
    this.end()
    // Live Activities can be turned off in Settings, which makes this throw.
    try { current = factory.start(props, 'skiing://', stale()) } catch { current = null }
  },
  /** iOS limits updates, so send at most one every 5 seconds, and only when something changed. */
  update(props: ActivityProps) {
    const next = JSON.stringify(props)
    if (!current || next === shown || Date.now() - updatedAt < 5000) return
    updatedAt = Date.now()
    shown = next
    current.update(props, stale()).catch(() => {})
  },
  end() {
    // Also clears activities left over from a previous launch.
    try { for (const a of factory.getInstances()) a.end('immediate').catch(() => {}) } catch { /* unsupported */ }
    current = null
  },
}
