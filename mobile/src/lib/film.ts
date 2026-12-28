import type { Terrain } from '@shared/terrain'
import type { Fix } from '@shared/types'
import { heightAt } from '@shared/terrain'
import { blend, chase, project, type View } from './camera'
import { EM, LETTERS, SHEET } from './letters'
import type { Light } from './light'
import { program, Relief, type Line } from './relief'
import { between, fallen, type Leg } from './timeline'

/** What a video is about. One that shows a single run has only that run in `legs`. */
export interface Story { title: string; under: string; legs: Leg[]; total: number; names: Map<string, string>; credit: string | null }
export interface Moment { view: View; until: number | null; at: Fix | null; leg: Leg | null; metres: number; /** How far each part of the writing has faded in. */ title: number; end: number }

const OPEN = 2.4, CLOSE = 3.8, CUT = 0.9
const soft = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k) }

/** Down the three biggest runs of the day in the order you skied them, from a first look at the mountain to the whole line. */
export function plan(story: Story, land: Terrain, whole: View) {
  const all = story.legs.filter((l) => l.kind === 'run' && l.points.length > 3)
  const runs = [...all].sort((a, b) => b.run!.vertical - a.run!.vertical).slice(0, 3).sort((a, b) => a.startedAt - b.startedAt)
  const each = runs.length === 1 ? 9 : 5, long = OPEN + runs.length * each + CLOSE
  const orbit = (x: number, from: number, to: number, far: number): View => ({ ...whole, heading: whole.heading + from + (to - from) * x, distance: whole.distance * far })
  const near = Math.max(1700, Math.min(2800, whole.distance * 0.45))
  /** The camera of one part, also a little before and after its own time, so that parts can melt together. */
  const part = (i: number, s: number): View => {
    if (i < 0) return orbit(soft(s / (OPEN + CUT)), -26, -10, 1.12 - 0.06 * soft(s / OPEN))
    if (i >= runs.length) return orbit(s / CLOSE, -8, 10, 1)
    const l = runs[i]!, a = l.points[0]!.t, b = l.points.at(-1)!.t
    return chase(l.points as (Fix & { alt: number })[], a + (b - a) * Math.max(0, Math.min(1, s / each)), land, near, 76)
  }
  function at(s: number): Moment {
    const x = Math.max(0, Math.min(long, s)), i = x < OPEN ? -1 : Math.min(runs.length, Math.floor((x - OPEN) / each)), since = i < 0 ? x : x - OPEN - i * each
    const now = part(i, since), last = i < 0 ? null : part(i - 1, (i === 0 ? OPEN : each) + since)
    const view = last && since < CUT ? blend(last, now, soft(since / CUT)) : now
    const l = runs[i] ?? null, title = Math.min(soft((x - 0.3) / 0.7), 1 - soft((x - OPEN + 0.3) / 0.5)), end = i >= runs.length ? soft((since - 0.5) / 0.8) : 0
    if (!l) return { view, until: i < 0 ? (all[0]?.startedAt ?? 0) - 1 : null, at: null, leg: null, metres: i < 0 ? 0 : story.total, title: i < 0 ? title : 0, end }
    const fix = between(l.points, l.points[0]!.t + (l.points.at(-1)!.t - l.points[0]!.t) * (since / each))
    return { view, until: fix.t, at: fix, leg: l, metres: story.legs.length === 1 ? fallen([l], fix) : fallen(all, fix), title: 0, end: 0 }
  }
  return { long, at }
}

const FLAT_VS = `#version 300 es
in vec2 aP; out vec2 vP; void main(){ vP=aP*.5+.5; gl_Position=vec4(aP,0.,1.); }`
/** The sky with its sun, or the shade that keeps the writing readable. */
const SKY_FS = `#version 300 es
precision highp float; in vec2 vP; uniform vec3 uTop,uLow,uGlow; uniform vec4 uSun; uniform float uShade; out vec4 oC;
void main(){ if(uShade>.5){ float low=smoothstep(.55,0.,vP.y)*.74, top=smoothstep(.8,1.,vP.y)*.6; oC=low>0.?vec4(vec3(.05,.106,.227)*low,low):vec4(vec3(.09,.25,.52)*top,top); return; }
 vec3 c=mix(uLow,uTop,smoothstep(.62,1.,vP.y)); float d=length((vP-uSun.xy)*vec2(uSun.z,1.)); oC=vec4(mix(c,uGlow,exp(-d*4.)*.75*uSun.w),1.); }`
const INK_VS = `#version 300 es
in vec4 aP; out vec2 vT; uniform vec2 uSize; void main(){ vT=aP.zw; gl_Position=vec4(aP.x/uSize.x*2.-1.,1.-aP.y/uSize.y*2.,0.,1.); }`
const INK_FS = `#version 300 es
precision highp float; in vec2 vT; uniform sampler2D uSheet; uniform vec4 uInk; uniform float uKind; out vec4 oC;
void main(){ float a; if(uKind>.5){ float d=length(vT); a=1.-smoothstep(.94,1.,d); vec3 c=mix(uInk.rgb,vec3(1.),smoothstep(.6,.66,d)); oC=vec4(c*a,a)*uInk.a; return; }
 float d=texture(uSheet,vT).r; a=smoothstep(.5-fwidth(d)*.7,.5+fwidth(d)*.7,d)*uInk.a; oC=vec4(uInk.rgb*a,a); }`
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as [number, number, number]

/** The width of a line of writing, in points. */
export const widthOf = (text: string, size: number) => [...text].reduce((a, c) => a + (LETTERS[c]?.[0] ?? 0) * size, 0)

/** Draws the video, moment by moment, on the screen or into a picture of its own. */
export class Film {
  readonly long: number
  private relief: Relief; private sky; private ink; private quad; private sheet: WebGLTexture
  private at: (s: number) => Moment
  constructor(private gl: WebGL2RenderingContext, private land: Terrain, private light: Light, lines: Line[], private story: Story, whole: View, letters: unknown) {
    const g = gl
    this.relief = new Relief(g, land); this.relief.light(light); this.relief.lines(lines)
    this.sky = program(g, FLAT_VS, SKY_FS); this.ink = program(g, INK_VS, INK_FS)
    this.quad = g.createBuffer()
    this.sheet = g.createTexture()
    g.bindTexture(g.TEXTURE_2D, this.sheet)
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]] as const) g.texParameteri(g.TEXTURE_2D, k, v)
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, letters as TexImageSource)
    const { long, at } = plan(story, land, whole)
    this.long = long; this.at = at
  }

  /** `scale` is how many pixels stand for one of the points that `width` and `height` are given in. */
  draw(s: number, width: number, height: number, scale: number) {
    const g = this.gl, m = this.at(s), { light } = this, u = width / 360
    g.viewport(0, 0, Math.round(width * scale), Math.round(height * scale))
    g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
    const off = ((light.sun[0] - m.view.heading + 540) % 360) - 180
    this.fill(0, [0.5 + off / 45, 0.72 + light.sun[1] * 0.017, width / height, Math.max(0, 1 - Math.abs(off) / 100)])
    this.relief.draw(m.view, width, height, scale, m.until, 0, true)
    g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
    if (m.at) {
      const p = project({ lat: m.at.lat, lon: m.at.lon, alt: heightAt(this.land, m.at.lat, m.at.lon) }, m.view, width, height)
      this.dot(p.x, p.y, 11 * u, width, height)
    }
    this.fill(1, [0, 0, 1, 0])
    const { story } = this, left = 22 * u, foot = height - 30 * u
    const write = (text: string, x: number, y: number, size: number, alpha = 1, right = false) => this.write(text, x, y, size, width, height, alpha, right)
    write('Piste', left, 46 * u, 30 * u, 1 - m.title); if (m.title < 1) write(story.under, width - left, 44 * u, 17 * u, 1 - m.title, true)
    if (m.title > 0) {
      const big = Math.min(76 * u, (76 * u * (width - left * 2)) / Math.max(1, widthOf(story.title, 76 * u)))
      write(story.title, left, 74 * u + big * 0.35, big, m.title); write(story.under, left, 74 * u + big * 0.35 + 32 * u, 25 * u, m.title)
    }
    const on = 1 - m.title
    if (on > 0) {
      write(Math.round(m.metres).toLocaleString('en').replace(',', ' '), left, foot - 26 * u, 112 * u, on)
      write('metres down', left, foot, 23 * u, on)
      if (m.leg) { write(`${Math.round((m.at!.speed ?? 0) * 3.6)} km/h`, width - left, foot, 40 * u, on, true); const name = story.names.get(m.leg.id); if (name) write(name, left, foot - 122 * u, Math.min(32 * u, (32 * u * (width - left * 2)) / Math.max(1, widthOf(name, 32 * u))), on) }
      if (m.end > 0) write(story.title, left, foot - 122 * u, Math.min(38 * u, (38 * u * (width - left * 2)) / Math.max(1, widthOf(story.title, 38 * u))), m.end)
    }
    if (story.credit) write(story.credit, width - left, height - 10 * u, 11 * u, 0.85, true)
  }
  private fill(shade: number, sun: [number, number, number, number]) {
    const g = this.gl, s = this.sky, a = s.a('aP')
    g.useProgram(s.p); g.uniform1f(s.u('uShade'), shade); g.uniform4f(s.u('uSun'), ...sun)
    g.uniform3f(s.u('uTop'), ...rgb(this.light.sky[0])); g.uniform3f(s.u('uLow'), ...rgb(this.light.sky[1])); g.uniform3f(s.u('uGlow'), ...rgb(this.light.glow))
    this.shape([-1, -1, 1, -1, -1, 1, 1, 1], a, 2, g.TRIANGLE_STRIP)
  }
  private shape(points: number[], a: number, size: number, kind: number) {
    const g = this.gl
    g.bindBuffer(g.ARRAY_BUFFER, this.quad); g.bufferData(g.ARRAY_BUFFER, new Float32Array(points), g.DYNAMIC_DRAW)
    g.enableVertexAttribArray(a); g.vertexAttribPointer(a, size, g.FLOAT, false, 0, 0); g.drawArrays(kind, 0, points.length / size); g.disableVertexAttribArray(a)
  }
  private pen(kind: number, color: [number, number, number, number], width: number, height: number) {
    const g = this.gl, s = this.ink
    g.useProgram(s.p); g.uniform2f(s.u('uSize'), width, height); g.uniform1f(s.u('uKind'), kind); g.uniform4f(s.u('uInk'), ...color)
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.sheet); g.uniform1i(s.u('uSheet'), 0)
    return s.a('aP')
  }
  private dot(x: number, y: number, r: number, width: number, height: number) {
    const a = this.pen(1, [...rgb('#f23a0f'), 1], width, height)
    this.shape([[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([i, j]) => [x + i! * r, y + j! * r, i!, j!]), a, 4, this.gl.TRIANGLE_STRIP)
  }
  /** `y` is the line the letters stand on. */
  private write(text: string, x: number, y: number, size: number, width: number, height: number, alpha: number, right: boolean) {
    const k = size / EM, out: number[] = []
    let pen = right ? x - widthOf(text, size) : x
    for (const c of text) {
      const l = LETTERS[c]
      if (!l) continue
      const [step, u = 0, v = 0, w = 0, h = 0, left = 0, top = 0] = l
      if (w) { const x0 = pen + left * k, y0 = y + top * k, x1 = x0 + w * k, y1 = y0 + h * k, [sw, sh] = SHEET, q = [[x0, y0, u, v], [x1, y0, u + w, v], [x0, y1, u, v + h], [x1, y1, u + w, v + h]]; for (const i of [0, 1, 2, 2, 1, 3]) out.push(q[i]![0]!, q[i]![1]!, q[i]![2]! / sw, q[i]![3]! / sh) }
      pen += step! * size
    }
    if (out.length && alpha > 0) this.shape(out, this.pen(0, [1, 1, 1, alpha], width, height), 4, this.gl.TRIANGLES)
  }
  dispose() {
    const g = this.gl
    this.relief.dispose(); g.deleteTexture(this.sheet); g.deleteBuffer(this.quad); g.deleteProgram(this.sky.p); g.deleteProgram(this.ink.p)
  }
}
