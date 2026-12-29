import { suite, test, assert, spy } from './harness.js'
import { Stage } from '../src/render/stage.js'
import { ToddlerMode } from '../src/modes/toddler.js'
import { PreschoolMode, belowPrompt } from '../src/modes/preschool.js'
import { hueForRow } from '../src/modes/mode.js'
import { resolveKey, LETTER_KEYS } from '../src/input/keys.js'

/**
 * Real Stage (so the canvas calls in paint.js are genuinely exercised), fake
 * audio and music (so we can assert on what the kid hears).
 */
function harnessFor(Mode) {
  const audio = { playNote: spy(), thump: spy(), fanfare: spy(), speak: spy(), fadeOut: spy() }
  const music = { press: spy(), improvise: spy() }
  const stage = new Stage(document.createElement('canvas'))
  return { mode: new Mode({ stage, audio, music }), audio, music, stage }
}

const key = (code) => resolveKey(new KeyboardEvent('keydown', { code, key: code.slice(-1) }))
const SPACE = resolveKey(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }))
const letter = (ch) => LETTER_KEYS.find((k) => k.char === ch)

suite('mode — shared helpers', () => {
  test('each keyboard row gets its own colour family', () => {
    const hues = [0, 1, 2, 3].map((r) => hueForRow(r, 0.5))
    assert.equal(new Set(hues).size, 4, 'rows share a hue')
  })

  test('hue shifts across a row but stays near its family', () => {
    assert.lt(hueForRow(0, 0), hueForRow(0, 1), 'no horizontal variation')
    assert.lt(Math.abs(hueForRow(0, 1) - hueForRow(0, 0)), 60, 'rows bleed into each other')
  })

  test('an out-of-range row falls back instead of producing NaN', () => {
    assert.ok(Number.isFinite(hueForRow(99, 0.5)))
  })
})

suite('toddler mode', () => {
  test('a keypress advances the music', () => {
    const { mode, music } = harnessFor(ToddlerMode)
    mode.onKey(key('KeyA'))
    assert.equal(music.press.count(), 1, 'the music did not advance')
  })

  test('the key itself is handed to the music, not a pitch', () => {
    // The press IS the next note of the tune. Playing a separate pitch
    // alongside it, as this used to, just muddies the melody.
    const { mode, music, audio } = harnessFor(ToddlerMode)
    const k = key('KeyL')
    mode.onKey(k)
    assert.equal(music.press.calls[0][0], k)
    assert.equal(audio.playNote.count(), 0, 'a second voice was played over the melody')
  })

  test('space thumps instead of ringing', () => {
    const { mode, audio } = harnessFor(ToddlerMode)
    mode.onKey(SPACE)
    assert.equal(audio.thump.count(), 1)
    assert.equal(audio.playNote.count(), 0, 'space should not also play a note')
  })

  test('celebrates exactly once every 40 presses', () => {
    const { mode, audio } = harnessFor(ToddlerMode)
    for (let i = 0; i < 39; i++) mode.onKey(key('KeyA'))
    assert.equal(audio.fanfare.count(), 0, 'celebrated too early')
    mode.onKey(key('KeyA'))
    assert.equal(audio.fanfare.count(), 1)
    assert.equal(mode.scenes, 1)

    for (let i = 0; i < 40; i++) mode.onKey(key('KeyB'))
    assert.equal(audio.fanfare.count(), 2, 'second scene did not celebrate')
  })

  test('progress runs 0..1 and resets after each celebration', () => {
    const { mode } = harnessFor(ToddlerMode)
    assert.equal(mode.progress, 0)
    for (let i = 0; i < 20; i++) mode.onKey(key('KeyA'))
    assert.close(mode.progress, 0.5, 1e-9)
    for (let i = 0; i < 20; i++) mode.onKey(key('KeyA'))
    assert.equal(mode.progress, 0, 'progress did not wrap')
  })

  test('mouse clicks also paint and count toward the scene', () => {
    const { mode, music } = harnessFor(ToddlerMode)
    const before = mode.presses
    mode.onPointerDown(100, 100)
    assert.equal(mode.presses, before + 1)
    assert.equal(music.improvise.count(), 1)
  })

  test('higher clicks play higher notes', () => {
    // The mouse keeps its own part rather than driving the tune, so this
    // spatial mapping survived the song engine landing.
    const { mode, music } = harnessFor(ToddlerMode)
    mode.onPointerDown(50, mode.ctx.stage.h * 0.9)
    mode.onPointerDown(50, mode.ctx.stage.h * 0.1)
    assert.lt(music.improvise.calls[0][0], music.improvise.calls[1][0], 'vertical pitch mapping inverted')
  })

  test('a click does not shove the melody along', () => {
    const { mode, music } = harnessFor(ToddlerMode)
    mode.onPointerDown(100, 100)
    assert.equal(music.press.count(), 0, 'the mouse and the keyboard are fighting over the tune')
  })

  test('pointer trails are throttled so a fast mouse cannot flood the pool', () => {
    const { mode, stage } = harnessFor(ToddlerMode)
    const before = stage.cursor
    for (let i = 0; i < 500; i++) mode.onPointerMove(i, i, 100)
    assert.lt(stage.cursor - before, 10, 'trail painting was not throttled')
  })

  test('summary reports real counts', () => {
    const { mode } = harnessFor(ToddlerMode)
    for (let i = 0; i < 40; i++) mode.onKey(key('KeyA'))
    assert.match(mode.summary(), /40 presses/)
    assert.match(mode.summary(), /1 garden/, 'singular not handled')
  })

  test('the celebration animation runs without throwing', () => {
    const { mode } = harnessFor(ToddlerMode)
    for (let i = 0; i < 40; i++) mode.onKey(key('KeyA'))
    for (let i = 0; i < 60; i++) mode.update(0.016, performance.now() / 1000)
    assert.ok(true)
  })
})

suite('preschool mode', () => {
  test('always offers a real letter as the target', () => {
    const { mode } = harnessFor(PreschoolMode)
    assert.match(mode.target, /^[A-Z]$/)
  })

  test('never offers the same target twice in a row', () => {
    const { mode } = harnessFor(PreschoolMode)
    for (let i = 0; i < 300; i++) {
      const was = mode.target
      mode.onKey(letter(was))
      assert.ok(mode.target !== was, `repeated ${was} after a correct answer`)
    }
  })

  test('hitting the target scores and celebrates', () => {
    const { mode, audio } = harnessFor(PreschoolMode)
    mode.onKey(letter(mode.target))
    assert.equal(mode.hits, 1)
    assert.equal(audio.fanfare.count(), 1)
  })

  // The stated design rule: there is no way for a four-year-old to lose.
  test('a wrong letter is never punished', () => {
    const { mode, audio, music } = harnessFor(PreschoolMode)
    const wrong = LETTER_KEYS.find((k) => k.char !== mode.target)
    const target = mode.target

    for (let i = 0; i < 25; i++) mode.onKey(wrong)

    assert.equal(mode.hits, 0, 'score moved on a wrong answer')
    assert.equal(audio.fanfare.count(), 0, 'celebrated a wrong answer')
    assert.equal(mode.target, target, 'target changed without being found')
    assert.equal(music.press.count(), 25, 'wrong keys should still make music')
    assert.gt(audio.speak.count(), 0, 'wrong keys should still name their letter')
  })

  test('scoring survives a long wrong-answer streak before the right one', () => {
    const { mode, audio, music } = harnessFor(PreschoolMode)
    const wrong = LETTER_KEYS.find((k) => k.char !== mode.target)
    for (let i = 0; i < 50; i++) mode.onKey(wrong)
    mode.onKey(letter(mode.target))
    assert.equal(mode.hits, 1)
    assert.equal(audio.fanfare.count(), 1)
  })

  test('says the letter and its word when found', () => {
    const { mode, audio } = harnessFor(PreschoolMode)
    const target = mode.target
    mode.onKey(letter(target))
    const spoken = audio.speak.calls.map((c) => c[0]).join(' ')
    assert.match(spoken, new RegExp(`^${target}!`), `expected "${target}! <word>", got ${spoken}`)
    assert.gt(spoken.length, 3, 'no word was spoken alongside the letter')
  })

  test('space is a free action that never counts as an answer', () => {
    const { mode, audio } = harnessFor(PreschoolMode)
    const target = mode.target
    mode.onKey(SPACE)
    assert.equal(mode.hits, 0)
    assert.equal(mode.target, target)
    assert.equal(audio.thump.count(), 1)
  })

  test('progress tracks letters found', () => {
    const { mode } = harnessFor(PreschoolMode)
    for (let i = 0; i < 5; i++) mode.onKey(letter(mode.target))
    assert.close(mode.progress, 0.5, 1e-9)
  })

  test('drawing the prompt each frame does not throw', () => {
    const { mode } = harnessFor(PreschoolMode)
    for (let i = 0; i < 30; i++) mode.update(0.016, i * 0.016)
    assert.ok(true)
  })

  test('re-prompts out loud when the kid stalls', () => {
    const { mode, audio } = harnessFor(PreschoolMode)
    mode.update(0.016, 2)
    assert.equal(audio.speak.count(), 0, 'nagged too soon')
    mode.update(0.016, 30)
    assert.equal(audio.speak.count(), 1, 'never re-prompted')
    assert.match(audio.speak.calls[0][0], /Find the letter/)
  })

  test('summary reports real counts', () => {
    const { mode } = harnessFor(PreschoolMode)
    mode.onKey(letter(mode.target))
    assert.match(mode.summary(), /1 letters found/)
  })
})

suite('preschool mode — room for the prompt', () => {
  test('no key paints in the top fifth, digits and stray keys included', () => {
    const { mode, stage } = harnessFor(PreschoolMode)
    const spawn = spy()
    stage.spawn = spawn
    const codes = ['Digit1', 'Digit5', 'Digit0', 'KeyQ', 'KeyM', 'Comma',
      'Backquote', 'Minus', 'Equal', 'Enter', 'Slash', 'ArrowUp', 'F1', 'F5', 'F12', 'Tab']
    for (const code of codes) {
      spawn.calls.length = 0
      mode.onKey(key(code))
      assert.gt(spawn.calls[0][0].y, stage.h * 0.2, `${code} landed on the prompt`)
    }
  })

  test('the rows move down without changing order or crowding Space', () => {
    const ys = ['Digit1', 'KeyQ', 'KeyA', 'KeyZ'].map((c) => belowPrompt(key(c).y))
    for (let i = 1; i < ys.length; i++) assert.gt(ys[i], ys[i - 1] + 0.1, `row ${i}`)
    assert.close(ys[3], key('KeyZ').y, 1e-9, 'the bottom row moved')
    assert.equal(belowPrompt(SPACE.y), SPACE.y, 'Space moved')
  })
})
