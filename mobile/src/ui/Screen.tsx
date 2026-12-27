import { useState, type ReactNode } from 'react'
import { RefreshControl, ScrollView, StyleSheet } from 'react-native'
import { useC } from './parts'

/** A plain page or sheet. */
export function Screen({ children, refresh }: { children: ReactNode; refresh?: () => Promise<void> }) {
  const c = useC()
  const [busy, setBusy] = useState(false)
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets
      refreshControl={refresh && <RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await refresh(); setBusy(false) }} />}>
      {children}
    </ScrollView>
  )
}
const styles = StyleSheet.create({ content: { padding: 16, paddingBottom: 40, gap: 28, width: '100%', maxWidth: 640, alignSelf: 'center' } })
