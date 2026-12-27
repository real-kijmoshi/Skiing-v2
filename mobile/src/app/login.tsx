import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { lastServer, parseServer } from '../lib/account'
import { signIn } from '../lib/api'
import { lightAt } from '../lib/mountain'
import { Button, ColorsContext, Field, Group, T } from '../ui/parts'
import { Scene } from '../ui/Scene'
import { Snow } from '../ui/Snow'
import { sceneColors } from '../ui/theme'

export default function Login() {
  const light = lightAt(Date.now())
  const c = sceneColors(light)
  const { width, height } = useWindowDimensions()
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
    <ColorsContext value={c}>
      <StatusBar style="light" />
      <View style={StyleSheet.absoluteFill}><Scene width={width} height={height} seed={3} light={light} summit={0.29} runs={7} /></View>
      <Snow />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.fill}>
        <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={[styles.page, { paddingTop: inset.top + 24, paddingBottom: inset.bottom + 14 }]}>
          <T kind="display" color="#fff" accessibilityRole="header" style={styles.title}>{creating ? 'Join the\nmountain' : 'Split up.\nStay together.'}</T>
          <View style={[styles.width, { backgroundColor: c.bg }]}>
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
        </ScrollView>
      </KeyboardAvoidingView>
    </ColorsContext>
  )
}
const styles = StyleSheet.create({
  fill: { flex: 1 }, page: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 12, gap: 180 }, title: { paddingHorizontal: 10 },
  width: { gap: 8, padding: 14, borderRadius: 34, borderCurve: 'continuous', width: '100%', maxWidth: 480, alignSelf: 'center' },
})
