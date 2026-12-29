import { hueForRow } from './mode.js'
import { LETTER_KEYS, ROW_TOP, ROW_BOTTOM } from '../input/keys.js'
import { stampBloom, stampLetter, stampTrail, pressSpace } from './paint.js'

const WORDS = {
  A: 'apple', B: 'ball', C: 'cat', D: 'dog', E: 'egg', F: 'fish', G: 'goat',
  H: 'hat', I: 'igloo', J: 'jam', K: 'kite', L: 'leaf', M: 'moon', N: 'nest',
  O: 'owl', P: 'pig', Q: 'queen', R: 'rock', S: 'sun', T: 'tree', U: 'umbrella',
  V: 'van', W: 'web', X: 'box', Y: 'yarn', Z: 'zip',
}

/** How long a found letter stays up, in seconds, before the next is offered. */
const FOUND_SECONDS = 0.7

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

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
  foundFor = 0
  spaces = 0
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
      pressSpace(stage, ++this.spaces)
      return
    }

    if (k.isLetter) {
      stampLetter(stage, x, y, hue, k.char, 64 + Math.random() * 40)
      stage.spawn({ x, y, shape: 'text', text: k.char, size: 90, hue, maxLife: 0.9, light: 78 })

      // A found letter stays up for a moment. Pressing it again in that time
      // is just another letter, not a second find.
      if (k.char === this.target && !this.prompt.found) {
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
    if (this.foundFor > 0) {
      this.foundFor -= dt
      if (this.foundFor <= 0) this.pickTarget(time)
    } else if (time - this.targetSince > 16) {
      this.targetSince = time
      // Stalled on it for a while, so offer it again out loud.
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

  /** What the page should show above the painting. */
  get prompt() {
    return { letter: this.target, found: this.foundFor > 0 }
  }

  summary() {
    return `${this.hits} letter${this.hits === 1 ? '' : 's'} found · ${this.presses} press${this.presses === 1 ? '' : 'es'}`
  }

  hit(k, x, y) {
    this.hits++
    this.foundFor = FOUND_SECONDS
    this.ctx.audio.fanfare(8, 6)
    this.ctx.audio.speak(`${k.char}! ${WORDS[k.char] ?? ''}`)

    // The mint key and the star say it on their own.
    if (reducedMotion()) return

    this.celebrateUntil = performance.now() / 1000 + 2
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
  }

  pickTarget(time) {
    let next = this.target
    while (next === this.target) {
      next = LETTER_KEYS[Math.floor(Math.random() * LETTER_KEYS.length)].char
    }
    this.target = next
    this.targetSince = time
  }
}
