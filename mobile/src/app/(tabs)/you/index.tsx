import { Alert, Linking, View } from 'react-native'
import { router } from 'expo-router'
import type { Totals } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { km, kmh, metres, hours } from '../../../lib/format'
import { outbox } from '../../../lib/outbox'
import { signOut } from '../../../lib/session'
import { Group, Message, Row, Stats, T } from '../../../ui/parts'
import { Screen } from '../../../ui/Screen'

export default function You() {
  const { login } = account.useValue()
  const { data, error, reload } = useGet<{ totals: Totals }>('/me')
  const t = data?.totals
  function askSignOut() {
    const waiting = outbox.waiting()
    Alert.alert('Log out?', waiting ? 'Part of your track has not uploaded yet. It stays on this phone and uploads when you log in again.' : undefined, [
      { text: 'Cancel', style: 'cancel' }, { text: 'Log out', style: 'destructive', onPress: () => void signOut() },
    ])
  }
  return (
    <Screen refresh={reload}>
      {t && <View accessible><T kind="huge" numberOfLines={1} adjustsFontSizeToFit>{metres(t.vertical)}</T><T dim>metres skied down</T></View>}
      {t ? <Stats items={[
        ['Ski days', String(t.days)], ['Distance', km(t.distance), 'km'], ['Runs', String(t.runs)],
        ['Top speed', String(kmh(t.maxSpeed)), 'km/h'], ['Best air', t.bestAir ? t.bestAir.toFixed(1) : '–', t.bestAir ? 's' : undefined], ['Highest', t.altitude === null ? '–' : metres(t.altitude), t.altitude === null ? undefined : 'm'],
        ['Skiing', ...hours(t.skiTime)], ['Jumps', String(t.jumps)],
     
      ]} /> : error && <Message retry={reload}>{error}</Message>}
      <Group title="Settings">
        <Row title="Voice and coach" chevron onPress={() => router.push('/voice')} />
        <Row title="Location and microphone" chevron onPress={() => void Linking.openSettings()} />
      </Group>
      <Group title={login?.username} note={`Connected to ${login?.server.replace(/^https?:\/\//, '')}. Only people in a ski day with you can see where you are, and only while you track.`}>
        <Row title="Change password" chevron onPress={() => router.push('/password')} />
        <Row title="Log out" onPress={askSignOut} />
        <Row title="Delete account" danger onPress={() => router.push('/delete')} />
      </Group>
      <T kind="note" dim onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')} accessibilityRole="link">Pistes © OpenSnowMap, map data © OpenStreetMap contributors</T>
    </Screen>
  )
}
