import { useEffect, useRef, useState, type FormEvent } from 'react'
import { COACHES, LESSONS } from '../../shared/coaches'
import type { CoachId, CoachReply, CoachTurn } from '../../shared/types'
import { audio } from './audio'
import { settings, useSettings } from './settings'
import { voice } from './voice'

interface Recognition {
  lang: string; start(): void; abort(): void
  onresult: (e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void
  onend: () => void; onerror: () => void
}
const Speech = (window as unknown as Record<string, (new () => Recognition) | undefined>)
const Recognizer = Speech.SpeechRecognition ?? Speech.webkitSpeechRecognition

interface Props {
  turns: CoachTurn[]
  busy: boolean
  error: string
  ai: boolean
  source: CoachReply['source'] | null
  ask: (text: string) => void
}

export function CoachTab({ turns, busy, error, ai, source, ask }: Props) {
  const { coach } = useSettings()
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const rec = useRef<Recognition | null>(null)
  useEffect(() => () => rec.current?.abort(), [])

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!text.trim() || busy) return
    audio()
    ask(text.trim())
    setText('')
  }
  function listen() {
    audio()
    voice.stop()
    if (listening) return rec.current?.abort()
    const r = new Recognizer!()
    r.lang = navigator.language
    r.onresult = (e) => ask(e.results[0]![0]!.transcript)
    r.onend = r.onerror = () => setListening(false)
    rec.current = r
    r.start()
    setListening(true)
  }

  return (
    <>
      <div className="coaches" role="radiogroup" aria-label="Your coach">
        {(Object.keys(COACHES) as CoachId[]).map((id) => (
          <button key={id} role="radio" aria-checked={id === coach} onClick={() => settings.set({ coach: id })}>
            <strong>{COACHES[id].name}</strong><small>{COACHES[id].focus}</small>
          </button>
        ))}
      </div>
      <div className="chat" aria-live="polite">
        {!turns.length && <p className="empty">{ai
          ? `Ask ${COACHES[coach].name} anything about your skiing. Answers use today's runs and play in your headphones.`
          : `AI coaching isn't set up on this server, so ${COACHES[coach].name} gives built-in tips.`}</p>}
        {turns.map((t, i) => <p key={i} className={t.role}>{t.content}</p>)}
        {busy && <p className="assistant">Thinking…</p>}
        {source === 'offline' && ai && !busy && <small className="muted">The AI couldn't answer, so this is a built-in tip.</small>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <form className="ask" onSubmit={submit}>
        <input aria-label="Question for your coach" placeholder="What should I work on?" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} />
        {Recognizer && <button type="button" aria-pressed={listening} onClick={listen}>{listening ? 'Listening…' : 'Speak'}</button>}
        <button className="primary" disabled={busy || !text.trim()}>Ask</button>
      </form>
      <Lessons />
    </>
  )
}

function Lessons() {
  const [open, setOpen] = useState<string | null>(null)
  const [step, setStep] = useState(0)
  function go(id: string, n: number) {
    audio()
    setOpen(id)
    setStep(n)
    voice.say(LESSONS.find((l) => l.id === id)!.steps[n]!, true)
  }
  return (
    <section>
      <h2>Lessons</h2>
      <p className="muted">Short drills read aloud, one step at a time. Do them where you can stop safely.</p>
      <ul className="rows lessons">
        {LESSONS.map((l) => (
          <li key={l.id}>
            <button aria-expanded={open === l.id} onClick={() => { if (open === l.id) { setOpen(null); voice.stop() } else go(l.id, 0) }}>
              <span><strong>{l.title}</strong><small>{l.level}, with {COACHES[l.coach].name}</small></span>
              <span>{open === l.id ? 'Close' : 'Start'}</span>
            </button>
            {open === l.id && (
              <div className="step">
                <small>Step {step + 1} of {l.steps.length}</small>
                <p>{l.steps[step]}</p>
                <button disabled={!step} onClick={() => go(l.id, step - 1)}>Back</button>
                <button onClick={() => go(l.id, step)}>Repeat</button>
                <button className="primary" disabled={step === l.steps.length - 1} onClick={() => go(l.id, step + 1)}>Next step</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
