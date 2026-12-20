import { buildTimeline, chordAt } from './song.js'
import { Playhead } from './playhead.js'
import { PressPlayhead, DEFAULT_NOTES_PER_SECOND } from './press-playhead.js'
import { voiceChord, pitchInChord } from './pitch.js'
import { midiToFreq } from '../audio/scales.js'

/**
 * Plays a song under one of two policies.
 *
 *   'press' — any key plays the next melody note, rate limited. The child is
 *             playing the tune. This is the default: free improvisation over a
 *             backing track sounded random no matter how consonant it was,
 *             because the keys were never connected to the song.
 *
 *   'time'  — the melody runs at its real tempo while the child is pressing
 *             and holds when they stop. Keeps written rhythm; the keys play
 *             free pitches alongside rather than the melody itself.
 *
 * In both, the pad is deliberately NOT gated. For a toddler, sound stopping
 * reads as "I broke it", so the harmony keeps breathing underneath and a pause
 * sounds like a held breath rather than a fault.
 */
export class SongPlayer {
  constructor(engine, song, {
    mode = 'press',
    grace = 2.5,
    notesPerSecond = DEFAULT_NOTES_PER_SECOND,
    melody = 0.17,
    pad = 0.045,
    sparkle = 0.05,
  } = {}) {
    this.engine = engine
    this.song = song
    this.mode = mode
    this.grace = grace
    this.gain = { melody, pad, sparkle }
    this.timeline = buildTimeline(song)

    this.head = mode === 'time'
      ? new Playhead({ totalEighths: this.timeline.totalEighths, eighth: song.eighth, grace })
      : new PressPlayhead({ noteCount: this.timeline.notes.length, maxNotesPerSecond: notesPerSecond })

    this.onFinish = null
    this.reset(0)
  }

  reset(now = 0) {
    this.head.reset(now)
    this.noteCursor = 0
    this.spanCursor = 0
    this.padsPlayed = 0
    this.sparkles = 0
    this.lastNoteAt = 0
    this.lastPressAt = -Infinity
    this.lastPadAt = -Infinity
    this.announced = false
    this.started = false
  }

  /** Position in eighths, for working out which chord is sounding. */
  get position() {
    return this.mode === 'time' ? this.head.advanced : this.lastNoteAt
  }

  get progress() {
    return this.head.progress
  }

  get finished() {
    return this.head.finished
  }

  isEngaged(now) {
    return now <= this.lastPressAt + this.grace
  }

  chordNow() {
    return chordAt(this.timeline, this.position)
  }

  /**
   * @returns {object|null} the melody note that sounded, or null in time mode
   *   and when a press was rate limited.
   */
  press(now) {
    this.started = true
    this.lastPressAt = now

    if (this.mode === 'time') {
      this.head.press(now)
      return null
    }

    const index = this.head.press(now)
    if (index === null) {
      // Too soon, or the song is over. Answer them anyway — an ignored press
      // feels broken, and this keeps mashing responsive without shredding the
      // tune.
      this.playSparkle(now)
      return null
    }

    const note = this.timeline.notes[index]
    this.lastNoteAt = note.at
    this.noteCursor = index + 1

    this.voice(midiToFreq(note.midi), now, this.soundingLength(note), 'triangle', this.gain.melody)
    this.emitSpansUpTo(note.at, now)
    this.checkFinish()
    return note
  }

  /** Call on a short interval. `now` is engine.ctx.currentTime. */
  update(now) {
    if (!this.started) return

    if (this.mode === 'time') {
      const position = this.head.positionAt(now)
      const { notes } = this.timeline
      while (this.noteCursor < notes.length && notes[this.noteCursor].at <= position) {
        const note = notes[this.noteCursor++]
        this.voice(midiToFreq(note.midi), now, note.len * this.song.eighth * 0.92, 'triangle', this.gain.melody)
      }
      this.emitSpansUpTo(position, now)
      this.checkFinish()
    }

    const bar = this.song.meter * this.song.eighth
    if (!this.isEngaged(now) && !this.finished && now - this.lastPadAt >= bar) {
      this.pad(this.chordNow(), now, bar * 0.96)
    }
  }

  /**
   * Written duration, clamped. Keeping it means relative note lengths still
   * come through — long notes feel long — even though absolute timing is the
   * child's to decide.
   */
  soundingLength(note) {
    const written = note.len * this.song.eighth * 0.95
    return Math.min(Math.max(written, 0.18), 1.6)
  }

  emitSpansUpTo(position, now) {
    const { spans } = this.timeline
    while (this.spanCursor < spans.length && spans[this.spanCursor].at <= position) {
      const span = spans[this.spanCursor++]
      if (!span.downbeat) continue
      this.pad(span.chord, now, (span.until - span.at) * this.song.eighth * 0.96)
    }
  }

  checkFinish() {
    if (this.finished && !this.announced) {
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

  /** A soft high answer to a press that was too fast to move the melody. */
  playSparkle(when) {
    this.sparkles++
    const midi = pitchInChord(15 + Math.floor(Math.random() * 4), this.chordNow())
    this.voice(midiToFreq(midi), when, 0.16, 'sine', this.gain.sparkle)
  }

  voice(freq, when, dur, type, peak, soft = false) {
    // An exponential ramp to zero is invalid, so a muted part is simply not
    // built. Lets tests isolate the melody from the pad.
    if (!(peak > 0)) return
    const ctx = this.engine.ctx
    const [dry, wet] = this.engine.destinationPair

    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq

    env.gain.setValueAtTime(0.0001, when)
    env.gain.exponentialRampToValueAtTime(peak, when + (soft ? dur * 0.3 : 0.012))
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur)

    if (soft) {
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 760
      osc.connect(lp).connect(env)
    } else {
      osc.connect(env)
    }

    env.connect(dry)
    if (!soft) env.connect(wet)

    osc.start(when)
    osc.stop(when + dur + 0.05)
  }
}
