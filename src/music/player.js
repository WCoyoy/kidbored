import { buildTimeline, chordAt } from './song.js'
import { Playhead } from './playhead.js'
import { voiceChord } from './pitch.js'
import { midiToFreq } from '../audio/scales.js'

/**
 * Plays a song under an engagement-gated playhead: the child's keypresses keep
 * it moving, and it holds where it is when they stop.
 *
 * The pad is deliberately NOT gated. For a toddler, sound stopping reads as
 * "I broke it", so the harmony keeps breathing underneath and only the melody
 * waits. The held chord sounds like a held breath rather than a fault.
 */
export class SongPlayer {
  constructor(engine, song, { grace = 2.5, melody = 0.17, pad = 0.045 } = {}) {
    this.engine = engine
    this.song = song
    this.timeline = buildTimeline(song)
    this.gain = { melody, pad }
    this.head = new Playhead({
      totalEighths: this.timeline.totalEighths,
      eighth: song.eighth,
      grace,
    })
    this.onFinish = null
    this.reset(0)
  }

  reset(now = 0) {
    this.head.reset(now)
    this.noteCursor = 0
    this.spanCursor = 0
    this.padsPlayed = 0
    this.announced = false
    this.started = false
    this.lastPadAt = -Infinity
  }

  press(now) {
    // Nothing sounds until the child asks for it: the first note sits at
    // position 0, so without this the song would open itself.
    this.started = true
    this.head.press(now)
  }

  /** The chord sounding at the playhead — what mashed keys resolve into. */
  chordNow() {
    return chordAt(this.timeline, this.head.advanced)
  }

  get progress() {
    return this.head.progress
  }

  get finished() {
    return this.head.finished
  }

  /** Call on a short interval. `now` is engine.ctx.currentTime. */
  update(now) {
    if (!this.started) return
    const position = this.head.positionAt(now)
    const { notes, spans } = this.timeline

    while (this.noteCursor < notes.length && notes[this.noteCursor].at <= position) {
      const note = notes[this.noteCursor++]
      this.voice(midiToFreq(note.midi), now, note.len * this.song.eighth * 0.92, 'triangle', this.gain.melody)
    }

    while (this.spanCursor < spans.length && spans[this.spanCursor].at <= position) {
      const span = spans[this.spanCursor++]
      if (!span.downbeat) continue
      this.pad(span.chord, now, (span.until - span.at) * this.song.eighth * 0.96)
    }

    // The melody waits for them; the harmony does not. For a toddler, sound
    // stopping reads as "I broke it", so the chord keeps breathing underneath
    // and the pause sounds like a held breath instead of a fault.
    const bar = this.song.meter * this.song.eighth
    if (!this.head.isEngaged(now) && !this.head.finished && now - this.lastPadAt >= bar) {
      this.pad(this.chordNow(), now, bar * 0.96)
    }

    if (this.head.finished && !this.announced) {
      this.announced = true
      if (this.onFinish) this.onFinish()
    }
  }

  pad(chordName, when, dur) {
    this.lastPadAt = when
    this.padsPlayed++
    for (const midi of voiceChord(chordName)) {
      this.voice(midiToFreq(midi), when, dur, 'sawtooth', this.gain.pad, true)
    }
  }

  voice(freq, when, dur, type, peak, soft = false) {
    const ctx = this.engine.ctx
    const [dry, wet] = this.engine.destinationPair

    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq

    env.gain.setValueAtTime(0.0001, when)
    env.gain.exponentialRampToValueAtTime(peak, when + (soft ? dur * 0.3 : 0.012))
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur)

    let tail = env
    if (soft) {
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 760
      osc.connect(lp).connect(env)
    } else {
      osc.connect(env)
    }

    tail.connect(dry)
    if (!soft) tail.connect(wet)

    osc.start(when)
    osc.stop(when + dur + 0.05)
  }
}
