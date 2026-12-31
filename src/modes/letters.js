import { pulse } from './mode.js'
import { PAINTS } from '../garden/bouquet.js'

/** Sound for the brush at most this often, however many flowers it crosses. */
const NOTE_GAP = 0.09
/** Visits per lap of the groove, once the letter is full. */
const LAP = 40
/** How far the light in the middle of the brush spreads, in CSS pixels. */
const LIGHT = 19

/**
 * Flower letters: brush over one big letter and flowers open under the brush.
 *
 * The letter fills in seconds, which is the reward and not the end. Going back
 * over it makes favourite places glow. Nothing here is wrong: keys that are
 * not the letter still play their note and leave a sparkle.
 */
export class LettersMode {
  label = 'Flower letters'
  visits = 0
  lastNote = -Infinity

  constructor(ctx, letter = 'A') {
    this.ctx = ctx
    this.letter = letter
  }

  get bouquet() {
    return this.ctx.stage.bouquet
  }

  get progress() {
    const { bouquet } = this
    return bouquet.complete ? (this.visits % LAP) / LAP : bouquet.open / bouquet.flowers.length
  }

  onKey(k) {
    const { stage, audio, music } = this.ctx
    music.press(k)
    if (k.isSpace) audio.thump()

    if (k.isSpace || k.char === this.letter) this.answer(this.bouquet.grow())
    else pulse(stage, this.bouquet.spark(k))
  }

  onPointerMove(x, y, _speed, id) {
    this.brush(this.bouquet.sweep(x, y, id), y)
  }

  onPointerDown(x, y, id) {
    const { stage, music } = this.ctx
    const paint = swatches(stage.w, stage.h).findIndex((s) => Math.hypot(s.x - x, s.y - y) <= s.reach)
    if (paint >= 0) {
      this.bouquet.paintIndex = paint
      music.improvise(4 + paint * 2)
      return
    }
    const result = this.bouquet.touch(x, y, id)
    if (result.spots.length) {
      this.brush(result, y)
      return
    }
    // Only sky here, but it was still a tap, so it gets an answer.
    music.improvise(noteFor(y, stage.h))
    pulse(stage, { x, y, r: this.bouquet.unit * 0.6, hue: 45 })
  }

  /** The tune moves on as flowers open, just as it does for a key. */
  brush(result, y) {
    if (!result.spots.length) return
    const now = performance.now() / 1000
    if (now - this.lastNote >= NOTE_GAP) {
      this.lastNote = now
      this.ctx.music.press({ code: 'Brush', noteIndex: noteFor(y, this.ctx.stage.h), isLetter: false, isSpace: false })
    }
    this.answer(result)
  }

  answer({ spots, finished }) {
    this.visits += spots.length
    if (!finished) return
    const { audio } = this.ctx
    audio.fanfare(8, 6)
    audio.speak(`${this.letter}!`)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.celebrate()
  }

  celebrate() {
    const { stage } = this.ctx
    this.bouquet.shape.sites.forEach((_, i) => {
      const { x, y } = this.bouquet.at(i)
      for (let n = 0; n < 4; n++) {
        const a = Math.random() * Math.PI * 2
        stage.spawn({
          x, y,
          vx: Math.cos(a) * 260 * Math.random(),
          vy: Math.sin(a) * 260 * Math.random(),
          hue: Math.random() * 360,
          size: 6 + Math.random() * 6,
          maxLife: 1.3,
          gravity: 200,
          shape: 'star',
          spin: 6,
          light: 72,
        })
      }
    })
  }

  update() {}

  get overLook() {
    return this.bouquet.paintIndex
  }

  /**
   * The colours and the brush, over the picture but never in it. On the canvas
   * rather than in the page, because a locked mouse has no real pointer to
   * click with, and its stand-in would disappear underneath.
   */
  drawOver(c, cursor) {
    const { stage } = this.ctx
    const spots = swatches(stage.w, stage.h)
    const { r } = spots[0]
    c.save()
    c.beginPath()
    c.roundRect(spots[0].x - r * 1.75, spots[0].y - r * 1.5, spots.at(-1).x - spots[0].x + r * 3.5, r * 3, r * 1.5)
    c.fillStyle = '#fff9ec'
    c.strokeStyle = '#241c43'
    c.lineWidth = 3
    c.fill()
    c.stroke()
    spots.forEach((s, i) => swatch(c, s, PAINTS[i].colors, i, i === this.bouquet.paintIndex))

    this.drawBrush(c, cursor)
    c.restore()
  }

  /** Faint enough to see a flower's face through, and a ring to show its reach. */
  drawBrush(c, { x, y, touch }) {
    const light = c.createRadialGradient(x, y, 0, x, y, LIGHT)
    light.addColorStop(0, '#fff0d08c')
    light.addColorStop(1, '#fff0d000')
    c.fillStyle = light
    c.beginPath()
    c.arc(x, y, LIGHT, 0, Math.PI * 2)
    c.fill()
    // A finger covers the ring, and says where it is by itself.
    if (touch) return

    c.beginPath()
    c.arc(x, y, this.bouquet.brushRadius, 0, Math.PI * 2)
    c.setLineDash([6, 7])
    // Dark under cream, or the ring disappears over the colours.
    for (const [width, color] of [[4.5, '#241c43b0'], [2.5, '#fff6dc']]) {
      c.lineWidth = width
      c.strokeStyle = color
      c.stroke()
    }
  }

  summary() {
    const { open, complete, flowers } = this.bouquet
    return complete ? `The letter ${this.letter}, in bloom` : `The letter ${this.letter} · ${open} of ${flowers.length} flowers`
  }
}

const noteFor = (y, h) => Math.round((1 - y / h) * 17)

/** Where the colours sit. `reach` is generous, and stops where the next begins. */
export function swatches(w, h) {
  const r = Math.min(26, w * 0.055, h * 0.036)
  const gap = r * 2.9
  return PAINTS.map((_, i) => ({
    x: w / 2 + (i - (PAINTS.length - 1) / 2) * gap,
    y: h - r * 2.3,
    r,
    reach: gap / 2,
  }))
}

function swatch(c, { x, y, r }, colors, index, chosen) {
  if (chosen) {
    c.beginPath()
    c.arc(x, y, r * 1.28, 0, Math.PI * 2)
    c.fillStyle = '#ece3ff'
    c.strokeStyle = '#7144dc'
    c.lineWidth = 3
    c.fill()
    c.stroke()
  }
  c.save()
  c.translate(x, y)
  c.strokeStyle = '#291f47'
  c.lineWidth = 1.8
  for (let n = 0; n < 6; n++) {
    c.beginPath()
    c.ellipse(0, -r * 0.6, r * 0.37, r * 0.45, 0, 0, Math.PI * 2)
    c.fillStyle = colors[index ? 0 : n]
    c.fill()
    c.stroke()
    c.rotate(Math.PI / 3)
  }
  c.beginPath()
  c.arc(0, 0, r * 0.4, 0, Math.PI * 2)
  c.fillStyle = index === 2 ? '#fff7db' : '#ffdd60'
  c.fill()
  c.stroke()
  c.restore()
}
