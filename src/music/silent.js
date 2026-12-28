/**
 * No music, for a parent who wants the screen without the sound.
 *
 * A null object rather than a flag, because the flag version was wrong: the
 * app skipped start() but the modes still called press() on every key, so the
 * melody and the organ played regardless and "Quiet" was not quiet. Modes do
 * not know which music was chosen and should not have to; the way to make a
 * choice silent is to hand them something silent.
 *
 * Painting, celebrations and spoken letters still happen — those are not the
 * music, and a four-year-old hunting letters still needs to hear them.
 */
export class Silent {
  silent = true
  intensity = 0
  progress = 0
  laps = 0

  press() { return null }
  improvise() {}
  update() {}
  start() {}
  stop() {}
  reset() {}
  silence() {}
}
