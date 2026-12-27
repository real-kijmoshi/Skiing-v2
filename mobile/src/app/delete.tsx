import { useState } from 'react'
import { account } from '../lib/account'
import { post } from '../lib/api'
import { outbox } from '../lib/outbox'
import { recorder } from '../lib/recorder'
import { session } from '../lib/session'
import { voice } from '../lib/voice'
import { FormSheet } from '../ui/Sheet'
import { Field, Group, T } from '../ui/parts'

export default function Delete() {
  const [password, setPassword] = useState('')
  return (
    <FormSheet title="Delete account" action="Delete my account" danger disabled={!password} onSubmit={async () => {
      const { id } = account.login!
      await post('/me/delete', { password })
      outbox.forget(id)
      await recorder.stop()
      voice.stop()
      session.close()
      account.forget()
    }}>
      <T>This deletes your account, positions, runs and jumps from the server right away. You can't undo it. Days you started with friends stay for them.</T>
      <Group><Field label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password" autoComplete="current-password" /></Group>
    </FormSheet>
  )
}
