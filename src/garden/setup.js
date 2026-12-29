import { COLORS, blossom, curve, leaf, star, steady } from './draw.js'
import { DUSK, drawSky, sizeFor } from './sky.js'

/** x and y up from the bottom corner, radius, colour. The app's own flowers. */
const LEFT = [[59, 214, 44, 0], [135, 87, 32, 1], [260, 35, 21, 3], [529, 50, 23, 2], [674, 88, 37, 6]]
const RIGHT = [[70, 155, 48, 2], [185, 73, 31, 1], [330, 27, 19, 0]]

const NARROW = 540

/**
 * The garden behind the parent's controls, drawn once per size.
 *
 * It has a canvas of its own rather than borrowing the stage, which still
 * holds the last child's picture when somebody comes back to the menu.
 */
export function drawSetup(canvas, w, h, dpr) {
  canvas.width = Math.floor(w * dpr)
  canvas.height = Math.floor(h * dpr)
  const c = canvas.getContext('2d')
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.lineJoin = c.lineCap = 'round'

  // On a phone the bright stars would land on the words.
  const clear = w <= NARROW ? (x, y) => y > 0.19 && (x < 0.035 || x > 0.965) : () => true
  drawSky(c, w, h, sizeFor(w, h), DUSK, clear)
  if (w > 1160 && h > 820) shootingStar(c, w * 0.081, h * 0.123)

  const u = Math.min(w / 1440, h / 900, 1.3)
  for (const flowers of [LEFT, RIGHT]) {
    c.save()
    if (flowers === RIGHT) {
      c.translate(w, 0)
      c.scale(-1, 1)
    }
    bed(c, w, h, u, w <= NARROW ? flowers.filter(([x]) => x <= 120) : flowers)
    c.restore()
  }
}

/** One side: tall leaves behind, flowers, then short leaves in front. */
function bed(c, w, h, u, flowers) {
  for (let i = 0; i < 34; i++) {
    const x = steady(89 + i) * w * 0.53
    const outer = 1 - Math.min(1, x / (w * 0.22))
    leaf(c, x, h + 16, (38 + steady(i + 10) * 75 + outer * 128) * u, (steady(i + 43) - 0.5) * 1.94,
      ['#255272', '#327585', '#377191', '#246075'][i % 4])
  }
  for (const [fx, fy, size, color] of flowers) {
    const x = fx * u
    const y = h - fy * u
    const r = size * u
    curve(c, x, y, x - 28 * u, h - 42 * u, x + 23 * u, h + 10, 11 * u, '#241e44')
    curve(c, x, y, x - 28 * u, h - 42 * u, x + 23 * u, h + 10, 5 * u, '#69d4aa')
    leaf(c, x - 8 * u, y + r * 1.83, r * 1.5, 1, '#71dbb3', true)
    leaf(c, x, y + r * 2.7, r * 1.15, -1, '#54b998', true)
    blossom(c, { x, y, r, color: COLORS[color].fill, n: color * 11 + 125 })
  }
  for (let i = 0; i < 24; i++) {
    leaf(c, steady(175 + i) * w * 0.5, h + 10, (18 + steady(i) * 61) * u, (steady(i + 33) - 0.5) * 2,
      ['#22616a', '#438e8a', '#23908c'][i % 3])
  }
}

function shootingStar(c, x, y) {
  ;['#f6a6ca', '#ffd679', '#66d7d9'].forEach((color, i) => {
    curve(c, x + 8, y + i * 6 - 8, x + 33, y - 33 + 5 * i, x + 82 - 13 * i, y - 39 + 5 * i, 4, color)
  })
  star(c, { x, y, r: 24, color: '#ffda6b', angle: -0.21, smiling: true })
}
