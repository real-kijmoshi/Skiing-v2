import { Stack } from 'expo-router'
import { useColors } from '../../../ui/theme'

export default function Layout() {
  const c = useColors()
  return <Stack screenOptions={{ title: 'Friends', headerLargeTitle: true, headerShadowVisible: false, headerLargeTitleShadowVisible: false, headerTintColor: c.accentText, headerTitleStyle: { color: c.text }, headerTransparent: process.env.EXPO_OS === 'ios', headerStyle: process.env.EXPO_OS === 'ios' ? undefined : { backgroundColor: c.bg } }} />
}
