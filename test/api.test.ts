import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AddressInfo } from 'node:net'
import { WebSocket } from 'ws'
import type Anthropic from '@anthropic-ai/sdk'
import type { Day, Fix, ServerMessage } from '../shared/types.js'
import { createApp } from '../server/app.js'
import { Coach } from '../server/coach.js'
import { openDb } from '../server/db.js'
import { simulate } from './sim.js'

let ctx: ReturnType<typeof createApp>
let base: string
let aiRequest: any
let aiFails = false

beforeEach(async () => {
  aiFails = false
  const fake = { beta: { messages: { create: async (body: any) => {
    aiRequest = body
    return aiFails ? { stop_reason: 'refusal', content: [] }
      : { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'Bend your knees.' }] }
  } } } } as unknown as Anthropic
  ctx = createApp(openDb(':memory:'), { coach: new Coach(fake), loginLimit: 1000 })
  await new Promise<void>((r) => ctx.server.listen(0, r))
  base = `http://localhost:${(ctx.server.address() as AddressInfo).port}`
})
afterEach(() => { ctx.live.close(); ctx.server.closeAllConnections(); ctx.server.close() })

class Api {
  cookie = ''
  async call(method: string, path: string, body?: unknown) {
    const res = await fetch(base + path, {
      method, headers: { cookie: this.cookie, ...(method !== 'GET' && { 'content-type': 'application/json' }) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    })
    const set = res.headers.get('set-cookie')
    if (set) this.cookie = set.split(';')[0]!
    return { status: res.status, body: await res.json() as any }
  }
  get = (p: string) => this.call('GET', p)
  post = (p: string, b?: unknown) => this.call('POST', p, b)
}
async function user(username: string) {
  const a = new Api()
  expect((await a.post('/api/register', { username, password: 'password1' })).status).toBe(201)
  return a
}
async function listen(a: Api, day: number) {
  const ws = new WebSocket(`${base.replace('http', 'ws')}/ws?day=${day}`, { headers: { cookie: a.cookie } })
  const messages: ServerMessage[] = []
  const audio: Buffer[] = []
  ws.on('message', (d: Buffer, bin) => { bin ? audio.push(d) : messages.push(JSON.parse(d.toString())) })
  await new Promise((ok, fail) => { ws.on('open', ok); ws.on('error', fail) })
  return { ws, messages, audio }
}
/** A run, backdated so it ends now, on a day that starts early enough. */
function skied(): Fix[] {
  const fixes = simulate({ t: 0, lat: 46, lon: 7, alt: 2500 }, [
    { drop: 500, length: 2500, speed: 25, bearing: 180 }, { drop: -100, length: 400, speed: 5 },
  ])
  const shift = Date.now() - fixes.at(-1)!.t
  return fixes.map((f) => ({ ...f, t: f.t + shift }))
}

describe('accounts', () => {
  it('registers, logs in and out', async () => {
    const a = await user('Ola')
    expect((await a.get('/api/me')).body.username).toBe('Ola')
    const old = a.cookie
    expect((await new Api().post('/api/register', { username: 'ola', password: 'password1' })).status).toBe(409)
    const b = new Api()
    expect((await b.post('/api/login', { username: 'ola', password: 'wrong-one' })).status).toBe(401)
    expect((await b.post('/api/login', { username: 'nobody', password: 'wrong-one' })).status).toBe(401)
    expect((await b.post('/api/login', { username: 'ola', password: 'password1' })).status).toBe(200)
    await a.post('/api/logout')
    a.cookie = old
    expect((await a.get('/api/me')).status).toBe(401)
  })
  it('refuses short passwords and non-JSON posts', async () => {
    expect((await new Api().post('/api/register', { username: 'Ola', password: 'short' })).body.error).toMatch(/8 characters/)
    expect((await fetch(base + '/api/login', { method: 'POST', body: 'x=1' })).status).toBe(415)
  })
})

describe('app logins and accounts', () => {
  const bearer = (token: string, path: string, body?: unknown) => fetch(base + path, {
    method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  })
  it('gives apps a token instead of a cookie, also for live updates', async () => {
    const res = await fetch(base + '/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'Ola', password: 'password1', client: 'app' }) })
    expect(res.headers.get('set-cookie')).toBeNull()
    const { token } = await res.json() as any
    const day = await (await bearer(token, '/api/days', { name: 'x' })).json() as Day
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws?day=${day.id}`, { headers: { authorization: `Bearer ${token}`, origin: 'https://elsewhere.example' } })
    await new Promise((ok, fail) => { ws.on('open', ok); ws.on('error', fail) })
    expect((await bearer('nope', '/api/me')).status).toBe(401)
  })
  it('refuses cookies on live updates from other sites', async () => {
    const ola = await user('Ola')
    const day: Day = (await ola.post('/api/days', { name: 'x' })).body
    const ws = new WebSocket(`${base.replace('http', 'ws')}/ws?day=${day.id}`, { headers: { cookie: ola.cookie, origin: 'https://evil.example' } })
    await expect(new Promise((ok, fail) => { ws.on('open', ok); ws.on('error', fail) })).rejects.toThrow(/403/)
  })
  it('signs out other devices when the password changes', async () => {
    const [phone, laptop] = [await user('Ola'), new Api()]
    await laptop.post('/api/login', { username: 'Ola', password: 'password1' })
    expect((await phone.post('/api/me/password', { current: 'wrong', password: 'password2' })).status).toBe(403)
    expect((await phone.post('/api/me/password', { current: 'password1', password: 'password2' })).status).toBe(200)
    expect((await phone.get('/api/me')).status).toBe(200)
    expect((await laptop.get('/api/me')).status).toBe(401)
    expect((await laptop.post('/api/login', { username: 'Ola', password: 'password2' })).status).toBe(200)
  })
  it('deletes an account and hands shared days over', async () => {
    const [ola, jan] = [await user('Ola'), await user('Jan')]
    const shared: Day = (await ola.post('/api/days', { name: 'Shared' })).body
    await ola.post('/api/days', { name: 'Alone' })
    await jan.post('/api/days/join', { code: shared.code })
    await ola.post(`/api/days/${shared.id}/positions`, { fixes: skied() })
    const live = await listen(jan, shared.id)
    expect((await ola.post('/api/me/delete', { password: 'wrong' })).status).toBe(403)
    expect((await ola.post('/api/me/delete', { password: 'password1' })).status).toBe(200)
    expect((await ola.get('/api/me')).status).toBe(401)
    const day: Day = (await jan.get(`/api/days/${shared.id}`)).body
    expect(day.members.map((m) => m.username)).toEqual(['Jan'])
    expect(day.creatorId).toBe(day.members[0]!.id)
    await expect.poll(() => live.messages.some((m) => m.type === 'left')).toBe(true)
  })
})

describe('ski days', () => {
  it('keeps days private until someone joins with the code', async () => {
    const [ola, jan] = [await user('Ola'), await user('Jan')]
    const day: Day = (await ola.post('/api/days', { name: 'Saturday' })).body
    for (const p of ['', '/members/1']) expect((await jan.get(`/api/days/${day.id}${p}`)).status).toBe(404)
    expect((await jan.post(`/api/days/${day.id}/positions`, { fixes: skied() })).status).toBe(404)
    await expect(listen(jan, day.id)).rejects.toThrow(/403/)
    expect((await jan.post('/api/days/join', { code: 'NOPE' })).status).toBe(404)
    expect((await jan.post('/api/days/join', { code: day.code.toLowerCase() })).body.members).toHaveLength(2)
    expect((await jan.post(`/api/days/${day.id}/end`)).status).toBe(403)
  })

  it('records a run once, tells friends live and fills every leaderboard', async () => {
    const [ola, jan] = [await user('Ola'), await user('Jan')]
    const day: Day = (await ola.post('/api/days', { name: 'Saturday' })).body
    await jan.post('/api/days/join', { code: day.code })
    const live = await listen(jan, day.id)
    const fixes = skied()
    // The server only takes fixes from shortly before the day started, so keep the run inside that window.
    expect(Date.now() - fixes[0]!.t).toBeLessThan(5 * 60_000)
    const first = await ola.post(`/api/days/${day.id}/positions`, { fixes })
    expect(first.body.accepted).toBe(fixes.length)
    expect((await ola.post(`/api/days/${day.id}/positions`, { fixes })).body.accepted).toBe(0)
    const t = Date.now()
    await ola.post(`/api/days/${day.id}/jumps`, { t, air: 0.8 })
    await ola.post(`/api/days/${day.id}/jumps`, { t, air: 0.8 })

    const mine = (await ola.get(`/api/days/${day.id}`)).body.mine
    expect(mine).toMatchObject({ runs: 1, maxSpeed: 25, jumps: 1, bestAir: 0.8 })
    expect(Math.abs(mine.vertical - 500)).toBeLessThan(15)
    await expect.poll(() => live.messages.map((m) => m.type)).toEqual(expect.arrayContaining(['member', 'run', 'jump']))
    for (const m of ['maxSpeed', 'distance', 'vertical', 'runs', 'bestAir']) {
      expect((await jan.get(`/api/leaderboard?metric=${m}`)).body).toHaveLength(1)
    }
    expect((await (await user('Stranger')).get('/api/leaderboard?metric=runs')).body).toEqual([])
    const detail = (await jan.get(`/api/days/${day.id}/members/1`)).body
    expect(detail.runs).toHaveLength(1)
    expect(detail.trail).toHaveLength(fixes.length)
    const some = async (q: string) => (await jan.get(`/api/days/${day.id}/members/1?${q}`)).body.trail
    expect(await some(`from=${fixes[2]!.t}&to=${fixes[5]!.t}`)).toHaveLength(4)
    expect(await some(`from=${fixes[5]!.t}&to=${fixes[2]!.t}`)).toHaveLength(fixes.length)
    expect((await jan.get(`/api/days/${day.id}/members/1?from=x&to=1`)).status).toBe(400)
  })

  it('closes the open run at the end, then still takes late fixes but not newer ones', async () => {
    const ola = await user('Ola')
    const day: Day = (await ola.post('/api/days', { name: 'Saturday' })).body
    const fixes = skied()
    const half = Math.floor(fixes.length / 2)
    await ola.post(`/api/days/${day.id}/positions`, { fixes: fixes.slice(0, half) })
    await ola.post(`/api/days/${day.id}/end`)
    expect((await ola.post(`/api/days/${day.id}/positions`, { fixes: [{ ...fixes[0]!, t: Date.now() + 60_000 }] })).body.accepted).toBe(0)
    expect((await ola.post(`/api/days/${day.id}/positions`, { fixes: fixes.slice(half) })).body.accepted).toBeGreaterThan(0)
    const { mine } = (await ola.get(`/api/days/${day.id}`)).body
    expect(Math.abs(mine.vertical - 500)).toBeLessThan(15)
    expect(mine.distance).toBeLessThan(2600)
  })

  it('rejects malformed fixes', async () => {
    const ola = await user('Ola')
    const day: Day = (await ola.post('/api/days', { name: 'Saturday' })).body
    expect((await ola.post(`/api/days/${day.id}/positions`, { fixes: [{ lat: 200 }] })).status).toBe(400)
  })
})

describe('walkie-talkie', () => {
  it('sends audio to the others only while talking', async () => {
    const [ola, jan] = [await user('Ola'), await user('Jan')]
    const day: Day = (await ola.post('/api/days', { name: 'Saturday' })).body
    await jan.post('/api/days/join', { code: day.code })
    const [a, b] = [await listen(ola, day.id), await listen(jan, day.id)]
    a.ws.send(Buffer.from([9]))
    a.ws.send('talk')
    a.ws.send(Buffer.from([1, 2, 3]))
    a.ws.send('over')
    await expect.poll(() => b.messages.filter((m) => m.type === 'talk')).toEqual([
      { type: 'talk', userId: 1, on: true }, { type: 'talk', userId: 1, on: false },
    ])
    expect(b.audio.map((x) => [...x])).toEqual([[1, 0, 0, 0, 1, 2, 3]])
    expect(a.audio).toEqual([])
  })
  it('hangs up on logout', async () => {
    const ola = await user('Ola')
    const day: Day = (await ola.post('/api/days', { name: 'Saturday' })).body
    const { ws } = await listen(ola, day.id)
    const closed = new Promise((r) => ws.on('close', r))
    await ola.post('/api/logout')
    expect(await closed).toBe(4001)
  })
})

describe('coach', () => {
  it('gives the model the day so far and falls back to a tip', async () => {
    const ola = await user('Ola')
    const day: Day = (await ola.post('/api/days', { name: 'Saturday' })).body
    await ola.post(`/api/days/${day.id}/positions`, { fixes: skied() })
    const q = { coach: 'greta', message: 'What next?', history: [{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Hello' }] }
    expect((await ola.post(`/api/days/${day.id}/coach`, q)).body).toEqual({ text: 'Bend your knees.', source: 'ai' })
    expect(aiRequest.messages).toHaveLength(3)
    expect(aiRequest.messages[2].content).toMatch(/top 90 km\/h/)
    aiFails = true
    expect((await ola.post(`/api/days/${day.id}/coach`, q)).body.source).toBe('offline')
  })
})
