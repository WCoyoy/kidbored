import { suite, test, assert } from './harness.js'
import { parseMinutes, MAX_MINUTES } from '../src/shell/duration.js'

suite('duration — valid input', () => {
  test('accepts plain whole minutes', () => {
    assert.equal(parseMinutes('1'), 1)
    assert.equal(parseMinutes('7'), 7)
    assert.equal(parseMinutes('45'), 45)
  })

  test('accepts numbers as well as strings', () => {
    assert.equal(parseMinutes(15), 15)
  })

  test('tolerates surrounding whitespace', () => {
    assert.equal(parseMinutes('  12  '), 12)
  })

  test('rounds fractional minutes to the nearest whole one', () => {
    assert.equal(parseMinutes('2.4'), 2)
    assert.equal(parseMinutes('2.6'), 3)
  })

  test('accepts the boundary values', () => {
    assert.equal(parseMinutes('1'), 1)
    assert.equal(parseMinutes(String(MAX_MINUTES)), MAX_MINUTES)
  })
})

suite('duration — rejected input', () => {
  // Each of these would otherwise start a session on a nonsense timer. The
  // caller keeps its previous good value when it sees null.
  test('rejects empty and whitespace-only input', () => {
    assert.equal(parseMinutes(''), null)
    assert.equal(parseMinutes('   '), null)
  })

  test('rejects nothing-at-all', () => {
    assert.equal(parseMinutes(null), null)
    assert.equal(parseMinutes(undefined), null)
  })

  test('rejects zero and negatives', () => {
    assert.equal(parseMinutes('0'), null, 'zero is the No-limit preset, not a custom length')
    assert.equal(parseMinutes('-5'), null)
    assert.equal(parseMinutes('-0.5'), null)
  })

  test('rejects values that round down to nothing', () => {
    assert.equal(parseMinutes('0.4'), null)
  })

  test('rejects text, even when it starts with digits', () => {
    for (const bad of ['abc', '10abc', '1 2', '1,5', 'ten', '--5', '+5', '.']) {
      assert.equal(parseMinutes(bad), null, `accepted ${JSON.stringify(bad)}`)
    }
  })

  // Number() would happily swallow every one of these.
  test('rejects the sneaky numeric forms', () => {
    for (const bad of ['1e3', '0x10', 'Infinity', '-Infinity', 'NaN']) {
      assert.equal(parseMinutes(bad), null, `accepted ${JSON.stringify(bad)}`)
    }
  })
})

suite('duration — clamping', () => {
  test('caps absurdly long sessions instead of erroring', () => {
    assert.equal(parseMinutes('500'), MAX_MINUTES)
    assert.equal(parseMinutes('999999'), MAX_MINUTES)
  })

  test('honours a custom cap', () => {
    assert.equal(parseMinutes('90', 30), 30)
    assert.equal(parseMinutes('20', 30), 20)
  })

  test('never returns a value above the cap', () => {
    for (let i = 1; i < 400; i += 7) {
      assert.lte(parseMinutes(String(i)), MAX_MINUTES, `${i} escaped the cap`)
    }
  })
})
