import { Bouquet } from '../garden/bouquet.js'
import { Garden } from '../garden/garden.js'

const POOL_SIZE = 1400

/**
 * The most pixels to draw: as many as a 4K screen really has. Set to "looks
 * like 2560", a 4K monitor asks for fifteen million, only to shrink them again.
 */
export const MAX_PIXELS = 3840 * 2160

/** Canvas pixels per CSS pixel: sharp, up to a limit, and never below one. */
export function densityFor(w, h, ratio = window.devicePixelRatio || 1) {
  return Math.min(ratio, 2, Math.max(1, Math.sqrt(MAX_PIXELS / (w * h))))
}

/**
 * Two canvases: `keep` is the picture, which the scene (a garden or a
 * bouquet) draws and never clears during a session; `el` is keep plus
 * the live particles, drawn again only when something on it has changed.
 *
 * Particles are pooled because mashing produces a torrent of them and we don't
 * want the GC pausing mid-session on a parent's five-year-old laptop.
 */
export class Stage {
  w = 0
  h = 0
  dpr = 1
  pool = []
  cursor = 0
  raf = 0
  /** What the last frame showed, so an identical one is never drawn. */
  shown = { scene: null, paints: -1, overlay: null, moving: false }
  last = 0

  constructor(el) {
    this.el = el
    this.ctx = el.getContext('2d', { alpha: false })
    this.keep = document.createElement('canvas')
    this.garden = new Garden(this.keep)
    this.bouquet = new Bouquet(this.keep)
    /** Whichever of the two is on the screen. */
    this.scene = this.garden

    for (let i = 0; i < POOL_SIZE; i++) this.pool.push(blank())

    this.resize()
    window.addEventListener('resize', () => this.resize())
  }

  resize() {
    const w = window.innerWidth
    const h = window.innerHeight
    this.dpr = densityFor(w, h)

    this.w = w
    this.h = h
    this.el.width = Math.floor(w * this.dpr)
    this.el.height = Math.floor(h * this.dpr)
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)

    // The scene knows what was planted, so it draws the picture again at the
    // new size. Scaling the old pixels squashed it whenever fullscreen ended.
    this.scene.resize(w, h, this.dpr)
  }

  /** Start a new picture: `garden` or `bouquet`, with its own options. */
  show(scene, options) {
    // One count for both, or a new picture could match the last one saved.
    scene.revision = Math.max(scene.revision, this.scene.revision)
    this.scene = scene
    Object.assign(scene, { w: this.w, h: this.h, dpr: this.dpr })
    scene.reset(options)
  }

  spawn(o) {
    // Ring buffer: if we run out, the oldest particle is recycled. Visually
    // indistinguishable under heavy mashing, and bounded in memory.
    const p = this.pool[this.cursor]
    this.cursor = (this.cursor + 1) % POOL_SIZE

    p.alive = true
    p.x = o.x
    p.y = o.y
    p.vx = o.vx ?? 0
    p.vy = o.vy ?? 0
    p.maxLife = o.maxLife ?? 1
    p.life = p.maxLife
    p.size = o.size ?? 8
    p.hue = o.hue ?? 40
    p.sat = o.sat ?? 85
    p.light = o.light ?? 60
    p.spin = o.spin ?? 0
    p.angle = o.angle ?? 0
    p.shape = o.shape ?? 'dot'
    p.gravity = o.gravity ?? 0
    return p
  }

  /**
   * @param {(dt: number, time: number) => void} update   simulate: spawn, count, decide
   * @param {(dt: number, time: number) => void} [overlay] draw on top of the finished frame
   * @param {() => string} [overlayLook] changes whenever the overlay would look different
   *
   * The two phases exist because there was no way to draw anything that is
   * not baked into `keep` or spawned as a particle. draw() opens by filling
   * the whole canvas, so anything a caller painted during update() was wiped
   * on the very next line -- which is why preschool's target letter and the
   * mouse glow were never once visible in the app.
   */
  start(update, overlay = null, overlayLook = () => '') {
    const loop = (now) => {
      const dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 0.016
      this.last = now

      update(dt, now / 1000)
      const moving = this.step(dt)
      this.scene.frame(now)
      if (this.stale(moving, overlayLook())) {
        this.draw()
        if (overlay) overlay(dt, now / 1000)
      }

      this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
  }

  /**
   * Whether the screen needs drawing again. Redrawing all of it sixty times a
   * second regardless kept a computer warm on the pause screen.
   *
   * @param {boolean} moving whether any live effect is still going
   */
  stale(moving, overlay = '') {
    const { scene, shown } = this
    const same = shown.scene === scene && shown.paints === scene.paints && shown.overlay === overlay
      // One more frame after the last effect dies, to wipe it away.
      && !moving && !shown.moving
    if (!same) this.shown = { scene, paints: scene.paints, overlay, moving }
    return !same
  }

  stop() {
    cancelAnimationFrame(this.raf)
  }

  /** Which version of the picture this is. */
  get revision() {
    return this.scene.revision
  }

  /** A copy of just the art: no prompt, cursor or live effects. */
  picture() {
    this.scene.settle()
    const out = document.createElement('canvas')
    out.width = this.keep.width
    out.height = this.keep.height
    out.getContext('2d').drawImage(this.keep, 0, 0)
    return out
  }

  toPNG() {
    return this.picture().toDataURL('image/png')
  }

  /** @returns {boolean} whether anything is still moving */
  step(dt) {
    let moving = false
    for (const p of this.pool) {
      if (!p.alive) continue
      p.life -= dt
      if (p.life <= 0) {
        p.alive = false
        continue
      }
      p.vy += p.gravity * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.angle += p.spin * dt
      p.vx *= 1 - 1.1 * dt
      p.vy *= 1 - 1.1 * dt
      moving = true
    }
    return moving
  }

  draw() {
    const ctx = this.ctx
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(this.keep, 0, 0)
    ctx.restore()

    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const p of this.pool) {
      if (!p.alive) continue
      const t = p.life / p.maxLife
      ctx.globalAlpha = Math.min(1, t * 1.4)
      const color = `hsl(${p.hue} ${p.sat}% ${p.light}%)`

      if (p.shape === 'ring') {
        ctx.beginPath()
        ctx.strokeStyle = color
        ctx.lineWidth = Math.max(1, p.size * 0.14 * t)
        ctx.arc(p.x, p.y, p.size * (1.9 - t * 1.4), 0, Math.PI * 2)
        ctx.stroke()
        continue
      }

      if (p.shape === 'star') {
        drawStar(ctx, p.x, p.y, p.size * t, p.angle, color)
        continue
      }

      ctx.beginPath()
      ctx.fillStyle = color
      ctx.arc(p.x, p.y, p.size * t, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
    ctx.globalAlpha = 1
  }
}

function drawStar(ctx, x, y, r, angle, color) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45
    const a = (Math.PI / 5) * i - Math.PI / 2
    ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad)
  }
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}

function blank() {
  return {
    alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 8,
    hue: 40, sat: 85, light: 60, spin: 0, angle: 0, shape: 'dot', gravity: 0,
  }
}
