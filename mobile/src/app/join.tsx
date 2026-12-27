import { useRef, useState } from 'react'
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import type { Day } from '@shared/types'
import { post } from '../lib/api'
import { feel } from '../lib/haptics'
import { T, useC } from '../ui/parts'
import { FormSheet } from '../ui/Sheet'
import { Sign } from '../ui/Sign'

const clean = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
/** Six signs, one for each letter. Also opens from an invite link: skiing://join?code=ABC234 */
export default function Join() {
  const c = useC()
  const invite = clean(useLocalSearchParams<{ code?: string }>().code ?? '')
  const [code, setCode] = useState(invite)
  const input = useRef<TextInputInstance>(null)
  const [width, setWidth] = useState(0)
  const size = Math.min(58, (width - 5 * 8) / 6)
  return (
    <FormSheet title="Join friends" action="Join the day" disabled={code.length < 6} onSubmit={async () => {
      const day = await post<Day>('/days/join', { code })
      router.dismissTo('/')
      router.push(`/day/${day.id}`)
    }}>
      <Pressable accessible={false} onPress={() => input.current?.focus()} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.signs}>
        {size > 0 && Array.from({ length: 6 }, (_, i) => code[i]
          ? <Sign key={i} size={size} label={code[i]} color="#0d1b3a" />
          : <View key={i} style={[styles.hole, { width: size, height: size, borderRadius: size / 2, borderColor: i === code.length ? c.accent : c.line }]} />)}
        <TextInput ref={input} testID="Code from your friend" accessibilityLabel="Code from your friend, six letters or numbers" value={code} autoFocus={!invite} caretHidden autoCapitalize="characters" autoCorrect={false} autoComplete="off"
          onChangeText={(t) => { const next = clean(t); if (next.length > code.length) feel.tick(); setCode(next) }} style={styles.input} />
      </Pressable>
      <T dim>Six letters or numbers from your friend. Everyone in the day sees where you are while you track.</T>
    </FormSheet>
  )
}
const styles = StyleSheet.create({ signs: { flexDirection: 'row', justifyContent: 'space-between', minHeight: 58, alignItems: 'center' }, hole: { borderWidth: 2.5 }, input: { ...StyleSheet.absoluteFill, opacity: 0.02, fontSize: 16 } })
