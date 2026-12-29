/** Soft glowing blob, permanently added to the keep layer. */
export function stampBloom(stage, x, y, hue, r) {
  const c = stage.kctx
  stage.revision++
  c.save()
  c.globalCompositeOperation = 'lighter'

  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `hsla(${hue} 92% 72% / 0.55)`)
  g.addColorStop(0.45, `hsla(${hue} 88% 56% / 0.22)`)
  g.addColorStop(1, `hsla(${hue} 85% 45% / 0)`)
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()

  // A few petals so the accumulated scene reads as a garden, not just dots.
  const petals = 5 + Math.floor(Math.random() * 3)
  const spin = Math.random() * Math.PI * 2
  for (let i = 0; i < petals; i++) {
    const a = spin + (i / petals) * Math.PI * 2
    const pr = r * (0.2 + Math.random() * 0.14)
    const px = x + Math.cos(a) * r * 0.42
    const py = y + Math.sin(a) * r * 0.42
    c.beginPath()
    c.fillStyle = `hsla(${hue + i * 4} 95% 68% / 0.3)`
    c.ellipse(px, py, pr, pr * 0.68, a, 0, Math.PI * 2)
    c.fill()
  }

  c.beginPath()
  c.fillStyle = `hsla(${hue + 20} 100% 86% / 0.72)`
  c.arc(x, y, r * 0.14, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

export function stampLetter(stage, x, y, hue, ch, size) {
  const c = stage.kctx
  stage.revision++
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.translate(x, y)
  c.rotate((Math.random() - 0.5) * 0.4)
  c.font = `900 ${size}px ui-rounded, 'SF Pro Rounded', system-ui, sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = `hsla(${hue} 90% 62% / 0.38)`
  c.fillText(ch, 0, 0)
  c.lineWidth = 2
  c.strokeStyle = `hsla(${hue} 100% 80% / 0.5)`
  c.strokeText(ch, 0, 0)
  c.restore()
}

export function stampTrail(stage, x, y, hue, r) {
  const c = stage.kctx
  stage.revision++
  c.save()
  c.globalCompositeOperation = 'lighter'
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `hsla(${hue} 95% 70% / 0.17)`)
  g.addColorStop(1, `hsla(${hue} 95% 70% / 0)`)
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

/* ----------------------------------------------------------------- Space */

const INK = '#241e44'
const STAR_COLORS = ['#ff91af', '#ffcd58', '#78dfc5', '#b297ff', '#89d7fd', '#ff976c']
const SPACE_Y = 0.908
const SIDE_STARS = 18
/** How many rows of glints fit between the stars and the letters. */
const GLINT_ROWS = 4

/** 0..1, always the same for the same n, so the row of stars is not a lottery. */
function steady(n) {
  const v = Math.sin(n * 391.73 + 53) * 19377.24
  return v - Math.floor(v)
}

/**
 * Where the nth press of Space lands, counting from 1.
 *
 * The widest key leaves the widest mark: one big star in the middle, then
 * pairs working outward right and left, then glints around those for as long
 * as they keep pressing.
 */
export function spaceSpot(n, w, h) {
  const unit = Math.min(w * 0.042, h * 0.066)
  if (n <= 1) return { kind: 'centre', x: w * 0.5, y: h * SPACE_Y, r: unit * 0.84 }

  const i = n - 2
  const slot = i % SIDE_STARS
  const side = slot % 2 ? -1 : 1
  const rank = Math.floor(slot / 2)
  const x = w * (0.5 + side * (0.074 + rank * 0.046))
  const y = h * (SPACE_Y + 0.025 * Math.sin(rank * 0.96))
  const star = {
    kind: 'star', x, y, r: unit * (0.32 + steady(slot + 1) * 0.19),
    // Offset the two sides, or each would only ever get every other colour.
    color: STAR_COLORS[(rank + (side < 0 ? 3 : 0)) % STAR_COLORS.length], angle: 0.3 * side,
  }
  if (i < SIDE_STARS) return star

  const row = Math.floor(i / SIDE_STARS - 1) % GLINT_ROWS
  return {
    kind: 'glint',
    x: x + w * 0.044 * (steady(n) - 0.5),
    // Starting at the star's own tip: any lower and it lands out of sight.
    y: y - star.r * 0.8 - h * 0.011 * row,
    r: unit * (0.09 + steady(n + 9) * 0.07),
    color: STAR_COLORS[Math.floor(steady(n + 4) * STAR_COLORS.length)],
    star,
  }
}

/**
 * Space, for both modes: the permanent mark, plus a brief pulse.
 *
 * Painted with ordinary compositing. The old bloom added light to one spot on
 * every press, so the most-pressed key on the keyboard became a white hole;
 * making it dimmer would only have bought a few more taps.
 */
export function pressSpace(stage, n) {
  const c = stage.kctx
  stage.revision++
  const centre = spaceSpot(1, stage.w, stage.h)
  const spot = spaceSpot(n, stage.w, stage.h)

  c.save()
  c.globalCompositeOperation = 'source-over'
  c.lineJoin = c.lineCap = 'round'
  if (spot.kind === 'glint') {
    drawGlint(c, spot)
    // Back on top, so any number of glints can gather without burying it.
    drawStar(c, spot.star)
  } else {
    // Only with the star itself: a see-through halo repainted every press
    // would build up exactly like the bloom did.
    drawHalo(c, spot)
    if (spot.kind === 'star') drawStar(c, spot)
  }
  drawStar(c, { ...centre, color: '#ffcf55', angle: -0.1, face: true })
  c.restore()

  // Two live pulses: the big star answers every press, and the new mark shows
  // where this one went.
  stage.spawn({ x: centre.x, y: centre.y, shape: 'ring', size: centre.r * 1.2, hue: 45, maxLife: 0.4, light: 72 })
  if (n > 1) stage.spawn({ x: spot.x, y: spot.y, shape: 'ring', size: centre.r * 0.6, hue: 45, maxLife: 0.5, light: 72 })
}

function drawHalo(c, { x, y, r }) {
  const g = c.createRadialGradient(x, y, 0, x, y, r * 1.7)
  g.addColorStop(0, 'rgba(255,203,77,0.4)')
  g.addColorStop(1, 'rgba(255,203,77,0)')
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, r * 1.7, 0, Math.PI * 2)
  c.fill()
}

function drawGlint(c, { x, y, r, color }) {
  c.save()
  c.translate(x, y)
  c.beginPath()
  c.moveTo(0, -r * 1.25)
  for (let i = 0; i < 4; i++) {
    c.quadraticCurveTo(r * 0.12, -r * 0.1, r * 1.25, 0)
    c.rotate(Math.PI / 2)
  }
  c.fillStyle = color
  c.fill()
  c.restore()
}

/** A plump star, drawn in a 100-unit box so the face can use whole numbers. */
function drawStar(c, { x, y, r, color, angle, face = false }) {
  c.save()
  c.translate(x, y)
  c.scale(r / 50, r / 50)
  c.rotate(angle)
  c.beginPath()
  c.moveTo(-10, -37)
  for (let i = 0; i < 5; i++) {
    c.quadraticCurveTo(0, -61, 10, -37)
    c.lineTo(17, -23)
    c.lineTo(32.1, -20.9)
    c.rotate((Math.PI * 2) / 5)
  }
  c.closePath()
  c.fillStyle = color
  c.fill()
  c.strokeStyle = INK
  c.lineWidth = face ? 4 : 6
  c.stroke()
  if (face) drawFace(c)
  c.restore()
}

function drawFace(c) {
  const oval = (x, y, rx, ry, color) => {
    c.beginPath()
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  for (const s of [-1, 1]) {
    oval(s * 12, -2, 2.7, 3.8, INK)
    oval(s * 17, 6, 4.4, 2.8, '#fc8772')
  }
  c.beginPath()
  c.moveTo(-5, 6)
  c.quadraticCurveTo(0, 14, 5, 6)
  c.lineWidth = 3
  c.stroke()
}
