import { Stack } from 'expo-router'
import { largeTitle } from '../../../ui/header'

export default function Layout() {
  return <Stack screenOptions={largeTitle}><Stack.Screen name="index" options={{ title: 'Leaderboard' }} /></Stack>
}
