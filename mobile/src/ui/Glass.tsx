import { Platform, StyleSheet, View } from 'react-native'
import { BlurView } from 'expo-blur'
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect'
import { GLASS } from './theme'

const liquid = Platform.OS === 'ios' && isLiquidGlassAvailable()
/** What lies on the mountain lets it through: Liquid Glass on iOS 26, blur on older iPhones, a solid tone on Android. Fills its parent. */
export function Glass() {
  if (liquid) return <GlassView colorScheme="dark" tintColor={GLASS.tint} style={StyleSheet.absoluteFill} />
  if (Platform.OS === 'ios') return <BlurView tint="dark" intensity={60} style={[StyleSheet.absoluteFill, { backgroundColor: GLASS.tint }]} />
  return <View testID="glass" style={[StyleSheet.absoluteFill, { backgroundColor: GLASS.solid }]} />
}
