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
  const tall = { presentation: 'formSheet', sheetGrabberVisible: true, sheetCornerRadius: 28, sheetAllowedDetents: [0.94] as number[], contentStyle: { backgroundColor: c.bg } } as const
  const short = { ...tall, sheetAllowedDetents: 'fitToContents' as const }
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={theme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={!!login}>
            <Stack.Screen name="(tabs)" />
            {/* The mountain stays where it is while the page around it changes. */}
            <Stack.Screen name="day/[id]" options={{ animation: 'fade', animationDuration: 320 }} />
            <Stack.Screen name="summary/[id]" options={{ animation: 'fade', animationDuration: 320 }} />
            <Stack.Screen name="ride" options={{ animation: 'slide_from_bottom', gestureDirection: 'vertical' }} />
            <Stack.Screen name="coach" options={tall} />
            <Stack.Screen name="all-days" options={tall} />
            <Stack.Screen name="voice" options={tall} />
            <Stack.Screen name="lesson/[id]" options={tall} />
            <Stack.Screen name="new-day" options={short} />
            <Stack.Screen name="join" options={short} />
            <Stack.Screen name="password" options={short} />
            <Stack.Screen name="delete" options={short} />
          </Stack.Protected>
          <Stack.Protected guard={!login}><Stack.Screen name="login" /></Stack.Protected>
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  )
}
