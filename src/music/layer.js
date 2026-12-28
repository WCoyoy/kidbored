/**
 * How far a layer is faded in at a given intensity.
 *
 * Shared by the organ's drawbars and the band's instruments so both grow the
 * same way: nothing below the threshold, full a short distance above it, and
 * continuous in between. Continuity is the point — the band used to appear at
 * fixed press counts and, once every count was passed, could never change
 * again however hard or gently the keyboard was played.
 */
export const FADE_IN = 0.18

export function fadeAbove(value, from, width = FADE_IN) {
  if (value <= from) return 0
  return Math.min(1, (value - from) / width)
}

/**
 * The most band that is available at this point in the song.
 *
 * This is the answer to "it feels like it's building up to something, but it
 * never builds". Press density alone cannot build to anything: it is a level,
 * not a journey — it goes up, it comes down, and nothing is different for
 * having happened. Progress through the song is a one-way trip, so it is what
 * decides how much band there can be.
 *
 * A first attempt made it a floor UNDER press density, which was no good: a
 * child playing normally saturates the swell within seconds, the floor is
 * then never the larger of the two, and the arc is invisible to exactly the
 * person it was for. It has to be a ceiling, so that playing hard early and
 * playing hard late are audibly different.
 */
export function arcCeiling(progress) {
  return 0.3 + 0.7 * Math.min(1, Math.max(0, progress))
}

/**
 * How full the band is: how far through the song, times how hard they are
 * playing right now.
 *
 * Both axes stay legible. Playing harder always does something immediately,
 * and the same playing late in the song is bigger than it was at the start.
 * The gentle end of the range is 0.55 rather than 0 so that easing off thins
 * the band rather than dropping it out.
 */
export function bandIntensity(progress, swell) {
  return arcCeiling(progress) * (0.55 + 0.45 * Math.min(1, Math.max(0, swell)))
}
