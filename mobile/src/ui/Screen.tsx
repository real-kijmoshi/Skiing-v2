import { useState, type ReactNode } from 'react'
import { RefreshControl, ScrollView, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { T, useC } from './parts'
import { EDGE } from './theme'

/** A plain page or sheet. */
export function Screen({ children, refresh, title }: { children: ReactNode; refresh?: () => Promise<void>; title?: string }) {
  const inset = useSafeAreaInsets()
  const c = useC()
  const [busy, setBusy] = useState(false)
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.content, title && { paddingTop: inset.top + 14, paddingBottom: inset.bottom + 120 }]} contentInsetAdjustmentBehavior={title ? 'never' : 'automatic'}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets
      refreshControl={refresh && <RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await refresh(); setBusy(false) }} />}>
      {title && <T kind="display" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityRole="header">{title}</T>}
      {children}
    </ScrollView>
  )
}
const styles = StyleSheet.create({ content: { padding: EDGE, paddingBottom: 40, gap: 28, width: '100%', maxWidth: 640, alignSelf: 'center' } })
