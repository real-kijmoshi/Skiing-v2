import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import { lastServer, parseServer } from '../lib/account'
import { signIn } from '../lib/api'
import { Button, Field, Group, T } from '../ui/parts'
import { useColors } from '../ui/theme'

export default function Login() {
  const c = useColors()
  const inset = useSafeAreaInsets()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [server, setServer] = useState(lastServer)
  const [editServer, setEditServer] = useState(!server)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    const origin = parseServer(server)
    if (!origin) { setEditServer(true); setError('Enter a server address that starts with https://.'); return }
    if (!name.trim() || !password) { setError('Enter your name and password.'); return }
    setBusy(true)
    setError('')
    try { await signIn(origin, creating, name.trim(), password) } catch (e) { setError((e as Error).message); setBusy(false) }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: '#10241f' }}>
      <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={[styles.hero, { paddingTop: inset.top }]}>
          <Svg width="100%" height="100%" viewBox="0 0 400 220" preserveAspectRatio="xMidYMax slice">
            <Path d="M0 160 70 92l34 26 62-84 44 58 30-26 70 84 40-30 50 46v54H0z" fill="#2a4a42" />
            <Path d="M0 200 90 128l50 30 70-92 60 78 40-22 90 70v28H0z" fill={c.bg} />
            <Path d="M210 66c10 30-34 38-14 62s56 20 38 48-60 14-66 44" fill="none" stroke="#ff5a1f" strokeWidth={4} strokeLinecap="round" strokeDasharray="1 9" />
          </Svg>
        </View>
        <View style={[styles.form, { backgroundColor: c.bg, paddingBottom: inset.bottom + 20 }]}>
          <View style={styles.width}>
            <T kind="title">{creating ? 'Create your account' : 'Ski together, even when you split up'}</T>
            <Group>
              <Field label="Name" value={name} onChangeText={setName} textContentType="username" autoComplete="username" autoCapitalize="none" autoCorrect={false} maxLength={24} returnKeyType="next" />
              <Field label={creating ? 'Password, at least 8 characters' : 'Password'} value={password} onChangeText={setPassword} secureTextEntry
                textContentType={creating ? 'newPassword' : 'password'} autoComplete={creating ? 'new-password' : 'current-password'} returnKeyType="go" onSubmitEditing={submit} />
              {editServer && <Field label="Server" value={server} onChangeText={setServer} placeholder="ski.example.com" keyboardType="url" autoCapitalize="none" autoCorrect={false} />}
            </Group>
            {!!error && <T color={c.red} accessibilityRole="alert">{error}</T>}
            <Button title={creating ? 'Create account' : 'Log in'} busy={busy} onPress={submit} />
            <Button kind="plain" title={creating ? 'I already have an account' : 'Create an account'} onPress={() => { setCreating(!creating); setError('') }} />
            {!editServer && <Button kind="plain" title="Use another server" onPress={() => setEditServer(true)} />}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
const styles = StyleSheet.create({ hero: { flex: 1, minHeight: 200 }, form: { paddingHorizontal: 20, marginTop: -1 }, width: { gap: 14, width: '100%', maxWidth: 480, alignSelf: 'center' } })
