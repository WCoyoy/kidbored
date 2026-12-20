import { suite, test, assert, spy, delay } from './harness.js'
import { engage, release, keepPointerLocked, onFullscreenExit, supportNote } from '../src/shell/lock.js'
import { holdToConfirm } from '../src/shell/hold.js'

const RING = 2 * Math.PI * 44

function holdButton() {
  const b = document.createElement('button')
  b.innerHTML =
    '<svg viewBox="0 0 100 100">' +
    '<circle class="track" cx="50" cy="50" r="44"></circle>' +
    '<circle class="fill" cx="50" cy="50" r="44"></circle></svg><span>Hold</span>'
  document.body.appendChild(b)
  return b
}

const point = (el, type) => el.dispatchEvent(new PointerEvent(type, { bubbles: true }))

suite('lock — graceful degradation', () => {
  // Without a user gesture every one of these requests is refused. The contract
  // is that the session still starts, windowed, rather than throwing.
  test('engage resolves even when every request is refused', async () => {
    await assert.rejectsNot(async () => {
      const state = await engage(document.createElement('div'))
      assert.ok(state && typeof state === 'object', 'no state returned')
    })
    await release()
  })

  test('engage reports a complete, well-typed state', async () => {
    const state = await engage(document.createElement('div'))
    assert.equal(typeof state.fullscreen, 'boolean')
    assert.equal(typeof state.pointer, 'boolean')
    assert.ok(
      ['none', 'keyboard-api', 'fullscreen-option'].includes(state.keyboard),
      `unexpected keyboard kind: ${state.keyboard}`,
    )
    await release()
  })

  test('release is safe when nothing is locked', async () => {
    await assert.rejectsNot(() => release())
    await assert.rejectsNot(() => release())
  })

  test('listener registration does not throw', () => {
    keepPointerLocked(document.createElement('div'))
    onFullscreenExit(() => {})
    assert.ok(true)
  })
})

suite('lock — what we tell the parent', () => {
  test('always names a real way to lock the machine down', () => {
    assert.match(supportNote(), /kiosk|Guided Access/)
  })

  test('is honest about the keys no website can ever block', () => {
    const hasApi = !!(navigator.keyboard && navigator.keyboard.lock)
    if (hasApi) {
      assert.match(supportNote(), /never be blocked/, 'overclaims the lock in a Chromium browser')
    } else {
      assert.match(supportNote(), /weaker lock/, 'does not warn about the degraded path')
    }
  })

  test('is a single readable sentence pair, not a wall of text', () => {
    assert.inRange(supportNote().length, 60, 400)
  })
})

suite('hold-to-unlock — the child-resistance gate', () => {
  test('a released hold can be restarted and still completes', async () => {
    const done = spy()
    const b = holdButton()
    holdToConfirm(b, 0.1, done)
    point(b, 'pointerdown')
    await delay(40)
    point(b, 'pointerup')
    assert.equal(done.count(), 0)

    point(b, 'pointerdown')
    await delay(500)
    assert.equal(done.count(), 1, 'the gate jammed after one cancelled attempt')
    b.remove()
  })

  test('fires after a sustained hold', async () => {
    const done = spy()
    const b = holdButton()
    holdToConfirm(b, 0.05, done)
    point(b, 'pointerdown')
    await delay(400)
    assert.equal(done.count(), 1, 'a full hold did not unlock')
    b.remove()
  })

  // These must not pass vacuously: if the hold never started at all, "did not
  // unlock" would be trivially true. So each one first proves the ring was
  // genuinely filling, then cancels it.
  test('does NOT fire on a quick tap', async () => {
    const done = spy()
    const b = holdButton()
    const ring = b.querySelector('.fill')
    holdToConfirm(b, 5, done)

    point(b, 'pointerdown')
    await delay(200)
    assert.lt(parseFloat(ring.style.strokeDashoffset), RING, 'the hold never actually started')

    point(b, 'pointerup')
    await delay(400)
    assert.equal(done.count(), 0, 'a tap unlocked the screen')
    b.remove()
  })

  test('cancels if the pointer slides off the button', async () => {
    const done = spy()
    const b = holdButton()
    const ring = b.querySelector('.fill')
    holdToConfirm(b, 5, done)

    point(b, 'pointerdown')
    await delay(200)
    assert.lt(parseFloat(ring.style.strokeDashoffset), RING, 'the hold never actually started')

    point(b, 'pointerleave')
    await delay(400)
    assert.equal(done.count(), 0, 'sliding off still unlocked')
    b.remove()
  })

  test('mashing the button cannot stack timers into an early unlock', async () => {
    const done = spy()
    const b = holdButton()
    holdToConfirm(b, 0.05, done)
    for (let i = 0; i < 20; i++) point(b, 'pointerdown')
    await delay(400)
    assert.equal(done.count(), 1, 'repeated presses fired the callback more than once')
    b.remove()
  })

  test('resets its progress ring after completing', async () => {
    const done = spy()
    const b = holdButton()
    holdToConfirm(b, 0.05, done)
    point(b, 'pointerdown')
    await delay(400)
    const offset = parseFloat(b.querySelector('.fill').style.strokeDashoffset)
    assert.close(offset, RING, 0.01, 'progress ring was left filled')
    b.remove()
  })

  test('a cancelled hold rewinds the ring to empty', async () => {
    const done = spy()
    const b = holdButton()
    holdToConfirm(b, 5, done)
    point(b, 'pointerdown')
    await delay(200)
    point(b, 'pointerup')
    const offset = parseFloat(b.querySelector('.fill').style.strokeDashoffset)
    assert.close(offset, RING, 0.01, 'ring kept partial progress after release')
    b.remove()
  })
})
