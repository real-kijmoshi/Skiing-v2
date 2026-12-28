import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import express, { type NextFunction, type Request, type Response } from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import type { User } from '../shared/types.js'
import { Auth, COOKIE, COOKIE_TTL, tokenFrom } from './auth.js'
import { Coach } from './coach.js'
import type { DB } from './db.js'
import { Live } from './live.js'
import { Resorts } from './resorts.js'
import { Terrains } from './terrain.js'
import { pack } from '../shared/terrain.js'
import { Mountains } from './mountains.js'
import { Store } from './store.js'
import { Weathers } from './weather.js'

class HttpError extends Error { constructor(public status: number, message: string) { super(message) } }

const username = z.string().trim().min(2, 'Use a name with at least 2 characters').max(24, 'Use a name with at most 24 characters')
  .regex(/^[\p{L}\p{N} ._-]+$/u, 'Use only letters, numbers, spaces, dots, dashes and underscores in your name')
const newPassword = z.string().min(8, 'Use a password with at least 8 characters').max(200)
const client = z.enum(['web', 'app']).default('web')
const register = z.object({ username, password: newPassword, client })
const login = z.object({ username: z.string().max(200), password: z.string().max(200), client })
const newDay = z.object({
  name: z.string().trim().min(1, 'Give the day a name').max(60),
  location: z.string().trim().max(60).optional(),
})
const fixes = z.object({
  fixes: z.array(z.object({
    lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180),
    alt: z.number().min(-500).max(9000).nullable(), speed: z.number().min(0).nullable().catch(null),
    accuracy: z.number().min(0).nullable(), t: z.number().int().positive(),
  })).min(1).max(500),
})
const jump = z.object({ t: z.number().int().positive(), air: z.number().min(0.2).max(5) })
const ask = z.object({
  coach: z.enum(['greta', 'max', 'kai']),
  message: z.string().trim().min(1).max(500),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(2000) })).max(12)
    .refine((h) => !h.length || h[0]!.role === 'user', 'History must start with the skier').default([]),
})
const place = z.object({ lat: z.coerce.number().min(-75).max(75), lon: z.coerce.number().min(-180).max(180) })
const span = z.object({ from: z.coerce.number().int().positive().optional(), to: z.coerce.number().int().positive().optional() })
const metric = z.enum(['maxSpeed', 'distance', 'vertical', 'runs', 'bestAir'])
const param = (v: unknown) => {
  const n = Number(v)
  if (!Number.isSafeInteger(n) || n < 1) throw new HttpError(404, 'Not found')
  return n
}

export interface Options { webDir?: string; coach?: Coach; resorts?: Resorts; terrains?: Terrains; weathers?: Weathers; trustProxy?: number; loginLimit?: number }

export function createApp(db: DB, opts: Options = {}) {
  const app = express()
  const server = createServer(app)
  const auth = new Auth(db)
  const store = new Store(db)
  const coach = opts.coach ?? new Coach()
  const resorts = opts.resorts ?? new Resorts(db)
  const terrains = opts.terrains ?? new Terrains(db)
  const mountains = new Mountains(store, resorts, opts.weathers ?? new Weathers())
  const live = new Live(server, auth, store)
  app.set('trust proxy', opts.trustProxy ?? 0)

  app.use(helmet({
    // OpenStreetMap refuses tile requests that carry no referrer.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: { directives: {
      'img-src': ["'self'", 'data:', 'https://tile.openstreetmap.org', 'https://tiles.opensnowmap.org'],
      'media-src': ["'self'", 'blob:'],
      'upgrade-insecure-requests': null, // the app must also work on plain http://localhost
    } },
  }))
  app.use(express.json({ limit: '200kb' }))
  // Logins are cookies: only accept JSON bodies, which other sites can't send without CORS.
  app.use('/api', (req, _res, next) => {
    if (req.method !== 'GET' && !req.is('application/json')) throw new HttpError(415, 'Send JSON')
    next()
  })

  /** Browsers get an httpOnly cookie. The apps get a token, which they keep in the Keychain or Keystore. */
  const signIn = (req: Request, res: Response, user: User, client: 'web' | 'app') => {
    const token = auth.issue(user.id)
    res.set('Cache-Control', 'no-store')
    if (client === 'app') return res.json({ ...user, token })
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: COOKIE_TTL, path: '/' })
    return res.json(user)
  }
  const limiter = rateLimit({
    windowMs: 15 * 60_000, limit: opts.loginLimit ?? 30, standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many attempts. Wait 15 minutes and try again.' },
  })

  app.get('/health', (_req, res) => { res.json({ ok: true }) })
  app.post('/api/register', limiter, async (req, res) => {
    const body = register.parse(req.body)
    const user = await auth.register(body.username, body.password)
    if (!user) throw new HttpError(409, 'That name is taken')
    signIn(req, res.status(201), user, body.client)
  })
  app.post('/api/login', limiter, async (req, res) => {
    const body = login.parse(req.body)
    const user = await auth.login(body.username.trim(), body.password)
    if (!user) throw new HttpError(401, 'Wrong name or password')
    signIn(req, res, user, body.client)
  })
  app.post('/api/logout', (req, res) => {
    const token = tokenFrom(req)
    if (token) { auth.revoke(token); live.dropLogin(token) }
    res.clearCookie(COOKIE, { path: '/' }).json({ ok: true })
  })

  app.use('/api', (req, res, next) => {
    const user = auth.user(tokenFrom(req))
    if (!user) throw new HttpError(401, 'Log in first')
    res.locals.user = user
    next()
  })
  const me = (res: Response) => res.locals.user as User
  /** The day in the URL. People outside it get the same 404 as for a day that doesn't exist. */
  const dayOf = (req: Request, res: Response) => {
    const day = store.dayFor(param(req.params.id), me(res).id)
    if (!day) throw new HttpError(404, 'Ski day not found')
    return day
  }

  app.get('/api/me', (_req, res) => { res.json({ ...me(res), totals: store.totals(me(res).id), aiCoach: coach.online }) })
  app.post('/api/me/password', limiter, async (req, res) => {
    const body = z.object({ current: z.string().max(200), password: newPassword, client }).parse(req.body)
    if (!await auth.checkPassword(me(res).id, body.current)) throw new HttpError(403, 'That is not your current password')
    await auth.setPassword(me(res).id, body.password)
    live.dropUser(me(res).id)
    signIn(req, res, me(res), body.client)
  })
  app.post('/api/me/delete', limiter, async (req, res) => {
    const body = z.object({ password: z.string().max(200) }).parse(req.body)
    const { id } = me(res)
    if (!await auth.checkPassword(id, body.password)) throw new HttpError(403, 'Wrong password')
    live.dropUser(id)
    for (const dayId of store.deleteUser(id)) live.send(dayId, { type: 'left', userId: id })
    res.clearCookie(COOKIE, { path: '/' }).json({ ok: true })
  })
  app.get('/api/leaderboard', (req, res) => { res.json(store.leaderboard(me(res).id, metric.parse(req.query.metric))) })
  app.get('/api/days', (_req, res) => { res.json(store.days(me(res).id)) })
  app.post('/api/days', (req, res) => {
    const body = newDay.parse(req.body)
    const id = store.createDay(me(res).id, body.name, body.location || null)
    res.status(201).json(store.day(id, me(res).id))
  })
  const joinLimiter = rateLimit({
    windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false,
    keyGenerator: (_req, res) => String(me(res as Response).id),
    message: { error: 'Too many tries. Wait a minute.' },
  })
  app.post('/api/days/join', joinLimiter, (req, res) => {
    const { code } = z.object({ code: z.string().trim().max(20) }).parse(req.body)
    const day = store.dayByCode(code)
    if (!day) throw new HttpError(404, 'No ski day has that code')
    if (!store.dayFor(day.id, me(res).id)) {
      if (day.ended_at) throw new HttpError(409, 'That ski day has ended')
      store.addMember(day.id, me(res).id)
      live.sendMember(day.id, me(res).id)
    }
    res.json(store.day(day.id, me(res).id))
  })
  app.get('/api/days/:id', (req, res) => { res.json(store.day(dayOf(req, res).id, me(res).id)) })
  app.post('/api/days/:id/end', (req, res) => {
    const day = dayOf(req, res)
    if (day.creator_id !== me(res).id) throw new HttpError(403, 'Only the person who started the day can end it')
    const endedAt = store.endDay(day.id)
    live.send(day.id, { type: 'ended', endedAt })
    res.json({ endedAt })
  })
  app.post('/api/days/:id/positions', (req, res) => {
    const day = dayOf(req, res)
    const result = store.record(day.id, me(res).id, fixes.parse(req.body).fixes)
    if (result.accepted) live.sendMember(day.id, me(res).id)
    for (const run of result.finished) live.send(day.id, { type: 'run', userId: me(res).id, run })
    res.json({ accepted: result.accepted })
  })
  app.post('/api/days/:id/jumps', (req, res) => {
    const day = dayOf(req, res)
    const body = jump.parse(req.body)
    if (body.t < day.started_at - 300_000 || body.t > Math.min(Date.now() + 300_000, day.ended_at ?? Infinity)) throw new HttpError(409, 'Jump is outside this ski day')
    if (store.jump(day.id, me(res).id, body.t, body.air)) {
      live.sendMember(day.id, me(res).id)
      live.send(day.id, { type: 'jump', userId: me(res).id, air: body.air })
    }
    res.json({ ok: true })
  })
  app.get('/api/days/:id/members/:userId', (req, res) => {
    const day = dayOf(req, res)
    const userId = param(req.params.userId)
    if (!store.member(day.id, userId)) throw new HttpError(404, 'Not in this ski day')
    // A whole day comes with some points left out. One run alone, between two times, has all of them.
    const { from, to } = span.parse(req.query)
    const some = from !== undefined && to !== undefined && to > from && to - from <= 3 * 3600_000
    res.json({ trail: some ? store.stretch(day.id, userId, from, to) : store.trail(day.id, userId), runs: store.runs(day.id, userId) })
  })
  /** Pistes and lifts around the caller's own track. 204 until they have moved. */
  app.get('/api/days/:id/resort', async (req, res) => {
    const day = dayOf(req, res)
    const at = store.whereabouts(day.id, me(res).id)
    if (!at) return void res.status(204).end()
    const resort = await resorts.near(at)
    if (!resort) throw new HttpError(503, 'Piste data is not available right now')
    if (resort.name) store.suggestLocation(day.id, resort.name)
    res.json(resort)
  })
  /** The mountain around the caller's own track, packed as in shared/terrain.ts. 204 until they have moved. */
  app.get('/api/days/:id/terrain', async (req, res) => {
    const day = dayOf(req, res)
    const track = store.extent(day.id, me(res).id)
    if (!track) return void res.status(204).end()
    const terrain = await terrains.around(track)
    if (!terrain) throw new HttpError(503, 'Elevation data is not available right now')
    res.type('application/octet-stream').send(Buffer.from(pack(terrain).buffer))
  })
  /** The mountain itself, with or without a day there. */
  const placeLimiter = rateLimit({
    windowMs: 60 * 60_000, limit: 200, standardHeaders: true, legacyHeaders: false,
    keyGenerator: (_req, res) => String(me(res as Response).id),
    message: { error: 'That was a lot of mountains. Try again in a while.' },
  })
  app.get('/api/friends', (_req, res) => { res.json(store.friends(me(res).id)) })
  app.get('/api/mountains', (_req, res) => { res.json(mountains.yours(me(res).id)) })
  app.get('/api/mountain', placeLimiter, async (req, res) => { res.json(await mountains.at(me(res).id, place.parse(req.query))) })
  app.get('/api/mountain/terrain', placeLimiter, async (req, res) => {
    const { lat, lon } = place.parse(req.query)
    const terrain = await terrains.around({ north: lat, south: lat, west: lon, east: lon })
    if (!terrain) throw new HttpError(503, 'Elevation data is not available right now')
    res.type('application/octet-stream').send(Buffer.from(pack(terrain).buffer))
  })
  const coachLimiter = rateLimit({
    windowMs: 60 * 60_000, limit: 60, standardHeaders: true, legacyHeaders: false,
    keyGenerator: (_req, res) => String(me(res as Response).id),
    message: { error: 'Your coach needs a break. Try again in a while.' },
  })
  app.post('/api/days/:id/coach', coachLimiter, async (req, res) => {
    const day = dayOf(req, res)
    const body = ask.parse(req.body)
    const member = store.member(day.id, me(res).id)!
    const ctx = { username: member.username, dayName: day.name, stats: member.stats, runs: store.runs(day.id, member.id) }
    res.json(await coach.reply(body.coach, ctx, body.history, body.message))
  })
  app.use('/api', () => { throw new HttpError(404, 'Not found') })

  if (opts.webDir && existsSync(opts.webDir)) {
    app.use('/assets', express.static(join(opts.webDir, 'assets'), { immutable: true, maxAge: '1y' }))
    app.use(express.static(opts.webDir))
  }

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err)
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message })
    if (err instanceof z.ZodError) return void res.status(400).json({ error: err.issues[0]?.message ?? 'Invalid input' })
    const status = (err as { status?: number }).status
    if (status && status >= 400 && status < 500) return void res.status(status).json({ error: 'Invalid request' })
    console.error(err)
    res.status(500).json({ error: 'Something went wrong on the server' })
  })

  return { app, server, store, auth, live }
}
