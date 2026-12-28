import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { Directory, File, Paths } from 'expo-file-system'
import { encodeVideo, frameFileName } from 'expo-video-encoder'
import type { Film } from './film'

const WIDTH = 720, HEIGHT = 1280, FPS = 30
/** Each picture is drawn at twice its size and made smaller, which smooths the edges. */
const FINE = 2

/** Turns the film into a video file and returns where it is. `onProgress` goes from 0 to 1. */
export async function record(gl: ExpoWebGLRenderingContext, film: Film, name: string, onProgress: (k: number) => void, stop: AbortSignal): Promise<string> {
  const g = gl as unknown as WebGL2RenderingContext
  const canvas = (size: number, deep: boolean) => {
    const f = g.createFramebuffer(), t = g.createTexture(), d = deep ? g.createRenderbuffer() : null
    g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, WIDTH * size, HEIGHT * size, 0, g.RGBA, g.UNSIGNED_BYTE, null)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
    g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0)
    if (d) { g.bindRenderbuffer(g.RENDERBUFFER, d); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, WIDTH * size, HEIGHT * size); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, d) }
    return { f, free: () => { g.deleteFramebuffer(f); g.deleteTexture(t); if (d) g.deleteRenderbuffer(d) } }
  }
  const work = new Directory(Paths.cache, 'film')
  if (work.exists) work.delete()
  work.create()
  const big = canvas(FINE, true), small = canvas(1, false), count = Math.round(film.long * FPS)
  try {
    for (let i = 0; i < count; i++) {
      if (stop.aborted) throw new Error('stopped')
      g.bindFramebuffer(g.FRAMEBUFFER, big.f)
      film.draw(i / FPS, WIDTH, HEIGHT, FINE)
      g.bindFramebuffer(g.READ_FRAMEBUFFER, big.f); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, small.f)
      g.blitFramebuffer(0, 0, WIDTH * FINE, HEIGHT * FINE, 0, 0, WIDTH, HEIGHT, g.COLOR_BUFFER_BIT, g.LINEAR)
      const shot = await GLView.takeSnapshotAsync(gl, { framebuffer: small.f!, rect: { x: 0, y: 0, width: WIDTH, height: HEIGHT }, format: 'jpeg', compress: 0.92 })
      await new File(shot.uri as string).move(new File(work, frameFileName(i)))
      onProgress(((i + 1) / count) * 0.85)
    }
    const out = new File(Paths.cache, `${name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Piste'}.mp4`), path = (uri: string) => decodeURIComponent(uri.replace(/^file:\/\//, ''))
    if (out.exists) out.delete()
    await encodeVideo({ framesDir: path(work.uri).replace(/\/$/, ''), frameCount: count, fps: FPS, width: WIDTH, height: HEIGHT, outputPath: path(out.uri) }, { signal: stop, onProgress: (p) => onProgress(0.85 + p.progress * 0.15) })
    return out.uri
  } finally {
    g.bindFramebuffer(g.FRAMEBUFFER, null)
    big.free(); small.free()
    if (work.exists) work.delete()
  }
}
