import type { IncomingMessage } from 'node:http'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { DB } from './db.js'
import type { User } from '../shared/types.js'

const derive = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>
const TTL = 90 * 24 * 3600_000
export const COOKIE = 'ski_login'
export const COOKIE_TTL = TTL

export async function hashPassword(pw: string) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await derive(pw, salt, 32)).toString('hex')}`
}

// Verified against when the user doesn't exist, so timing doesn't reveal which names are taken.
const DUMMY = await hashPassword(randomBytes(16).toString('hex'))

async function verify(pw: string, stored: string) {
  const [salt, hash] = stored.split(':')
  return timingSafeEqual(await derive(pw, Buffer.from(salt!, 'hex'), 32), Buffer.from(hash!, 'hex'))
}

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export class Auth {
  constructor(private db: DB) {}

  /** Returns null if the name is taken. */
  async register(username: string, password: string): Promise<User | null> {
    const hash = await hashPassword(password)
    const r = this.db.prepare('INSERT INTO users (username, password, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
      .run(username, hash, Date.now())
    return r.changes ? { id: Number(r.lastInsertRowid), username } : null
  }

  async login(username: string, password: string): Promise<User | null> {
    const row = this.db.prepare('SELECT id, username, password FROM users WHERE username = ?')
      .get(username) as (User & { password: string }) | undefined
    const ok = await verify(password, row?.password ?? DUMMY)
    return row && ok ? { id: row.id, username: row.username } : null
  }

  async checkPassword(userId: number, password: string) {
    const row = this.db.prepare('SELECT password FROM users WHERE id = ?').get(userId) as { password: string } | undefined
    return !!row && verify(password, row.password)
  }

  /** Changes the password and signs out every device. */
  async setPassword(userId: number, password: string) {
    const hash = await hashPassword(password)
    this.db.transaction(() => {
      this.db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hash, userId)
      this.db.prepare('DELETE FROM logins WHERE user_id = ?').run(userId)
    })()
  }

  issue(userId: number) {
    const token = randomBytes(32).toString('base64url')
    this.db.prepare('DELETE FROM logins WHERE expires_at < ?').run(Date.now())
    this.db.prepare('INSERT INTO logins VALUES (?, ?, ?)').run(hashToken(token), userId, Date.now() + TTL)
    return token
  }

  revoke(token: string) {
    this.db.prepare('DELETE FROM logins WHERE token_hash = ?').run(hashToken(token))
  }

  user(token: string | null): User | null {
    if (!token) return null
    return (this.db.prepare(`SELECT u.id, u.username FROM logins l JOIN users u ON u.id = l.user_id
      WHERE l.token_hash = ? AND l.expires_at > ?`).get(hashToken(token), Date.now()) as User | undefined) ?? null
  }
}

/** The apps send a bearer token, browsers send the cookie. */
export function tokenFrom({ headers }: IncomingMessage) {
  const bearer = /^Bearer ([\w-]+)$/.exec(headers.authorization ?? '')
  if (bearer) return bearer[1]!
  for (const part of headers.cookie?.split(';') ?? []) {
    const [k, v] = part.trim().split('=')
    if (k === COOKIE && v) return v
  }
  return null
}
