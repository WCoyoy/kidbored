import { suite, test, assert, spy, delay } from './harness.js'
import { engage, release, releasePointer, keepPointerLocked, onFullscreenExit, supportNote } from '../src/shell/lock.js'
import { holdToConfirm } from '../src/shell/hold.js'
import { wirePause } from '../src/shell/pause.js'

/** How full the button is, 0 to 1. */
const held = (b) => Number(b.style.getPropertyValue('--held'))

function holdButton() {
  const b = document.createElement('button')
  b.textContent = 'Hold'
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
  // unlock" would be trivially true. So each one first proves the button was
  // genuinely filling, then cancels it.
  test('does NOT fire on a quick tap', async () => {
    const done = spy()
    const b = holdButton()
    holdToConfirm(b, 5, done)

    point(b, 'pointerdown')
    await delay(200)
    assert.gt(held(b), 0, 'the hold never actually started')

    point(b, 'pointerup')
    await delay(400)
    assert.equal(done.count(), 0, 'a tap unlocked the screen')
    b.remove()
  })

  test('cancels if the pointer slides off the button', async () => {
    const done = spy()
    const b = holdButton()
    holdToConfirm(b, 5, done)

    point(b, 'pointerdown')
    await delay(200)
    assert.gt(held(b), 0, 'the hold never actually started')

    point(b, 'pointerleave')
    await delay(400)
    assert.equal(done.count(), 0, 'sliding off still unlocked')
    b.remove()
  })

  test('cancels when a finger slides off, which sends no pointerleave', async () => {
    const done = spy()
    const b = holdButton()
    holdToConfirm(b, 5, done)
    const box = b.getBoundingClientRect()
    const move = (x) => b.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, pointerType: 'touch', clientX: x, clientY: box.top + box.height / 2,
    }))

    point(b, 'pointerdown')
    await delay(120)
    move(box.left + box.width / 2)
    assert.gt(held(b), 0, 'a wobble inside the button cancelled it')
    move(box.right + 30)
    await delay(120)
    assert.equal(held(b), 0, 'the hold carried on without the finger')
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

  test('resets its progress after completing', async () => {
    const done = spy()
    const b = holdButton()
    holdToConfirm(b, 0.05, done)
    point(b, 'pointerdown')
    await delay(400)
    assert.equal(held(b), 0, 'progress was left filled')
    b.remove()
  })

  test('a cancelled hold empties the button', async () => {
    const done = spy()
    const b = holdButton()
    holdToConfirm(b, 5, done)
    point(b, 'pointerdown')
    await delay(200)
    point(b, 'pointerup')
    assert.equal(held(b), 0, 'the button kept partial progress after release')
    b.remove()
  })
})

function pauseScreen() {
  const root = document.createElement('section')
  root.innerHTML =
    '<div class="panel" data-panel>' +
    '<button class="go" data-action="continue">Keep playing</button>' +
    '<button class="hold" data-action="restart">' +
    '<span>Hold to start over</span></button>' +
    '<button class="hold" data-action="menu">' +
    '<span>Hold for the menu</span></button></div>'
  document.body.appendChild(root)
  return root
}

suite('pause screen — kid-proofing', () => {
  test('Keep playing resumes on a single click', () => {
    const root = pauseScreen()
    const onContinue = spy()
    wirePause(root, { onContinue, onRestart: spy(), onMenu: spy() })

    root.querySelector('[data-action="continue"]').click()
    assert.equal(onContinue.count(), 1)
    root.remove()
  })

  // The whole point of the gate: a mashing toddler must not be able to wipe
  // the picture they just made.
  test('tapping Start over does NOT restart', async () => {
    const root = pauseScreen()
    const onRestart = spy()
    wirePause(root, { onContinue: spy(), onRestart, onMenu: spy(), holdSeconds: 5 })

    const btn = root.querySelector('[data-action="restart"]')
    for (let i = 0; i < 15; i++) {
      btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      btn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
      // A real click too: synthetic pointer events do not synthesise one, so
      // without this a plain click handler on Restart would slip through.
      btn.click()
    }
    await delay(300)
    assert.equal(onRestart.count(), 0, 'mashing the button restarted the session')
    root.remove()
  })

  test('tapping Menu does NOT leave the session', async () => {
    const root = pauseScreen()
    const onMenu = spy()
    wirePause(root, { onContinue: spy(), onRestart: spy(), onMenu, holdSeconds: 5 })

    const btn = root.querySelector('[data-action="menu"]')
    btn.click()
    btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await delay(120)
    btn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
    await delay(300)
    assert.equal(onMenu.count(), 0, 'a tap or click left the session')
    root.remove()
  })

  test('a held Start over does restart', async () => {
    const root = pauseScreen()
    const onRestart = spy()
    wirePause(root, { onContinue: spy(), onRestart, onMenu: spy(), holdSeconds: 0.05 })

    root.querySelector('[data-action="restart"]')
      .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await delay(400)
    assert.equal(onRestart.count(), 1, 'a deliberate hold should work')
    root.remove()
  })

  test('a held Menu does leave the session', async () => {
    const root = pauseScreen()
    const onMenu = spy()
    wirePause(root, { onContinue: spy(), onRestart: spy(), onMenu, holdSeconds: 0.05 })

    root.querySelector('[data-action="menu"]')
      .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await delay(400)
    assert.equal(onMenu.count(), 1)
    root.remove()
  })

  test('clicking the backdrop resumes, but clicking the panel does not', () => {
    const root = pauseScreen()
    const onContinue = spy()
    wirePause(root, { onContinue, onRestart: spy(), onMenu: spy() })

    root.querySelector('[data-panel]').click()
    assert.equal(onContinue.count(), 0, 'a click on the panel fell through')

    root.click()
    assert.equal(onContinue.count(), 1, 'a click on the backdrop should resume')
    root.remove()
  })

  test('sliding off a hold button to cancel it does not resume', () => {
    const root = pauseScreen()
    const onContinue = spy()
    wirePause(root, { onContinue, onRestart: spy(), onMenu: spy() })

    // Down on the button, up on the backdrop: the browser's click goes to root.
    point(root.querySelector('[data-action="menu"]'), 'pointerdown')
    point(root, 'pointerup')
    root.click()
    assert.equal(onContinue.count(), 0, 'backing out of a hold restarted play')

    point(root, 'pointerdown')
    root.click()
    assert.equal(onContinue.count(), 1, 'the backdrop stopped working afterwards')
    root.remove()
  })

  test('the hold buttons never double-fire the resume handler', async () => {
    const root = pauseScreen()
    const onContinue = spy()
    wirePause(root, { onContinue, onRestart: spy(), onMenu: spy(), holdSeconds: 0.05 })

    root.querySelector('[data-action="restart"]')
      .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await delay(400)
    assert.equal(onContinue.count(), 0, 'restarting also resumed the old session')
    root.remove()
  })
})

suite('lock — pointer lock refusals stay quiet', () => {
  // Found by the first run of the real app: the bare retry was not awaited,
  // so when it rejected the rejection went unhandled and reached the page.
  const elementThatRefuses = (how) => ({
    requestFullscreen: () => Promise.reject(new Error('no')),
    requestPointerLock: () => how(),
  })

  test('engage survives both pointer-lock forms rejecting', async () => {
    const seen = []
    const onRejection = (e) => { seen.push(String(e.reason)); e.preventDefault() }
    window.addEventListener('unhandledrejection', onRejection)
    try {
      const state = await engage(elementThatRefuses(() => Promise.reject(new Error('refused'))))
      assert.notOk(state.pointer, 'claimed pointer lock it never got')
      await delay(60)
      assert.deepEqual(seen, [], `pointer lock left ${seen.length} unhandled rejection(s)`)
    } finally {
      window.removeEventListener('unhandledrejection', onRejection)
      await release()
    }
  })

  test('a synchronous throw from pointer lock is survived too', async () => {
    const state = await engage(elementThatRefuses(() => { throw new Error('nope') }))
    assert.notOk(state.pointer)
    await release()
  })

  test('an engine returning undefined is treated as success', async () => {
    const state = await engage(elementThatRefuses(() => undefined))
    assert.ok(state.pointer, 'an older engine with no promise was treated as a failure')
    await release()
  })
})

suite('lock — giving the pointer back', () => {
  test('a lock granted after play has stopped is handed straight back', async () => {
    let grant
    let exits = 0
    let held = null
    const el = {
      requestFullscreen: () => Promise.reject(new Error('no')),
      requestPointerLock: () => new Promise((resolve) => {
        grant = () => { held = el; resolve() }
      }),
    }
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => held })
    document.exitPointerLock = () => { exits++; held = null }
    try {
      const engaging = engage(el)
      await delay(60)
      assert.ok(grant, 'engage never asked for the pointer')
      releasePointer()
      assert.equal(exits, 0, 'nothing was held yet')
      grant()
      const state = await engaging
      assert.equal(exits, 1, 'a late grant left the pointer locked')
      assert.notOk(state.pointer, 'claimed a lock it had given back')
    } finally {
      delete document.pointerLockElement
      delete document.exitPointerLock
      await release()
    }
  })
})
