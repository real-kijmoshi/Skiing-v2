import { StyleSheet } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

/** Dusk behind screens that have no map yet. */
export function Backdrop() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs><LinearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0b1528" /><Stop offset="0.6" stopColor="#24457d" /><Stop offset="1" stopColor="#7fa6d6" /></LinearGradient></Defs>
      <Rect width="100%" height="100%" fill="url(#dusk)" />
    </Svg>
  )
}
