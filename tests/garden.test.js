import { suite, test, assert } from './harness.js'
import { Garden } from '../src/garden/garden.js'
import { spaceSpot, LAST_MARK } from '../src/garden/space.js'
import { resolveKey } from '../src/input/keys.js'

const W = 900
const H = 560
const LETTERS = 'QWERTYUIOPASDFGHJKLZXCVBNM'.split('')

const key = (code) => resolveKey(new KeyboardEvent('keydown', { code, key: code.slice(-1) }))
const K = (ch) => key(/\d/.test(ch) ? `Digit${ch}` : `Key${ch}`)
const SPACE = key('Space')

function makeGarden({ letters = false, w = W, h = H } = {}) {
  const g = new Garden(document.createElement('canvas'))
  g.reset({ letters })
  g.resize(w, h, 1)
  return g
}
const play = (g, ch, times = 1) => {
  let spot
  for (let i = 0; i < times; i++) spot = g.press(K(ch))
  return spot
}
const pixels = (g, x = 0, y = 0, w = g.w, h = g.h) => g.c.getImageData(Math.round(x), Math.round(y), Math.round(w), Math.round(h)).data
const differing = (a, b, by = 8) => {
  let n = 0
  for (let i = 0; i < a.length; i += 4) {
    if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) >= by) n++
  }
  return n
}
/** The biggest difference between two pictures, averaged over 6px squares. */
const patchGap = (a, b, width, size = 6) => {
  const sums = new Map()
  for (let i = 0; i < a.length; i += 4) {
    const px = i / 4
    const at = Math.floor((px % width) / size) + Math.floor(px / width / size) * 1000
    const sum = sums.get(at) ?? [0, 0, 0]
    for (let k = 0; k < 3; k++) sum[k] += a[i + k] - b[i + k]
    sums.set(at, sum)
  }
  return Math.max(...[...sums.values()].flat().map(Math.abs)) / (size * size)
}
/** Average colour of the glow in a strip just left of a flower. */
const beside = (g, spot) => {
  g.flush()
  const d = pixels(g, spot.x - g.unit * 1.25, spot.y - g.unit * 0.6, g.unit * 0.25, g.unit)
  const sum = [0, 0, 0]
  for (let i = 0; i < d.length; i++) if (i % 4 < 3) sum[i % 4] += d[i]
  return sum.map((v) => v / (d.length / 4))
}
/** Amber has more green than blue; pink and violet have more blue. */
const warmth = ([, g, b]) => g - b

suite('garden — one plant per key', () => {
  test('a key always grows the same flower in the same place', () => {
    const g = makeGarden()
    const first = play(g, 'F')
    play(g, 'J', 5)
    const again = play(g, 'F')
    assert.equal(again.x, first.x)
    assert.equal(again.y, first.y)
    assert.equal(again.hue, first.hue)
    assert.equal(g.plants.size, 2, 'a repeat planted a second flower')

    const other = makeGarden()
    play(other, 'J', 5)
    play(other, 'F', 2)
    g.flush()
    other.flush()
    assert.equal(differing(pixels(g), pixels(other)), 0, 'order alone changed how it looks')
  })

  test('the very first tap already gives a whole flower', () => {
    const g = makeGarden()
    const empty = pixels(g)
    play(g, 'F')
    g.flush()
    assert.gt(differing(pixels(g), empty), g.unit * g.unit * 0.5, 'one tap made next to nothing')
  })

  test('it keeps growing, and playing elsewhere never shrinks it', () => {
    const g = makeGarden()
    let was = play(g, 'F').r
    for (let i = 0; i < 200; i++) {
      const { r } = play(g, 'F')
      assert.gt(r, was, `press ${i + 2} did not grow it`)
      was = r
    }
    play(g, 'L', 500)
    assert.gt(play(g, 'F').r, was)
  })

  test('letters are written on the flowers only when asked', () => {
    const label = (letters, ch) => {
      const g = makeGarden({ letters })
      play(g, ch)
      return [...g.plants.values()][0].label
    }
    assert.equal(label(true, 'F'), 'F')
    assert.equal(label(true, '5'), '', 'a digit is not a letter to find')
    assert.equal(label(false, 'F'), '')
  })

  test('fully grown flowers stay clear of the letter prompt and the edges', () => {
    for (const [w, h] of [[1440, 900], [1024, 640]]) {
      const g = makeGarden({ letters: true, w, h })
      const down = (y) => 0.276 + ((y - 0.156) / 0.596) * 0.476
      for (const ch of [...'1234567890', ...LETTERS]) {
        const k = K(ch)
        let spot
        for (let i = 0; i < 300; i++) spot = g.press(k, down(k.y))
        assert.gt(spot.y - spot.r, h * 0.19, `${ch} grew into the prompt`)
        assert.inRange(spot.x, spot.r * 0.9, w - spot.r * 0.9, `${ch} grew off the side`)
      }
    }
  })
})

suite('garden — it never stops answering', () => {
  test('a single press still shows after eight minutes of play', () => {
    const g = makeGarden()
    for (let i = 0; i < 1440; i++) play(g, LETTERS[i % 26])
    g.flush()
    for (const ch of ['Q', 'G', 'M']) {
      const before = pixels(g)
      play(g, ch)
      g.flush()
      assert.gt(differing(pixels(g), before, 3), 15, `${ch} changed nothing you could see`)
    }
  })

  test('playing one side leaves a different picture from playing the other', () => {
    const paint = (favourites) => {
      const g = makeGarden()
      for (const ch of LETTERS) play(g, ch)
      for (let i = 0; i < 180; i++) play(g, favourites[i % 3])
      return [beside(g, play(g, 'S')), beside(g, play(g, 'K'))].map(warmth)
    }
    const [leftS, leftK] = paint('ASD')
    const [rightS, rightK] = paint('JKL')
    assert.gt(leftS, leftK + 30, 'the left hand did not light up the left')
    assert.gt(rightK, rightS + 30, 'the right hand did not light up the right')
  })
})

suite('garden — favourites settle at pink', () => {
  test('an old favourite cools to pink and then stays exactly there', () => {
    const g = makeGarden()
    const f = play(g, 'F', 60)
    const amber = beside(g, f)
    play(g, 'L', 150)
    const at150 = beside(g, f)
    play(g, 'L', 450)
    const at600 = beside(g, f)
    const l = beside(g, play(g, 'L'))

    assert.gt(warmth(amber), 10, `never reached amber: ${amber.map(Math.round)}`)
    assert.lt(warmth(at600), -20, 'the old favourite is still amber')
    for (let i = 0; i < 3; i++) assert.close(at600[i], at150[i], 1.5, 'it went on fading')
    // Violet, where it used to end up, measures about 120 red.
    assert.gt(at600[0], 160, `faded past pink: ${at600.map(Math.round)}`)
    assert.gt(warmth(l), warmth(at600) + 30, 'the new favourite does not stand out')
  })

  test('playing it again brings back the gold', () => {
    const g = makeGarden()
    const f = play(g, 'F', 60)
    play(g, 'L', 300)
    const cooled = warmth(beside(g, f))
    play(g, 'F', 300)
    assert.gt(warmth(beside(g, f)), cooled + 40)
  })

  test('a few taps at the start are not remembered as a favourite', () => {
    const elsewhere = LETTERS.filter((ch) => !'QWAS'.includes(ch))
    const spread = (g) => { for (let i = 0; i < 1300; i++) play(g, elsewhere[i % elsewhere.length]) }
    const red = (order) => {
      const g = makeGarden()
      let spot
      for (const step of order) {
        if (step === 'spread') spread(g)
        else spot = play(g, 'Q', step)
      }
      return beside(g, spot)[0]
    }
    const early = red([20, 'spread'])
    const late60 = red(['spread', 60])
    assert.lt(early, late60 - 25, '20 early taps glow like 60 late ones')
  })
})

suite('garden — the glow may wait, the flower may not', () => {
  test('a repeat shows on the next frame, and the light follows within 160ms', () => {
    const g = makeGarden()
    play(g, 'F', 20)
    g.frame(1000)
    const lit = [...g.glow.ctx.getImageData(0, 0, g.glow.cols, g.glow.rows).data].join()
    const glowNow = () => [...g.glow.ctx.getImageData(0, 0, g.glow.cols, g.glow.rows).data].join()
    const before = pixels(g)

    play(g, 'F', 3)
    g.frame(1016)
    assert.gt(differing(pixels(g), before, 3), 5, 'the flower waited for the light')
    assert.ok(glowNow() === lit, 'the light was redrawn on every press')

    // And with nothing more pressed, it still arrives.
    g.frame(1100)
    assert.ok(glowNow() === lit)
    g.frame(1165)
    assert.ok(glowNow() !== lit, 'the last press never lit up')
  })

  test('repainting one plant looks the same as repainting everything', () => {
    const g = makeGarden()
    for (let i = 0; i < 300; i++) play(g, LETTERS[(i * 7) % 26])
    for (let i = 0; i < 40; i++) g.trail(40 + i * 20, 200 + (i % 7) * 20)
    g.frame(1000)
    play(g, 'G')
    // The light is not due yet, so this takes the one-plant path...
    g.frame(1010)
    const partial = pixels(g)
    // ...and this repaints the lot with the same light.
    g.paint([...g.plants.values()].map((p) => g.place(p)).sort((a, b) => a.y - b.y))
    // Without a graphics chip Chrome smooths an outline a little differently
    // when the clip cuts through it, so compare small patches, not pixels.
    assert.lt(patchGap(pixels(g), partial, W), 8, 'the edge of the repaint shows')
  })

  test('nothing is redrawn when nothing has happened', () => {
    const g = makeGarden()
    play(g, 'F', 5)
    g.flush()
    let paints = 0
    const paint = g.paint
    g.paint = (...a) => { paints++; paint.apply(g, a) }
    for (let t = 5000; t < 9000; t += 16) g.frame(performance.now() + t)
    assert.equal(paints, 0)
  })
})

suite('garden — fireflies', () => {
  test('one for every forty presses, Space and the mouse included', () => {
    const g = makeGarden()
    play(g, 'F', 20)
    for (let i = 0; i < 10; i++) g.press(SPACE)
    for (let i = 0; i < 9; i++) g.click(100 + i * 10, 100)
    assert.equal(g.fireflies.length, 0)
    play(g, 'F')
    assert.equal(g.fireflies.length, 1)
    play(g, 'F', 400)
    assert.equal(g.fireflies.length, 11)
  })

  test('they show how play moved, though the flowers end up the same', () => {
    const inRuns = makeGarden()
    play(inRuns, 'A', 40)
    play(inRuns, 'L', 40)
    const alternating = makeGarden()
    for (let i = 0; i < 40; i++) {
      play(alternating, 'A')
      play(alternating, 'L')
    }
    const sizes = (g) => ['KeyA', 'KeyL'].map((c) => g.place(g.plants.get(c)).r)
    assert.deepEqual(sizes(inRuns), sizes(alternating))
    const gap = (g) => Math.abs(g.fireflies[0].x - g.fireflies[1].x)
    assert.gt(gap(inRuns), gap(alternating) + 0.2)
  })

  test('they stay on screen and out of the prompt', () => {
    const g = makeGarden({ letters: true })
    for (let i = 0; i < 4000; i++) play(g, '1Q0PM'[i % 5])
    assert.equal(g.fireflies.length, 100)
    for (const p of g.fireflies) {
      assert.inRange(p.x, 0.02, 0.98)
      assert.inRange(p.y, 0.21, 0.84)
    }
  })
})

suite('garden — the mouse', () => {
  test('a click plants a flower where it landed', () => {
    const g = makeGarden()
    const empty = pixels(g, 280, 180, 40, 40)
    const spot = g.click(300, 200)
    g.flush()
    assert.equal(spot.x, 300)
    assert.gt(differing(pixels(g, 280, 180, 40, 40), empty), 300)
  })

  test('drawing with the mouse alone makes a picture worth saving', () => {
    const g = makeGarden()
    const { revision } = g
    g.trail(60, 60)
    assert.gt(g.revision, revision)
  })

  test('the oldest trail mark survives thousands more', () => {
    const g = makeGarden()
    g.trail(60, 60)
    g.flush()
    const first = pixels(g, 50, 50, 20, 20)
    for (let i = 0; i < 3000; i++) g.trail(200 + (i * 37) % 600, 200 + (i * 91) % 200)
    g.flush()
    assert.equal(differing(pixels(g, 50, 50, 20, 20), first), 0)
  })

  test('clicking a thousand times does not add a thousand plants to redraw', () => {
    const g = makeGarden()
    for (let i = 0; i < 1000; i++) g.click((i * 37) % W, (i * 91) % H)
    assert.equal(g.plants.size, 0)
  })
})

suite('garden — Space, the widest key', () => {
  const hit = (g, times = 1) => {
    for (let i = 0; i < times; i++) g.press(SPACE)
    g.flush()
  }

  test('a thousand presses never burn out to white', () => {
    const g = makeGarden()
    hit(g, 1000)
    const d = pixels(g, 0, H * 0.75, W, H * 0.25)
    let white = 0
    for (let i = 0; i < d.length; i += 4) if (Math.min(d[i], d[i + 1], d[i + 2]) > 235) white++
    assert.equal(white, 0, 'Space is burning out again')
  })

  test('the big star looks the same after the first press and the five hundredth', () => {
    const g = makeGarden()
    hit(g)
    // Its forehead: no face, no outline, nothing see-through.
    const at = () => [...pixels(g, W / 2, H * 0.908 - spaceSpot(1, W, H).r * 0.4, 2, 2)]
    const before = at()
    assert.gt(before[0], 200, 'sampled the sky, not the star')
    hit(g, 499)
    assert.deepEqual(at(), before)
  })

  test('the stars spread out to both sides in pairs', () => {
    const xs = [2, 3, 4, 5, 18, 19].map((n) => spaceSpot(n, W, H).x / W)
    assert.gt(xs[0], 0.5)
    assert.lt(xs[1], 0.5)
    assert.gt(xs[2], xs[0])
    assert.lt(xs[3], xs[1])
    assert.gt(xs[4], 0.9)
    assert.lt(xs[5], 0.1)
  })

  test('every mark stays on screen and below the letters', () => {
    const bottomRow = key('KeyV').y
    for (let n = 1; n <= LAST_MARK; n++) {
      const p = spaceSpot(n, 1440, 900)
      assert.inRange(p.x - p.r, 0, 1440, `press ${n}`)
      assert.inRange(p.x + p.r, 0, 1440, `press ${n}`)
      assert.gt(p.y - p.r, (bottomRow + 0.055) * 900, `press ${n} is up among the letters`)
      assert.lt(p.y + p.r, 900, `press ${n} is off the bottom`)
    }
  })

  test('its light goes on growing after the marks run out', () => {
    const g = makeGarden()
    hit(g, LAST_MARK)
    const before = pixels(g)
    hit(g, 60)
    assert.gt(differing(pixels(g), before, 2), 500, 'Space went quiet')
  })

  test('and leaves the letters\u2019 heat map alone', () => {
    const g = makeGarden()
    play(g, 'T', 30)
    const { peak, total } = g.glow
    hit(g, 300)
    assert.equal(g.glow.peak, peak)
    assert.equal(g.glow.total, total)
  })
})

suite('garden — starting over', () => {
  test('reset gives back the empty sky', () => {
    const g = makeGarden()
    const empty = pixels(g)
    play(g, 'F', 90)
    g.press(SPACE)
    g.click(200, 200)
    g.trail(400, 100)
    const { revision } = g
    g.reset()
    assert.equal(differing(pixels(g), empty, 1), 0, 'the last picture shows through')
    assert.gt(g.revision, revision, 'a new picture must be savable')
    play(g, 'F', 39)
    assert.equal(g.fireflies.length, 0, 'the old group of forty carried over')
  })
})
