import { useState } from 'react'
import { router, useLocalSearchParams } from 'expo-router'
import type { Day } from '@shared/types'
import { post } from '../lib/api'
import { FormSheet } from '../ui/FormSheet'
import { Field, Group } from '../ui/parts'
import { rounded } from '../ui/theme'

/** Also opens from an invite link: skiing://join?code=ABC234 */
export default function Join() {
  const invite = useLocalSearchParams<{ code?: string }>().code ?? ''
  const [code, setCode] = useState(invite.toUpperCase().slice(0, 6))
  return (
    <FormSheet action="Join the day" disabled={code.trim().length < 6} onSubmit={async () => {
      const day = await post<Day>('/days/join', { code })
      router.dismissTo('/')
      router.push(`/day/${day.id}`)
    }}>
      <Group note="Everyone in the day sees where you are while you track.">
        <Field label="Code from your friend" value={code} onChangeText={(t) => setCode(t.toUpperCase())} maxLength={6} autoFocus={!invite}
          autoCapitalize="characters" autoCorrect={false} autoComplete="off" style={{ fontFamily: rounded, fontSize: 28, lineHeight: 36, fontWeight: '600', letterSpacing: 6 }} />
      </Group>
    </FormSheet>
  )
}
