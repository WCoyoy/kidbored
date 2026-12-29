import { Backing } from '../audio/backing.js'
import { decayToward, gestureBump } from './swell.js'
import { bandIntensity } from './layer.js'

/**
 * The original app's music, as its own choice rather than as a layer under a
 * song: the C-Am-F-G loop with pad, bass, arpeggio and shaker, and a bell for
 * every key.
 *
 * It is kept separate from Music rather than folded into it because the two
 * really are different pieces. C major against Greensleeves' A minor is not a
 * blend, it is wrong notes; one harmony has to win. Making them two choices
 * lets each be itself.
 *
 * What it takes from the song work:
 *
 *   - the band grows continuously with how hard the keyboard is played,
 *     instead of unlocking at press counts and then standing still;
 *   - it builds toward something. With no song to measure, the destination is
 *     the one the app already had — the garden being grown, or the letters
 *     being found. `arcSource` is how that gets in, so each scene is a build
 *     and the celebration at the end of it is an arrival.
 *   - it fades out when nobody is playing.
 */
export class Groove {
  constructor(engine, {
    perPress = 0.06,
    floor = 0.12,
    tau = 6,
    gestureWindow = 0.05,
    gestureBoost = 0.5,
    idleAfter = 8,
    arcSource = null,
  } = {}) {
    this.engine = engine
    this.backing = new Backing(engine, { standalone: true })
    Object.assign(this, { perPress, floor, tau, gestureWindow, gestureBoost, idleAfter })
    /** @type {null | (() => number)} where the sense of destination comes from. */
    this.arcSource = arcSource
    this.reset(0)
  }

  reset(now = this.engine.ctx.currentTime) {
    this.swell = 0
    this.started = false
    this.idle = false
    this.gestureSize = 0
    this.lastGestureAt = -Infinity
    this.lastPressAt = -Infinity
    this.lastSwellAt = now
    this.backing.reset()
  }

  start() {
    this.backing.start()
  }

  stop() {
    this.backing.stop()
  }

  get progress() {
    return this.arcSource ? Math.min(1, Math.max(0, this.arcSource())) : 1
  }

  get intensity() {
    if (!this.started || this.idle) return 0
    return bandIntensity(this.progress, this.swell)
  }

  press(k = null, now = this.engine.ctx.currentTime) {
    this.touch(now)
    // The original app's voice for a key: a struck bell at the pitch the key
    // maps to. There is no melody here for it to collide with.
    if (k) {
      if (k.isSpace) this.engine.thump()
      else this.engine.playNote(k.noteIndex)
    }
    this.update(now)
    return null
  }

  improvise(noteIndex, now = this.engine.ctx.currentTime) {
    this.touch(now)
    this.engine.playNote(noteIndex)
    this.update(now)
  }

  touch(now) {
    this.started = true
    this.lastPressAt = now
    this.decay(now)
    this.gestureSize = now - this.lastGestureAt <= this.gestureWindow
      ? Math.min(6, this.gestureSize + 1)
      : 0
    this.lastGestureAt = now
    this.swell = Math.min(1, Math.max(this.swell, this.floor)
      + gestureBump(this.perPress, this.gestureSize, this.gestureBoost))
  }

  decay(now) {
    const dt = Math.max(0, now - this.lastSwellAt)
    this.lastSwellAt = now
    if (dt > 0 && this.swell > 0) {
      this.swell = decayToward(this.swell, this.started ? this.floor : 0, dt, this.tau)
    }
    if (this.started) this.idle = now - this.lastPressAt > this.idleAfter
  }

  update(now = this.engine.ctx.currentTime) {
    this.decay(now)
    this.backing.setIntensity(this.intensity)
  }

  silence() {
    this.idle = true
    this.backing.setIntensity(0)
    this.backing.stop()
  }
}
