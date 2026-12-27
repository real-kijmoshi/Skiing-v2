import { Stack } from 'expo-router'

/** The mountain scene is the header here. */
export default function Layout() {
  return <Stack screenOptions={{ headerShown: false }} />
}
