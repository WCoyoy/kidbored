import { steady } from './draw.js'

/** Presses, or visits with the brush, per firefly. */
export const GROUP = 40

/**
 * Every fortieth press leaves a firefly near the middle of that group, so
 * playing left then right leaves a different sky than alternating hands. It is
 * the only trace of the order things were played in.
 */
export class Fireflies {
  /** As fractions of the screen, so they survive a resize. */
  spots = []
  group = { x: 0, y: 0, count: 0 }

  /**
   * Count one press at x, y.
   *
   * @param room the screen (w, h), how big a flower is (unit), the highest a
   *   firefly may go (top, a fraction) and the flower heads to keep clear of
   *   (heads(), only asked for on the fortieth)
   * @param {boolean} [around] all around the middle and further out, for a
   *   picture that fills only part of the sky. Otherwise only above it. A brush
   *   crosses flowers far faster than keys are pressed, so here each dozen
   *   fireflies also takes longer to earn than the last.
   * @returns {boolean} whether a firefly arrived
   */
  remember({ x, y }, { w, h, unit, top, heads }, around = false) {
    const { group } = this
    group.x += x / w
    group.y += y / h
    const i = this.spots.length
    const size = around ? GROUP * (1 + Math.floor(i / 12)) : GROUP
    if (++group.count < size) return false

    const taken = heads()
    let spot
    for (let j = 0; j < 16; j++) {
      const angle = (i + j) * 2.4 + 0.7
      const away = unit * (1.45 + (around ? 9 : 2.9) * steady(i + 92 + j) + j * 0.24)
      const rise = around ? Math.sin(angle) * 0.6 : (1 + Math.sin(angle)) * 0.83
      spot = {
        x: Math.min(0.98, Math.max(0.02, group.x / size + (Math.cos(angle) * away) / w)),
        y: Math.min(0.84, Math.max(top, group.y / size - (rise * away) / h)),
      }
      const gap = (p) => Math.hypot(spot.x * w - p.x, spot.y * h - p.y)
      if (taken.some((p) => gap(p) < 1.24 * unit)) continue
      if (!this.spots.some((p) => gap({ x: p.x * w, y: p.y * h }) < 0.58 * unit)) break
    }
    this.spots.push(spot)
    this.group = { x: 0, y: 0, count: 0 }
    return true
  }
}
