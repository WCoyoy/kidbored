/** Melody notes per second, however fast the keyboard is being hit. */
export const DEFAULT_NOTES_PER_SECOND = 5

/**
 * A playhead the child advances one melody note at a time.
 *
 * Any key plays the next note, so the song cannot be played wrong and every
 * press is unmistakably theirs. Rhythm becomes the child's; the tune stays
 * recognisable because melodic contour, not duration, is what carries its
 * identity.
 *
 * The rate limit is not a nicety. Greensleeves is around two hundred notes,
 * and a toddler hitting ten keys a second would tear through the entire song
 * in twenty seconds of unrecognisable blur — which is exactly the "it sounds
 * random" problem this mechanic exists to fix. Presses above the limit still
 * get an answer, just not a melody note.
 */
export class PressPlayhead {
  constructor({ noteCount, maxNotesPerSecond = DEFAULT_NOTES_PER_SECOND }) {
    this.noteCount = noteCount
    this.minGap = 1 / maxNotesPerSecond
    this.reset()
  }

  reset() {
    this.index = 0
    this.lastAdvance = -Infinity
  }

  /**
   * @returns {number|null} index of the note to sound, or null when the press
   *   was too soon after the last one, or the song is over.
   */
  press(now) {
    if (this.finished) return null
    if (now - this.lastAdvance < this.minGap) return null
    this.lastAdvance = now
    return this.index++
  }

  get finished() {
    return this.index >= this.noteCount
  }

  get progress() {
    return this.noteCount > 0 ? this.index / this.noteCount : 0
  }
}
