import { useState, type ReactNode } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { feel } from '../lib/haptics'
import { Button, Icon, T, tap, useC } from './parts'
import { EDGE } from './theme'

/** A sheet with its own name on it. `fit` is for short ones that are only as tall as what they hold. */
export function Sheet({ title, sign, fit, children }: { title: string; sign?: ReactNode; fit?: boolean; children: ReactNode }) {
  const c = useC()
  const inset = useSafeAreaInsets()
  const head = (
    <View style={styles.head}>
      {sign}
      <T kind="title" accessibilityRole="header" numberOfLines={2} style={styles.grow}>{title}</T>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={6} onPress={() => { tap(); router.back() }} style={({ pressed }) => [styles.close, { backgroundColor: c.fill, opacity: pressed ? 0.6 : 1 }]}><Icon name={{ ios: 'xmark', android: 'close' }} size={17} /></Pressable>
    </View>
  )
  if (fit) return <View style={[styles.body, { backgroundColor: c.bg, paddingBottom: Math.max(20, inset.bottom) + 8 }]}>{head}{children}</View>
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.body, { paddingBottom: inset.bottom + 32 }]} contentInsetAdjustmentBehavior="never" keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}>
      {head}{children}
    </ScrollView>
  )
}

/** A sheet with a few fields and one action. */
export function FormSheet({ title, children, action, disabled, danger, onSubmit }: { title: string; children: ReactNode; action: string; disabled?: boolean; danger?: boolean; onSubmit: () => Promise<void> }) {
  const c = useC()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit() {
    setBusy(true)
    setError('')
    try { await onSubmit(); feel.done() } catch (e) { feel.wrong(); setError((e as Error).message) }
    setBusy(false)
  }
  return (
    <Sheet fit title={title}>
      {children}
      {!!error && <T color={c.red} accessibilityRole="alert">{error}</T>}
      <Button title={action} kind={danger ? 'danger' : 'filled'} busy={busy} disabled={disabled} onPress={submit} />
    </Sheet>
  )
}
const styles = StyleSheet.create({
  body: { padding: EDGE, paddingTop: 30, gap: 24, width: '100%', maxWidth: 640, alignSelf: 'center' }, head: { flexDirection: 'row', alignItems: 'center', gap: 14 }, grow: { flex: 1 },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
})
