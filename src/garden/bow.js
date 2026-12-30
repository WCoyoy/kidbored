import { CIRCLE, blossom, dot, halo, leaf, sparkle, steady } from './draw.js'

/**
 * The parts of a flower letter that are not in the garden: the ribbon, the
 * stems it gathers, the guide, and the small flowers tucked around the big
 * ones. Everything is in letter units, six to the height of a letter.
 */
const INK = '#241c43'
export const GREENS = ['#73e0af', '#4cbeab', '#a0e495', '#52d3a8']

function shape(c, d, fill, stroke = INK, width = 0.08) {
  const path = new Path2D(d)
  if (fill) {
    c.fillStyle = fill
    c.fill(path)
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke(path)
  }
}

/** The empty letter: a pale outline with a dashed line down the middle. */
export function guide(c, { paths, left }) {
  c.save()
  c.translate(left, 0)
  for (const [width, color] of [[2.25, '#271e4f'], [2.12, '#c2b4fb'], [1.94, '#594b92']]) {
    c.lineWidth = width
    c.strokeStyle = color
    for (const p of paths) c.stroke(p)
  }
  c.setLineDash([0.14, 0.34])
  c.lineWidth = 0.087
  c.strokeStyle = '#d7cbff'
  for (const p of paths) c.stroke(p)
  c.restore()
}

export function littleDaisy(c, x, y, size, color) {
  for (const [r, fill] of [[0.51, INK], [0.42, color]]) {
    for (let i = 0; i < 5; i++) {
      const a = (i * CIRCLE) / 5
      dot(c, x + size * 0.61 * Math.cos(a), y + size * 0.61 * Math.sin(a), size * r, fill)
    }
  }
  dot(c, x, y, size * 0.4, INK)
  dot(c, x, y, size * 0.29, '#ffc54c')
}

/** Leaves around one flower, so a row of them reads as a stroke. */
export function foliage(c, { x, y, r, seed }) {
  dot(c, x, y, r * 0.9, '#266a63')
  for (let i = 0; i < 5; i++) {
    const green = GREENS[Math.floor(steady(i * 31 + seed * 7) * GREENS.length)]
    leaf(c, x, y, r * (1.06 + 0.23 * steady(seed + i + 8)), seed * 2.4 + i * 1.26, green, true)
  }
}

/**
 * Stems from the letter's feet, tied with a ribbon.
 *
 * @param knot how far below the feet the ribbon sits
 * @param complete a gold star on the knot, once every flower is open
 */
export function tied(c, feet, knot, complete) {
  const stems = feet.length === 1 ? [feet[0] - 0.46, feet[0], feet[0] + 0.46] : feet
  stems.forEach((x, i) => {
    const bend = x * 0.93 + (i % 2 ? 0.38 : -0.38)
    const end = (1 - (2 * i) / (stems.length - 1)) * 0.59
    const d = `M${x} 0 Q${bend} ${knot * 0.79} ${-end * 0.42} ${knot} L${end} ${knot + 1.75 + 0.65 * steady(91 + i)}`
    shape(c, d, null, INK, 0.31)
    shape(c, d, null, GREENS[i % 4], 0.18)
    for (const t of [0.3, 0.56]) {
      const px = x * (1 - t) ** 2 + 2 * (1 - t) * t * bend - end * 0.42 * t * t
      const py = 2 * (1 - t) * t * knot * 0.79 + t * t * knot
      const side = (x < 0 ? -1 : 1) * (t < 0.4 ? 1 : -1)
      leaf(c, px, py, 1.36 + steady(i + 22 + t) * 0.66, side * (1.15 + 0.3 * steady(i + t)),
        GREENS[(i + (t < 0.4 ? 1 : 2)) % 4], true)
    }
  })
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    for (let i = 0; i < 3; i++) leaf(c, 0.05, knot - 0.15, 2.65 - i * 0.28, 0.56 + i * 0.48, GREENS[i], true)
    const x = 3.55 + steady(side) * 0.62
    const sprig = `M0 ${knot} Q1.6 ${knot - 1.74} ${x} ${knot - 2.03}`
    shape(c, sprig, null, INK, 0.18)
    shape(c, sprig, null, '#9ee2ad', 0.09)
    for (let i = 0; i < 3; i++) {
      const dx = x - i * 0.62
      const dy = knot - 2.01 + i * 0.13
      const reach = i % 2 ? 0.47 : -0.48
      shape(c, `M${dx} ${dy} l.17 ${reach}`, null, '#95dfbe', 0.08)
      littleDaisy(c, dx + 0.17, dy + reach, i % 2 ? 0.28 : 0.41, i % 2 ? '#ffb1c2' : '#fff0d4')
    }
    c.restore()
  }
  bow(c, knot, complete)
}

function bow(c, y, complete) {
  c.save()
  c.translate(0, y)
  c.rotate(-0.09)
  halo(c, 0, 0, 4, '#f96ba2')
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    if (side === 1) c.rotate(-0.12)
    shape(c, 'M.14 .18Q.56 1.53 1.88 1.88L1.28 2.16L1.36 2.78Q.15 2.26 -.22 .35Z', '#ff7a97')
    shape(c, 'M.14 .32Q.51 1.52 1.1 1.79Q.89 1.39 1.11 1.16Z', '#d54477', null)
    shape(c, 'M.2 -.21C1.21 -1.04 2.5 -1.6 2.65 -.96Q3.07 .32 2.51 .9C1.95 1.31 .82 .67 .2 .38Z', '#ff8fa8', INK, 0.105)
    shape(c, 'M.2 .3C1.19 .36 2.46 -.45 2.64 .64Q2.33 1.57 .2 .3Z', '#cf4273', INK, 0.075)
    shape(c, 'M.71 -.32Q1.03 -.55 1.42 -.6M2.18 -.95Q2.44 -.99 2.47 -.58', null, '#ffdad5', 0.115)
    shape(c, 'M.36 .04Q1.27 -.24 1.6 -.23', null, '#df4a79', 0.088)
    c.restore()
  }
  shape(c, 'M-.46 -.36Q-.11 -.73 .42 -.45Q.59 -.14 .46 .41Q0 .67 -.45 .45Q-.63 .1 -.46 -.36Z', '#ff7392', INK, 0.11)
  shape(c, 'M-.29 -.19Q-.21 -.36 .08 -.3', null, '#ffd7c9', 0.115)
  if (complete) {
    halo(c, 0, 0, 1.6, '#ffdf6a')
    shape(c, 'M0 -.58L.2 -.21 .62 -.13 .32 .16 .38 .57 0 .38 -.38 .57 -.32 .16 -.62 -.13 -.2 -.21Z', '#ffda5e', INK, 0.075)
    sparkle(c, -0.09, -0.04, 0.12, '#fffeec')
  }
  c.restore()
}

/** One of the big flowers, with the detail a plant has by its third press. */
export const bloom = (c, { x, y, r, color, seed }) =>
  blossom(c, { x, y, r, color, n: seed, count: 3, small: steady(seed + 11) < 0.55 })
