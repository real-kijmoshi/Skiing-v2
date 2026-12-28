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

/** Weather up there, from Open-Meteo (CC BY 4.0). Snow in centimetres, wind in metres per second. */
export interface Weather {
  temp: number; wind: number; gusts: number; code: number
  /** Fresh snow in the last 24 hours, and expected in the next 24. */
  fresh: number; coming: number
  /** Seconds east of UTC at the mountain. */
  offset: number
  elevation: number
  hours: { t: number; temp: number; code: number }[]
}
/** One run of yours, or of someone in your ski day, and the pistes it followed. */
export interface Visit {
  dayId: number; userId: number; username: string; n: number
  startedAt: number; endedAt: number; vertical: number; distance: number; maxSpeed: number
  pistes: string[]
}
/** A ski area as a place: what is there, and what you and your friends did there. */
export interface Mountain { resort: Resort | null; weather: Weather | null; visits: Visit[] }
export interface KnownMountain { lat: number; lon: number; name: string | null; days: number; lastAt: number }
export interface DayTogether { dayId: number; name: string; location: string | null; startedAt: number; mine: { runs: number; vertical: number }; theirs: { runs: number; vertical: number } }
/** Someone you have shared a ski day with. */
export interface Friend extends User {
  days: DayTogether[]
  /** Set while they track in a day you are both in. */
  live: { dayId: number; phase: Phase; last: Fix } | null
}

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
