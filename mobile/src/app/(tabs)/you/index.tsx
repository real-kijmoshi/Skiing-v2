import { Alert, Linking, useWindowDimensions, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Totals } from '@shared/types'
import { account } from '../../../lib/account'
import { useGet } from '../../../lib/api'
import { km, kmh, metres, minutes } from '../../../lib/format'
import { lightAt } from '../../../lib/mountain'
import { outbox } from '../../../lib/outbox'
import { signOut } from '../../../lib/session'
import { Group, Message, Row, Stats, T } from '../../../ui/parts'
import { Scene } from '../../../ui/Scene'
import { SceneScroll } from '../../../ui/SceneScroll'

const EVEREST = 8849

export default function You() {
  const { login } = account.useValue()
  const { data, error, reload } = useGet<{ totals: Totals }>('/me')
  const t = data?.totals
  const { height } = useWindowDimensions()
  const inset = useSafeAreaInsets()
  const light = lightAt(Date.now())
  const hero = Math.round(Math.min(600, height * 0.62))
  function askSignOut() {
    const waiting = outbox.waiting()
    Alert.alert('Log out?', waiting ? 'Part of your track has not uploaded yet. It stays on this phone and uploads when you log in again.' : undefined, [
      { text: 'Cancel', style: 'cancel' }, { text: 'Log out', style: 'destructive', onPress: () => void signOut() },
    ])
  }
  return (
    <SceneScroll light={light} height={hero} refresh={reload} scene={(w) => <Scene width={w} height={hero} seed={(login?.id ?? 1) * 31 + 3} light={light} runs={t?.runs ?? 0} summit={0.42} />}
      over={(
        <View style={{ paddingTop: inset.top + 14 }}>
          <T kind="strong" color="#fff">{login?.username}</T>
          <T kind="huge" color="#fff" accessibilityLabel={t ? `${metres(t.vertical)} metres skied down` : undefined} adjustsFontSizeToFit numberOfLines={1}>{t ? `${metres(t.vertical)} m` : ' '}</T>
          {!!t?.vertical && <T color="#fff">skied down, {(t.vertical / EVEREST).toFixed(1)} times the height of Everest</T>}
        </View>
      )}>
      {t ? <Stats items={[
        ['Ski days', String(t.days)], ['Distance', km(t.distance), 'km'], ['Runs', String(t.runs)],
        ['Top speed', String(kmh(t.maxSpeed)), 'km/h'], ['Best air', t.bestAir ? t.bestAir.toFixed(1) : '–', t.bestAir ? 's' : undefined], ['Highest', t.altitude === null ? '–' : metres(t.altitude), t.altitude === null ? undefined : 'm'],
        ['Skiing', minutes(t.skiTime)], ['Jumps', String(t.jumps)],
      ]} /> : error && <Message retry={reload}>{error}</Message>}
      <Group title="Settings">
        <Row title="Voice and coach" chevron onPress={() => router.push('/voice')} />
        <Row title="Location and microphone" chevron onPress={() => void Linking.openSettings()} />
      </Group>
      <Group title="Account" note={`Connected to ${login?.server.replace(/^https?:\/\//, '')}. Only people in a ski day with you can see where you are, and only while you track.`}>
        <Row title="Change password" chevron onPress={() => router.push('/password')} />
        <Row title="Log out" onPress={askSignOut} />
        <Row title="Delete account" danger onPress={() => router.push('/delete')} />
      </Group>
      <T kind="note" dim onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')} accessibilityRole="link">Pistes © OpenSnowMap, map data © OpenStreetMap contributors</T>
    </SceneScroll>
  )
}
