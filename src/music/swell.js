/**
 * The two formulas behind "how hard is this keyboard being played".
 *
 * Shared rather than copied, because both the song and the original groove
 * need them and they are the kind of thing that drifts apart silently: a
 * different decay constant in two places is not a crash, just two pieces of
 * music that respond differently for no reason anybody meant.
 */

/**
 * Fall back toward `floor`, not to zero.
 *
 * Reaching zero would make the room fall silent, which to a toddler reads as
 * having broken it. Never falling at all would mean the music saturates after
 * twenty keys and pressing stops meaning anything. It has to be able to recede
 * for building it up to feel like something.
 */
export function decayToward(value, floor, dt, tau) {
  if (!(dt > 0)) return value
  return floor + (value - floor) * Math.exp(-dt / tau)
}

/**
 * How much one press adds, given how many landed in the same gesture.
 *
 * Keys that go down together build far faster than the same number of
 * separate pokes, so a palm slam is worth more than polite tapping. That is
 * the same poke-versus-slap distinction the chord thickening uses, applied to
 * the size of the backing.
 */
export function gestureBump(perPress, gestureSize, boost) {
  return perPress * (1 + gestureSize * boost)
}
