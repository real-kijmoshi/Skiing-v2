import type { IncomingMessage, Server } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import type { ServerMessage } from '../shared/types.js'
import { MAX_FRAME } from '../shared/audio.js'
import { hashToken, tokenFrom, type Auth } from './auth.js'
import type { Store } from './store.js'

interface Client { ws: WebSocket; userId: number; login: string; alive: boolean; talking: boolean; budget: number; at: number }

/** Audio is 16 kB/s; allow a little more than that, with room for a short burst. */
const BYTES_PER_SEC = 24_000
const BURST = 64_000

/** One room per ski day. JSON goes server to client; talk on/off and audio go through to the other members. */
export class Live {
  private rooms = new Map<number, Set<Client>>()
  private wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME })
  private timer: NodeJS.Timeout

  constructor(server: Server, private auth: Auth, private store: Store) {
    server.on('upgrade', (req, socket, head) => {
      const token = tokenFrom(req)
      const user = auth.user(token)
      const url = new URL(req.url ?? '/', 'http://x')
      const dayId = Number(url.searchParams.get('day'))
      if (url.pathname !== '/ws' || !user || !sameOrigin(req) || !Number.isInteger(dayId) || !store.dayFor(dayId, user.id)) {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
        return
      }
      this.wss.handleUpgrade(req, socket, head, (ws) => this.add(ws, dayId, user.id, hashToken(token!)))
    })
    this.timer = setInterval(() => {
      for (const room of this.rooms.values()) for (const c of room) {
        if (!c.alive) { c.ws.terminate(); continue }
        c.alive = false
        c.ws.ping()
      }
    }, 30_000)
    this.timer.unref()
  }

  private add(ws: WebSocket, dayId: number, userId: number, login: string) {
    const client: Client = { ws, userId, login, alive: true, talking: false, budget: BURST, at: Date.now() }
    const room = this.rooms.get(dayId) ?? new Set()
    this.rooms.set(dayId, room.add(client))
    ws.on('pong', () => { client.alive = true })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      if (client.talking) this.talk(dayId, client, false)
      room.delete(client)
      if (!room.size && this.rooms.get(dayId) === room) this.rooms.delete(dayId)
    })
    ws.on('message', (data: Buffer, binary) => {
      if (!binary) {
        const text = data.toString()
        if (text === 'talk' || text === 'over') this.talk(dayId, client, text === 'talk')
        return
      }
      if (!client.talking) return
      const now = Date.now()
      client.budget = Math.min(BURST, client.budget + ((now - client.at) / 1000) * BYTES_PER_SEC)
      client.at = now
      if (data.length > client.budget) return
      client.budget -= data.length
      const frame = Buffer.alloc(4 + data.length)
      frame.writeUInt32LE(userId)
      data.copy(frame, 4)
      // A listener on a bad connection drops audio instead of falling further behind.
      for (const c of room) if (c.userId !== userId && c.ws.readyState === WebSocket.OPEN && c.ws.bufferedAmount < 32_000) c.ws.send(frame)
    })
  }

  private talk(dayId: number, client: Client, on: boolean) {
    client.talking = on
    this.send(dayId, { type: 'talk', userId: client.userId, on })
  }

  send(dayId: number, message: ServerMessage) {
    const text = JSON.stringify(message)
    for (const c of this.rooms.get(dayId) ?? []) if (c.ws.readyState === WebSocket.OPEN) c.ws.send(text)
  }

  sendMember(dayId: number, userId: number) {
    const member = this.store.member(dayId, userId)
    if (member) this.send(dayId, { type: 'member', member })
  }

  dropLogin(token: string) {
    const login = hashToken(token)
    for (const room of this.rooms.values()) for (const c of room) if (c.login === login) c.ws.close(4001)
  }

  dropUser(userId: number) {
    for (const room of this.rooms.values()) for (const c of room) if (c.userId === userId) c.ws.close(4001)
  }

  close() {
    clearInterval(this.timer)
    for (const room of this.rooms.values()) for (const c of room) c.ws.terminate()
    this.wss.close()
  }
}

function sameOrigin(req: IncomingMessage) {
  const { origin, host, authorization } = req.headers
  // Other sites can only abuse cookies, so tokens and non-browsers need no check.
  if (!origin || authorization) return true
  try { return new URL(origin).host === host } catch { return false }
}
