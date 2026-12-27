import { Alert, Linking, Platform } from 'react-native'
import { requireOptionalNativeModule } from 'expo'
import { router } from 'expo-router'
import type { Totals } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { date, km, kmh, hours } from '../../../lib/format'
import { outbox } from '../../../lib/outbox'
import { place, useSpot } from '../../../lib/place'
import { signOut } from '../../../lib/session'
import { Fall } from '../../../ui/Fall'
import { Group, Message, Row, Stats, T } from '../../../ui/parts'
import { Page } from '../../../ui/Page'

async function openBootSensor() {
  const sensor = requireOptionalNativeModule<{ open: () => Promise<boolean> }>('PisteMotion')
  if (!sensor) {
    Alert.alert('Rebuild Piste', 'Install the iOS build with PisteMotion. This test needs a real iPhone.')
    return
  }
  try {
    if (!await sensor.open()) Alert.alert('Close other sheets and try again.')
  } catch {
    Alert.alert('Could not open the sensor test.')
  }
}

export default function You() {
  const { login } = account.useValue()
  const { data, error, reload } = useGet<{ totals: Totals }>('/me')
  const { yours } = useSpot()
  const t = data?.totals
  function askSignOut() {
    const waiting = outbox.waiting()
    Alert.alert('Log out?', waiting ? 'Part of your track has not uploaded yet. It stays on this phone and uploads when you log in again.' : undefined, [
      { text: 'Cancel', style: 'cancel' }, { text: 'Log out', style: 'destructive', onPress: () => void signOut() },
    ])
  }
  return (
    <Page large refresh={reload} title={login?.username ?? 'You'}>
      {t ? <>
        <Fall metres={t.vertical} />
        {t.runs > 0 && <Stats items={[
          ['Ski days', String(t.days)], ['Runs', String(t.runs)], ['Distance', km(t.distance), 'km'], ['Top speed', String(kmh(t.maxSpeed)), 'km/h'], ['Skiing', ...hours(t.skiTime)], ['Best air', t.bestAir ? t.bestAir.toFixed(1) : '–', t.bestAir ? 's' : undefined],
        ]} />}
      </> : error && <Message retry={reload}>{error}</Message>}
      {!!yours?.length && <Group title={yours.length === 1 ? 'Your mountain' : 'Your mountains'}>
        {yours.map((m) => <Row key={`${m.lat},${m.lon}`} title={m.name ?? 'Unnamed mountain'} detail={`Last on ${date(m.lastAt)}`} value={`${m.days} ${m.days === 1 ? 'day' : 'days'}`} chevron onPress={() => { place.go({ lat: m.lat, lon: m.lon, name: m.name }); router.navigate('/') }} />)}
      </Group>}
      <Group title="Settings">
        {Platform.OS === 'ios' && <Row title="Boot Sensor" detail="AirPods motion test" chevron onPress={() => void openBootSensor()} />}
        <Row title="Voice and coach" chevron onPress={() => router.push('/voice')} />
        <Row title="Location and microphone" chevron onPress={() => void Linking.openSettings()} />
      </Group>
      <Group title="Account" note={`Connected to ${login?.server.replace(/^https?:\/\//, '')}. Only people in a ski day with you can see where you are, and only while you track.`}>
        <Row title="Change password" chevron onPress={() => router.push('/password')} />
        <Row title="Log out" onPress={askSignOut} />
        <Row title="Delete account" danger onPress={() => router.push('/delete')} />
      </Group>
      <T kind="note" dim onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')} accessibilityRole="link">Pistes and lifts © OpenStreetMap contributors and OpenSnowMap. Elevation from Terrain Tiles: Mapzen, NASA, USGS, Copernicus and national surveys. Weather by Open-Meteo.com, CC BY 4.0.</T>
    </Page>
  )
}
