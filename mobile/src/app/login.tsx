import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { lastServer, parseServer } from '../lib/account'
import { signIn } from '../lib/api'
import { FROM_ZERMATT, matterhorn } from '../lib/home'
import { lightAt } from '../lib/light'
import { Mountain } from '../ui/Mountain'
import { colorsIn, Lit } from '../ui/theme'
import { Button, Field, Group, T } from '../ui/parts'

export default function Login() {
  const { width, height } = useWindowDimensions()
  const [light] = useState(() => lightAt(Date.now(), FROM_ZERMATT.lat, FROM_ZERMATT.lon))
  const c = colorsIn(light)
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
    <Lit value={c}><View style={[styles.fill, { backgroundColor: c.bg }]}>
      <StatusBar style="light" />
      <View style={StyleSheet.absoluteFill}><Mountain width={width} height={height * 0.72} terrain={matterhorn()} from={FROM_ZERMATT} light={light} figure="Piste" label="Piste" scene="login" top={inset.top + 26} bottom={220} /></View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.fill} pointerEvents="box-none">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.page, { paddingBottom: inset.bottom + 6 }]}>
          <T kind="title">Your metres, behind the mountain you skied them on</T>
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
        </ScrollView>
      </KeyboardAvoidingView>
    </View></Lit>
  )
}
const styles = StyleSheet.create({ fill: { flex: 1 }, page: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: 24, gap: 14, width: '100%', maxWidth: 480, alignSelf: 'center' } })
