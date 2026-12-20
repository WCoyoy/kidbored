/**
 * An engagement-gated playhead.
 *
 * The song advances in real time while the child is pressing keys and holds
 * where it is when they stop, so the rhythm that makes a tune recognisable
 * survives — unlike stepping one melody note per keypress, which turns
 * Greensleeves into a chipmunk blur under mashing and an unrecognisable drone
 * under slow pressing.
 *
 * Time is passed in rather than read from a clock, so this is pure and the
 * gate can be tested exactly.
 */
export class Playhead {
  constructor({ totalEighths, eighth, grace = 2.5 }) {
    this.total = totalEighths
    this.eighth = eighth
    this.grace = grace
    this.reset(0)
  }

  reset(now = 0) {
    this.advanced = 0
    this.lastPress = -Infinity
    this.lastTick = now
  }

  press(now) {
    // If we were idle, the new grace window must not retroactively cover the
    // gap — otherwise wandering off for a minute and coming back would skip a
    // minute of song.
    if (now > this.lastPress + this.grace) this.lastTick = now
    this.lastPress = now
  }

  isEngaged(now) {
    return now <= this.lastPress + this.grace
  }

  /** Advance to `now` and return the position in eighths. */
  positionAt(now) {
    const until = Math.min(now, this.lastPress + this.grace)
    if (until > this.lastTick) {
      this.advanced = Math.min(this.total, this.advanced + (until - this.lastTick) / this.eighth)
    }
    this.lastTick = Math.max(this.lastTick, now)
    return this.advanced
  }

  get finished() {
    return this.advanced >= this.total
  }

  /** 0..1, for anything that wants to show how far through the song they are. */
  get progress() {
    return this.total > 0 ? this.advanced / this.total : 0
  }
}
