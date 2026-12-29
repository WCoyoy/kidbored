import { midiToFreq } from './scales.js'
import { fadeAbove } from '../music/layer.js'

const BPM = 84
const STEP = 60 / BPM / 2 // eighth notes
const LOOKAHEAD_MS = 25
const SCHEDULE_AHEAD = 0.14

const ARP_SHAPE = [0, 4, 7, 12, 7, 4]

/** C / Am / F / G, a bar each. The original app's own harmony. */
export const PROGRESSION = [48, 45, 41, 43]

/**
 * How full the band is before each instrument joins.
 *
 * These used to be press COUNTS -- pad at 4, bass at 18, arp at 42, shaker at
 * 75 -- which is why the groove felt like it was building to something it
 * never reached. A child passes 75 presses inside a minute, and after that no
 * amount of playing, hard or gentle, could ever change the music again. The
 * band arrived and then stood still for the rest of the session.
 *
 * They are now positions on a continuous intensity that both rises with how
 * hard the keyboard is being played and has a floor that climbs as the song
 * is played through. So the band answers moment to moment AND ends up
 * somewhere it did not start.
 */
export const JOINS = { pad: 0.14, bass: 0.22, arp: 0.42, shaker: 0.64 }

/**
 * The rhythm section: bass, arpeggio and shaker over whatever chord is
 * sounding.
 *
 * `standalone` decides who owns the harmony:
 *
 *   true  — this band IS the music. It runs its own C-Am-F-G loop and plays
 *           the pad, exactly as the first version of the app did.
 *   false — a song owns the harmony. The chord arrives from outside and the
 *           pad is left off, because the organ is already holding it and two
 *           sustained chords on top of each other is mud.
 *
 * The groove itself -- tempo, the bass on one and the and of three, the
 * arpeggio shape, the shaker on the offbeats -- is the same either way.
 */
export class Backing {
  timer = null
  nextNoteTime = 0
  step = 0
  intensity = 0
  root = 45

  constructor(engine, { standalone = false } = {}) {
    this.engine = engine
    this.standalone = standalone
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
    this.timer = globalThis.setInterval(() => this.tick(), LOOKAHEAD_MS)
  }

  stop() {
    if (this.timer !== null) globalThis.clearInterval(this.timer)
    this.timer = null
  }

  /**
   * Follow the song. The bass has to be playing the chord that is sounding.
   * Ignored when standing alone, because rootFor() reads the own progression
   * instead — no guard needed here, and one would just be untested.
   */
  setChord(rootMidi) {
    if (Number.isFinite(rootMidi)) this.root = rootMidi
  }

  /** The chord this step falls on: its own loop, or whatever it was handed. */
  rootFor(step) {
    if (!this.standalone) return this.root
    return PROGRESSION[Math.floor(step / 8) % PROGRESSION.length]
  }

  /** @param {number} intensity 0..1 — how full the band should be. */
  setIntensity(intensity) {
    this.intensity = Math.min(1, Math.max(0, intensity))
  }

  reset() {
    this.intensity = 0
    this.step = 0
  }

  /** 0..1 per instrument, for tests and for the level each is played at. */
  levels() {
    return {
      // Only when this band is the whole music: see the note on `standalone`.
      pad: this.standalone ? fadeAbove(this.intensity, JOINS.pad) : 0,
      bass: fadeAbove(this.intensity, JOINS.bass),
      arp: fadeAbove(this.intensity, JOINS.arp),
      shaker: fadeAbove(this.intensity, JOINS.shaker),
    }
  }

  get layerCount() {
    return Object.values(this.levels()).filter((v) => v > 0).length
  }

  tick(now = this.engine.ctx.currentTime) {
    while (this.nextNoteTime < now + SCHEDULE_AHEAD) {
      this.scheduleStep(this.step, this.nextNoteTime)
      this.nextNoteTime += STEP
      this.step++
    }
  }

  scheduleStep(step, time) {
    const { pad, bass, arp, shaker } = this.levels()
    const inBar = step % 8
    const root = this.rootFor(step)

    if (pad > 0 && inBar === 0) {
      this.pad(root, time, STEP * 8, pad)
    }
    if (bass > 0 && (inBar === 0 || inBar === 5)) {
      this.pluck(midiToFreq(root - 12), time, 0.55, 'sine', 0.38 * bass)
    }
    if (arp > 0) {
      const semi = ARP_SHAPE[step % ARP_SHAPE.length]
      this.pluck(midiToFreq(root + 12 + semi), time, 0.3, 'triangle', 0.1 * arp)
    }
    if (shaker > 0 && inBar % 2 === 1) {
      this.shaker(time, shaker)
    }
  }

  /** The original sustained chord bed, restored for standalone play. */
  pad(root, time, dur, level = 1) {
    if (!(level > 0)) return
    for (const semi of [0, 7, 12]) {
      const osc = this.engine.ctx.createOscillator()
      const env = this.engine.ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.value = midiToFreq(root + semi)

      const lp = this.engine.ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 760

      // Plateau rather than a peak and a slide to nothing, for the same
      // reason every other envelope here gained one: it has to last as long
      // as it claims to.
      env.gain.setValueAtTime(0.0001, time)
      env.gain.linearRampToValueAtTime(0.055 * level, time + dur * 0.22)
      env.gain.linearRampToValueAtTime(0.05 * level, time + dur * 0.7)
      env.gain.linearRampToValueAtTime(0.0001, time + dur)

      osc.connect(lp).connect(env)
      env.connect(this.bus)
      env.connect(this.wetBus)
      osc.start(time)
      osc.stop(time + dur + 0.05)
    }
  }

  pluck(freq, time, dur, type, peak) {
    if (!(peak > 0)) return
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

  shaker(time, level = 1) {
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
    env.gain.value = 0.1 * level
    src.connect(hp).connect(env).connect(this.bus)
    src.start(time)
  }
}
