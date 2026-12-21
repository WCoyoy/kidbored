import { freqForIndex, arpeggio, midiToFreq } from './scales.js'
import { cancelFrom } from './param.js'

const MAX_VOICES = 14

/**
 * Synthesised throughout: no audio files, so the whole app stays a few dozen KB
 * and works offline. A held-down or hammered keyboard can fire 30+ events a
 * second, so voices are capped and the oldest get stolen rather than stacking
 * into clipped mud.
 */
export class AudioEngine {
  voices = []
  noteToFreq = midiToFreq

  /**
   * @param {BaseAudioContext|null} ctx  Inject an OfflineAudioContext to render
   *   and assert on real samples; omit for the live context.
   * @param {{reverb?: number, master?: number}} options
   *   reverb 0 skips the convolver entirely, which keeps offline renders fast
   *   and lets pitch analysis see a clean signal.
   */
  constructor(ctx = null, { reverb = 0.28, master = 0.9 } = {}) {
    this.ctx = ctx ?? new AudioContext({ latencyHint: 'interactive' })
    this.offline = typeof this.ctx.startRendering === 'function'
    this.level = master

    this.master = this.ctx.createGain()
    this.master.gain.value = master

    // Catches the peaks when a toddler lays a forearm across the keyboard.
    const comp = this.ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.knee.value = 24
    comp.ratio.value = 7
    comp.attack.value = 0.004
    comp.release.value = 0.22

    this.dry = this.ctx.createGain()
    this.dry.gain.value = 0.82
    this.wet = this.ctx.createGain()
    this.wet.gain.value = reverb

    this.dry.connect(comp)
    if (reverb > 0) {
      const convolver = this.ctx.createConvolver()
      convolver.buffer = this.buildImpulse(2.1, 2.6)
      this.wet.connect(convolver)
      convolver.connect(comp)
    }
    comp.connect(this.master)
    this.master.connect(this.ctx.destination)
  }

  /**
   * Must be called from a user gesture or the context stays suspended.
   * An OfflineAudioContext has no running state, so this is a no-op there.
   */
  async resume() {
    if (this.offline) return
    if (this.ctx.state !== 'running') await this.ctx.resume()
  }

  get destinationPair() {
    return [this.dry, this.wet]
  }

  /** A soft struck-bell tone. `index` comes straight from the key mapping. */
  playNote(index, velocity = 1) {
    this.playFreq(freqForIndex(index), velocity)
  }

  playFreq(freq, velocity = 1, when = 0, duration = 1.6) {
    const t = Math.max(this.ctx.currentTime, when || this.ctx.currentTime)
    this.reap(t)

    if (this.voices.length >= MAX_VOICES) {
      const oldest = this.voices.shift()
      if (oldest) oldest.stop(t)
    }

    const env = this.ctx.createGain()
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(Math.min(freq * 7 + 900, 14000), t)
    filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 2, 220), t + duration * 0.7)
    filter.Q.value = 0.6

    const body = this.ctx.createOscillator()
    body.type = 'triangle'
    body.frequency.value = freq

    // A detuned sine an octave up gives it a chime edge without sounding harsh.
    const shimmer = this.ctx.createOscillator()
    shimmer.type = 'sine'
    shimmer.frequency.value = freq * 2.002
    const shimmerGain = this.ctx.createGain()
    shimmerGain.gain.value = 0.18

    const peak = 0.26 * Math.min(1, Math.max(0.2, velocity))
    // Same shape a real struck bell has: a fast strike decay, then a long ring
    // down to an audible floor, then a short release to silence. Ramping
    // straight to 0.0001 across `duration` spread a 68dB fall evenly, so a
    // note billed as 1.6s was 20dB down by 0.47s and the rest was inaudible.
    const strike = Math.min(0.18, duration * 0.12)
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(peak, t + 0.008)
    env.gain.exponentialRampToValueAtTime(peak * 0.38, t + strike)
    env.gain.exponentialRampToValueAtTime(peak * 0.04, t + duration)
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration + 0.3)

    body.connect(filter)
    shimmer.connect(shimmerGain).connect(filter)
    filter.connect(env)
    env.connect(this.dry)
    env.connect(this.wet)

    body.start(t)
    shimmer.start(t)
    body.stop(t + duration + 0.34)
    shimmer.stop(t + duration + 0.34)

    const voice = {
      startedAt: t,
      stop: (when2) => {
        try {
          cancelFrom(env.gain, when2)
          env.gain.setValueAtTime(Math.max(env.gain.value, 0.0001), when2)
          env.gain.exponentialRampToValueAtTime(0.0001, when2 + 0.06)
          body.stop(when2 + 0.08)
          shimmer.stop(when2 + 0.08)
        } catch {
          /* already stopped */
        }
      },
    }
    this.voices.push(voice)
    body.onended = () => {
      const i = this.voices.indexOf(voice)
      if (i >= 0) this.voices.splice(i, 1)
    }
  }

  /** Short rising run. Used when a scene completes or a target is hit. */
  fanfare(from = 8, count = 6) {
    const t0 = this.ctx.currentTime
    arpeggio(from, count).forEach((f, i) => {
      this.playFreq(f, 0.85, t0 + i * 0.075, 1.4)
    })
  }

  /** Low thump for the spacebar. */
  thump() {
    const t = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const env = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(140, t)
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.22)
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(0.5, t + 0.006)
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.5)
    osc.connect(env).connect(this.dry)
    osc.start(t)
    osc.stop(t + 0.55)
  }

  /**
   * Undo a previous fadeOut. Needed when a session is restarted from the pause
   * screen after the timer already began winding down, otherwise the new
   * session starts silent.
   */
  resetVolume(level = this.level) {
    const t = this.ctx.currentTime
    cancelFrom(this.master.gain, t)
    this.master.gain.setValueAtTime(level, t)
  }

  /** Gentle wind-down when the timer expires, rather than an abrupt cut. */
  fadeOut(seconds = 4) {
    const t = this.ctx.currentTime
    // cancelAndHoldAtTime pins it where it is, so this needs no reading of
    // .value — which reports the node default until automation starts.
    cancelFrom(this.master.gain, t)
    this.master.gain.linearRampToValueAtTime(0.0001, t + seconds)
  }

  speak(text) {
    if (!('speechSynthesis' in window)) return
    const u = new SpeechSynthesisUtterance(text)
    u.rate = 0.85
    u.pitch = 1.25
    u.volume = 0.95
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(u)
  }

  reap(now) {
    this.voices = this.voices.filter((v) => now - v.startedAt < 4)
  }

  /** Procedural impulse response: noise with an exponential tail. */
  buildImpulse(seconds, decay) {
    const rate = this.ctx.sampleRate
    const len = Math.floor(rate * seconds)
    const buf = this.ctx.createBuffer(2, len, rate)
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch)
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay)
      }
    }
    return buf
  }
}
