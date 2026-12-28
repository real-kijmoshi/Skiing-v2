import { heightAt, type Terrain } from '@shared/terrain'
import type { View } from './camera'

export interface Line { points: { lat: number; lon: number; width: number; t?: number; color?: string }[]; color: string; /** Your own track: edged in white, and faintly visible through ridges. */ track?: boolean; /** No trees grow this close to it, in metres. */ clear?: number }
export interface Sunlight { sun: [azimuth: number, elevation: number]; warm: string; shade: string; haze: string; rock: string; wood: string; contour: string }
type GL = WebGL2RenderingContext

const M = 111_195
const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as [number, number, number]

const HEIGHT = `
uniform sampler2D uH; uniform vec2 uN;
float at(vec2 q){ vec4 c=texture(uH,(clamp(q,vec2(0.),uN-1.)+.5)/uN)*255.; return (c.r*256.+c.g+c.b/256.); }
float height(vec2 uv){ vec2 p=uv*uN-.5,i=floor(p),f=p-i; return mix(mix(at(i),at(i+vec2(1.,0.)),f.x),mix(at(i+vec2(0.,1.)),at(i+vec2(1.,1.)),f.x),f.y); }`
const FLAT_VS = `#version 300 es
in vec2 aP; out vec2 vUv; void main(){ vUv=aP*.5+.5; gl_Position=vec4(aP,0.,1.); }`
const BAKED = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 oC; uniform vec2 uSize;${HEIGHT}`
/** The shape of the snow, worked out once: which way it faces, and how much sky it sees. Cubic curves keep the grid of the data from showing. */
const SHAPE_FS = `${BAKED}
void main(){ vec2 p=vUv*uN-.5,i=floor(p),f=p-i,f2=f*f,f3=f2*f;
 vec4 wx=vec4(1.-3.*f.x+3.*f2.x-f3.x,4.-6.*f2.x+3.*f3.x,1.+3.*f.x+3.*f2.x-3.*f3.x,f3.x)/6.,wy=vec4(1.-3.*f.y+3.*f2.y-f3.y,4.-6.*f2.y+3.*f3.y,1.+3.*f.y+3.*f2.y-3.*f3.y,f3.y)/6.;
 vec4 dx=vec4(-1.+2.*f.x-f2.x,-4.*f.x+3.*f2.x,1.+2.*f.x-3.*f2.x,f2.x)/2.,dy=vec4(-1.+2.*f.y-f2.y,-4.*f.y+3.*f2.y,1.+2.*f.y-3.*f2.y,f2.y)/2.;
 vec2 g=vec2(0.); float h=0.; for(int y=0;y<4;y++)for(int x=0;x<4;x++){ float z=at(i+vec2(float(x)-1.,float(y)-1.)); g+=z*vec2(dx[x]*wy[y],wx[x]*dy[y]); h+=z*wx[x]*wy[y]; }
 vec2 m=uSize/uN; vec3 n=normalize(vec3(-g.x/m.x,g.y/m.y,1.));
 float near=0.,far=0.; for(int k=0;k<12;k++){ float a=float(k)*.5236; vec2 d=vec2(cos(a),sin(a)); near+=clamp((height(vUv+d*110./uSize)-h)/110.,-.4,1.); far+=clamp((height(vUv+d*520./uSize)-h)/520.,-.3,1.); }
 oC=vec4(n.xy*.5+.5,clamp(1.-near/12.*.9-far/12.*.9,0.,1.),1.); }`
/** Shadows for one position of the sun. */
const SHADOW_FS = `${BAKED} uniform vec3 uSun;
void main(){ float h=height(vUv),lit=1.,t=40.; for(int i=0;i<72;i++){ vec2 q=vUv+vec2(uSun.x,-uSun.y)*t/uSize; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)break; float g=h+8.+uSun.z*t-height(q); lit=min(lit,.5+g*14./t); if(lit<=0.)break; t+=max(26.,t*.055); } oC=vec4(clamp(lit,0.,1.)); }`
const NOISE = `
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
// Woods below the tree line, thinner towards the top and on cliffs, and cut open where a piste or a lift runs.
float woods(vec2 m,float h,float steep,float line,float open){ return smoothstep(line+90.,line-240.,h+(noise(m/260.)-.5)*330.)*(1.-smoothstep(.75,1.15,steep))*smoothstep(.34,.62,noise(m/420.+7.)*.6+noise(m/130.)*.4+.12)*(1.-smoothstep(.25,.6,open)); }`
/** Metres between trees, and how many of them stand in a row around the place you look at. */
const CELL = 17, ROW = 170
const LAND_VS = `#version 300 es
in vec3 aP; uniform vec4 uBox; uniform vec4 uCam; uniform vec3 uView; uniform vec3 uLens; out vec2 vUv; out float vH; out float vD;
vec4 place(float lat,float lon,float alt){ float e=(lon-uCam.y)*${M}.*cos(radians(uCam.x)),n=(lat-uCam.x)*${M}.,u=(alt-uCam.z)*uCam.w,H=radians(uView.x),T=radians(uView.y),f=e*sin(H)+n*cos(H),d=uView.z+f*sin(T)-u*cos(T);
 return vec4((e*cos(H)-n*sin(H))/uLens.x/uLens.y,(f*cos(T)+u*sin(T))/uLens.x-uLens.z*d,d*(1.-600./max(d,1.)),d); }
void main(){ vUv=aP.xy; vH=aP.z; gl_Position=place(uBox.x-aP.y*(uBox.x-uBox.y),uBox.z+aP.x*(uBox.w-uBox.z),aP.z); vD=gl_Position.w; }`
const LAND_FS = `#version 300 es
precision highp float; in vec2 vUv; in float vH; in float vD; uniform sampler2D uShape,uShadow; uniform vec2 uSize; uniform vec3 uSun,uEye,uWarm,uShade,uRock,uWood,uHaze,uInk; uniform vec4 uAir; uniform float uVeil; uniform sampler2D uOpen; uniform vec4 uStand; uniform float uFog; out vec4 oC;${NOISE}
float iso(float s,float w){ float q=vH/s,f=abs(fract(q-.5)-.5)/max(fwidth(q),1e-5); return (1.-smoothstep(w-.5,w+.5,f))*(1.-smoothstep(.25,.6,fwidth(q))); }
void main(){ vec4 g=texture(uShape,vUv); vec3 n=vec3(g.xy*2.-1.+(hash(gl_FragCoord.xy)-.5)*.008,0.); n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));
 float open=g.z,lit=texture(uShadow,vUv).r,steep=length(n.xy)/n.z; vec2 m=vUv*uSize;
 // Bare rock where snow can't hold on, broken up along the fall line.
 float rock=smoothstep(.92,1.5,steep+(noise(m/38.)-.5)*.5)*.88;
 float grow=woods(m,vH,steep,uAir.z,texture(uOpen,vUv).r);
 // From afar the woods are a tone. Closer up trees stand on it, and only their shade is left on the ground.
 float stand=uStand.w*(1.-smoothstep(uStand.z*.72,uStand.z*.96,length(m-uStand.xy))),tree=grow*mix(mix(.42,.74,uStand.w)+(noise(m/23.)-.5)*.3,.3,stand);
 float d=max(0.,dot(n,uSun)),sky=mix(.42,1.06,open)*(.74+.26*n.z);
 vec3 base=mix(mix(vec3(1.),uRock,rock),uWood,tree);
 vec3 c=base*(uShade*sky+uWarm*pow(d,.85)*lit);
 // Low sun glances off the snow, and lit ground lends a little to what lies beside it.
 vec3 half_=normalize(uSun+uEye); c+=uWarm*pow(max(0.,dot(n,half_)),30.)*lit*.2*(1.-rock)*(1.-tree)+uWarm*.045*open*(1.-lit);
 // Bright snow keeps its shapes instead of burning out.
 c=min(c,.8)+.2*(1.-exp(-max(c-.8,0.)/.24));
 float far=1.-exp(-pow(vD/uAir.x,2.2)); c=mix(c,uInk,max(iso(50.,.5)*.1,iso(250.,.9)*.24)*(1.-far)*(1.-tree*.7));
 float mist=exp(-max(0.,vH-uAir.y-uFog*420.)/170.)*smoothstep(.55-uFog*.35,1.5-uFog*.6,vD/uAir.w)*mix(.62,.97,uFog);
 c=mix(c,mix(uShade,uHaze,.35+.65*far),far*.94); c=mix(c,uHaze,max(mist,smoothstep(0.,.75,uVeil)));
 vec2 b=min(vUv,1.-vUv); float a=smoothstep(0.,.05,min(b.x,b.y))*(1.-smoothstep(.35,1.,uVeil)); oC=vec4(c*a,a); }`
/** Firs that face you, standing where the woods are. */
const TREE_VS = LAND_VS.replace('in vec3 aP;', 'precision highp sampler2D; in vec2 aP; uniform sampler2D uShape,uShadow,uOpen; uniform vec2 uSize; uniform vec4 uStand,uAir; out vec2 vP; out float vLit; out float vR;').replace('out vec2 vUv; out float vH; out float vD;', `out float vD;${HEIGHT}${NOISE}`)
  .replace(/void main\(\)[\s\S]*$/, `void main(){ vec2 c=floor(uStand.xy/${CELL}.)-${ROW / 2}.+vec2(float(gl_InstanceID%${ROW}),float(gl_InstanceID/${ROW}));
 vec2 m=(c+.5+(vec2(hash(c),hash(c+9.))-.5)*.8)*${CELL}.,uv=m/uSize; vP=vec2(aP.x,aP.y*.5+.5); gl_Position=vec4(2.,2.,2.,1.); vD=1.; vLit=1.; vR=hash(c+3.);
 float near=1.-smoothstep(uStand.z*.72,uStand.z*.96,length(m-uStand.xy)); if(near<=0.||uv.x<.03||uv.y<.03||uv.x>.97||uv.y>.97)return;
 vec4 g=textureLod(uShape,uv,0.); vec2 n=g.xy*2.-1.; float h=height(uv),steep=length(n)/sqrt(max(.02,1.-dot(n,n))),grow=woods(m,h,steep,uAir.z,textureLod(uOpen,uv,0.).r);
 if(grow<.12+.6*hash(c+21.))return;
 float tall=(15.+13.*vR)*mix(.65,1.,grow)*near*uStand.w,lat=uBox.x-uv.y*(uBox.x-uBox.y),lon=uBox.z+uv.x*(uBox.w-uBox.z); vLit=textureLod(uShadow,uv,0.).r;
 vec4 a=place(lat,lon,h-1.),b=place(lat,lon,h+tall); gl_Position=mix(a,b,vP.y); gl_Position.x+=aP.x*tall*.3/uLens.x/uLens.y; vD=gl_Position.w; }`)
const TREE_FS = `#version 300 es
precision highp float; in vec2 vP; in float vD; in float vLit; in float vR; uniform vec3 uWarm,uShade,uWood,uHaze; uniform vec4 uAir; uniform float uVeil,uSide; out vec4 oC;
void main(){ float y=vP.y,tier=fract(y*4.+.1),w=(1.-y)*mix(1.,.62,tier),a=smoothstep(w,w-.22,abs(vP.x))*step(.02,y); if(a<.25)discard;
 float side=.5+.5*vP.x/max(w,.05)*uSide; vec3 base=mix(uWood*(.8+.45*vR),vec3(.93),smoothstep(.45,.0,tier)*(.22+.34*side));
 vec3 c=base*(uShade*.86+uWarm*vLit*(.18+.75*side)); float far=1.-exp(-pow(vD/uAir.x,2.2)); c=mix(c,mix(uShade,uHaze,.35+.65*far),far*.94); c=mix(c,uHaze,smoothstep(0.,.75,uVeil));
 a*=1.-smoothstep(.35,1.,uVeil); oC=vec4(c*a,a); }`
const OPEN_VS = `#version 300 es
in vec2 aP; void main(){ gl_Position=vec4(aP*2.-1.,0.,1.); }`
const OPEN_FS = `#version 300 es
precision mediump float; out vec4 oC; void main(){ oC=vec4(1.); }`
const LINE_VS = LAND_VS.replace('in vec3 aP;', 'in vec4 aP; in vec4 aQ; in vec3 aC; uniform vec2 uPx; uniform vec2 uStyle; out vec3 vC;').replace('out vec2 vUv; out float vH; out float vD;', '')
  .replace(/void main\(\)[\s\S]*$/, `void main(){ vec4 a=place(aP.x,aP.y,aP.z+uStyle.y),b=place(aQ.x,aQ.y,aQ.z+uStyle.y); vec2 s=(b.xy/b.w-a.xy/a.w)*uPx; s=length(s)<1e-4?vec2(1.,0.):normalize(s)*aQ.w;
 float w=abs(aP.w)+uStyle.x; vC=aC; a.xy+=vec2(-s.y,s.x)*sign(aP.w)*w/uPx*a.w; a.z-=a.w*.004; gl_Position=a; }`)
const LINE_FS = `#version 300 es
precision highp float; in vec3 vC; uniform vec4 uTint; out vec4 oC; void main(){ vec3 c=mix(vC,uTint.rgb,step(.0,uTint.r)); oC=vec4(c*uTint.a,uTint.a); }`

export function program(gl: GL, vs: string, fs: string) {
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

/** A direction on the compass and above the horizon, as a vector to the east, north and up. */
const towards = ([az, el]: [number, number]): [number, number, number] => { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; return [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)] }
/** Roughly how high trees grow: 3,400 m in Colorado, 2,200 m in the Alps, 1,000 m in Norway. */
export function treeLine(lat: number) {
  const k = [[0, 4000], [32, 3800], [39, 3400], [45, 2250], [50, 1700], [61, 1000], [70, 300], [90, 0]] as const, a = Math.abs(lat), i = k.findIndex((p) => p[0] >= a)
  return i < 1 ? 4000 : k[i - 1]![1] + ((a - k[i - 1]![0]) / (k[i]![0] - k[i - 1]![0])) * (k[i]![1] - k[i - 1]![1])
}

/** Draws snow, sunlight, contour lines and tracks from real elevation data. */
export class Relief {
  private land; private tree; private cut; private shape; private shadow; private line
  private grid; private index; private count = 0
  private hTex; private nTex; private sTex; private oTex; private fbo; private quad
  private sun?: Sunlight; private floor = 0; private trees: number
  /** How far cloud has risen in the valleys, from 0 to 1. */
  fog = 0
  private ribbons: { buffer: WebGLBuffer; count: number; track: boolean; times: number[] }[] = []
  constructor(private gl: GL, readonly t: Terrain, private size = 1024, /** Where it draws, if not on the screen. */ private target: WebGLFramebuffer | null = null) {
    this.land = program(gl, LAND_VS, LAND_FS); this.tree = program(gl, TREE_VS, TREE_FS); this.cut = program(gl, OPEN_VS, OPEN_FS); this.shape = program(gl, FLAT_VS, SHAPE_FS); this.shadow = program(gl, FLAT_VS, SHADOW_FS); this.line = program(gl, LINE_VS, LINE_FS)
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
    this.nTex = this.texture(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size * 2, size * 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    this.sTex = this.texture(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    this.oTex = this.texture(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size * 2, size * 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    this.fbo = gl.createFramebuffer()
    this.open([])
    const some = Array.from({ length: 400 }, (_, i) => heights[Math.floor((i / 400) * heights.length)]!).sort((a, b) => a - b)
    this.floor = some[20]!
    this.trees = treeLine((t.north + t.south) / 2)
    this.bake(this.shape, this.nTex, size * 2)
  }
  private texture(filter: number) {
    const gl = this.gl, t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  private metres() {
    const { t } = this
    return [(t.east - t.west) * M * Math.cos((((t.north + t.south) / 2) * Math.PI) / 180), (t.north - t.south) * M] as const
  }
  private bake(s: ReturnType<typeof program>, into: WebGLTexture, size: number) {
    const { gl, t } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, into, 0)
    gl.viewport(0, 0, size, size); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(s.p)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.hTex); gl.uniform1i(s.u('uH'), 0); gl.uniform2f(s.u('uN'), t.width, t.height); gl.uniform2f(s.u('uSize'), ...this.metres())
    if (this.sun) gl.uniform3f(s.u('uSun'), ...towards(this.sun.sun))
    const a = s.a('aP'); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disableVertexAttribArray(a)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
  }
  light(l: Sunlight) {
    const moved = !this.sun || Math.abs(this.sun.sun[0] - l.sun[0]) + Math.abs(this.sun.sun[1] - l.sun[1]) > 0.3
    this.sun = l
    if (moved) this.bake(this.shadow, this.sTex, this.size)
  }
  /** Cuts the aisles for pistes and lifts into the woods. */
  private open(all: Line[]) {
    const { gl, t } = this, [wide, tall] = this.metres(), out: number[] = []
    for (const l of all) for (let i = 1; l.clear && i < l.points.length; i++) {
      const [ax, ay, bx, by] = [l.points[i - 1]!, l.points[i]!].flatMap((p) => [((p.lon - t.west) / (t.east - t.west)) * wide, ((t.north - p.lat) / (t.north - t.south)) * tall]) as [number, number, number, number]
      const long = Math.hypot(bx - ax, by - ay) || 1, x = ((bx - ax) / long) * l.clear, y = ((by - ay) / long) * l.clear
      // A little longer than the piece itself, so that bends stay open.
      const c = [[ax - x * 0.6 - y, ay - y * 0.6 + x], [ax - x * 0.6 + y, ay - y * 0.6 - x], [bx + x * 0.6 - y, by + y * 0.6 + x], [bx + x * 0.6 + y, by + y * 0.6 - x]].map(([u, v]) => [u! / wide, v! / tall])
      for (const k of [0, 1, 2, 2, 1, 3]) out.push(...c[k]!)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.oTex, 0)
    gl.viewport(0, 0, this.size * 2, this.size * 2); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
    if (out.length) {
      const buffer = gl.createBuffer(), a = this.cut.a('aP')
      gl.useProgram(this.cut.p); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW)
      gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, out.length / 2); gl.disableVertexAttribArray(a); gl.deleteBuffer(buffer)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
  }
  /** Lines lie on the snow. Their width is in screen points. */
  lines(all: Line[]) {
    const gl = this.gl
    this.open(all)
    for (const r of this.ribbons) gl.deleteBuffer(r.buffer)
    this.ribbons = all.filter((l) => l.points.length > 1).map((l) => {
      const c = hex(l.color), n = l.points.length, out = new Float32Array(n * 2 * 11)
      const p = l.points.map((q) => [q.lat, q.lon, heightAt(this.t, q.lat, q.lon)] as const)
      for (let i = 0; i < n; i++) for (let side = 0; side < 2; side++) {
        const next = i < n - 1 ? p[i + 1]! : p[i - 1]!
        out.set([...p[i]!, (side ? 1 : -1) * l.points[i]!.width / 2, ...next, i < n - 1 ? 1 : -1, ...(l.points[i]!.color ? hex(l.points[i]!.color!) : c)], (i * 2 + side) * 11)
      }
      const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW)
      return { buffer, count: n * 2, track: !!l.track, times: l.points.map((q) => q.t ?? 0) }
    })
  }
  /** `until` draws your track only up to that moment, for a replay. `veil` dissolves the mountain into the air. The sky stays see-through. `over` keeps what is already there behind it. */
  draw(v: View, width: number, height: number, scale: number, until: number | null, veil = 0, over = false) {
    const { gl, t, sun } = this
    if (!sun) return
    const lens = Math.tan(Math.PI / 12)
    const common = (s: ReturnType<typeof program>) => {
      gl.useProgram(s.p); gl.uniform4f(s.u('uCam'), v.lat, v.lon, v.ground, 1); gl.uniform3f(s.u('uView'), v.heading, v.pitch, v.distance); gl.uniform3f(s.u('uLens'), lens, width / height, (2 * v.drop) / height)
    }
    gl.viewport(0, 0, Math.round(width * scale), Math.round(height * scale)); gl.clearColor(0, 0, 0, 0); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(over ? gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const s = this.land, [wide, tall] = this.metres()
    // Trees gather around what you look at, and a bit nearer, where they are biggest.
    const h = (v.heading * Math.PI) / 180, back = v.distance * 0.12, near = 1 - Math.min(1, Math.max(0, (v.distance - 4600) / 2600))
    const place = (s: ReturnType<typeof program>) => {
      common(s); gl.uniform4f(s.u('uBox'), t.north, t.south, t.west, t.east); gl.uniform2f(s.u('uSize'), wide, tall); gl.uniform1f(s.u('uVeil'), veil)
      gl.uniform4f(s.u('uAir'), Math.max(15_000, v.distance * 1.9) * (1 - this.fog * 0.6), this.floor, this.trees, v.distance)
      gl.uniform4f(s.u('uStand'), ((v.lon - t.west) / (t.east - t.west)) * wide - Math.sin(h) * back, ((t.north - v.lat) / (t.north - t.south)) * tall + Math.cos(h) * back, (ROW / 2) * CELL, near)
      ;[this.nTex, this.sTex, this.oTex].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(s.u(['uShape', 'uShadow', 'uOpen'][i]!), i) })
    }
    place(s); gl.uniform1f(s.u('uFog'), this.fog)
    gl.uniform3f(s.u('uSun'), ...towards(sun.sun)); gl.uniform3f(s.u('uEye'), ...towards([v.heading + 180, 90 - v.pitch]))
    for (const [name, color] of [['uWarm', sun.warm], ['uShade', sun.shade], ['uRock', sun.rock], ['uWood', sun.wood], ['uHaze', sun.haze], ['uInk', sun.contour]] as const) gl.uniform3f(s.u(name), ...hex(color))
    const a = s.a('aP'); gl.bindBuffer(gl.ARRAY_BUFFER, this.grid); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index); gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0); gl.disableVertexAttribArray(a)
    if (near > 0 && veil < 0.95) {
      const f = this.tree; place(f)
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.hTex); gl.uniform1i(f.u('uH'), 3); gl.uniform2f(f.u('uN'), t.width, t.height); gl.uniform1f(f.u('uSide'), Math.sin(((sun.sun[0] - v.heading) * Math.PI) / 180))
      for (const [name, color] of [['uWarm', sun.warm], ['uShade', sun.shade], ['uWood', sun.wood], ['uHaze', sun.haze]] as const) gl.uniform3f(f.u(name), ...hex(color))
      const c = f.a('aP'); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(c); gl.vertexAttribPointer(c, 2, gl.FLOAT, false, 0, 0)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ROW * ROW); gl.disableVertexAttribArray(c); gl.activeTexture(gl.TEXTURE0)
    }
    if (!this.ribbons.length || veil > 0.95) return
    const r = this.line; common(r); gl.depthMask(false); gl.uniform2f(r.u('uPx'), width / 2, height / 2)
    const at = [r.a('aP'), r.a('aQ'), r.a('aC')]; at.forEach((i) => gl.enableVertexAttribArray(i))
    const clear = 1 - Math.min(1, veil * 1.4)
    const pass = (extra: number, tint: [number, number, number, number], hidden: boolean, track = true) => {
      gl.depthFunc(hidden ? gl.GREATER : gl.LEQUAL); gl.uniform2f(r.u('uStyle'), extra, 10); gl.uniform4f(r.u('uTint'), tint[0], tint[1], tint[2], tint[3] * clear)
      for (const b of this.ribbons) {
        if (b.track !== track) continue
        gl.bindBuffer(gl.ARRAY_BUFFER, b.buffer)
        ;[[4, 0], [4, 16], [3, 32]].forEach(([n, o], i) => gl.vertexAttribPointer(at[i]!, n!, gl.FLOAT, false, 44, o!))
        let count = b.count
        if (b.track && until !== null) { const n = b.times.findIndex((q) => q > until); if (n >= 0) count = n * 2 }
        if (count > 2) gl.drawArrays(gl.TRIANGLE_STRIP, 0, count)
      }
    }
    pass(0, [-1, 0, 0, 0.72], false, false); pass(0, [-1, 0, 0, 0.22], true); pass(1.7, [1, 1, 1, 0.96], false); pass(0, [-1, 0, 0, 1], false)
    at.forEach((i) => gl.disableVertexAttribArray(i)); gl.depthMask(true)
  }
  dispose() {
    const { gl } = this
    for (const b of [this.grid, this.index, this.quad, ...this.ribbons.map((r) => r.buffer)]) gl.deleteBuffer(b)
    gl.deleteTexture(this.hTex); gl.deleteTexture(this.nTex); gl.deleteTexture(this.sTex); gl.deleteTexture(this.oTex); gl.deleteFramebuffer(this.fbo)
    for (const p of [this.land, this.tree, this.cut, this.shape, this.shadow, this.line]) gl.deleteProgram(p.p)
    this.ribbons = []
  }
}
