import { hueForRow } from './mode.js'
import { LETTER_KEYS, ROW_TOP, ROW_BOTTOM } from '../input/keys.js'
import { stampBloom, stampLetter, stampTrail } from './paint.js'

const WORDS = {
  A: 'apple', B: 'ball', C: 'cat', D: 'dog', E: 'egg', F: 'fish', G: 'goat',
  H: 'hat', I: 'igloo', J: 'jam', K: 'kite', L: 'leaf', M: 'moon', N: 'nest',
  O: 'owl', P: 'pig', Q: 'queen', R: 'rock', S: 'sun', T: 'tree', U: 'umbrella',
  V: 'van', W: 'web', X: 'box', Y: 'yarn', Z: 'zip',
}

/** Where the number row goes here, leaving the top fifth for the prompt. */
const PROMPT_ROW_TOP = 0.276

/** Squeeze the rows downward; the bottom row and Space stay where they are. */
export function belowPrompt(y) {
  if (y >= ROW_BOTTOM) return y
  const t = (y - ROW_TOP) / (ROW_BOTTOM - ROW_TOP)
  return PROMPT_ROW_TOP + t * (ROW_BOTTOM - PROMPT_ROW_TOP)
}

/**
 * Preschool (4-5): same accretion underneath, but with a target to aim at.
 *
 * Deliberately no failure state. A wrong key still plays a nice note, still
 * paints, still says its letter. Nothing here tells a four-year-old they got
 * it wrong; the only difference is that the right key throws confetti.
 */
export class PreschoolMode {
  label = 'Preschool'
  presses = 0
  hits = 0
  target = ''
  targetSince = 0
  celebrateUntil = 0
  pulse = 0
  lastTrail = 0

  constructor(ctx) {
    this.ctx = ctx
    this.pickTarget(0)
  }

  get progress() {
    return (this.hits % 10) / 10
  }

  onKey(k) {
    const { stage, audio, music } = this.ctx
    const x = k.x * stage.w
    const y = belowPrompt(k.y) * stage.h
    const hue = hueForRow(k.row, k.x)

    this.presses++
    // Free play here: the tune runs by itself and the key is the child's own
    // part over it. Their attention is on the letters, and a melody that only
    // moves when they happen to press would keep stalling mid-phrase.
    music.press(k)

    if (k.isSpace) {
      audio.thump()
      stampBloom(stage, x, y, hue, 110)
      return
    }

    if (k.isLetter) {
      stampLetter(stage, x, y, hue, k.char, 64 + Math.random() * 40)
      stage.spawn({ x, y, shape: 'text', text: k.char, size: 90, hue, maxLife: 0.9, light: 78 })

      if (k.char === this.target) {
        this.hit(k, x, y)
      } else {
        audio.speak(k.char)
      }
    } else {
      stampBloom(stage, x, y, hue, 40)
      stage.spawn({ x, y, shape: 'ring', size: 26, hue, maxLife: 0.6, light: 72 })
    }
  }

  onPointerMove(x, y, speed) {
    const now = performance.now()
    if (now - this.lastTrail < 16) return
    this.lastTrail = now
    const hue = (x / this.ctx.stage.w) * 300 + 20
    stampTrail(this.ctx.stage, x, y, hue, 12 + Math.min(speed * 0.05, 24))
  }

  onPointerDown(x, y) {
    const hue = (x / this.ctx.stage.w) * 300 + 20
    this.ctx.music.improvise(Math.round((1 - y / this.ctx.stage.h) * 17))
    stampBloom(this.ctx.stage, x, y, hue, 60)
  }

  update(dt, time) {
    this.pulse += dt

    // Re-offer the target out loud if they've stalled on it for a while.
    if (time - this.targetSince > 16) {
      this.targetSince = time
      this.ctx.audio.speak(`Find the letter ${this.target}`)
    }

    if (time < this.celebrateUntil && Math.random() < 0.6) {
      const stage = this.ctx.stage
      stage.spawn({
        x: Math.random() * stage.w,
        y: stage.h + 10,
        vy: -(300 + Math.random() * 240),
        vx: (Math.random() - 0.5) * 140,
        gravity: 380,
        hue: Math.random() * 360,
        size: 8 + Math.random() * 7,
        maxLife: 2.4,
        shape: Math.random() < 0.5 ? 'star' : 'dot',
        spin: (Math.random() - 0.5) * 9,
        light: 72,
      })
    }
  }

  /**
   * Drawn on top of the finished frame, not during update(): the stage wipes
   * the canvas between the two, so this used to be painted and immediately
   * erased every frame -- the child was being asked to find a letter that was
   * never on screen.
   */
  overlay() {
    this.drawPrompt()
  }

  summary() {
    return `${this.hits} letters found · ${this.presses} presses`
  }

  hit(k, x, y) {
    this.hits++
    this.ctx.audio.fanfare(8, 6)
    this.celebrateUntil = performance.now() / 1000 + 2
    this.ctx.audio.speak(`${k.char}! ${WORDS[k.char] ?? ''}`)

    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2
      this.ctx.stage.spawn({
        x, y,
        vx: Math.cos(a) * 320 * Math.random(),
        vy: Math.sin(a) * 320 * Math.random(),
        hue: Math.random() * 360,
        size: 6 + Math.random() * 6,
        maxLife: 1.2,
        gravity: 240,
        shape: 'star',
        spin: 6,
        light: 72,
      })
    }
    this.pickTarget(performance.now() / 1000)
  }

  pickTarget(time) {
    let next = this.target
    while (next === this.target) {
      next = LETTER_KEYS[Math.floor(Math.random() * LETTER_KEYS.length)].char
    }
    this.target = next
    this.targetSince = time
  }

  /** Live each frame onto the transient layer, never baked into `keep`. */
  drawPrompt() {
    const { ctx, w, h } = this.ctx.stage
    const breathe = 1 + Math.sin(this.pulse * 2) * 0.03
    ctx.save()
    ctx.translate(w / 2, h * 0.5)
    ctx.scale(breathe, breathe)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    ctx.font = `900 ${Math.min(w, h) * 0.38}px ui-rounded, 'SF Pro Rounded', system-ui, sans-serif`
    ctx.fillStyle = 'rgba(255,255,255,0.055)'
    ctx.fillText(this.target, 0, 0)
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.strokeText(this.target, 0, 0)

    ctx.font = `700 ${Math.min(w * 0.035, 26)}px ui-rounded, system-ui, sans-serif`
    ctx.fillStyle = 'rgba(255,255,255,0.3)'
    ctx.fillText(`find  ${this.target}`, 0, Math.min(w, h) * 0.26)
    ctx.restore()
  }
}
