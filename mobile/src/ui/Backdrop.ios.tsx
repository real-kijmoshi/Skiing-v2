import { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import MapView from 'react-native-maps'
import { useReducedMotion } from 'react-native-reanimated'
import { MATTERHORN } from './map-types'

const LAP = 15_000
/** A slow flight around the Matterhorn. */
export function Backdrop() {
  const map = useRef<MapView>(null)
  const still = useReducedMotion()
  useEffect(() => {
    if (still) return
    let heading = MATTERHORN.heading
    const turn = () => { heading = (heading + 25) % 360; map.current?.animateCamera({ heading }, { duration: LAP }) }
    const first = setTimeout(turn, 1500), timer = setInterval(turn, LAP)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [still])
  return (
    <View pointerEvents="none" accessibilityElementsHidden style={StyleSheet.absoluteFill}>
      <MapView ref={map} style={StyleSheet.absoluteFill} mapType="satelliteFlyover" userInterfaceStyle="dark" showsCompass={false}
        initialCamera={{ center: { latitude: MATTERHORN.lat, longitude: MATTERHORN.lon }, heading: MATTERHORN.heading, pitch: MATTERHORN.pitch, altitude: MATTERHORN.distance * Math.cos((MATTERHORN.pitch * Math.PI) / 180), zoom: 13 }} />
    </View>
  )
}
