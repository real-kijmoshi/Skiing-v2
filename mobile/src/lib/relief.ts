import { heightAt, type Terrain } from '@shared/terrain'
import type { View } from './camera'

export interface Line { points: { lat: number; lon: number; width: number; t?: number }[]; color: string; /** Your own track: edged in white, and faintly visible through ridges. */ track?: boolean }
export interface Sunlight { sun: [azimuth: number, elevation: number]; warm: string; shade: string; haze: string; rock: string; contour: string }
type GL = WebGL2RenderingContext

const M = 111_195
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as [number, number, number]

const HEIGHT = `
uniform sampler2D uH; uniform vec2 uN;
float at(vec2 q){ vec4 c=texture(uH,(clamp(q,vec2(0.),uN-1.)+.5)/uN)*255.; return (c.r*256.+c.g+c.b/256.); }
float height(vec2 uv){ vec2 p=uv*uN-.5,i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(at(i),at(i+vec2(1.,0.)),f.x),mix(at(i+vec2(0.,1.)),at(i+vec2(1.,1.)),f.x),f.y); }`
// Sunlight is worked out once for the whole map and kept in a texture, so turning the mountain is cheap.
const LIGHT_VS = `#version 300 es
in vec2 aP; out vec2 vUv; void main(){ vUv=aP*.5+.5; gl_Position=vec4(aP,0.,1.); }`
const LIGHT_FS = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 oC;
uniform vec2 uSize; uniform vec3 uSun; uniform vec3 uWarm,uShade,uRock;${HEIGHT}
void main(){ vec2 e=1.2/uN, m=uSize/uN*1.2; float h=height(vUv);
 vec3 n=normalize(vec3((height(vUv-vec2(e.x,0.))-height(vUv+vec2(e.x,0.)))/(2.*m.x),(height(vUv+vec2(0.,e.y))-height(vUv-vec2(0.,e.y)))/(2.*m.y),1.));
 float lit=1.,t=30.; for(int i=0;i<72;i++){ vec2 q=vUv+vec2(uSun.x,-uSun.y)*t/uSize; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)break; float g=h+6.+uSun.z*t-height(q); lit=min(lit,.5+g*12./t); if(lit<=0.)break; t+=max(24.,t*.055); }
 lit=clamp(lit,0.,1.); float open=0.; for(int i=0;i<8;i++){ float a=float(i)*.7854; open+=clamp((height(vUv+vec2(cos(a),sin(a))*260./uSize)-h)/260.,-.5,1.); }
 float sky=clamp(1.-open/8.*1.5,.35,1.1)*(.72+.28*n.z); float d=max(0.,dot(n,uSun))*lit;
 float steep=length(n.xy)/n.z; float rock=smoothstep(.95,1.5,steep);
 vec3 c=mix(vec3(1.),uRock,rock*.85); oC=vec4(c*(uShade*sky+uWarm*pow(d,.8)),1.); }`
const LAND_VS = `#version 300 es
in vec3 aP; uniform vec4 uBox; uniform vec4 uCam; uniform vec3 uView; uniform vec3 uLens; out vec2 vUv; out float vH; out float vD;
vec4 place(float lat,float lon,float alt){ float e=(lon-uCam.y)*${M}.*cos(radians(uCam.x)),n=(lat-uCam.x)*${M}.,u=(alt-uCam.z)*uCam.w,H=radians(uView.x),T=radians(uView.y),f=e*sin(H)+n*cos(H),d=uView.z+f*sin(T)-u*cos(T);
 return vec4((e*cos(H)-n*sin(H))/uLens.x/uLens.y,(f*cos(T)+u*sin(T))/uLens.x-uLens.z*d,d*(1.-600./max(d,1.)),d); }
void main(){ vUv=aP.xy; vH=aP.z; gl_Position=place(uBox.x-aP.y*(uBox.x-uBox.y),uBox.z+aP.x*(uBox.w-uBox.z),aP.z); vD=gl_Position.w; }`
const LAND_FS = `#version 300 es
precision highp float; in vec2 vUv; in float vH; in float vD; uniform sampler2D uLit; uniform vec3 uHaze,uInk; uniform vec2 uRange; out vec4 oC;
float iso(float s,float w){ float q=vH/s,f=abs(fract(q-.5)-.5)/max(fwidth(q),1e-5); return (1.-smoothstep(w-.5,w+.5,f))*(1.-smoothstep(.25,.6,fwidth(q))); }
void main(){ vec3 c=texture(uLit,vUv).rgb; c=mix(c,uInk,max(iso(50.,.5)*.16,iso(250.,.9)*.34)); float f=1.-exp(-pow(vD/uRange.x,2.4)); 
 vec2 b=min(vUv,1.-vUv); float a=smoothstep(0.,.05,min(b.x,b.y)); oC=vec4(mix(c,uHaze,f)*a,a); }`
const LINE_VS = LAND_VS.replace('in vec3 aP;', 'in vec4 aP; in vec4 aQ; in vec3 aC; uniform vec2 uPx; uniform vec2 uStyle; out vec3 vC;').replace('out vec2 vUv; out float vH; out float vD;', '')
  .replace(/void main\(\)[\s\S]*$/, `void main(){ vec4 a=place(aP.x,aP.y,aP.z+uStyle.y),b=place(aQ.x,aQ.y,aQ.z+uStyle.y); vec2 s=(b.xy/b.w-a.xy/a.w)*uPx; s=length(s)<1e-4?vec2(1.,0.):normalize(s)*aQ.w;
 float w=abs(aP.w)+uStyle.x; vC=aC; a.xy+=vec2(-s.y,s.x)*sign(aP.w)*w/uPx*a.w; a.z-=a.w*.004; gl_Position=a; }`)
const LINE_FS = `#version 300 es
precision highp float; in vec3 vC; uniform vec4 uTint; out vec4 oC; void main(){ vec3 c=mix(vC,uTint.rgb,step(.0,uTint.r)); oC=vec4(c*uTint.a,uTint.a); }`

function program(gl: GL, vs: string, fs: string) {
  const p = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, source); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
    gl.attachShader(p, s)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'program')
  const at = new Map<string, WebGLUniformLocation | null>()
  return { p, u: (n: string) => { if (!at.has(n)) at.set(n, gl.getUniformLocation(p, n)); return at.get(n)! }, a: (n: string) => gl.getAttribLocation(p, n) }
}

/** Draws snow, sunlight, contour lines and tracks from real elevation data. */
export class Relief {
  private land; private lit; private line
  private grid; private index; private count = 0
  private hTex; private lTex; private fbo; private quad
  private ribbons: { buffer: WebGLBuffer; count: number; track: boolean; times: number[] }[] = []
  private haze: [number, number, number] = [1, 1, 1]; private ink: [number, number, number] = [0, 0, 0]
  constructor(private gl: GL, readonly t: Terrain, private size = 1024) {
    this.land = program(gl, LAND_VS, LAND_FS); this.lit = program(gl, LIGHT_VS, LIGHT_FS); this.line = program(gl, LINE_VS, LINE_FS)
    const { width: w, height: h, heights } = t
    const points = new Float32Array(w * h * 3), packed = new Uint8Array(w * h * 4)
    for (let i = 0; i < w * h; i++) {
      const z = Math.max(0, heights[i]!), whole = Math.floor(z)
      points[i * 3] = ((i % w) + 0.5) / w; points[i * 3 + 1] = (Math.floor(i / w) + 0.5) / h; points[i * 3 + 2] = z
      packed[i * 4] = whole >> 8; packed[i * 4 + 1] = whole & 255; packed[i * 4 + 2] = Math.floor((z - whole) * 256); packed[i * 4 + 3] = 255
    }
    const index = new Uint32Array((w - 1) * (h - 1) * 6)
    for (let y = 0, k = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++, k += 6) { const i = y * w + x; index[k] = i; index[k + 1] = index[k + 3] = i + w; index[k + 2] = index[k + 5] = i + 1; index[k + 4] = i + w + 1 }
    this.count = index.length
    this.grid = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.grid); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW)
    this.index = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW)
    this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    this.hTex = this.texture(gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, packed)
    this.lTex = this.texture(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    this.fbo = gl.createFramebuffer()
  }
  private texture(filter: number) {
    const gl = this.gl, t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  light(l: Sunlight) {
    const { gl, t, lit: s } = this
    const lat = (t.north + t.south) / 2, [az, el] = l.sun.map((d) => (d * Math.PI) / 180) as [number, number]
    this.haze = hex(l.haze); this.ink = hex(l.contour)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.lTex, 0)
    gl.viewport(0, 0, this.size, this.size); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(s.p)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.hTex); gl.uniform1i(s.u('uH'), 0); gl.uniform2f(s.u('uN'), t.width, t.height)
    gl.uniform2f(s.u('uSize'), (t.east - t.west) * M * Math.cos((lat * Math.PI) / 180), (t.north - t.south) * M)
    gl.uniform3f(s.u('uSun'), Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el))
    gl.uniform3f(s.u('uWarm'), ...hex(l.warm)); gl.uniform3f(s.u('uShade'), ...hex(l.shade)); gl.uniform3f(s.u('uRock'), ...hex(l.rock))
    const a = s.a('aP'); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disableVertexAttribArray(a)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }
  /** Lines lie on the snow. Their width is in screen points. */
  lines(all: Line[]) {
    const gl = this.gl
    for (const r of this.ribbons) gl.deleteBuffer(r.buffer)
    this.ribbons = all.filter((l) => l.points.length > 1).map((l) => {
      const c = hex(l.color), n = l.points.length, out = new Float32Array(n * 2 * 11)
      const p = l.points.map((q) => [q.lat, q.lon, heightAt(this.t, q.lat, q.lon)] as const)
      for (let i = 0; i < n; i++) for (let side = 0; side < 2; side++) {
        const next = i < n - 1 ? p[i + 1]! : p[i - 1]!
        out.set([...p[i]!, (side ? 1 : -1) * l.points[i]!.width / 2, ...next, i < n - 1 ? 1 : -1, ...c], (i * 2 + side) * 11)
      }
      const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW)
      return { buffer, count: n * 2, track: !!l.track, times: l.points.map((q) => q.t ?? 0) }
    })
  }
  /** `until` draws your track only up to that moment, for a replay. The sky stays see-through. */
  draw(v: View, width: number, height: number, scale: number, until: number | null) {
    const { gl, t } = this, lens = Math.tan(Math.PI / 12)
    const common = (s: ReturnType<typeof program>) => {
      gl.useProgram(s.p); gl.uniform4f(s.u('uCam'), v.lat, v.lon, v.ground, 1); gl.uniform3f(s.u('uView'), v.heading, v.pitch, v.distance); gl.uniform3f(s.u('uLens'), lens, width / height, (2 * v.drop) / height)
    }
    gl.viewport(0, 0, Math.round(width * scale), Math.round(height * scale)); gl.clearColor(0, 0, 0, 0); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const s = this.land; common(s)
    gl.uniform4f(s.u('uBox'), t.north, t.south, t.west, t.east); gl.uniform3f(s.u('uHaze'), ...this.haze); gl.uniform3f(s.u('uInk'), ...this.ink); gl.uniform2f(s.u('uRange'), Math.max(16_000, v.distance * 2.1), 0)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.lTex); gl.uniform1i(s.u('uLit'), 0)
    const a = s.a('aP'); gl.bindBuffer(gl.ARRAY_BUFFER, this.grid); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index); gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0); gl.disableVertexAttribArray(a)
    if (!this.ribbons.length) return
    const r = this.line; common(r); gl.depthMask(false); gl.uniform2f(r.u('uPx'), width / 2, height / 2)
    const at = [r.a('aP'), r.a('aQ'), r.a('aC')]; at.forEach((i) => gl.enableVertexAttribArray(i))
    const pass = (extra: number, tint: [number, number, number, number], hidden: boolean) => {
      gl.depthFunc(hidden ? gl.GREATER : gl.LEQUAL); gl.uniform2f(r.u('uStyle'), extra, 10); gl.uniform4f(r.u('uTint'), ...tint)
      for (const b of this.ribbons) {
        if (hidden && !b.track) continue
        if (extra && !b.track) continue
        gl.bindBuffer(gl.ARRAY_BUFFER, b.buffer)
        ;[[4, 0], [4, 16], [3, 32]].forEach(([n, o], i) => gl.vertexAttribPointer(at[i]!, n!, gl.FLOAT, false, 44, o!))
        let count = b.count
        if (b.track && until !== null) { const n = b.times.findIndex((q) => q > until); if (n >= 0) count = n * 2 }
        if (count > 2) gl.drawArrays(gl.TRIANGLE_STRIP, 0, count)
      }
    }
    pass(0, [-1, 0, 0, 0.22], true); pass(1.6, [1, 1, 1, 0.95], false); pass(0, [-1, 0, 0, 1], false)
    at.forEach((i) => gl.disableVertexAttribArray(i)); gl.depthMask(true)
  }
  dispose() {
    const { gl } = this
    for (const b of [this.grid, this.index, this.quad, ...this.ribbons.map((r) => r.buffer)]) gl.deleteBuffer(b)
    gl.deleteTexture(this.hTex); gl.deleteTexture(this.lTex); gl.deleteFramebuffer(this.fbo)
    for (const p of [this.land, this.lit, this.line]) gl.deleteProgram(p.p)
    this.ribbons = []
  }
}
