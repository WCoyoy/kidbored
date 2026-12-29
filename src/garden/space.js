import { COLORS, steady } from './draw.js'

const SPACE_Y = 0.908
const SIDE_STARS = 18
/** How many rows of glints fit between the stars and the letters. */
const GLINT_ROWS = 4

/** Marks after this many would land on older ones. The light keeps growing. */
export const LAST_MARK = 1 + SIDE_STARS * (1 + GLINT_ROWS * 2)

/** The petal colours without cream, which looks like a star that is missing. */
const BRIGHT = COLORS.slice(0, 6)

/**
 * Where the nth press of Space lands, counting from 1.
 *
 * The widest key leaves the widest mark: one big star in the middle, then
 * pairs working outward right and left, then glints around those.
 */
export function spaceSpot(n, w, h) {
  const unit = Math.min(w * 0.042, h * 0.066)
  if (n <= 1) {
    return { kind: 'centre', x: w * 0.5, y: h * SPACE_Y, r: unit * 0.84, color: '#ffcf55', angle: -0.1, smiling: true }
  }

  const i = n - 2
  const slot = i % SIDE_STARS
  const side = slot % 2 ? -1 : 1
  const rank = Math.floor(slot / 2)
  const x = w * (0.5 + side * (0.074 + rank * 0.046))
  const y = h * (SPACE_Y + 0.025 * Math.sin(rank * 0.96))
  const r = unit * (0.32 + steady(slot + 1) * 0.19)
  if (i < SIDE_STARS) {
    // Offset the two sides, or each would only ever get every other colour.
    return { kind: 'star', x, y, r, color: BRIGHT[(rank + (side < 0 ? 3 : 0)) % BRIGHT.length].fill, angle: 0.3 * side }
  }

  const row = Math.floor(i / SIDE_STARS - 1) % GLINT_ROWS
  return {
    kind: 'glint',
    x: x + w * 0.044 * (steady(n) - 0.5),
    // Starting at the star's own tip: any lower and it lands out of sight.
    y: y - r * 0.8 - h * 0.011 * row,
    r: unit * (0.09 + steady(n + 9) * 0.07),
    color: BRIGHT[Math.floor(steady(n + 4) * BRIGHT.length)].fill,
  }
}
