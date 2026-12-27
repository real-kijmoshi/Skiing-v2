import Anthropic from '@anthropic-ai/sdk'
import type { CoachId, CoachReply, CoachTurn, Run, Stats } from '../shared/types.js'
import { COACHES } from '../shared/coaches.js'

export interface CoachContext { username: string; dayName: string; stats: Stats; runs: Run[] }

const kmh = (ms: number) => Math.round(ms * 3.6)

function describe({ username, dayName, stats, runs }: CoachContext) {
  const recent = runs.slice(-6).map((r) =>
    `run ${r.n}: ${Math.round(r.vertical)} m vertical, ${(r.distance / 1000).toFixed(1)} km, ` +
    `top ${kmh(r.maxSpeed)} km/h, average ${r.skiTime ? kmh(r.distance / r.skiTime) : 0} km/h, ${Math.round(r.skiTime / 60)} min`)
  return [
    `Skier: ${username}. Ski day: ${dayName}.`,
    `Today: ${stats.runs} runs, ${Math.round(stats.vertical)} m vertical, ${(stats.distance / 1000).toFixed(1)} km, ` +
    `top ${kmh(stats.maxSpeed)} km/h, ${stats.jumps} jumps, best air ${stats.bestAir.toFixed(1)} s.`,
    recent.length ? `Recent runs:\n${recent.join('\n')}` : 'No runs recorded yet.',
  ].join('\n')
}

export class Coach {
  private client: Anthropic | null
  constructor(client?: Anthropic | null, private model = process.env.COACH_MODEL || 'claude-opus-5-6') {
    this.client = client !== undefined ? client
      : process.env.ANTHROPIC_API_KEY ? new Anthropic({ timeout: 30_000, maxRetries: 1 }) : null
  }

  get online() { return this.client !== null }

  async reply(id: CoachId, ctx: CoachContext, history: CoachTurn[], message: string): Promise<CoachReply> {
    if (!this.client) return { text: offlineTip(id, ctx), source: 'offline' }
    const coach = COACHES[id]
    try {
      const res = await this.client.beta.messages.create({
        model: this.model,
        max_tokens: 4000,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: `You are ${coach.name}, a ski and snowboard coach talking to one skier through their headphones. ${coach.persona}

Your reply is read aloud, so write two to four short spoken sentences with no markdown, lists or emoji. Give one thing to work on, with a concrete cue for the next run. Reply in the language the skier uses.

You only see GPS numbers and jump airtime. You cannot see their technique, so don't claim to; ask what they felt when that would help. Never push for more speed or bigger jumps than the skier is ready for, and remind them to keep in control on shared slopes when speed comes up. If they describe an injury or an emergency, tell them to stop somewhere visible and call ski patrol or 112.`,
        messages: [
          ...history,
          { role: 'user', content: `<stats>\n${describe(ctx)}\n</stats>\n\n${message}` },
        ],
      })
      const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join(' ').trim()
      if (res.stop_reason !== 'refusal' && text) return { text, source: 'ai' }
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) console.error('Coach: the Anthropic API key was rejected')
      else if (e instanceof Anthropic.RateLimitError) console.error('Coach: rate limited')
      else if (e instanceof Anthropic.APIError) console.error(`Coach: API error ${e.status ?? 'connection'}: ${e.message}`)
      else throw e
    }
    return { text: offlineTip(id, ctx), source: 'offline' }
  }
}

/** Used without an API key, or when the API can't be reached. */
export function offlineTip(id: CoachId, { stats, runs }: CoachContext) {
  const tips = COACHES[id].tips
  const tip = tips[runs.length % tips.length]!
  const last = runs.at(-1)
  if (!last) return `No runs yet, so start easy. ${tip}`
  const before = runs.at(-2)
  const minutes = stats.skiTime / 60
  const note = runs.length >= 3 && before && last.maxSpeed < before.maxSpeed * 0.75 && minutes > 45
    ? 'You slowed down a lot on that one. If your legs are tired, take a break.'
    : before && last.maxSpeed > before.maxSpeed * 1.2
      ? 'That was much quicker than the run before. Stay in control.'
      : ''
  return `${note} ${tip}`.trim()
}
