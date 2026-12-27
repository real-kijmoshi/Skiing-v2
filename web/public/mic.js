// Resamples the microphone to 16 kHz mono and posts 100 ms blocks.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.out = new Float32Array(1600); this.n = 0; this.pos = 0; this.sum = 0; this.count = 0 }
  process([input]) {
    const ch = input[0]
    if (!ch) return true
    const step = sampleRate / 16000
    for (let i = 0; i < ch.length; i++) {
      this.sum += ch[i]; this.count++; this.pos++
      while (this.pos >= step) {
        this.pos -= step
        this.out[this.n++] = this.count ? this.sum / this.count : ch[i]
        this.sum = 0; this.count = 0
        if (this.n === 1600) { this.port.postMessage(this.out.slice()); this.n = 0 }
      }
    }
    return true
  }
}
registerProcessor('mic', Mic)
