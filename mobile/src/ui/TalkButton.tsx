import { Pressable, StyleSheet } from 'react-native'
import { radio } from '../lib/radio'
import { Icon, T, useC } from './parts'

export function TalkButton({ disabled, big }: { disabled: boolean; /** For gloves. */ big?: boolean }) {
  const c = useC()
  const { mic } = radio.useValue()
  const live = mic === 'live'
  const ink = live ? c.onAccent : c.text
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={live ? 'Stop talking' : 'Talk to friends'} accessibilityHint="Hold to talk to everyone in this ski day"
      accessibilityState={{ disabled, busy: mic === 'opening' }} disabled={disabled} pressRetentionOffset={80}
      onPressIn={() => void radio.talk()} onPressOut={() => radio.release()}
      // VoiceOver can't hold a button, so there a double tap turns the microphone on and off.
      accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => { if (mic === 'off') void radio.talk(); else radio.release() }}
      style={[styles.talk, big && styles.big, { backgroundColor: live ? '#248a3d' : c.fill, opacity: disabled ? 0.4 : 1 }]}>
      <Icon name={live ? { ios: 'waveform', android: 'graphic_eq' } : { ios: 'mic.fill', android: 'mic' }} size={big ? 26 : 20} color={ink} />
      <T kind={big ? 'heading' : 'strong'} color={ink} numberOfLines={1} maxFontSizeMultiplier={1.2}>{live ? 'Talk now' : mic === 'opening' ? 'Wait…' : big ? 'Talk' : 'Hold to talk'}</T>
    </Pressable>
  )
}
const styles = StyleSheet.create({ big: { minHeight: 72, borderRadius: 36 }, talk: { flex: 1, minHeight: 56, borderRadius: 28, borderCurve: 'continuous', flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 } })
