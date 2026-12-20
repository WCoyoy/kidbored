import { midiToFreq } from './scales.js'

const BPM = 84
const STEP = 60 / BPM / 2 // eighth notes
const LOOKAHEAD_MS = 25
const SCHEDULE_AHEAD = 0.14

/** Four bars of C / Am / F / G - all consonant with the C pentatonic. */
const PROGRESSION = [48, 45, 41, 43]
const ARP_SHAPE = [0, 4, 7, 12, 7, 4]

/** Layers unlock as the kid plays, so the music visibly grows with them. */
const UNLOCKS = { pad: 4, bass: 18, arp: 42, shaker: 75 }

export class Backing {
  timer = null
  nextNoteTime = 0
  step = 0
  presses = 0

  constructor(engine) {
    this.engine = engine
    const [dry, wet] = engine.destinationPair
    this.bus = engine.ctx.createGain()
    this.bus.gain.value = 0.34
    this.bus.connect(dry)
    this.wetBus = engine.ctx.createGain()
    this.wetBus.gain.value = 0.22
    this.wetBus.connect(wet)
  }

  start() {
    if (this.timer !== null) return
    this.nextNoteTime = this.engine.ctx.currentTime + 0.1
    this.timer = window.setInterval(() => this.tick(), LOOKAHEAD_MS)
  }

  stop() {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
  }

  /** Called on every keypress; drives which layers are audible. */
  bump() {
    this.presses++
  }

  /**
   * Forget the session's progress. Without this a restart would begin with the
   * full band already playing, because layer unlocks are cumulative.
   */
  reset() {
    this.presses = 0
    this.step = 0
  }

  get layerCount() {
    return Object.values(UNLOCKS).filter((n) => this.presses >= n).length
  }

  tick() {
    const ctx = this.engine.ctx
    while (this.nextNoteTime < ctx.currentTime + SCHEDULE_AHEAD) {
      this.scheduleStep(this.step, this.nextNoteTime)
      this.nextNoteTime += STEP
      this.step++
    }
  }

  scheduleStep(step, time) {
    const bar = Math.floor(step / 8) % PROGRESSION.length
    const root = PROGRESSION[bar]
    const inBar = step % 8

    if (this.presses >= UNLOCKS.pad && inBar === 0) {
      this.pad(root, time, STEP * 8)
    }
    if (this.presses >= UNLOCKS.bass && (inBar === 0 || inBar === 5)) {
      this.pluck(midiToFreq(root - 12), time, 0.55, 'sine', 0.38)
    }
    if (this.presses >= UNLOCKS.arp) {
      const semi = ARP_SHAPE[step % ARP_SHAPE.length]
      this.pluck(midiToFreq(root + 12 + semi), time, 0.3, 'triangle', 0.1)
    }
    if (this.presses >= UNLOCKS.shaker && inBar % 2 === 1) {
      this.shaker(time)
    }
  }

  pad(root, time, dur) {
    for (const semi of [0, 7, 12]) {
      const osc = this.engine.ctx.createOscillator()
      const env = this.engine.ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.value = midiToFreq(root + semi)

      const lp = this.engine.ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 760

      env.gain.setValueAtTime(0.0001, time)
      env.gain.linearRampToValueAtTime(0.055, time + dur * 0.3)
      env.gain.linearRampToValueAtTime(0.0001, time + dur)

      osc.connect(lp).connect(env)
      env.connect(this.bus)
      env.connect(this.wetBus)
      osc.start(time)
      osc.stop(time + dur + 0.05)
    }
  }

  pluck(freq, time, dur, type, peak) {
    const osc = this.engine.ctx.createOscillator()
    const env = this.engine.ctx.createGain()
    osc.type = type
    osc.frequency.value = freq
    env.gain.setValueAtTime(0.0001, time)
    env.gain.exponentialRampToValueAtTime(peak, time + 0.01)
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur)
    osc.connect(env)
    env.connect(this.bus)
    osc.start(time)
    osc.stop(time + dur + 0.05)
  }

  shaker(time) {
    const ctx = this.engine.ctx
    const len = Math.floor(ctx.sampleRate * 0.05)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len)

    const src = ctx.createBufferSource()
    src.buffer = buf
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 6500
    const env = ctx.createGain()
    env.gain.value = 0.1
    src.connect(hp).connect(env).connect(this.bus)
    src.start(time)
  }
}
