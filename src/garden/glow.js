/**
 * The heat map behind the flowers: where this child plays most.
 *
 * Neighbouring keys pool together before a colour is looked up, so a favourite
 * patch of keyboard reads as one light rather than several. Violet turns pink,
 * then amber where play concentrates.
 */

/** How much of its best light a former favourite keeps. This lands on pink. */
const KEPT = 0.7

/**
 * The least play a remembered share is measured against.
 *
 * A key remembers its best SHARE of the light, and at the start of a session
 * six taps is most of it. Without this, twenty early taps stayed as bright all
 * session as sixty late ones.
 */
const LEAST_PLAY = 20

const STOPS = [
  [0, '#7553F400'], [0.14, '#875BFF55'], [0.34, '#A054F582'],
  [0.54, '#F858ADAC'], [0.72, '#FF785BCD'], [0.88, '#FFAA46F2'], [1, '#FFEA84FF'],
]

/** 0 for the first press, then quick at first and ever slower towards 1. */
export const growth = (count) => 1 - Math.pow(1 + (count - 1) / 6, -0.46)

export class Glow {
  /** Repeat presses, on the busiest key and on all of them. */
  peak = 0
  total = 0

  constructor() {
    this.canvas = document.createElement('canvas')
    this.ctx = this.canvas.getContext('2d')
    this.ramp = colorRamp()
  }

  reset() {
    this.peak = 0
    this.total = 0
  }

  /** Compared against the session's own spread, so it suits any amount of play. */
  get reference() {
    return 2 + this.peak * 0.33 + this.total / 15
  }

  /** Count one repeat press. Every press, however rarely the light is redrawn. */
  add(plant) {
    const weight = plant.count - 1
    this.total++
    this.peak = Math.max(this.peak, weight)
    plant.best = Math.max(plant.best, weight / Math.max(LEAST_PLAY, this.reference))
  }

  /** @param plants placed plants, each with x, y, count and best */
  render(plants, w, h, unit) {
    if (!this.total) return
    // Small and stretched: it is a blur anyway, and this is done mid-mash.
    const ratio = Math.min(384 / Math.max(w, h), 12 / unit)
    this.fit(Math.ceil(w * ratio), Math.ceil(h * ratio))
    const { cols, rows, density, memory } = this
    density.fill(0)
    memory.fill(0)

    for (const { x, y, count, best } of plants) {
      if (count <= 1) continue
      const cx = (x * cols) / w
      const cy = (y * rows) / h
      const radius = unit * ratio * (2.6 + growth(count) * 1.08)
      const right = Math.min(cols, Math.ceil(cx + radius))
      const bottom = Math.min(rows, Math.ceil(cy + radius))
      for (let j = Math.max(0, Math.floor(cy - radius)); j < bottom; j++) {
        const dy = (j + 0.5 - cy) / radius
        for (let i = Math.max(0, Math.floor(cx - radius)); i < right; i++) {
          const dx = (i + 0.5 - cx) / radius
          const falloff = 1 - dx * dx - dy * dy
          if (falloff <= 0) continue
          const patch = falloff ** 4
          density[j * cols + i] += (count - 1) * patch
          memory[j * cols + i] += best * patch
        }
      }
    }

    const spread = this.reference
    for (let i = 0; i < density.length; i++) {
      const d = density[i]
      if (!d) {
        this.pixels[i] = 0
        continue
      }
      const base = 1 - 0.25 * Math.exp(-d / 15)
      const now = base - 0.75 * Math.exp(-d / spread)
      const past = KEPT * (base - 0.75 * Math.exp(-memory[i]))
      this.pixels[i] = this.ramp[Math.round(255 * Math.max(now, past))]
    }
    this.ctx.putImageData(this.image, 0, 0)
  }

  fit(cols, rows) {
    if (this.cols === cols && this.rows === rows) return
    this.cols = this.canvas.width = cols
    this.rows = this.canvas.height = rows
    this.density = new Float32Array(cols * rows)
    this.memory = new Float32Array(cols * rows)
    this.image = this.ctx.createImageData(cols, rows)
    this.pixels = new Uint32Array(this.image.data.buffer)
  }
}

/** The palette as 256 ready-made pixels. */
function colorRamp() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 1
  const c = canvas.getContext('2d')
  const gradient = c.createLinearGradient(0, 0, 256, 0)
  for (const [at, color] of STOPS) gradient.addColorStop(at, color)
  c.fillStyle = gradient
  c.fillRect(0, 0, 256, 1)
  const ramp = new Uint32Array(c.getImageData(0, 0, 256, 1).data.buffer)
  ramp[0] = 0
  return ramp
}
