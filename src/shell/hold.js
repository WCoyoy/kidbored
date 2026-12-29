/**
 * Press-and-hold gate. Any single-tap unlock gets mashed open within seconds by
 * the exact user we're trying to keep out, so leaving the picture requires a
 * sustained hold that a kid won't produce by accident. Progress is published
 * as --held, 0 to 1, for the stylesheet to fill the button with.
 *
 * Driven by setInterval rather than requestAnimationFrame on purpose: 40Hz
 * looks smooth enough for a two-second fill, and rAF gets starved when the
 * window is occluded or backgrounded - which would leave the parent unable to
 * unlock their own screen.
 */
export function holdToConfirm(button, seconds, onComplete) {
  let timer = 0
  let startedAt = 0

  const paint = (t) => button.style.setProperty('--held', String(t))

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
    timer = window.setInterval(tick, 25)
  }

  const stop = () => {
    window.clearInterval(timer)
    timer = 0
    startedAt = 0
    paint(0)
  }

  // A touch stays captured by the button it started on, so sliding a finger
  // off never sends pointerleave. Check where the finger actually is.
  const slide = (e) => {
    if (!startedAt) return
    const b = button.getBoundingClientRect()
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) stop()
  }

  button.addEventListener('pointerdown', start)
  button.addEventListener('pointermove', slide)
  button.addEventListener('pointerup', stop)
  button.addEventListener('pointerleave', stop)
  button.addEventListener('pointercancel', stop)
}
