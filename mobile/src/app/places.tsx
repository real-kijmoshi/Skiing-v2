import { useState } from 'react'
import { View } from 'react-native'
import { router } from 'expo-router'
import * as Location from 'expo-location'
import { FAMOUS } from '@shared/famous'
import { date } from '../lib/format'
import { isNear, place, useSpot, type Spot } from '../lib/place'
import { Field, Group, Message, Row } from '../ui/parts'
import { Sheet } from '../ui/Sheet'

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** Which mountain to look at: yours, the one you are standing on, or one you dream of. */
export default function Places() {
  const { spot, yours } = useSpot()
  const [words, setWords] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const q = plain(words.trim())
  const pick = (at: Spot) => { place.go(at); router.back() }
  async function here() {
    setProblem('')
    setBusy(true)
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted) setProblem('Piste may not see where you are. You can change that in Settings.')
      else { const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }); pick({ lat: coords.latitude, lon: coords.longitude, name: null }) }
    } catch { setProblem('Your phone doesn’t know where it is right now.') }
    setBusy(false)
  }
  const mine = (yours ?? []).filter((m) => plain(m.name ?? '').includes(q))
  const others = FAMOUS.filter(([name, country, lat, lon]) => plain(`${name} ${country}`).includes(q) && !mine.some((m) => isNear(m, { lat, lon })))
  const is = (at: { lat: number; lon: number }) => !!spot && Math.abs(spot.lat - at.lat) < 1e-4 && Math.abs(spot.lon - at.lon) < 1e-4
  return (
    <Sheet title="Mountains">
      <Group><Field label="Search" value={words} onChangeText={setWords} autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search" /></Group>
      {!q && <Group note={problem || undefined}><Row title={busy ? 'Finding you…' : 'Where I am now'} onPress={busy ? undefined : () => void here()} /></Group>}
      {mine.length > 0 && <Group title="Skied by you">{mine.map((m) => <Row key={`${m.lat},${m.lon}`} title={m.name ?? 'Unnamed mountain'} detail={`${m.days} ${m.days === 1 ? 'day' : 'days'}, last on ${date(m.lastAt)}`} selected={is(m)} onPress={() => pick({ lat: m.lat, lon: m.lon, name: m.name })} />)}</Group>}
      {others.length > 0 && <Group title="To look around">{others.map(([name, country, lat, lon]) => <Row key={name} title={name} detail={country} selected={is({ lat, lon })} onPress={() => pick({ name, lat, lon })} />)}</Group>}
      {!mine.length && !others.length && <Message>No mountain by that name in the list. Yours appear here once you have skied them.</Message>}
    </Sheet>
  )
}
