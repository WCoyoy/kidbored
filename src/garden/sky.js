import { dot, halo, leaf, sparkle, steady } from './draw.js'

/** x, y as fractions of the screen, then size. */
const BRIGHT_STARS = [
  [0.048, 0.32, 9], [0.162, 0.085, 6], [0.26, 0.067, 9], [0.441, 0.105, 6], [0.483, 0.347, 10],
  [0.951, 0.37, 9], [0.896, 0.072, 7], [0.49, 0.76, 7], [0.941, 0.66, 5], [0.023, 0.57, 5],
  [0.674, 0.046, 5], [0.77, 0.55, 7], [0.623, 0.34, 5], [0.35, 0.57, 4], [0.82, 0.74, 6],
]

/** The empty night garden: sky, stars, hills and a dark hedge along the bottom. */
export function drawSky(c, w, h, scale) {
  const sky = c.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#18143d')
  sky.addColorStop(0.56, '#302763')
  sky.addColorStop(1, '#654587')
  c.fillStyle = sky
  c.fillRect(0, 0, w, h)

  const count = Math.max(50, (w * h) / 8500)
  for (let i = 0; i < count; i++) {
    c.globalAlpha = 0.22 + steady(i + 48) * 0.57
    dot(c, w * steady(i), h * steady(i + 278), 0.6 + steady(i + 106) * 1.9, i % 3 ? '#ffefcc' : '#c5ccff')
  }
  c.globalAlpha = 1

  BRIGHT_STARS.forEach(([x, y, r], i) => {
    const size = r * 0.68 * scale
    const color = i % 3 === 1 ? '#b7affc' : '#ffe691'
    halo(c, x * w, y * h, size * 3, color)
    sparkle(c, x * w, y * h, size, color, ((i % 3) - 1) * 0.17)
  })

  hill(c, w, h, 0.83, '#443779', h * 0.29)
  hill(c, w, h, 0.905, '#312961', -h * 0.27)
  hill(c, w, h, 0.95, '#201e4c', h * 0.13)
  for (let i = 0; i < w / 21; i++) {
    leaf(c, w * steady(i + 444), h + 8, (28 + steady(i) * 99) * scale, (steady(i + 55) - 0.5) * 2,
      i % 2 ? '#2c3062' : '#25305a')
  }
}

function hill(c, w, h, y, color, bump) {
  c.beginPath()
  c.moveTo(0, h)
  c.lineTo(0, h * y)
  c.bezierCurveTo(0.3 * w, h * y + bump, 0.52 * w, h * y - bump, w, h * y + 0.24 * bump)
  c.lineTo(w, h)
  c.fillStyle = color
  c.fill()
}
