/** Units everywhere: metres, metres per second, seconds; timestamps are epoch milliseconds. */
export interface Fix {
  lat: number
  lon: number
  alt: number | null
  speed: number | null
  accuracy: number | null
  t: number
}

export interface Stats {
  runs: number
  distance: number
  vertical: number
  maxSpeed: number
  skiTime: number
  jumps: number
  bestAir: number
}

export interface Run {
  n: number
  startedAt: number
  endedAt: number
  distance: number
  vertical: number
  maxSpeed: number
  skiTime: number
}

export type Phase = 'unknown' | 'down' | 'up'

export interface User { id: number; username: string }

export interface Member extends User {
  stats: Stats
  phase: Phase
  last: Fix | null
}

export interface DaySummary {
  id: number
  name: string
  location: string | null
  startedAt: number
  endedAt: number | null
  creatorId: number
  memberCount: number
  mine: Stats
}

export interface Day extends DaySummary {
  code: string
  members: Member[]
}

export interface Totals extends Stats { days: number; altitude: number | null }

export type Difficulty = 'green' | 'blue' | 'red' | 'black' | 'freeride' | 'unknown'
/** `line` holds [lat, lon] pairs. */
export interface Piste { name: string | null; difficulty: Difficulty; line: [number, number][] }
export interface Lift { name: string | null; kind: string; line: [number, number][] }
/** From OpenStreetMap, © OpenStreetMap contributors, ODbL. */
export interface Resort { name: string | null; pistes: Piste[]; lifts: Lift[] }

export type Metric = 'maxSpeed' | 'distance' | 'vertical' | 'runs' | 'bestAir'
export interface LeaderRow { id: number; username: string; value: number }

/** Messages the server pushes on /ws. Binary frames are walkie-talkie audio (see shared/audio.ts). */
export type ServerMessage =
  | { type: 'member'; member: Member }
  | { type: 'run'; userId: number; run: Run }
  | { type: 'jump'; userId: number; air: number }
  | { type: 'talk'; userId: number; on: boolean }
  | { type: 'left'; userId: number }
  | { type: 'ended'; endedAt: number }

export type CoachId = 'greta' | 'max' | 'kai'
export interface CoachTurn { role: 'user' | 'assistant'; content: string }
export interface CoachReply { text: string; source: 'ai' | 'offline' }
