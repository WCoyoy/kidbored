/** Soft glowing blob, permanently added to the keep layer. */
export function stampBloom(stage, x, y, hue, r) {
  const c = stage.kctx
  c.save()
  c.globalCompositeOperation = 'lighter'

  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `hsla(${hue} 92% 72% / 0.55)`)
  g.addColorStop(0.45, `hsla(${hue} 88% 56% / 0.22)`)
  g.addColorStop(1, `hsla(${hue} 85% 45% / 0)`)
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()

  // A few petals so the accumulated scene reads as a garden, not just dots.
  const petals = 5 + Math.floor(Math.random() * 3)
  const spin = Math.random() * Math.PI * 2
  for (let i = 0; i < petals; i++) {
    const a = spin + (i / petals) * Math.PI * 2
    const pr = r * (0.2 + Math.random() * 0.14)
    const px = x + Math.cos(a) * r * 0.42
    const py = y + Math.sin(a) * r * 0.42
    c.beginPath()
    c.fillStyle = `hsla(${hue + i * 4} 95% 68% / 0.3)`
    c.ellipse(px, py, pr, pr * 0.68, a, 0, Math.PI * 2)
    c.fill()
  }

  c.beginPath()
  c.fillStyle = `hsla(${hue + 20} 100% 86% / 0.72)`
  c.arc(x, y, r * 0.14, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

export function stampLetter(stage, x, y, hue, ch, size) {
  const c = stage.kctx
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.translate(x, y)
  c.rotate((Math.random() - 0.5) * 0.4)
  c.font = `900 ${size}px ui-rounded, 'SF Pro Rounded', system-ui, sans-serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = `hsla(${hue} 90% 62% / 0.38)`
  c.fillText(ch, 0, 0)
  c.lineWidth = 2
  c.strokeStyle = `hsla(${hue} 100% 80% / 0.5)`
  c.strokeText(ch, 0, 0)
  c.restore()
}

export function stampTrail(stage, x, y, hue, r) {
  const c = stage.kctx
  c.save()
  c.globalCompositeOperation = 'lighter'
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `hsla(${hue} 95% 70% / 0.17)`)
  g.addColorStop(1, `hsla(${hue} 95% 70% / 0)`)
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
  c.restore()
}
