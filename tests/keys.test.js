import { suite, test, assert } from './harness.js'
import { resolveKey, LETTER_KEYS } from '../src/input/keys.js'

const press = (code, extra = {}) =>
  new KeyboardEvent('keydown', { code, key: code.replace(/^Key|^Digit/, ''), ...extra })

const ROWS = [
  ['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0'],
  ['KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP'],
  ['KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL'],
  ['KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM'],
]

suite('keys — things that must produce nothing', () => {
  // A held-down key repeats ~30x/second. If these got through, one leaned-on
  // key would flood the particle pool and the voice allocator.
  test('auto-repeat is ignored', () => {
    assert.equal(resolveKey(press('KeyA', { repeat: true })), null)
  })

  test('bare modifier keys are ignored', () => {
    for (const key of ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']) {
      assert.equal(resolveKey(new KeyboardEvent('keydown', { code: key, key })), null, `${key} leaked`)
    }
  })

  test('modifier combos are ignored so parent shortcuts are not rewarded', () => {
    assert.equal(resolveKey(press('KeyW', { ctrlKey: true })), null, 'Ctrl+W')
    assert.equal(resolveKey(press('KeyQ', { metaKey: true })), null, 'Cmd+Q')
    assert.equal(resolveKey(press('KeyT', { altKey: true })), null, 'Alt+T')
  })

  test('a plain letter still gets through', () => {
    assert.ok(resolveKey(press('KeyA')))
  })
})

suite('keys — spatial honesty', () => {
  test('every mapped key lands on screen', () => {
    for (const row of ROWS) {
      for (const code of row) {
        const k = resolveKey(press(code))
        assert.inRange(k.x, 0, 1, `${code} x`)
        assert.inRange(k.y, 0, 1, `${code} y`)
      }
    }
  })

  test('x increases left-to-right within every row', () => {
    for (const row of ROWS) {
      for (let i = 1; i < row.length; i++) {
        assert.gt(resolveKey(press(row[i])).x, resolveKey(press(row[i - 1])).x, `${row[i]} vs ${row[i - 1]}`)
      }
    }
  })

  test('y increases top-to-bottom across rows', () => {
    for (let r = 1; r < ROWS.length; r++) {
      assert.gt(resolveKey(press(ROWS[r][0])).y, resolveKey(press(ROWS[r - 1][0])).y, `row ${r}`)
    }
  })

  test('neighbouring keys are the same distance apart in every row', () => {
    // Stretching the short rows to fill the width is what put M under P, a
    // full three keys from where the hand is.
    const pitches = ROWS.flatMap((row) => row.slice(1).map((c, i) =>
      resolveKey(press(c)).x - resolveKey(press(row[i])).x))
    for (const p of pitches) assert.close(p, pitches[0], 1e-9, 'a row is stretched')
  })

  test('each row is staggered the way a keyboard is', () => {
    const x = (code) => resolveKey(press(code)).x
    for (const [left, key, right] of [
      ['Digit1', 'KeyQ', 'Digit2'], ['KeyQ', 'KeyA', 'KeyW'],
      ['KeyA', 'KeyZ', 'KeyS'], ['KeyJ', 'KeyM', 'KeyK'],
    ]) {
      assert.gt(x(key), x(left), `${key} is not right of ${left}`)
      assert.lt(x(key), x(right), `${key} is not left of ${right}`)
    }
  })

  test('no key sits close enough to an edge to be cut off', () => {
    // M was centred at 98.9% of the width, so half of it was always missing.
    for (const code of [...ROWS.flat(), 'Comma', 'Period']) {
      assert.inRange(resolveKey(press(code)).x, 0.05, 0.95, code)
    }
  })

  test('comma and period carry on the bottom row after M', () => {
    const [m, comma, period] = ['KeyM', 'Comma', 'Period'].map((c) => resolveKey(press(c)))
    assert.close(comma.x - m.x, period.x - comma.x, 1e-9)
    assert.gt(comma.x, m.x)
    assert.equal(comma.y, m.y)
    assert.equal(period.y, m.y)
    assert.notOk(comma.isLetter, 'a comma must never be offered as a letter')
    assert.gte(comma.noteIndex, m.noteIndex, 'pitch fell moving right')
  })

  test('row index is reported consistently with position', () => {
    ROWS.forEach((row, r) => {
      for (const code of row) assert.equal(resolveKey(press(code)).row, r, code)
    })
  })
})

suite('keys — pitch honesty', () => {
  test('pitch never falls as you move right along a row', () => {
    for (const row of ROWS) {
      for (let i = 1; i < row.length; i++) {
        const [prev, cur] = [resolveKey(press(row[i - 1])), resolveKey(press(row[i]))]
        assert.lte(prev.noteIndex, cur.noteIndex, `${row[i - 1]} -> ${row[i]}`)
      }
    }
  })

  test('higher rows are strictly higher in pitch than the bottom row', () => {
    const bottomMax = Math.max(...ROWS[3].map((c) => resolveKey(press(c)).noteIndex))
    const numberMin = Math.min(...ROWS[0].map((c) => resolveKey(press(c)).noteIndex))
    assert.gt(numberMin, bottomMax, 'number row should sit above the Z row')
  })

  test('note indices stay inside the scale range the engine expects', () => {
    for (const row of ROWS) {
      for (const code of row) assert.inRange(resolveKey(press(code)).noteIndex, 0, 17, code)
    }
  })

  test('the left-hand home key is lower than the right-hand one', () => {
    assert.lt(resolveKey(press('KeyA')).noteIndex, resolveKey(press('KeyL')).noteIndex)
  })
})

suite('keys — special and unmapped keys', () => {
  test('space is flagged and sits low and centre', () => {
    const k = resolveKey(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }))
    assert.ok(k.isSpace)
    assert.equal(k.x, 0.5)
    assert.gt(k.y, resolveKey(press('KeyV')).y + 0.1, 'space is not clear below the letters')
  })

  test('unmapped keys are deterministic', () => {
    const a = resolveKey(press('Backquote'))
    const b = resolveKey(press('Backquote'))
    assert.deepEqual(a, b, 'same key gave two different results')
  })

  test('unmapped keys stay on screen and in range', () => {
    for (const code of ['Backquote', 'Minus', 'Equal', 'BracketLeft', 'Enter', 'ArrowUp', 'F5', 'Slash']) {
      const k = resolveKey(press(code))
      assert.inRange(k.x, 0, 1, `${code} x`)
      assert.inRange(k.y, 0, 1, `${code} y`)
      assert.inRange(k.noteIndex, 0, 17, `${code} note`)
      assert.inRange(k.row, 0, 3, `${code} row`)
    }
  })

  test('different unmapped keys mostly land in different places', () => {
    const codes = ['Backquote','Minus','Equal','BracketLeft','BracketRight','Semicolon','Quote','Comma','Period','Slash']
    const spots = new Set(codes.map((c) => `${resolveKey(press(c)).x.toFixed(3)}`))
    assert.gt(spots.size, codes.length * 0.8, 'hash is clustering keys on top of each other')
  })
})

suite('keys — LETTER_KEYS', () => {
  test('holds all 26 letters, sorted', () => {
    assert.equal(LETTER_KEYS.length, 26)
    assert.equal(LETTER_KEYS.map((k) => k.char).join(''), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
  })

  test('every entry is a letter with a usable note', () => {
    for (const k of LETTER_KEYS) {
      assert.ok(k.isLetter, k.char)
      assert.inRange(k.noteIndex, 0, 17, k.char)
    }
  })
})
