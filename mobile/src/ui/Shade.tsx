import { StyleSheet } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

/** Darkens the top of the map so the title and clock stay readable on snow. */
export const Shade = () => (
  <Svg pointerEvents="none" style={[StyleSheet.absoluteFill, { height: 240 }]} width="100%" height={240}>
    <Defs><LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0b1528" stopOpacity={0.78} /><Stop offset="0.55" stopColor="#0b1528" stopOpacity={0.42} /><Stop offset="1" stopColor="#0b1528" stopOpacity={0} /></LinearGradient></Defs>
    <Rect width="100%" height={240} fill="url(#shade)" />
  </Svg>
)
