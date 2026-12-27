export interface ActivityProps { day: string; startedAt: number; speed: number; runs: number; vertical: number }
/** Live Activities only exist on iOS (activity.ios.tsx). Android shows the tracking notification instead. */
export const activity = { start(_: ActivityProps) {}, update(_: ActivityProps) {}, end() {} }
