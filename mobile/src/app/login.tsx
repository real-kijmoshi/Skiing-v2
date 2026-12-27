import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { lastServer, parseServer } from '../lib/account'
import { signIn } from '../lib/api'
import { Backdrop } from '../ui/Backdrop'
import { Shade } from '../ui/Shade'
import { Button, Field, Floating, Group, T, useC } from '../ui/parts'

export default function Login() {
  const c = useC()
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
    <View style={[styles.fill, { backgroundColor: c.bg }]}>
    <StatusBar style="light" />
    <Backdrop />
    <Shade />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.fill}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.page, { paddingTop: inset.top + 36, paddingBottom: inset.bottom + 10 }]}>
        <View style={styles.head}>
          <T kind="display" accessibilityRole="header">Skiing</T>
          <T kind="strong">Your runs and your friends, on the real mountain.</T>
        </View>
        <Floating style={styles.panel}>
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
        </Floating>
      </ScrollView>
    </KeyboardAvoidingView>
    </View>
  )
}
const styles = StyleSheet.create({
  fill: { flex: 1 }, page: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 10, gap: 60, width: '100%', maxWidth: 480, alignSelf: 'center' }, head: { gap: 4, paddingHorizontal: 12 }, panel: { borderRadius: 40, padding: 14, gap: 8 },
})
