import { useState, type ReactNode } from 'react'
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet } from 'react-native'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Icon, tap, useC } from './parts'
import { EDGE, FONT } from './theme'

export interface Action { icon: React.ComponentProps<typeof Icon>['name']; label: string; onPress: () => void }
/** An ordinary page under the system's own title bar. The large title shrinks into it as you scroll. */
export function Page({ title, large, left, actions, search, refresh, children }: {
  title: string; large?: boolean; left?: Action; actions?: Action[]
  search?: { placeholder: string; onChange: (text: string) => void }; refresh?: () => Promise<unknown>; children: ReactNode
}) {
  const c = useC()
  const [busy, setBusy] = useState(false)
  const button = (a: Action) => (
    <Pressable key={a.label} accessibilityRole="button" accessibilityLabel={a.label} hitSlop={4} onPress={() => { tap(); a.onPress() }} style={({ pressed }) => [styles.action, pressed && styles.pressed]}><Icon name={a.icon} size={21} color={c.text} /></Pressable>
  )
  return <>
    <Stack.Screen options={{
      title, headerLargeTitleEnabled: !!large, headerShadowVisible: false, headerTransparent: Platform.OS === 'ios', headerStyle: Platform.OS === 'ios' ? undefined : { backgroundColor: c.bg }, headerTintColor: c.text, headerBackButtonDisplayMode: 'minimal',
      headerTitleStyle: { fontFamily: FONT.sign, fontSize: 24, color: c.text }, headerLargeTitleStyle: { fontFamily: FONT.sign, fontSize: 44, color: c.text },
      headerLeft: left && (() => button(left)), headerRight: actions && (() => <>{actions.map(button)}</>),
      headerSearchBarOptions: search && { placeholder: search.placeholder, hideWhenScrolling: false, onChangeText: (e) => search.onChange(e.nativeEvent.text), onCancelButtonPress: () => search.onChange('') },
    }} />
    <StatusBar style="auto" />
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      refreshControl={refresh && <RefreshControl refreshing={busy} onRefresh={async () => { setBusy(true); await refresh(); setBusy(false) }} />}>{children}</ScrollView>
  </>
}
const styles = StyleSheet.create({
  content: { padding: EDGE, paddingTop: 12, paddingBottom: 48, gap: 28, width: '100%', maxWidth: 700, alignSelf: 'center' },
  action: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }, pressed: { opacity: 0.5 },
})
