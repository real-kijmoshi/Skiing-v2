import { Platform } from 'react-native'

export const largeTitle = Platform.select({
  ios: { headerLargeTitleEnabled: true, headerTransparent: true, headerLargeTitleShadowVisible: false },
  default: { headerShadowVisible: false },
})
