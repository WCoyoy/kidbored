const CIRCUMFERENCE = 2 * Math.PI * 44

/**
 * Press-and-hold gate. Any single-tap unlock gets mashed open within seconds by
 * the exact user we're trying to keep out, so the end screen requires a
 * sustained hold that a kid won't produce by accident.
 *
 * Driven by setInterval rather than requestAnimationFrame on purpose: the ring
 * is already smoothed by a CSS transition, so 25Hz is plenty, and rAF gets
 * starved when the window is occluded or backgrounded - which would leave the
 * parent unable to unlock their own screen.
 */
export function holdToConfirm(button, seconds, onComplete) {
  const fill = button.querySelector('.fill')
  let timer = 0
  let startedAt = 0

  const paint = (t) => {
    if (fill) fill.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - t))
  }

  const tick = () => {
    const t = Math.min((performance.now() - startedAt) / (seconds * 1000), 1)
    paint(t)
    if (t >= 1) {
      stop()
      onComplete()
    }
  }

  const start = (e) => {
    e.preventDefault()
    if (startedAt) return
    startedAt = performance.now()
    timer = window.setInterval(tick, 40)
  }

  const stop = () => {
    window.clearInterval(timer)
    timer = 0
    startedAt = 0
    paint(0)
  }

  button.addEventListener('pointerdown', start)
  button.addEventListener('pointerup', stop)
  button.addEventListener('pointerleave', stop)
  button.addEventListener('pointercancel', stop)
}
