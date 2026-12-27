import { audio } from './audio'
import { music } from './music'
import { settings, useSettings, type Settings } from './settings'
import { voice } from './voice'

const TOGGLES: [keyof Settings, string, string][] = [
  ['runs', 'My runs', 'Vertical, distance and top speed after each run'],
  ['coachTips', 'Coach after each run', 'One thing to try next, on the lift'],
  ['friends', 'Friends', 'Their runs, jumps and who joined'],
  ['quietWhileSkiing', 'Quiet while skiing', 'Save messages until you slow down below 25 km/h'],
  ['jumps', 'Detect jumps', 'Measures airtime with the motion sensor. Applies next time you start tracking'],
]

export function SoundTab() {
  const s = useSettings()
  const m = music.use()
  return (
    <>
      <h2>Music</h2>
      <div className="player">
        <p>{m.mode === 'files' ? <><strong>{m.titles[m.index]}</strong><small>{m.index + 1} of {m.titles.length}</small></>
          : m.mode === 'beat' ? <><strong>Speed beat</strong><small>Gets fuller and faster as you do</small></>
          : <><strong>Nothing playing</strong><small>The music turns down when someone talks to you</small></>}</p>
        {m.mode === 'files' && <>
          <button onClick={() => music.skip(-1)}>Previous</button>
          <button className="primary" onClick={() => music.toggle()}>{m.playing ? 'Pause' : 'Play'}</button>
          <button onClick={() => music.skip(1)}>Next</button>
        </>}
        {m.error && <p className="error" role="alert">{m.error}</p>}
      </div>
      <div className="chips">
        <button aria-pressed={m.mode === 'beat'} onClick={() => (m.mode === 'beat' ? music.stop() : music.startBeat())}>{m.mode === 'beat' ? 'Stop the speed beat' : 'Play the speed beat'}</button>
        <label className="file">Choose songs from this device
          <input type="file" accept="audio/*" multiple onChange={(e) => { music.load([...(e.target.files ?? [])]); e.target.value = '' }} />
        </label>
      </div>
      <p className="muted">Spotify and other apps can keep playing in the background instead. On some phones they pause while a message plays.</p>
      <h2>Voice in your headphones</h2>
      {voice.supported ? <>
        <ul className="toggles">
          {TOGGLES.map(([key, label, hint]) => (
            <li key={key}><label><span><strong>{label}</strong><small>{hint}</small></span>
              <input type="checkbox" role="switch" checked={s[key] as boolean} onChange={(e) => settings.set({ [key]: e.target.checked })} /></label></li>
          ))}
        </ul>
        <button onClick={() => { audio(); voice.say('Run 4. 520 metres down, top speed 61.', true) }}>Test the voice</button>
      </> : <p className="empty">This browser has no speech voice. Messages still show on screen.</p>}
    </>
  )
}
