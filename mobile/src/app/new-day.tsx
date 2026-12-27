import { useState } from 'react'
import { router } from 'expo-router'
import type { Day } from '@shared/types'
import { post } from '../lib/api'
import { FormSheet } from '../ui/FormSheet'
import { Field, Group } from '../ui/parts'

export default function NewDay() {
  const [name, setName] = useState(() => new Date().toLocaleDateString('en', { weekday: 'long' }))
  const [location, setLocation] = useState('')
  return (
    <FormSheet action="Start the day" disabled={!name.trim()} onSubmit={async () => {
      const day = await post<Day>('/days', { name, location })
      router.dismissTo('/')
      router.push(`/day/${day.id}`)
    }}>
      <Group note="You get a code to share. Only people with the code can join.">
        <Field label="Name" value={name} onChangeText={setName} maxLength={60} selectTextOnFocus />
        <Field label="Resort (optional)" value={location} onChangeText={setLocation} maxLength={60} />
      </Group>
    </FormSheet>
  )
}
