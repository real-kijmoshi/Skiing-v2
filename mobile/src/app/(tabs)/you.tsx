import { Alert, Linking } from 'react-native'
import { router, useIsFocused } from 'expo-router'
import type { Totals } from '@shared/types'
import { account } from '../../lib/account'
import { useGet } from '../../lib/api'
import { km, kmh, hours } from '../../lib/format'
import { outbox } from '../../lib/outbox'
import { signOut } from '../../lib/session'
import { StatusBar } from 'expo-status-bar'
import { Fall } from '../../ui/Fall'
import { Group, Message, Row, Stats, T } from '../../ui/parts'
import { Screen } from '../../ui/Screen'

export default function You() {
  const { login } = account.useValue()
  const { data, error, reload } = useGet<{ totals: Totals }>('/me')
  const focused = useIsFocused()
  const t = data?.totals
  function askSignOut() {
    const waiting = outbox.waiting()
    Alert.alert('Log out?', waiting ? 'Part of your track has not uploaded yet. It stays on this phone and uploads when you log in again.' : undefined, [
      { text: 'Cancel', style: 'cancel' }, { text: 'Log out', style: 'destructive', onPress: () => void signOut() },
    ])
  }
  return (
    <Screen refresh={reload} title={login?.username}>
      {focused && <StatusBar style="dark" />}
      {t ? <>
        <Fall metres={t.vertical} />
        {t.runs > 0 && <Stats items={[
          ['Ski days', String(t.days)], ['Runs', String(t.runs)], ['Distance', km(t.distance), 'km'], ['Top speed', String(kmh(t.maxSpeed)), 'km/h'], ['Skiing', ...hours(t.skiTime)], ['Best air', t.bestAir ? t.bestAir.toFixed(1) : '–', t.bestAir ? 's' : undefined],
        ]} />}
      </> : error && <Message retry={reload}>{error}</Message>}
      <Group title="Settings">
        <Row title="Voice and coach" chevron onPress={() => router.push('/voice')} />
        <Row title="Location and microphone" chevron onPress={() => void Linking.openSettings()} />
      </Group>
      <Group title="Account" note={`Connected to ${login?.server.replace(/^https?:\/\//, '')}. Only people in a ski day with you can see where you are, and only while you track.`}>
        <Row title="Change password" chevron onPress={() => router.push('/password')} />
        <Row title="Log out" onPress={askSignOut} />
        <Row title="Delete account" danger onPress={() => router.push('/delete')} />
      </Group>
      <T kind="note" dim onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')} accessibilityRole="link">Pistes and lifts © OpenStreetMap contributors and OpenSnowMap. Elevation from Terrain Tiles: Mapzen, NASA, USGS, Copernicus and national surveys.</T>
    </Screen>
  )
}
