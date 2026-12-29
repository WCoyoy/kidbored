import { pulse } from './mode.js'

const PER_SCENE = 40

/**
 * Toddler (1-3): pure accretion. There is no goal a kid this age can aim at,
 * so the reward is simply that the screen permanently remembers everything
 * they did, and periodically throws a party about it.
 */
export class ToddlerMode {
  label = 'Toddler'
  presses = 0
  scenes = 0
  lastTrail = 0
  celebrateUntil = 0

  constructor(ctx) {
    this.ctx = ctx
  }

  get progress() {
    return (this.presses % PER_SCENE) / PER_SCENE
  }

  onKey(k) {
    const { stage, audio, music } = this.ctx
    const spot = stage.garden.press(k)

    this.presses++
    // The key IS the next note of the tune now, so there is no separate note
    // to play alongside it; a second voice on top would only muddy it.
    music.press(k)

    if (k.isSpace) {
      audio.thump()
      this.burst(spot.x, spot.y, spot.hue, 26, 300)
    } else {
      this.burst(spot.x, spot.y, spot.hue, 12, 180)
    }
    pulse(stage, spot)

    if (this.presses % PER_SCENE === 0) this.celebrate()
  }

  onPointerMove(x, y) {
    const now = performance.now()
    if (now - this.lastTrail < 16) return
    this.lastTrail = now

    const hue = (x / this.ctx.stage.w) * 300 + 20
    this.ctx.stage.garden.trail(x, y)
    this.ctx.stage.spawn({
      x, y, hue, size: 5, maxLife: 0.5, light: 75,
      vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
    })
  }

  onPointerDown(x, y) {
    this.ctx.music.improvise(Math.round((1 - y / this.ctx.stage.h) * 17))
    this.presses++
    const spot = this.ctx.stage.garden.click(x, y)
    this.burst(x, y, spot.hue, 18, 240)
    pulse(this.ctx.stage, spot)
  }

  update(_dt, time) {
    if (time < this.celebrateUntil && Math.random() < 0.5) {
      const stage = this.ctx.stage
      stage.spawn({
        x: Math.random() * stage.w,
        y: stage.h + 10,
        vy: -(260 + Math.random() * 220),
        vx: (Math.random() - 0.5) * 120,
        gravity: 340,
        hue: Math.random() * 360,
        size: 7 + Math.random() * 6,
        maxLife: 2.4,
        shape: Math.random() < 0.35 ? 'star' : 'dot',
        spin: (Math.random() - 0.5) * 8,
        light: 70,
      })
    }
  }

  summary() {
    return `${this.presses} presses · ${this.scenes} garden${this.scenes === 1 ? '' : 's'} grown`
  }

  celebrate() {
    this.scenes++
    this.ctx.audio.fanfare(6, 7)
    this.celebrateUntil = performance.now() / 1000 + 2.2
  }

  burst(x, y, hue, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const s = speed * (0.35 + Math.random() * 0.65)
      this.ctx.stage.spawn({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        hue: hue + (Math.random() - 0.5) * 50,
        size: 4 + Math.random() * 7,
        maxLife: 0.6 + Math.random() * 0.7,
        gravity: 190,
        light: 68,
      })
    }
  }
}
