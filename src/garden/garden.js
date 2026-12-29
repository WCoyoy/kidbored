import { COLORS, CIRCLE, blossom, dot, firefly, halo, pick, pollen, sparkle, star, steady, stem } from './draw.js'
import { Glow, growth } from './glow.js'
import { drawSky } from './sky.js'
import { LAST_MARK, spaceSpot } from './space.js'

/** The light may trail the tap by this much; the flower never does. */
const GLOW_INTERVAL = 160
/** Presses per firefly. */
const GROUP = 40

/** Everything has to be redrawn, rather than one plant. */
const ALL = Symbol('all')

/**
 * What the child has made, as a garden that can redraw itself.
 *
 * It remembers the plants rather than the paint: one per key, with how often
 * it was played. That is what lets a tenth press grow the same flower instead
 * of piling light on it, lets the glow move underneath, and lets the picture
 * be drawn afresh at any size.
 *
 * Nothing about what was typed is kept, only a count for each key and the
 * middle of each group of forty.
 */
export class Garden {
  /** Goes up whenever the picture changes, so two moments can be compared. */
  revision = 0
  w = 0
  h = 0
  plants = new Map()
  spaces = 0
  fireflies = []
  /** Trail marks and mouse flowers. They never grow, so each is painted once. */
  marks = []
  lastTrail = null
  letters = false

  /** null, one plant, or ALL: what the next frame has to repaint. */
  changed = ALL
  glowStale = false
  lastGlow = -Infinity
  group = { x: 0, y: 0, count: 0 }

  constructor(canvas) {
    this.canvas = canvas
    this.c = canvas.getContext('2d')
    this.sky = document.createElement('canvas')
    this.loose = document.createElement('canvas')
    this.glow = new Glow()
  }

  /** @param letters write letters on the flowers, and leave room for the prompt */
  reset({ letters = false } = {}) {
    this.letters = letters
    this.plants.clear()
    this.spaces = 0
    this.fireflies = []
    this.marks = []
    this.lastTrail = null
    this.group = { x: 0, y: 0, count: 0 }
    this.glow.reset()
    this.revision++
    if (this.w) this.resize(this.w, this.h, this.dpr)
  }

  resize(w, h, dpr) {
    this.w = w
    this.h = h
    this.dpr = dpr
    this.scale = Math.min(1.35, Math.max(0.65, Math.min(w / 1280, h / 800)))
    this.unit = Math.min(w * 0.042, h * (this.letters ? 0.06 : 0.074))

    for (const canvas of [this.canvas, this.sky, this.loose]) {
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      const c = canvas.getContext('2d')
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      c.lineJoin = c.lineCap = 'round'
    }
    drawSky(this.sky.getContext('2d'), w, h, this.scale)
    this.marks.forEach((mark, i) => this.drawMark(this.loose.getContext('2d'), mark, i))
    this.changed = ALL
    this.glowStale = this.glow.total > 0
    this.flush()
  }

  /* ------------------------------------------------------------- playing */

  /**
   * A key was pressed. Returns where its flower is and how big, so the live
   * effects can land on it.
   *
   * @param {import('../input/keys.js').KeyPoint} k
   * @param {number} [y] height to plant it at, if not the key's own
   */
  press(k, y = k.y) {
    this.revision++
    if (k.isSpace) {
      this.spaces++
      this.changed = ALL
      const centre = spaceSpot(1, this.w, this.h)
      this.remember(centre)
      return { ...centre, hue: 45, mark: spaceSpot(this.spaces, this.w, this.h) }
    }

    let plant = this.plants.get(k.code)
    if (!plant) {
      plant = this.seed(k, y)
      this.plants.set(k.code, plant)
    }
    plant.count++
    if (plant.count > 1) {
      this.glow.add(plant)
      this.glowStale = true
    }
    this.changed = this.changed === null || this.changed === plant ? plant : ALL
    const spot = this.place(plant)
    this.remember(spot)
    return { x: spot.x, y: spot.y, r: spot.r, hue: plant.hue }
  }

  /** The mouse was clicked: a small flower exactly there. */
  click(x, y) {
    const n = 97 + this.marks.length * 31
    const { hue } = COLORS[n % COLORS.length]
    this.mark({ x: x / this.w, y: y / this.h, flower: n })
    // Its stem belongs behind the other flowers, so this needs a whole frame.
    this.changed = ALL
    this.remember({ x, y })
    return { x, y, r: this.unit * 0.75, hue }
  }

  /** The mouse moved. Marks are spaced out, so most calls do nothing. */
  trail(x, y) {
    const last = this.lastTrail
    if (last && Math.hypot(last.x * this.w - x, last.y * this.h - y) < Math.max(11, 17 * this.scale)) return
    const mark = { x: x / this.w, y: y / this.h }
    this.lastTrail = mark
    this.mark(mark)
    // Straight onto the picture too. The next full frame tucks it under the petals.
    this.drawMark(this.c, mark, this.marks.length - 1)
  }

  mark(mark) {
    this.revision++
    this.marks.push(mark)
    this.drawMark(this.loose.getContext('2d'), mark, this.marks.length - 1)
  }

  /** Settle a new plant's place and looks, which it then keeps for good. */
  seed(k, y) {
    const mapped = k.isLetter || k.code.startsWith('Digit') || k.code === 'Comma' || k.code === 'Period'
    // Letters and digits are known by their character, everything else by code.
    const id = k.isLetter || k.code.startsWith('Digit') ? k.char : k.code
    const n = [...id].reduce((v, ch) => (v * 17 + ch.charCodeAt(0)) % 1877, 0)
    const { fill, hue } = COLORS[(n * 3 + Math.floor(n / 5)) % COLORS.length]
    // A little up or down, so the rows read as a bed of flowers and not a grid.
    const jitter = mapped ? (steady(n + 15) - 0.5) * (this.letters ? 0.035 : 0.07) : 0
    return {
      n, x: k.x, y: y + jitter, mapped, count: 0, best: 0, color: fill, hue,
      label: this.letters && k.isLetter ? k.char : '',
    }
  }

  /** A plant in pixels, at its present size. Size only ever goes up. */
  place(plant) {
    const start = plant.label ? (this.w < 600 ? 0.8 : 0.67) : 0.51
    const size = plant.mapped ? start + (1.04 - start) * growth(plant.count) : 0.54
    return { ...plant, x: plant.x * this.w, y: plant.y * this.h, r: this.unit * size }
  }

  /**
   * Every fortieth press leaves a firefly near the middle of that group, so
   * playing left then right leaves a different sky than alternating hands.
   */
  remember({ x, y }) {
    const { group, unit, w, h } = this
    group.x += x / w
    group.y += y / h
    if (++group.count < GROUP) return

    const i = this.fireflies.length
    const heads = [...this.plants.values()].map((p) => this.place(p))
    const top = this.letters ? 0.21 : 0.04
    let spot
    for (let j = 0; j < 16; j++) {
      const angle = (i + j) * 2.4 + 0.7
      const away = unit * (1.45 + 2.9 * steady(i + 92 + j) + j * 0.24)
      spot = {
        x: Math.min(0.98, Math.max(0.02, group.x / GROUP + (Math.cos(angle) * away) / w)),
        y: Math.min(0.84, Math.max(top, group.y / GROUP - ((1 + Math.sin(angle)) * away * 0.83) / h)),
      }
      const gap = (p) => Math.hypot(spot.x * w - p.x, spot.y * h - p.y)
      if (heads.some((p) => gap(p) < 1.24 * unit)) continue
      if (!this.fireflies.some((p) => gap({ x: p.x * w, y: p.y * h }) < 0.58 * unit)) break
    }
    this.fireflies.push(spot)
    this.group = { x: 0, y: 0, count: 0 }
    this.changed = ALL
  }

  /* ------------------------------------------------------------- drawing */

  /** Call once per animation frame. Does nothing unless something changed. */
  frame(now, force = false) {
    const relight = this.glowStale && (force || now - this.lastGlow >= GLOW_INTERVAL)
    if (this.changed === null && !relight) return

    const plants = [...this.plants.values()].map((p) => this.place(p)).sort((a, b) => a.y - b.y)
    if (relight) {
      this.glow.render(plants, this.w, this.h, this.unit)
      this.glowStale = false
      this.lastGlow = now
    }

    const only = !relight && this.changed !== ALL ? this.place(this.changed) : null
    this.changed = null
    this.c.save()
    if (only) this.clipTo(only)
    this.paint(plants)
    this.c.restore()
  }

  /** Bring the picture fully up to date, the light included. */
  flush() {
    this.frame(performance.now(), true)
  }

  /** One repeat press changes one plant, so repaint its column and no more. */
  clipTo({ x, y, r }) {
    // Whole device pixels, or the edge of the clip leaves a faint seam.
    const snap = (v) => Math.floor(v * this.dpr) / this.dpr
    this.c.beginPath()
    this.c.rect(snap(x - 2.5 * r), snap(y - 2 * r), snap(5 * r) + 2, this.h)
    this.c.clip()
  }

  paint(plants) {
    const { c, w, h, unit } = this
    c.drawImage(this.sky, 0, 0, w, h)
    if (this.glow.total) c.drawImage(this.glow.canvas, 0, 0, w, h)
    if (this.spaces) this.paintSpaceLight()
    if (this.marks.length) c.drawImage(this.loose, 0, 0, w, h)

    for (const p of plants) stem(c, p, h)
    this.fireflies.forEach((p, i) => firefly(c, p.x * w, p.y * h, unit * (0.075 + steady(i + 40) * 0.073), i))
    for (const p of plants) {
      blossom(c, p)
      pollen(c, p)
    }
    if (this.spaces) this.paintSpace()
  }

  /** A pool of light that goes on widening long after the stars run out. */
  paintSpaceLight() {
    const { c, w } = this
    const { x, y } = spaceSpot(1, w, this.h)
    const strength = growth(this.spaces)
    const spread = w * (0.11 + 0.62 * strength)
    c.save()
    c.translate(x, y)
    c.scale(1, (this.unit * (1.4 + strength * 0.68)) / spread)
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, spread)
    glow.addColorStop(0, '#ffbd56b5')
    glow.addColorStop(0.68, '#ff729460')
    glow.addColorStop(1, '#aa61f700')
    dot(c, 0, 0, spread, glow)
    c.restore()
  }

  paintSpace() {
    const { c, w, h } = this
    // Glints first, so any number of them can gather without burying a star.
    for (let n = Math.min(this.spaces, LAST_MARK); n >= 1; n--) {
      const spot = spaceSpot(n, w, h)
      if (spot.kind === 'glint') {
        sparkle(c, spot.x, spot.y, spot.r, spot.color)
      } else {
        halo(c, spot.x, spot.y, spot.r * 1.6, spot.smiling ? '#ffcb4d' : spot.color)
        star(c, spot)
      }
    }
  }

  drawMark(c, { x, y, flower }, i) {
    const px = x * this.w
    const py = y * this.h
    if (flower !== undefined) {
      const p = { x: px, y: py, r: this.unit * 0.75, n: flower, count: 1, color: COLORS[flower % COLORS.length].fill }
      stem(c, p, this.h)
      blossom(c, p)
      return
    }
    const color = `${pick(i)}c9`
    if (i % 5 === 0) sparkle(c, px, py, 6 * this.scale, color)
    else {
      c.beginPath()
      c.arc(px, py, 2.9 * this.scale, 0, CIRCLE)
      c.fillStyle = color
      c.fill()
    }
  }
}
