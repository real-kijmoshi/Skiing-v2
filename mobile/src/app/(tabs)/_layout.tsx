import { NativeTabs } from 'expo-router/unstable-native-tabs'
import type { Friend } from '@shared/types'
import { useGet } from '../../lib/api'
import { recorder } from '../../lib/recorder'
import { RideBar } from '../../ui/RideBar'
import { useC } from '../../ui/parts'

/** The system's own tab bar. While you track, your ride stays above it on every page, as music does. */
export default function Tabs() {
  const c = useC()
  const { day } = recorder.useValue()
  const { data } = useGet<Friend[]>('/friends')
  const out = data?.filter((f) => f.live).length ?? 0
  return (
    <NativeTabs tintColor={c.accent} minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="index"><NativeTabs.Trigger.Label>Mountain</NativeTabs.Trigger.Label><NativeTabs.Trigger.Icon sf={{ default: 'mountain.2', selected: 'mountain.2.fill' }} md="landscape" /></NativeTabs.Trigger>
      <NativeTabs.Trigger name="logbook"><NativeTabs.Trigger.Label>Logbook</NativeTabs.Trigger.Label><NativeTabs.Trigger.Icon sf={{ default: 'book.closed', selected: 'book.closed.fill' }} md="menu_book" /></NativeTabs.Trigger>
      <NativeTabs.Trigger name="friends"><NativeTabs.Trigger.Label>Friends</NativeTabs.Trigger.Label><NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} md="group" />{out > 0 && <NativeTabs.Trigger.Badge>{String(out)}</NativeTabs.Trigger.Badge>}</NativeTabs.Trigger>
      <NativeTabs.Trigger name="you"><NativeTabs.Trigger.Label>You</NativeTabs.Trigger.Label><NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="account_circle" /></NativeTabs.Trigger>
      {day && <NativeTabs.BottomAccessory><RideBar /></NativeTabs.BottomAccessory>}
    </NativeTabs>
  )
}
