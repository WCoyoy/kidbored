const POOL_SIZE = 1400

/**
 * Two canvases: `keep` accumulates everything the kid has made this session and
 * is never cleared, `el` is redrawn each frame (keep + live particles).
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
  last = 0
  /** Goes up whenever the picture changes, so two moments can be compared. */
  revision = 0
  /** The picture as it was before a resize, until something new is painted. */
  original = null

  constructor(el) {
    this.el = el
    this.ctx = el.getContext('2d', { alpha: false })
    this.keep = document.createElement('canvas')
    this.kctx = this.keep.getContext('2d')

    for (let i = 0; i < POOL_SIZE; i++) this.pool.push(blank())

    this.resize()
    window.addEventListener('resize', () => this.resize())
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = window.innerWidth
    const h = window.innerHeight

    // Preserve what they've already drawn across a resize / monitor change.
    // Always scale from the original: pausing leaves fullscreen and resuming
    // goes back, and scaling a scaled copy each way blurs the picture a little
    // more on every pause.
    const prev = this.untouched() ?? copyOf(this.keep)
    this.original = this.w > 0 ? { canvas: prev, revision: this.revision } : null

    this.w = w
    this.h = h
    this.el.width = Math.floor(w * this.dpr)
    this.el.height = Math.floor(h * this.dpr)
    this.keep.width = this.el.width
    this.keep.height = this.el.height

    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.kctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)

    if (prev.width > 0) {
      this.kctx.save()
      this.kctx.setTransform(1, 0, 0, 1, 0, 0)
      this.kctx.drawImage(prev, 0, 0, prev.width, prev.height, 0, 0, this.keep.width, this.keep.height)
      this.kctx.restore()
    }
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
    p.text = o.text ?? ''
    p.shape = o.shape ?? 'dot'
    p.gravity = o.gravity ?? 0
    return p
  }

  /**
   * @param {(dt: number, time: number) => void} update   simulate: spawn, count, decide
   * @param {(dt: number, time: number) => void} [overlay] draw on top of the finished frame
   *
   * The two phases exist because there was no way to draw anything that is
   * not baked into `keep` or spawned as a particle. draw() opens by filling
   * the whole canvas, so anything a caller painted during update() was wiped
   * on the very next line -- which is why preschool's target letter and the
   * mouse glow were never once visible in the app.
   */
  start(update, overlay = null) {
    const loop = (now) => {
      const dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 0.016
      this.last = now

      update(dt, now / 1000)
      this.step(dt)
      this.draw()
      if (overlay) overlay(dt, now / 1000)

      this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
  }

  stop() {
    cancelAnimationFrame(this.raf)
  }

  /** The pre-resize picture, if nothing has been painted since. */
  untouched() {
    return this.original?.revision === this.revision ? this.original.canvas : null
  }

  clearKeep() {
    this.revision++
    this.kctx.save()
    this.kctx.setTransform(1, 0, 0, 1, 0, 0)
    this.kctx.clearRect(0, 0, this.keep.width, this.keep.height)
    this.kctx.restore()
  }

  /**
   * Just the art, on its background: no prompt, cursor or live effects. In the
   * shape it was painted in, even if the window has changed shape since.
   */
  picture() {
    const art = this.untouched() ?? this.keep
    const out = document.createElement('canvas')
    out.width = art.width
    out.height = art.height
    const c = out.getContext('2d')
    c.fillStyle = '#0d1017'
    c.fillRect(0, 0, out.width, out.height)
    c.drawImage(art, 0, 0)
    return out
  }

  toPNG() {
    return this.picture().toDataURL('image/png')
  }

  step(dt) {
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
    }
  }

  draw() {
    const ctx = this.ctx
    ctx.fillStyle = '#0d1017'
    ctx.fillRect(0, 0, this.w, this.h)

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

      if (p.shape === 'text') {
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.angle)
        ctx.scale(2 - t, 2 - t)
        ctx.fillStyle = color
        ctx.font = `800 ${p.size}px ui-rounded, system-ui, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(p.text, 0, 0)
        ctx.restore()
        continue
      }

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

function copyOf(canvas) {
  const copy = document.createElement('canvas')
  copy.width = canvas.width
  copy.height = canvas.height
  if (canvas.width > 0) copy.getContext('2d').drawImage(canvas, 0, 0)
  return copy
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
    hue: 40, sat: 85, light: 60, spin: 0, angle: 0, text: '', shape: 'dot', gravity: 0,
  }
}
