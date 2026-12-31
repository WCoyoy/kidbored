import { letterShape } from './alphabet.js'
import { GREENS, bloom, foliage, guide, littleDaisy, tied } from './bow.js'
import { firefly, halo, sparkle, steady } from './draw.js'
import { Fireflies } from './fireflies.js'
import { Glow, growth } from './glow.js'
import { drawSky, sizeFor } from './sky.js'

/** The brush's colours. The first is a mix, and the rest are shades of one. */
export const PAINTS = [
  { colors: ['#ff91b5', '#ffcf55', '#83dafb', '#fda479', '#c0a2ff', '#fff1d1', '#7fe2bf'], glint: '#fff3b2' },
  { colors: ['#ff7498', '#ffb3c2', '#ff889e', '#ff9379'], glint: '#ffb3c2' },
  { colors: ['#ffcc44', '#ffe982', '#ffae4d', '#fff1c3'], glint: '#ffe982' },
  { colors: ['#68d4b0', '#92eace', '#6ad9d0', '#b0e592'], glint: '#92eace' },
  { colors: ['#ae94ff', '#89ceff', '#dea7ff', '#b6b8ff'], glint: '#89ceff' },
]

/** Quieter hills than the garden's, because the ribbon hangs in front. */
const EVENING = { sky: ['#18143d', '#392c70', '#8257a2'], hills: [0.8, 0.87], stars: 0.94 }

/** In letter units: the letter, the drop to the ribbon, and room around both. */
const LETTER = 6
const DROP = 4.1
const HEIGHT = LETTER + DROP + 4.2
const WIDTH = 10

/** The brush reaches this far, so a near miss still counts. */
const REACH = 1.24
/** The petals it touches stick out this far from the middle of a flower. */
const PETAL = 0.65
/** Further out than in, or a hand shaking on the edge counts hundreds of times. */
const LINGER = 0.22
/** A pause this long and the brush was lifted, not swept across the gap. */
const LIFTED = 320

const POP = 270
/** The light may trail the brush by this much; the flowers never do. */
const GLOW_INTERVAL = 160

/**
 * One letter, grown from flowers and tied with a ribbon.
 *
 * It answers the same calls from the stage as Garden does. A flower opens the
 * first time the brush enters it. After that each visit makes it pulse, adds
 * light behind it and a little size, so the places a child goes back to stand
 * out.
 */
export class Bouquet {
  revision = 0
  /** Goes up whenever the canvas is drawn on, which light alone can cause. */
  paints = 0
  w = 0
  h = 0
  letter = 'A'
  shape = null
  /** One per place in the letter: null until its flower opens. */
  flowers = []
  /** Small sparkles from the keys that are not part of this letter. */
  sparks = new Map()
  swarm = new Fireflies()
  paintIndex = 0
  random = Math.random

  brushes = new Map()
  changed = true
  popUntil = 0
  glowStale = false
  lastGlow = -Infinity

  constructor(canvas) {
    this.canvas = canvas
    this.c = canvas.getContext('2d')
    /** Sky, stems and ribbon: everything that only changes when it is finished. */
    this.sky = document.createElement('canvas')
    this.glow = new Glow()
  }

  reset({ letter = 'A' } = {}) {
    this.letter = letter
    this.shape = letterShape(letter)
    this.flowers = this.shape.sites.map(() => null)
    this.sparks.clear()
    this.swarm = new Fireflies()
    this.brushes.clear()
    this.paintIndex = 0
    this.popUntil = 0
    this.glow.reset()
    this.revision++
    if (this.w) this.resize(this.w, this.h, this.dpr)
  }

  resize(w, h, dpr) {
    this.w = w
    this.h = h
    this.dpr = dpr
    this.scale = sizeFor(w, h)
    // The bottom belongs to the colours, which are drawn over the picture.
    const top = h * 0.06
    const height = h * 0.79
    this.unit = Math.min((w * 0.87) / WIDTH, height / HEIGHT)
    this.top = top + (height - HEIGHT * this.unit) / 2 + 1.3 * this.unit
    // Where the brush was means nothing on a screen of another shape.
    this.brushes.clear()

    for (const canvas of [this.canvas, this.sky]) {
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
      const c = canvas.getContext('2d')
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      c.lineJoin = c.lineCap = 'round'
    }
    this.paintSky()
    this.glowStale = this.glow.total > 0
    this.flush()
  }

  get open() {
    return this.flowers.filter(Boolean).length
  }

  get complete() {
    return this.flowers.length > 0 && this.flowers.every(Boolean)
  }

  get brushRadius() {
    return Math.max(19, REACH * this.unit)
  }

  get fireflies() {
    return this.swarm.spots
  }

  /** A place in the letter, in pixels. */
  at(i) {
    const { x, y } = this.shape.sites[i]
    return { x: this.w / 2 + x * this.unit, y: this.top + y * this.unit }
  }

  /* ------------------------------------------------------------- playing */

  /**
   * The brush came down. It starts afresh, so tapping one flower again and
   * again counts every time.
   */
  touch(x, y, id = 0, now = performance.now()) {
    // Every touch gets a new id, so forget the ones that have gone.
    for (const [key, brush] of this.brushes) if (now - brush.at > 1000) this.brushes.delete(key)
    this.brushes.delete(id)
    return this.sweep(x, y, id, now)
  }

  /**
   * The brush moved. Everything between the last place and this one counts,
   * or a fast sweep would skip over flowers.
   *
   * @param id one brush per finger; sharing one would draw a line between them
   */
  sweep(x, y, id = 0, now = performance.now()) {
    const brush = this.brushes.get(id) ?? { inside: new Set() }
    const lifted = brush.at === undefined || now - brush.at > LIFTED
    const dx = lifted ? 0 : brush.x - x
    const dy = lifted ? 0 : brush.y - y
    const reach = this.brushRadius + PETAL * this.unit

    const visited = []
    this.shape.sites.forEach((_, i) => {
      const p = this.at(i)
      const u = p.x - x
      const v = p.y - y
      const t = Math.max(0, Math.min(1, (u * dx + v * dy) / (dx * dx + dy * dy || 1)))
      const was = brush.inside.has(i)
      if (Math.hypot(u, v) < reach + (was ? LINGER * this.unit : 0)) brush.inside.add(i)
      else brush.inside.delete(i)
      if (!was && Math.hypot(u - t * dx, v - t * dy) < reach) visited.push(i)
    })
    Object.assign(brush, { x, y, at: now })
    this.brushes.set(id, brush)
    return this.visit(visited, now)
  }

  /** The letter's own key, or Space: whichever flower has had least. */
  grow(now = performance.now()) {
    const count = (i) => this.flowers[i]?.count ?? 0
    let next = 0
    for (let i = 1; i < this.flowers.length; i++) if (count(i) < count(next)) next = i
    return this.visit([next], now)
  }

  /** Any other key: a small sparkle where that key sits. It grows a little. */
  spark(k) {
    this.revision++
    const spark = this.sparks.get(k.code) ?? { x: k.x, y: k.y, count: 0 }
    spark.count++
    this.sparks.set(k.code, spark)
    this.changed = true
    return { x: k.x * this.w, y: k.y * this.h, r: this.unit * 0.5, hue: 45 }
  }

  /**
   * @returns {{ opened: number, spots: {x: number, y: number}[], finished: boolean }}
   *   finished only on the visit that opened the last flower
   */
  visit(indexes, now) {
    const result = { opened: 0, spots: indexes.map((i) => this.at(i)), finished: false }
    if (!indexes.length) return result
    const was = this.complete
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches

    for (const i of indexes) {
      const flower = this.flowers[i] ?? this.seed(i)
      if (!flower.count) result.opened++
      this.flowers[i] = flower
      flower.count++
      flower.at = still ? -Infinity : now
      flower.glint = PAINTS[this.paintIndex].glint
      if (flower.count > 1) {
        this.glow.add(flower)
        this.glowStale = true
      }
      this.remember(this.at(i))
    }
    if (!still) this.popUntil = now + POP
    this.revision++
    this.changed = true
    if (this.complete && !was) {
      result.finished = true
      this.paintSky()
    }
    return result
  }

  /** A new flower's looks, which it keeps for good. */
  seed(i) {
    const { sites } = this.shape
    const near = sites.flatMap((q, j) =>
      this.flowers[j] && Math.hypot(q.x - sites[i].x, q.y - sites[i].y) < 2 ? [this.flowers[j].color] : [])
    const { colors } = PAINTS[this.paintIndex]
    // Neighbours differ, even when the brush stays on one colour.
    const fresh = colors.filter((color) => !near.includes(color))
    const choices = fresh.length ? fresh : colors
    return {
      color: choices[Math.floor(this.random() * choices.length)],
      seed: Math.floor(this.random() * 10000),
      count: 0,
      best: 0,
    }
  }

  remember(spot) {
    const { w, h, unit } = this
    const heads = () => [
      ...this.shape.sites.map((_, i) => this.at(i)),
      // The ribbon is not a flower, but a firefly would hide in it just the same.
      ...[-2, 0, 2].map((x) => ({ x: w / 2 + x * unit, y: this.top + (LETTER + DROP) * unit })),
    ]
    this.swarm.remember(spot, { w, h, unit, top: 0.04, heads }, true)
  }

  /* ------------------------------------------------------------- drawing */

  /** Call once per animation frame. Does nothing unless something is moving. */
  frame(now, force = false) {
    const relight = this.glowStale && (force || now - this.lastGlow >= GLOW_INTERVAL)
    if (!this.changed && !relight) return
    if (relight) {
      const lit = this.flowers.flatMap((f, i) => (f?.count > 1 ? [{ ...this.at(i), count: f.count, best: f.best }] : []))
      this.glow.render(lit, this.w, this.h, this.unit * 0.95)
      this.glowStale = false
      this.lastGlow = now
    }
    // Keep going until the last pop has settled.
    this.changed = now < this.popUntil
    this.paint(now)
  }

  flush() {
    this.changed = true
    this.frame(performance.now(), true)
  }

  /** The finished picture, settled and without the guide, onto the canvas. */
  settle() {
    this.flush()
    this.paint(Infinity, false)
    // Put the guide back on the next frame, if play goes on.
    this.changed = true
  }

  paintSky() {
    const c = this.sky.getContext('2d')
    drawSky(c, this.w, this.h, this.scale, EVENING)
    halo(c, this.w / 2, this.top + 5.9 * this.unit, Math.min(this.w * 0.64, this.h * 0.61), '#a876ff')
    c.save()
    this.toLetter(c)
    c.translate(0, LETTER)
    tied(c, this.shape.feet, DROP, this.complete)
    c.restore()
  }

  toLetter(c) {
    c.translate(this.w / 2, this.top)
    c.scale(this.unit, this.unit)
  }

  paint(now, withGuide = true) {
    this.paints++
    const { c, w, h, unit } = this
    c.drawImage(this.sky, 0, 0, w, h)
    if (this.glow.total) c.drawImage(this.glow.canvas, 0, 0, w, h)
    for (const [i, s] of [...this.sparks.values()].entries()) {
      sparkle(c, s.x * w, s.y * h, unit * (0.16 + 0.2 * growth(s.count)), i % 2 ? '#fff6d6' : '#ffe691', i)
    }
    this.fireflies.forEach((p, i) => firefly(c, p.x * w, p.y * h, unit * (0.13 + steady(i + 40) * 0.06), i))

    c.save()
    this.toLetter(c)
    if (withGuide && !this.complete) guide(c, this.shape)
    const grown = this.flowers.flatMap((f, i) => (f ? [this.grown(f, i, now)] : []))
    for (const p of grown) halo(c, p.x, p.y, 1.8 * p.r, p.color)
    this.join(grown)
    for (const p of grown) foliage(c, p)
    for (const p of grown) bloom(c, p)
    for (const p of grown) this.trim(p)
    c.restore()
  }

  /** A flower at this moment: opening, pulsing, or at rest. */
  grown(flower, i, now) {
    const t = Math.min(1, Math.max(0, (now - flower.at) / POP))
    const pop = flower.count === 1
      ? 0.18 + 0.82 * (1 + 2.3 * (t - 1) ** 3 + 1.3 * (t - 1) ** 2)
      : 1 + 0.16 * Math.sin(t * Math.PI)
    const r = (0.82 + 0.13 * steady(flower.seed + 23)) * (1 + 0.105 * growth(flower.count)) * pop
    return { ...flower, ...this.shape.sites[i], i, t, r }
  }

  /** Stems between neighbours, so even two narrow tulips read as a stroke. */
  join(grown) {
    const { c } = this
    c.strokeStyle = GREENS[1]
    grown.forEach((p, a) => {
      for (const q of grown.slice(a + 1)) {
        if (Math.hypot(p.x - q.x, p.y - q.y) > 1.97) continue
        c.beginPath()
        c.moveTo(p.x, p.y)
        c.lineTo(q.x, q.y)
        c.lineWidth = 0.43 * Math.min(p.r, q.r)
        c.stroke()
      }
    })
  }

  /** A little daisy at its side, and a glint for its visits. */
  trim({ x, y, r, i, t, seed, count, glint }) {
    const { c } = this
    const free = (px, py, gap) =>
      !this.shape.sites.some((q, j) => j !== i && Math.hypot(px - q.x, py - q.y) < gap)
    const angle = seed * 2.4
    const dx = x + r * 0.98 * Math.cos(angle)
    const dy = y + r * 0.98 * Math.sin(angle)
    if (steady(seed + 47) > 0.24 && free(dx, dy, 0.88)) {
      littleDaisy(c, dx, dy, r * 0.33, steady(seed + 96) > 0.35 ? '#fff8d6' : '#fbbdeb')
    }
    // Around the rim only, so faces and the holes in letters stay clear.
    const glints = count > 1 ? Math.min(7, 1 + Math.log2(count - 1)) : 0
    for (let n = 0; n < glints; n++) {
      const a = angle + 2.4 * (n + 1)
      const px = x + Math.cos(a) * 1.24
      const py = y + Math.sin(a) * 1.24
      if (!free(px, py, 0.8)) continue
      sparkle(c, px, py, (n % 2 ? 0.095 : 0.16) * Math.min(1, glints - n), n % 2 ? '#fff6d6' : glint, a)
    }
    if (t >= 1) return
    for (let n = 0; n < 5; n++) {
      const a = n * 1.26 + seed
      sparkle(c, x + Math.cos(a) * (1 + t), y + Math.sin(a) * (1 + t), 0.19 * (1 - t), glint)
    }
  }
}
