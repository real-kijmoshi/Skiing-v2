import { useState } from 'react'
import { Alert } from 'react-native'
import { router } from 'expo-router'
import { account } from '../lib/account'
import { post } from '../lib/api'
import { session } from '../lib/session'
import { FormSheet } from '../ui/Sheet'
import { Field, Group, T } from '../ui/parts'

export default function Password() {
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  return (
    <FormSheet title="Change password" action="Change it" disabled={!current || password.length < 8} onSubmit={async () => {
      const { token } = await post<{ token: string }>('/me/password', { current, password, client: 'app' })
      account.save({ ...account.login!, token })
      session.reconnect()
      router.back()
      Alert.alert('Password changed', 'Your other devices have been logged out.')
    }}>
      <Group>
        <Field label="Current password" value={current} onChangeText={setCurrent} secureTextEntry textContentType="password" autoComplete="current-password" />
        <Field label="New password, at least 8 characters" value={password} onChangeText={setPassword} secureTextEntry textContentType="newPassword" autoComplete="new-password" />
      </Group>
      <T dim>This logs out all your other devices.</T>
    </FormSheet>
  )
}
