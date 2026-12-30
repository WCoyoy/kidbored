import { suite, test, assert, spy } from './harness.js'
import { Stage } from '../src/render/stage.js'
import { letterShape, parseLetter } from '../src/garden/alphabet.js'
import { PAINTS } from '../src/garden/bouquet.js'
import { LettersMode, swatches } from '../src/modes/letters.js'
import { resolveKey } from '../src/input/keys.js'

const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
const key = (code, k = code.slice(-1)) => resolveKey(new KeyboardEvent('keydown', { code, key: k }))
const SPACE = key('Space', ' ')

function open(letter = 'A') {
  const audio = { thump: spy(), fanfare: spy(), speak: spy() }
  const music = { press: spy(), improvise: spy() }
  const stage = new Stage(document.createElement('canvas'))
  const mode = new LettersMode({ stage, audio, music }, letter)
  stage.show(stage.bouquet, { letter })
  return { stage, mode, audio, music, bouquet: stage.bouquet }
}
const pixels = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
function changed(a, b, by = 8) {
  let n = 0
  for (let i = 0; i < a.length; i += 4) {
    if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) >= by) n++
  }
  return n
}
const fill = (bouquet) => { while (!bouquet.complete) bouquet.grow() }

suite('flower letters — the shapes', () => {
  test('one typed letter is taken, and nothing else', () => {
    assert.equal(parseLetter('a'), 'A')
    assert.equal(parseLetter(' z '), 'Z')
    for (const raw of ['', ' ', '4', 'É', 'AB', '?']) assert.equal(parseLetter(raw), null, `"${raw}"`)
  })

  test('every letter has flowers that do not pile up, and stems to hold them', () => {
    for (const letter of ALPHABET) {
      const { sites, feet } = letterShape(letter)
      assert.inRange(sites.length, 8, 16, letter)
      sites.forEach((p, i) => sites.slice(i + 1).forEach((q) =>
        assert.gte(Math.hypot(p.x - q.x, p.y - q.y), 1, `${letter} has two flowers in one place`)))
      assert.inRange(feet.length, 1, 2, letter)
      for (const x of feet) assert.ok(Number.isFinite(x), `${letter} has no foot`)
    }
  })

  test('every letter fits above the colours', () => {
    const { stage } = open()
    for (const letter of ALPHABET) {
      stage.show(stage.bouquet, { letter })
      const top = swatches(stage.w, stage.h)[0]
      stage.bouquet.shape.sites.forEach((_, i) => {
        const p = stage.bouquet.at(i)
        assert.inRange(p.x, stage.bouquet.unit, stage.w - stage.bouquet.unit, letter)
        assert.inRange(p.y, stage.bouquet.unit * 0.9, top.y - top.r * 2, letter)
      })
    }
  })
})

suite('flower letters — the brush', () => {
  test('one fast sweep opens everything it crosses', () => {
    const ends = (b) => [{ x: 0, y: b.at(5).y }, { x: b.w, y: b.at(5).y }]
    const { bouquet } = open()
    const [from, to] = ends(bouquet)
    bouquet.sweep(from.x, from.y, 1, 0)
    bouquet.sweep(to.x, to.y, 1, 50)
    const once = bouquet.open
    assert.gt(once, 2)

    const slow = open().bouquet
    for (let i = 0; i <= 80; i++) slow.sweep((slow.w * i) / 80, from.y, 1, i * 10)
    assert.equal(slow.open, once, 'speed changed what was painted')
  })

  test('lifting the brush does not paint the gap', () => {
    const { bouquet } = open()
    const y = bouquet.at(5).y
    bouquet.sweep(0, y, 1, 0)
    bouquet.sweep(bouquet.w, y, 1, 1000)
    assert.equal(bouquet.open, 0)
  })

  test('two fingers do not draw a line between them', () => {
    const { bouquet } = open()
    const y = bouquet.at(5).y
    for (let i = 0; i < 6; i++) {
      bouquet.sweep(2, y + i, 1, i * 20)
      bouquet.sweep(bouquet.w - 2, y + i, 2, i * 20 + 10)
    }
    assert.equal(bouquet.open, 0)
  })

  test('a flower counts when the brush enters, not while it stays', () => {
    const { bouquet } = open()
    const { x, y } = bouquet.at(0)
    for (let i = 0; i < 50; i++) bouquet.sweep(x + (i % 2), y, 1, i * 16)
    assert.equal(bouquet.flowers[0].count, 1)

    // A hand trembling right on the edge.
    const edge = bouquet.brushRadius + 0.65 * bouquet.unit
    const before = bouquet.flowers[0].count
    for (let i = 0; i < 50; i++) bouquet.sweep(x, y - edge + (i % 2 ? 2 : -2), 1, 1000 + i * 16)
    assert.lte(bouquet.flowers[0].count, before + 1, 'trembling counted as going back')

    bouquet.sweep(x, 0 - edge * 3, 1, 2000)
    bouquet.sweep(x, y, 1, 2050)
    assert.gt(bouquet.flowers[0].count, before, 'going back did not count')
  })

  test('tapping the same flower counts every tap', () => {
    const { bouquet } = open()
    const { x, y } = bouquet.at(0)
    for (let i = 0; i < 4; i++) bouquet.touch(x, y, i, i * 400)
    assert.equal(bouquet.flowers[0].count, 4)
    assert.lte(bouquet.brushes.size, 3, 'old fingers are never forgotten')

    // A mouse keeps the same id from one click to the next.
    const mouse = open().bouquet
    for (let i = 0; i < 4; i++) mouse.touch(x, y, 1, i * 400)
    assert.equal(mouse.flowers[0].count, 4)
  })

  test('a tap on a flower counts like a sweep, and moves the tune', () => {
    const { bouquet, mode, music } = open()
    const { x, y } = bouquet.at(0)
    mode.onPointerDown(x, y, 1)
    assert.gt(mode.visits, 0)
    assert.equal(mode.visits, bouquet.open)
    assert.equal(music.press.count(), 1)
    assert.equal(music.improvise.count(), 0, 'it was treated as empty sky')
  })

  test('straying into the sky leaves the picture alone', () => {
    const { bouquet, mode, music } = open()
    const was = bouquet.revision
    mode.onPointerMove(3, 3, 0, 1)
    mode.onPointerDown(3, 3, 1)
    assert.equal(bouquet.revision, was)
    assert.equal(music.improvise.count(), 1, 'a tap on the sky got no answer')
  })
})

suite('flower letters — the keyboard', () => {
  test('its own key and Space open flowers until the letter is full', () => {
    const { mode, bouquet, audio } = open('K')
    const total = bouquet.flowers.length
    for (let i = 0; i < total; i++) mode.onKey(i % 2 ? SPACE : key('KeyK'))
    assert.ok(bouquet.complete, 'some presses opened nothing')
    assert.equal(audio.thump.count(), Math.floor(total / 2))
  })

  test('once full, they go round every flower in turn', () => {
    const { mode, bouquet } = open('K')
    for (let i = 0; i < bouquet.flowers.length * 3; i++) mode.onKey(SPACE)
    for (const f of bouquet.flowers) assert.equal(f.count, 3)
  })

  test('every other key plays, and leaves a sparkle where it sits', () => {
    const { mode, bouquet, music, stage } = open('A')
    stage.scene.flush()
    const before = pixels(bouquet.canvas)
    const codes = ['KeyQ', 'KeyM', 'Digit7', 'Numpad5', 'Enter', 'F3']
    for (const code of codes) mode.onKey(key(code))
    assert.equal(bouquet.open, 0, 'another letter grew this one')
    assert.equal(music.press.count(), codes.length, 'a key was silent')
    assert.equal(bouquet.sparks.size, codes.length)
    assert.close(bouquet.sparks.get('KeyM').x, key('KeyM').x, 1e-9)
    stage.scene.flush()
    assert.gt(changed(before, pixels(bouquet.canvas)), codes.length * 10, 'the sparkles cannot be seen')
  })
})

suite('flower letters — finishing, and after', () => {
  test('the last flower is celebrated once, and says the letter', () => {
    const { mode, bouquet, audio } = open('B')
    for (let i = 0; i < bouquet.flowers.length - 1; i++) mode.onKey(SPACE)
    assert.equal(audio.fanfare.count(), 0)
    mode.onKey(SPACE)
    assert.equal(audio.fanfare.count(), 1)
    assert.match(audio.speak.calls[0][0], /^B/)
    for (let i = 0; i < 30; i++) mode.onKey(SPACE)
    assert.equal(audio.fanfare.count(), 1, 'it went on celebrating')
    assert.equal(audio.speak.count(), 1)
  })

  test('the finished letter has a gold star on the ribbon', () => {
    const { bouquet } = open()
    const x = Math.round((bouquet.w / 2) * bouquet.dpr)
    const y = Math.round((bouquet.top + 10.1 * bouquet.unit) * bouquet.dpr)
    const knot = () => bouquet.sky.getContext('2d').getImageData(x, y, 1, 1).data
    assert.lt(knot()[1], 160, 'the star was there from the start')
    fill(bouquet)
    assert.gt(knot()[1], 190, 'no star')
  })

  test('petals keep their colour, and the brush only colours new ones', () => {
    const { bouquet, mode, stage } = open()
    mode.onKey(SPACE)
    const first = bouquet.flowers.find(Boolean)
    const { color } = first
    const mint = swatches(stage.w, stage.h)[3]
    mode.onPointerDown(mint.x, mint.y, 1)
    assert.equal(bouquet.paintIndex, 3)
    fill(bouquet)
    bouquet.grow()
    assert.equal(bouquet.flowers.find(Boolean).color, color)
    for (const f of bouquet.flowers.slice(1)) assert.ok(PAINTS[3].colors.includes(f.color), f.color)
  })

  test('sweeping across the colours does not pick one', () => {
    const { bouquet, mode, stage } = open()
    for (const s of swatches(stage.w, stage.h)) mode.onPointerMove(s.x, s.y, 0, 1)
    assert.equal(bouquet.paintIndex, 0)
  })

  test('going back to one place lights it more than the rest', () => {
    const { bouquet, stage } = open('I')
    fill(bouquet)
    const { x, y } = bouquet.at(0)
    for (let i = 0; i < 30; i++) bouquet.touch(x, y, 1, i * 50)
    stage.scene.flush()
    const at = (i) => {
      const p = bouquet.at(i)
      const { canvas } = bouquet.glow
      return canvas.getContext('2d').getImageData(
        Math.floor((p.x / bouquet.w) * canvas.width), Math.floor((p.y / bouquet.h) * canvas.height), 1, 1).data
    }
    const far = bouquet.flowers.length - 1
    assert.gt(at(0)[3], at(far)[3] + 60, 'the favourite does not stand out')
  })

  test('long play keeps leaving something: fireflies, ever more slowly', () => {
    const { bouquet } = open()
    const after = (n) => { for (let i = 0; i < n; i++) bouquet.grow(); return bouquet.fireflies.length }
    assert.equal(after(39), 0)
    assert.equal(after(1), 1)
    assert.equal(after(440), 12)
    assert.equal(after(40), 12, 'the thirteenth came as easily as the first')
    assert.equal(after(40), 13)
    for (const p of bouquet.fireflies) {
      bouquet.shape.sites.forEach((_, i) => {
        const q = bouquet.at(i)
        assert.gt(Math.hypot(p.x * bouquet.w - q.x, p.y * bouquet.h - q.y), bouquet.unit * 0.6, 'one hides a face')
      })
    }
  })

  test('an opening flower goes on to full size by itself', () => {
    const { bouquet } = open()
    const now = performance.now()
    bouquet.grow(now)
    bouquet.frame(now + 20)
    const opening = pixels(bouquet.canvas)
    bouquet.frame(now + 1000)
    assert.gt(changed(opening, pixels(bouquet.canvas)), 50, 'it stopped half open')
  })

  test('the picture stays still when the child stops', () => {
    const { bouquet } = open()
    fill(bouquet)
    bouquet.frame(performance.now() + 1000, true)
    const rest = pixels(bouquet.canvas)
    bouquet.frame(performance.now() + 5000)
    assert.equal(changed(rest, pixels(bouquet.canvas), 1), 0)
    assert.notOk(bouquet.changed, 'it is repainting for nothing')
  })
})

suite('flower letters — the picture', () => {
  test('saved early, it leaves out the guide, and play carries on with it', () => {
    const { bouquet, stage } = open()
    stage.scene.flush()
    const playing = pixels(stage.keep)
    const saved = pixels(stage.picture())
    assert.gt(changed(playing, saved), 1000, 'the guide is in the picture')
    bouquet.frame(performance.now())
    assert.equal(changed(playing, pixels(stage.keep), 1), 0, 'the guide never came back')
  })

  test('the colours and the brush are never in it', () => {
    const { mode, stage } = open()
    const before = pixels(stage.picture())
    mode.drawOver(stage.ctx, { x: 200, y: 200, touch: false })
    assert.equal(changed(before, pixels(stage.picture()), 1), 0)
  })

  test('the brush leaves the face under it readable, and its ring shows on the colours', () => {
    const { mode, stage } = open()
    const c = stage.ctx
    const d = stage.dpr
    const at = (x, y, r = 2) => {
      const { data } = c.getImageData(Math.round((x - r) * d), Math.round((y - r) * d), Math.round(r * 2 * d), Math.round(r * 2 * d))
      let min = 255
      let max = 0
      for (let i = 0; i < data.length; i += 4) {
        min = Math.min(min, data[i])
        max = Math.max(max, data[i])
      }
      return { min, max }
    }
    // Ink on yellow, like a smile, right under the middle of the brush.
    c.fillStyle = '#ffda69'
    c.fillRect(100, 100, 40, 40)
    c.fillStyle = '#241e44'
    c.fillRect(119, 119, 2, 2)
    mode.drawBrush(c, { x: 120, y: 120, touch: false })
    const { min, max } = at(120, 120, 3)
    assert.gt(max - min, 80, 'the light washed the face out')

    c.fillStyle = '#fff9ec'
    c.fillRect(0, 0, stage.w, stage.h)
    mode.drawBrush(c, { x: 200, y: 200, touch: false })
    assert.lt(at(200 + mode.bouquet.brushRadius, 200, 6).min, 180, 'the ring cannot be seen on cream')

    c.fillStyle = '#fff9ec'
    c.fillRect(0, 0, stage.w, stage.h)
    mode.drawBrush(c, { x: 200, y: 200, touch: true })
    assert.gt(at(200 + mode.bouquet.brushRadius, 200, 6).min, 240, 'a finger got a ring')
  })

  test('it says how far they got', () => {
    const { mode, bouquet } = open('L')
    mode.onKey(SPACE)
    assert.match(mode.summary(), /L · 1 of 8/)
    fill(bouquet)
    assert.match(mode.summary(), /L, in bloom/)
  })

  test('changing activity starts clean, and never looks already saved', () => {
    const { stage, bouquet } = open()
    fill(bouquet)
    const was = stage.revision
    stage.show(stage.garden, { letters: false })
    assert.gt(stage.revision, was)
    assert.equal(changed(pixels(stage.keep), pixels(stage.garden.sky), 3), 0, 'the letter is still showing')
    const garden = stage.revision
    stage.show(stage.bouquet, { letter: 'Q' })
    assert.gt(stage.revision, garden)
    assert.equal(bouquet.open, 0)
  })

  test('progress fills with the letter, then laps', () => {
    const { mode, bouquet } = open('L')
    assert.equal(mode.progress, 0)
    for (let i = 0; i < 4; i++) mode.onKey(SPACE)
    assert.close(mode.progress, 4 / bouquet.flowers.length, 1e-9)
    for (let i = 0; i < 200; i++) {
      mode.onKey(SPACE)
      assert.inRange(mode.progress, 0, 1)
    }
  })

  test('a brush crossing many flowers does not play a note for each', () => {
    const { mode, bouquet, music } = open()
    for (let i = 0; i < 12; i++) {
      const { x, y } = bouquet.at(i)
      mode.onPointerMove(x, y, 0, 1)
    }
    assert.inRange(music.press.count(), 1, 3)
  })
})
