import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { router } from 'expo-router'
import type { Day } from '@shared/types'
import { post } from '../lib/api'
import { Field, Group, T } from '../ui/parts'
import { FormSheet } from '../ui/Sheet'
import { FONT } from '../ui/theme'

export default function NewDay() {
  const [name, setName] = useState(() => new Date().toLocaleDateString('en', { weekday: 'long' }))
  const [location, setLocation] = useState('')
  return (
    <FormSheet title="New ski day" action="Make the day" disabled={!name.trim()} onSubmit={async () => {
      const day = await post<Day>('/days', { name, location })
      router.dismissTo('/')
      router.push(`/day/${day.id}`)
    }}>
      <Group>
        <Field label="Name" value={name} onChangeText={setName} maxLength={60} selectTextOnFocus style={styles.name} />
        <Field label="Resort (optional)" value={location} onChangeText={setLocation} maxLength={60} />
      </Group>
      <T dim>You get a code to share. Only people with the code can join.</T>
    </FormSheet>
  )
}
const styles = StyleSheet.create({ name: { fontFamily: FONT.sign, fontSize: 42, lineHeight: 48, minHeight: 56 } })
