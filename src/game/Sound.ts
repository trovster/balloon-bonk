/** Synthesised sound effects: no audio files to load. The helpers come from Crazy Cube Golf. */
export class Sound {
  private ctx: AudioContext
  private master: GainNode
  private noise: AudioBuffer
  private lastKnock = -1

  /** Must be constructed from a user gesture (tap, click or key) so iOS lets audio start. */
  constructor(muted: boolean) {
    const ctx = (this.ctx = new AudioContext())
    this.master = ctx.createGain()
    this.master.gain.value = muted ? 0 : 0.9
    // several balloons can go off together: leave single sounds alone and only catch the pile-ups
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -9
    limit.knee.value = 6
    limit.ratio.value = 12
    limit.attack.value = 0.002
    this.master.connect(limit).connect(ctx.destination)
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.wake()
  }

  /** One note: frequency (Hz), start delay and length (s), waveform, volume, optional slide to another frequency. */
  private tone(freq: number, at: number, len: number, type: OscillatorType = 'triangle', vol = 0.12, to?: number) {
    const t = this.ctx.currentTime + at
    const o = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + len)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(vol, t + 0.005)
    gain.gain.exponentialRampToValueAtTime(0.001, t + len)
    o.connect(gain).connect(this.master)
    o.start(t)
    o.stop(t + len + 0.02)
  }

  /** A burst of filtered noise: filter type, start and end cutoff (Hz), Q, delay and length (s), volume. */
  private burst(type: BiquadFilterType, from: number, to: number, q: number, at: number, len: number, vol: number, attack = 0.01) {
    const t = this.ctx.currentTime + at
    const src = this.ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    const filter = this.ctx.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + len)
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(vol, t + Math.min(attack, len / 2))
    gain.gain.exponentialRampToValueAtTime(0.001, t + len)
    src.connect(filter).connect(gain).connect(this.master)
    src.start(t, Math.random() * 1.5)
    src.stop(t + len + 0.02)
  }

  /** Rubber: a hollow thump with a squeak on top, never quite the same twice. */
  bonk(low: boolean) {
    const f = 190 * (0.9 + Math.random() * 0.3)
    this.tone(f * 1.7, 0, 0.2, 'sine', 0.5, f * 0.75)
    this.tone(f * 3.2, 0, 0.07, 'triangle', 0.16, f * 5)
    this.burst('bandpass', 1500, 500, 1.2, 0, 0.05, 0.3)
    if (low) [659, 988].forEach((n, i) => this.tone(n, 0.09 + i * 0.07, 0.16, 'triangle', 0.13))
  }
  miss() { this.burst('bandpass', 500, 1700, 1.5, 0, 0.16, 0.5) }
  wall(speed: number) {
    if (this.ctx.currentTime - this.lastKnock < 0.06) return
    this.lastKnock = this.ctx.currentTime
    this.tone(240, 0, 0.09, 'sine', Math.min(0.22, 0.05 + speed * 0.04), 150)
  }

  /** Two balloons: a rubbery squeak. */
  bump(speed: number) {
    if (this.ctx.currentTime - this.lastKnock < 0.06) return
    this.lastKnock = this.ctx.currentTime
    const vol = Math.min(0.3, 0.1 + speed * 0.05)
    this.tone(330, 0, 0.13, 'sine', vol, 210)
    this.tone(760, 0.01, 0.08, 'triangle', vol * 0.4, 1250)
  }

  /** Every piece of furniture has its own voice. */
  item(name: string) {
    const wood = (f: number) => { this.tone(f, 0, 0.09, 'sine', 0.35, f * 0.6); this.burst('bandpass', 1300, 600, 2, 0, 0.03, 0.2) }
    const ting = (f: number) => [1, 2.76, 5.4].forEach((n, i) => this.tone(f * n, 0, 0.5 - i * 0.13, 'sine', 0.13 / (i + 1)))
    const drip = (f: number, at = 0) => this.tone(f, at, 0.09, 'sine', 0.2, f * 2.1)
    switch (name) {
      case 'sofa': this.burst('lowpass', 900, 160, 0.8, 0, 0.28, 0.6); this.tone(130, 0, 0.18, 'sine', 0.35, 70); break
      case 'bed': this.tone(120, 0, 0.5, 'sine', 0.4, 560); this.tone(240, 0.03, 0.42, 'triangle', 0.12, 1000); this.tone(170, 0.1, 0.35, 'sine', 0.16, 640); break
      case 'lamp': ting(880); break
      case 'ceilingLamp': ting(1180); break
      case 'bedside': wood(430); ting(1000); break
      case 'telly': this.burst('highpass', 2500, 5000, 0.7, 0, 0.2, 0.22); this.tone(980, 0.02, 0.09, 'square', 0.06); this.tone(1470, 0.11, 0.1, 'square', 0.06); break
      case 'bear': for (let i = 0; i < 7; i++) this.tone(105 - i * 5, i * 0.05, 0.075, 'sawtooth', 0.17, 70); this.burst('lowpass', 700, 220, 2, 0, 0.4, 0.3); break
      case 'fan': for (let i = 0; i < 4; i++) this.burst('bandpass', 900 - i * 120, 500, 2, i * 0.055, 0.045, 0.7); break
      case 'shelf': for (let i = 0; i < 4; i++) this.burst('bandpass', 2400 - i * 300, 1100, 1.4, i * 0.05, 0.05, 0.2); wood(330); break
      case 'fridge': wood(170); for (let i = 0; i < 4; i++) this.tone(1900 + (i % 2) * 420, 0.05 + i * 0.045, 0.07, 'sine', 0.07); break
      case 'cooker': ting(520); ting(700); this.burst('bandpass', 2600, 1400, 3, 0, 0.12, 0.25); break
      case 'hood': ting(310); this.burst('bandpass', 900, 500, 3, 0, 0.2, 0.4); break
      case 'toaster': this.tone(260, 0, 0.16, 'triangle', 0.25, 900); ting(1560); break
      case 'sink': drip(420); drip(620, 0.1); this.burst('highpass', 1800, 3200, 0.7, 0, 0.2, 0.16); break
      case 'microwave': wood(300); this.tone(1976, 0.06, 0.7, 'sine', 0.16); this.tone(3951, 0.06, 0.4, 'sine', 0.05); break
      case 'bath': this.burst('lowpass', 500, 2600, 0.8, 0, 0.4, 0.5, 0.05); drip(260, 0.08); drip(380, 0.18); drip(540, 0.27); break
      case 'shower': ting(740); drip(700, 0.06); drip(900, 0.13); break
      case 'toilet': this.burst('bandpass', 1500, 260, 1.2, 0, 1.1, 0.5, 0.08); for (let i = 0; i < 4; i++) drip(230 - i * 25, 0.65 + i * 0.1); break
      case 'basin': ting(990); drip(480, 0.05); break
      case 'mirror': ting(1700); ting(2150); break
      case 'washer': for (let i = 0; i < 6; i++) { this.tone(95, i * 0.09, 0.08, 'sine', 0.35, 60); this.burst('lowpass', 500, 250, 1, i * 0.09, 0.06, 0.25) } break
      case 'desk': wood(260); this.tone(520, 0.05, 0.05, 'square', 0.03); break
      default: wood(name === 'table' ? 380 : 300)
    }
  }
  /** Climbs the scale as the checklist fills. */
  tick(count: number) {
    const f = 523.25 * 2 ** ([0, 2, 4, 7, 9, 12][Math.min(5, count - 1)] / 12)
    this.tone(f, 0.05, 0.2, 'triangle', 0.17)
    this.tone(f * 2, 0.1, 0.25, 'sine', 0.09)
  }
  tour() {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => {
      const len = i === 6 ? 0.8 : 0.15
      this.tone(f, 0.15 + i * 0.09, len, 'square', 0.055)
      this.tone(f / 2, 0.15 + i * 0.09, len, 'triangle', 0.12)
    })
  }
  wind(water: boolean) {
    if (water) this.burst('highpass', 2400, 2000, 0.5, 0, 4.4, 0.16, 0.6)
    else this.burst('bandpass', 260, 620, 0.9, 0, 4.4, 0.3, 1)
  }
  /** It escapes: a long, wobbling raspberry. */
  land() {
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), flap = this.ctx.createOscillator()
    const depth = this.ctx.createGain(), gain = this.ctx.createGain(), mouth = this.ctx.createBiquadFilter()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(330, t)
    o.frequency.exponentialRampToValueAtTime(70, t + 1)
    flap.type = 'square'
    flap.frequency.setValueAtTime(38, t)
    flap.frequency.linearRampToValueAtTime(17, t + 1)
    depth.gain.value = 0.13
    mouth.type = 'bandpass'
    mouth.frequency.value = 850
    mouth.Q.value = 0.8
    gain.gain.setValueAtTime(0.2, t)
    gain.gain.linearRampToValueAtTime(0.12, t + 0.8)
    gain.gain.linearRampToValueAtTime(0, t + 1.05)
    flap.connect(depth).connect(gain.gain)
    o.connect(mouth).connect(gain).connect(this.master)
    for (const n of [o, flap]) { n.start(t); n.stop(t + 1.05) }
    this.burst('highpass', 3500, 900, 0.7, 0, 1, 0.1)
  }
  star(i: number) { this.tone([784, 988, 1319][i], 0, 0.35, 'triangle', 0.2); this.tone([784, 988, 1319][i] * 2, 0.03, 0.4, 'sine', 0.1) }
  click() { this.tone(900, 0, 0.05, 'triangle', 0.12, 600) }

  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.02) }
  /** iOS can stop the audio at any time (a call, the lock screen), so every tap checks. */
  wake() { if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {}) }
  sleep() { void this.ctx.suspend() }
}
