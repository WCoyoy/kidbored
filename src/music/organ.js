import { voiceChord } from './pitch.js'
import { midiToFreq } from '../audio/scales.js'
import { cancelFrom } from '../audio/param.js'

/**
 * A drawbar organ bed that grows with how hard the keyboard is being played.
 *
 * The per-bar pad this replaces re-attacked every bar and decayed away, so no
 * matter how much a child played, the backing sounded the same. What was
 * asked for is the opposite: the more keys go down, the bigger and more
 * sustained it gets.
 *
 * An organ is the right instrument for that, and not only in timbre. A real
 * one gets louder by adding RANKS of pipes rather than by turning anything up,
 * so "more" means more harmonics, more octaves, more body — which is what
 * "oomph" actually is. Pulling stops out is exactly the gesture being asked
 * for, and it maps straight onto press density.
 *
 * Mechanically this is also the only way to sustain without drowning: the
 * oscillators run continuously and never retrigger, so a hundred presses a
 * second move seven gain values rather than spawning a hundred voices. Stacked
 * decaying voices would have the compressor pull the whole mix down.
 */
export const RANKS = [
  // `tone` indexes the voiced chord: 0 root, 1 third, 2 fifth.
  { label: "8' root", tone: 0, octave: 0, gain: 0.055, wave: 'triangle', from: 0.0 },
  { label: "8' fifth", tone: 2, octave: 0, gain: 0.042, wave: 'triangle', from: 0.0 },
  { label: "4' octave", tone: 0, octave: 1, gain: 0.038, wave: 'triangle', from: 0.26 },
  { label: "8' third", tone: 1, octave: 0, gain: 0.038, wave: 'triangle', from: 0.4 },
  // The oomph. A sub an octave below the chord root: 55Hz under Am. Nothing
  // else in the mix goes anywhere near there, so it reads as weight rather
  // than as another note.
  { label: "16' sub", tone: 0, octave: -1, gain: 0.105, wave: 'sine', from: 0.4 },
  { label: "5\u2153' quint", tone: 2, octave: 1, gain: 0.024, wave: 'sine', from: 0.72 },
  { label: "2' super", tone: 0, octave: 2, gain: 0.02, wave: 'sine', from: 0.86 },
]

/** How far above its threshold a rank takes to come fully in. */
export const FADE_IN = 0.18

/** 0..1, how far a rank is drawn out at this swell. Pure, so it is testable. */
export function rankLevel(rank, swell) {
  if (swell <= rank.from) return 0
  return Math.min(1, (swell - rank.from) / FADE_IN)
}

/** Which ranks are sounding at all at this swell. */
export function ranksAt(swell) {
  return RANKS.filter((r) => rankLevel(r, swell) > 0)
}

export class Organ {
  constructor(engine, { level = 1, glide = 0.07, swellTime = 0.12 } = {}) {
    this.engine = engine
    this.level = level
    this.glide = glide
    this.swellTime = swellTime
    this.started = false
    this.swell = 0
    this.chordName = null
    this.voices = []
    this.fade = null
  }

  start(when = 0) {
    if (this.started || this.level <= 0) return
    this.started = true
    const ctx = this.engine.ctx
    const [dry, wet] = this.engine.destinationPair

    // One shared filter: an organ is a blend, not seven separate instruments,
    // and the top ranks would be shrill left bare.
    this.tone = ctx.createBiquadFilter()
    this.tone.type = 'lowpass'
    this.tone.frequency.value = 2400
    this.tone.Q.value = 0.4

    this.out = ctx.createGain()
    this.out.gain.value = this.level
    this.fade = null
    this.tone.connect(this.out)
    this.out.connect(dry)
    // Only a hint of reverb: a wet organ bed turns into fog under the melody.
    const send = ctx.createGain()
    send.gain.value = 0.25
    this.out.connect(send)
    send.connect(wet)

    for (const rank of RANKS) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = rank.wave
      osc.frequency.value = 110
      gain.gain.value = 0
      osc.connect(gain).connect(this.tone)
      osc.start(when)
      this.voices.push({ rank, osc, gain, freq: 110, level: 0 })
    }
  }

  /**
   * Move the whole bed to a new chord. Ranks glide rather than restart, which
   * is both what an organ does under a held key and the only way to change
   * chord without a gap in a sound whose whole job is never to stop.
   */
  setChord(name, when = 0) {
    if (!this.started || name === this.chordName || !name) return
    this.chordName = name
    const voiced = voiceChord(name)
    for (const v of this.voices) {
      const midi = voiced[v.rank.tone] + v.rank.octave * 12
      const freq = midiToFreq(midi)
      // Track the last value in JS: AudioParam.value reports the node default
      // until automation starts, so it cannot be used to anchor a ramp.
      cancelFrom(v.osc.frequency, when)
      v.osc.frequency.setValueAtTime(v.freq, when)
      v.osc.frequency.exponentialRampToValueAtTime(freq, when + this.glide)
      v.freq = freq
    }
  }

  /** @param {number} swell 0..1 — how hard the keyboard is being played. */
  setSwell(swell, when = 0) {
    if (!this.started) return
    const next = Math.min(1, Math.max(0, swell))
    this.swell = next
    for (const v of this.voices) {
      const target = rankLevel(v.rank, next) * v.rank.gain
      if (Math.abs(target - v.level) < 0.0005) continue
      cancelFrom(v.gain.gain, when)
      v.gain.gain.setValueAtTime(v.level, when)
      v.gain.gain.linearRampToValueAtTime(target, when + this.swellTime)
      v.level = target
    }
  }

  /**
   * Fade the whole bed in or out, as a fraction of its normal level.
   *
   * The bed holds through a pause because to a toddler sound stopping reads as
   * having broken it. That argument covers a few seconds of hesitation; it
   * does not cover a room nobody is in. Left alone the root and fifth hummed
   * on forever, which is merely annoying. So after a long enough silence the
   * whole thing fades away, and comes back on the next key.
   *
   * The oscillators keep running at zero. Seven of them cost nothing, and
   * keeping them means a key pressed halfway through the fade-out brings the
   * sound straight back rather than restarting it.
   */
  setLevel(fraction, when = 0, seconds = 0.15) {
    if (!this.started) return
    const target = this.level * Math.min(1, Math.max(0, fraction))
    const from = this.levelAt(when)
    if (Math.abs(target - from) < 1e-6) return
    cancelFrom(this.out.gain, when)
    this.out.gain.setValueAtTime(from, when)
    this.out.gain.linearRampToValueAtTime(target, when + Math.max(seconds, 0.001))
    this.fade = { from, to: target, start: when, end: when + Math.max(seconds, 0.001) }
  }

  /**
   * Where the fade has actually got to. Tracked rather than read off
   * AudioParam.value, which reports the node's default until automation
   * begins: anchoring a ramp on it is how a voice once got slammed to full
   * volume on its way to silence.
   */
  levelAt(now) {
    const f = this.fade
    if (!f) return this.level
    if (now <= f.start) return f.from
    if (now >= f.end) return f.to
    return f.from + (f.to - f.from) * ((now - f.start) / (f.end - f.start))
  }

  /** Sum of the rank gains currently drawn out. For tests and the UI meter. */
  get drawn() {
    return this.voices.reduce((sum, v) => sum + v.level, 0)
  }

  get rankCount() {
    return this.voices.filter((v) => v.level > 0).length
  }

  stop(when = 0) {
    if (!this.started) return
    this.started = false
    for (const v of this.voices) {
      cancelFrom(v.gain.gain, when)
      v.gain.gain.setValueAtTime(v.level, when)
      v.gain.gain.linearRampToValueAtTime(0, when + 0.25)
      try {
        v.osc.stop(when + 0.3)
      } catch {
        /* already stopped */
      }
    }
    this.voices = []
  }
}
