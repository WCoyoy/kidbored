/**
 * How each thing in the garden is drawn. Nothing here remembers anything: the
 * same arguments always give the same picture, which is what lets the garden
 * redraw itself at any size.
 */

const INK = '#241e44'
export const CIRCLE = Math.PI * 2

/** Petal colours, with the hue the live effects use to match them. */
export const COLORS = [
  { fill: '#ff91af', hue: 344 }, { fill: '#ffcd58', hue: 42 }, { fill: '#78dfc5', hue: 165 },
  { fill: '#b297ff', hue: 256 }, { fill: '#89d7fd', hue: 199 }, { fill: '#ff976c', hue: 18 },
  { fill: '#fff4db', hue: 42 },
]

/** 0..1, always the same for the same n, so no plant changes its looks. */
export function steady(n) {
  const v = Math.sin(n * 391.73 + 53) * 19377.24
  return v - Math.floor(v)
}

export const pick = (n) => COLORS[Math.floor(steady(n) * COLORS.length)].fill

/** Draw in a small box of its own: moved, turned and scaled. */
function local(c, x, y, r, angle, draw) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.scale(r, r)
  draw()
  c.restore()
}

function paint(c, fill, width = 0, border = INK) {
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (width) {
    c.lineWidth = width
    c.strokeStyle = border
    c.stroke()
  }
}

function oval(c, x, y, rx, ry, color, width = 0, angle = 0) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, angle, 0, CIRCLE)
  paint(c, color, width)
}

export const dot = (c, x, y, r, color) => oval(c, x, y, r, r, color)

export function curve(c, x, y, u, v, a, b, width, color) {
  c.beginPath()
  c.moveTo(x, y)
  c.quadraticCurveTo(u, v, a, b)
  paint(c, null, width, color)
}

const GLINT = new Path2D('M0 -1.25Q.12 -.1 1.25 0Q.1 .12 0 1.25Q-.12 .1 -1.25 0Q-.1 -.12 0 -1.25Z')

export function sparkle(c, x, y, r, color, angle = 0) {
  local(c, x, y, r, angle, () => {
    c.fillStyle = color
    c.fill(GLINT)
  })
}

/** A soft glow. `color` is six-digit hex; the alpha is added here. */
export function halo(c, x, y, r, color) {
  const glow = c.createRadialGradient(x, y, 0, x, y, r)
  glow.addColorStop(0, `${color}69`)
  glow.addColorStop(1, `${color}00`)
  dot(c, x, y, r, glow)
}

/** Moods: 0 both eyes open, 1 a wink, 2 both closed. */
function face(c, x, y, size, mood) {
  local(c, x, y, size, 0, () => {
    for (const s of [-1, 1]) {
      if (mood === 2 || (mood === 1 && s === 1)) curve(c, s * 10 - 3, -3, s * 10, -9, s * 10 + 3, -3, 2.9, INK)
      else oval(c, s * 10, -4, 2.35, 3.3, INK)
      oval(c, s * 15, 3, 3.8, 2.4, '#fc8772')
    }
    curve(c, -4, 3, 0, 10, 4, 3, 2.5, INK)
  })
}

export function star(c, { x, y, r, color, angle, smiling = false }) {
  local(c, x, y, r / 50, angle, () => {
    c.beginPath()
    c.moveTo(-10, -37)
    for (let i = 0; i < 5; i++) {
      c.quadraticCurveTo(0, -61, 10, -37)
      c.lineTo(17, -23)
      c.lineTo(32.1, -20.9)
      c.rotate(CIRCLE / 5)
    }
    c.closePath()
    paint(c, color, smiling ? 4 : 6)
    if (smiling) {
      curve(c, -25, -13, -19, -16, -15, -16, 4, '#fff2ab')
      face(c, 0, 3, 1.16, 0)
    }
  })
}

export function leaf(c, x, y, length, angle, color, veined = false) {
  local(c, x, y, length / 65, angle, () => {
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(-28, -15, -11, -61, 1, -65)
    c.bezierCurveTo(11, -55, 24, -19, 0, 0)
    paint(c, color, veined ? 3 : 0)
    if (veined) curve(c, 0, -2, 2, -17, 1, -40, 3, '#161e5045')
  })
}

const isTulip = (n) => steady(n + 614) < 0.31

/**
 * One flower head. `n` settles everything about its looks for good. With a
 * label it is always a daisy, because a tulip has no middle to write on.
 */
export function blossom(c, { x, y, r, color, n, label = '', count = 1, small = false }) {
  const tilt = (steady(n) - 0.5) * 0.8
  const mood = Math.floor(steady(n + 11) * 3)
  local(c, x, y, r / 50, 0, () => {
    if (!label && !small && isTulip(n)) tulip(c, color, tilt, mood)
    else daisy(c, { color, n, tilt, mood, label, count })
  })
}

function tulip(c, color, tilt, mood) {
  c.rotate(tilt)
  c.beginPath()
  c.moveTo(-47, -26)
  c.quadraticCurveTo(-50, -47, -25, -26)
  c.quadraticCurveTo(-18, -21, -15, -32)
  c.quadraticCurveTo(0, -62, 15, -32)
  c.quadraticCurveTo(18, -21, 25, -26)
  c.quadraticCurveTo(50, -47, 47, -26)
  c.bezierCurveTo(53, 70, -53, 70, -47, -26)
  paint(c, color, 3.3)
  curve(c, -36, -16, -38, -7, -34, 2, 5, '#ffffff99')
  curve(c, -15, 32, 0, 39, 15, 32, 4, '#40294735')
  face(c, 0, 4, 1.32, mood)
}

function daisy(c, { color, n, tilt, mood, label, count }) {
  const petals = 5 + Math.floor(steady(n + 2) * 4)
  const core = label ? 31 : 23
  const inset = label ? 38 : 32
  const span = Math.PI / petals
  const a = Math.sin(span)
  const b = Math.cos(span)

  // One outline for all the petals, so their borders stay clean where they meet.
  c.save()
  c.rotate(tilt)
  c.beginPath()
  c.moveTo(-a * inset, -b * inset)
  for (let i = 0; i < petals; i++) {
    c.bezierCurveTo(-a * 66, -57, a * 66, -57, a * inset, -b * inset)
    c.rotate(2 * span)
  }
  c.closePath()
  paint(c, color, 3.3)
  for (let i = 0; i < petals; i++) {
    curve(c, -5, -43, -2, -45, 2, -45, 3, '#ffffff87')
    if (count >= 3) oval(c, 0, -core - 4, 2.6, 5, '#47215740')
    c.rotate(2 * span)
  }
  c.restore()

  oval(c, 0, 0, core, core, label ? '#fff6d9' : color === '#ffcd58' ? '#ffebaa' : '#ffda69', 2.9)
  if (!label) {
    c.rotate(tilt * 0.65)
    face(c, 0, 1, 1, mood)
    return
  }
  c.fillStyle = INK
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  c.font = `900 ${label === 'W' ? 46 : 54}px ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif`
  const m = c.measureText(label)
  c.fillText(label, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, 50)
}

/**
 * Everything under and around a flower head, which is most of how a plant
 * shows its age: a second leaf, a halo, then two buds.
 */
export function stem(c, { x, y, r, n, count, color }, height) {
  const bend = (steady(n + 72) - 0.5) * r * 2.45
  const end = Math.min(height + 20, y + 13 * r)
  const base = count >= 2 ? '#4fae9f' : '#498893'
  // Tall stems taper into the night, so lower rows can grow across them.
  const fade = c.createLinearGradient(0, y, 0, end)
  fade.addColorStop(0, base)
  fade.addColorStop(0.52, `${base}c7`)
  fade.addColorStop(1, `${base}00`)
  curve(c, x, y, x + bend, (y + end) / 2, x - bend * 0.3, end, r * 0.119, fade)

  const side = n % 2 ? 1 : -1
  const sprout = (down, length, angle, color) => {
    const t = (down * r) / (end - y)
    leaf(c, x + bend * t * (2 - 2.3 * t), y + down * r, r * length, angle, color, true)
  }
  sprout(1.58, 0.83, 1.09 * side, '#59cfad')
  if (count >= 2) sprout(1.93, 0.82, -0.96 * side, '#58bfb1')
  for (let i = 4; i <= Math.min(count, 5); i++) {
    const dx = side * (i === 4 ? 1 : -1)
    const bx = x + r * dx * 0.86
    const by = y + (i === 4 ? -0.88 : 0.92) * r
    curve(c, x, y + 0.6 * r, bx + 0.32 * r * dx, y, bx, by, r * 0.068, '#70cfa4')
    blossom(c, { x: bx, y: by, r: r * 0.26, color: pick(n + i), n: n + i, small: true })
  }
  if (count >= 3) halo(c, x, y, 1.55 * r, color)
}

/** Pollen gathers slowly enough to tell one minute of play from the next. */
export function pollen(c, { x, y, r, n, count }) {
  const amount = count > 5 ? 2.2 * Math.log2(1 + (count - 5) / 3) : 0
  for (let i = 0; i < amount; i++) {
    const a = n + 2.4 * i
    const d = r * (1.12 + steady(n + i * 102) * 0.4)
    const size = r * (0.04 + steady(i + 54) * 0.083) * Math.min(1, amount - i)
    sparkle(c, x + Math.cos(a) * d, y + Math.sin(a) * d, size, i % 2 ? '#ffda65' : '#fff4c7', a)
  }
}

export function firefly(c, x, y, r, i) {
  halo(c, x, y, r * 4, '#ffdc50')
  local(c, x, y, r, (steady(i + 72) - 0.5) * 1.6, () => {
    oval(c, -0.65, -0.84, 0.55, 0.9, '#b6fcffdb', 0.14, -0.68)
    oval(c, 0.65, -0.84, 0.55, 0.9, '#fff5dfdd', 0.14, 0.68)
    oval(c, 0, 0.03, 0.75, 0.89, '#fee76a', 0.17)
    dot(c, -0.22, -0.16, 0.26, '#fffbdc')
  })
}
