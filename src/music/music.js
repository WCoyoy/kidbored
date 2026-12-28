import { SongPlayer } from './player.js'
import { Backing } from '../audio/backing.js'
import { bandIntensity } from './layer.js'
import { chord } from './chords.js'
import { pitchInChord } from './pitch.js'
import { midiToFreq } from '../audio/scales.js'

/** How long the arrival is allowed to ring before the next lap begins. */
export const LAP_GAP = 3.2

/**
 * Everything a session hears, in one place: the song, the organ under it and
 * the band around it.
 *
 * Modes talk to this rather than to the engine and the backing separately,
 * because a keypress is now one musical event with several parts to it and
 * splitting that across callers is how the parts drift out of agreement.
 *
 * The two policies differ only in what a key means:
 *
 *   'press' — the key plays the next note of the tune. For the youngest, who
 *             need the plainest possible "I did that".
 *   'time'  — the tune plays itself while keys improvise over it, always in
 *             the chord of the moment. For older children, whose attention is
 *             on the letters rather than on the music.
 */
export class Music {
  constructor(engine, song, { mode = 'press', onFinish = null, ...options } = {}) {
    this.engine = engine
    this.song = song
    this.mode = mode
    this.onFinish = onFinish
    this.player = new SongPlayer(engine, song, { mode, ...options })
    this.backing = new Backing(engine)
    this.finishedAt = null
    this.running = false

    this.player.onFinish = () => {
      // The arrival. The old loop had none: a four-bar I-vi-IV-V ends on the
      // dominant, whose entire job is to promise a resolution, and then it
      // starts over and promises it again. Forever. Here the song genuinely
      // lands, says so, and only then goes round again.
      this.finishedAt = this.engine.ctx.currentTime
      this.engine.fanfare(8, 7)
      if (this.onFinish) this.onFinish(this.player.laps + 1)
    }
  }

  start() {
    this.running = true
    this.backing.start()
  }

  stop() {
    this.running = false
    this.backing.stop()
  }

  reset(now = this.engine.ctx.currentTime) {
    this.player.reset(now)
    this.backing.reset()
    this.finishedAt = null
  }

  /**
   * How full the band should be: how far through the song, times how hard
   * they are playing — and nothing at all once they have wandered off.
   */
  get intensity() {
    // Nothing has happened yet, so there is no band. Without this the
    // getter reports a standing level before the first key is ever touched.
    if (!this.player.started || this.player.idle) return 0
    return bandIntensity(this.progress, this.player.swell)
  }

  get progress() {
    return this.player.progress
  }

  get laps() {
    return this.player.laps
  }

  /** @param {object|null} k a KeyPoint, or null for a non-key event. */
  press(k = null, now = this.engine.ctx.currentTime) {
    const note = this.player.press(now)
    if (this.mode === 'time' && k && !k.isSpace) {
      // In free play the key is the child's own part rather than the tune, so
      // it needs its own voice, pitched into whatever chord is sounding.
      this.engine.playFreq(midiToFreq(pitchInChord(k.noteIndex, this.player.chordNow())), 0.85)
    }
    this.update(now)
    return note
  }

  /**
   * A voice that is not the tune, pitched into the chord of the moment.
   *
   * The mouse keeps its own part rather than driving the melody. Height on
   * screen maps to pitch exactly as it always did, and losing that would cost
   * the one spatial relationship the mouse has — while letting a click shove
   * the tune along would make the two input devices fight over it.
   *
   * @param {number} noteIndex 0..17, the same scale positions the keys use.
   */
  improvise(noteIndex, now = this.engine.ctx.currentTime) {
    this.player.touch(now)
    this.engine.playFreq(midiToFreq(pitchInChord(noteIndex, this.player.chordNow())), 0.85)
    this.update(now)
  }

  update(now = this.engine.ctx.currentTime) {
    this.player.update(now)
    this.backing.setChord(chord(this.player.chordNow()).root)
    this.backing.setIntensity(this.intensity)

    if (this.finishedAt !== null && now - this.finishedAt >= LAP_GAP) {
      this.finishedAt = null
      this.player.replay(now)
    }
  }

  /** Hush everything for a pause screen, where no update loop is running. */
  silence(now = this.engine.ctx.currentTime) {
    this.player.silence(now)
    this.backing.setIntensity(0)
    this.backing.stop()
  }
}
