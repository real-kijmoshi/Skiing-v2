import { useEffect } from 'react'
import { AppState } from 'react-native'
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { account } from '../lib/account'
import { outbox } from '../lib/outbox'
import { recorder } from '../lib/recorder'
import { session } from '../lib/session'
import { useColors } from '../ui/theme'

export default function Root() {
  const c = useColors()
  const { login } = account.useValue()
  useEffect(() => {
    if (login) {
      void outbox.flush()
      // After a restart in the middle of a day, friends and voice come back along with tracking.
      void recorder.resume().then(() => { if (recorder.state.day) session.open(recorder.state.day.dayId) })
    }
    else void recorder.stop() // also when the server ended the login
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void outbox.flush() })
    return () => sub.remove()
  }, [login])

  const base = DefaultTheme
  const theme = { ...base, colors: { ...base.colors, primary: c.accentText, background: c.bg, card: c.bg, text: c.text, border: c.line } }
  const sheet = { presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.55, 1] as number[], headerShown: true } as const
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={theme}>
        <Stack screenOptions={{ headerShown: false, headerBackButtonDisplayMode: 'minimal' }}>
          <Stack.Protected guard={!!login}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="day/[id]" />
            <Stack.Screen name="ride" options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="coach" options={{ ...sheet, sheetAllowedDetents: [1], title: 'Coach' }} />
            <Stack.Screen name="all-days" options={{ ...sheet, sheetAllowedDetents: [1], title: 'All ski days' }} />
            <Stack.Screen name="new-day" options={{ ...sheet, title: 'New ski day' }} />
            <Stack.Screen name="join" options={{ ...sheet, title: 'Join friends' }} />
            <Stack.Screen name="lesson/[id]" options={{ ...sheet, title: '' }} />
            <Stack.Screen name="voice" options={{ ...sheet, title: 'Voice' }} />
            <Stack.Screen name="password" options={{ ...sheet, title: 'Change password' }} />
            <Stack.Screen name="delete" options={{ ...sheet, title: 'Delete account' }} />
          </Stack.Protected>
          <Stack.Protected guard={!login}><Stack.Screen name="login" /></Stack.Protected>
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  )
}
