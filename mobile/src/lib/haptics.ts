import * as Haptics from 'expo-haptics'

const quiet = (p: Promise<void>) => { void p.catch(() => {}) }
/** What the phone does in your hand. Each feeling always means the same thing. */
export const feel = {
  /** Something was picked, or a step passed under your finger. */
  tick: () => quiet(Haptics.selectionAsync()),
  /** The number lands behind the ridge, or a sheet comes to rest. */
  land: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)),
  /** A run begins under your finger. */
  drop: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Big enough to feel through a glove. */
  firm: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  done: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  wrong: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
}
