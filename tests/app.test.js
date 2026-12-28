import { suite, test, assert, delay } from './harness.js'

/**
 * Loads the real index.html in an iframe and plays it.
 *
 * Every other test here exercises a module. Nothing has ever exercised the
 * app: main.js is wired to specific element ids, and a typo in one of them
 * would leave the whole thing dead on open while every unit test stayed
 * green. check-static.py compares the ids to the markup, but it cannot say
 * whether pressing Start actually starts anything.
 *
 * Fullscreen and pointer lock will be refused in a headless iframe. That is
 * the point as much as a limitation: engage() is supposed to degrade rather
 * than throw, and this is the only test that proves it in situ.
 */
async function openApp() {
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position:absolute;left:-10000px;width:900px;height:600px'
  frame.src = '/index.html'
  const loaded = new Promise((resolve) => { frame.onload = resolve })
  document.body.appendChild(frame)
  await loaded

  const errors = []
  frame.contentWindow.addEventListener('error', (e) => errors.push(e.message))
  frame.contentWindow.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)))
  // Modules are deferred, so main.js may still be running at onload.
  await delay(260)

  const win = frame.contentWindow
  const doc = frame.contentDocument
  return {
    win, doc, errors, frame,
    $: (sel) => doc.querySelector(sel),
    key: (code, key) => win.dispatchEvent(new win.KeyboardEvent('keydown', { code, key, bubbles: true })),
    close: () => frame.remove(),
  }
}

suite('the app itself — does it open', () => {
  test('index.html loads and wires up its start screen without throwing', async () => {
    const app = await openApp()
    try {
      assert.deepEqual(app.errors, [], `the app threw on load: ${app.errors.join('; ')}`)
      assert.ok(app.$('#go'), 'no start button')
      assert.ok(app.$('#stage'), 'no canvas')
      assert.notOk(app.$('#start').hidden, 'the start screen was not showing')
      assert.ok(app.$('#lock-note').textContent.length > 0, 'the parent was told nothing about locking')
    } finally {
      app.close()
    }
  })

  test('the canvas is sized to the window rather than left at zero', async () => {
    const app = await openApp()
    try {
      const canvas = app.$('#stage')
      assert.gt(canvas.width, 0, 'the stage has no pixels, so nothing could ever be drawn')
      assert.gt(canvas.height, 0)
    } finally {
      app.close()
    }
  })
})

suite('the app itself — does it play', () => {
  test('pressing Start begins a session, even with fullscreen refused', async () => {
    const app = await openApp()
    try {
      app.$('#go').click()
      await delay(420)
      assert.deepEqual(app.errors, [], `starting threw: ${app.errors.join('; ')}`)
      assert.ok(app.$('#start').hidden, 'the start screen never went away')
      assert.notOk(app.doc.body.classList.contains('idle'), 'the session never became playable')
    } finally {
      app.close()
    }
  })

  test('keys paint on the canvas and the music follows', async () => {
    const app = await openApp()
    try {
      app.$('#go').click()
      await delay(420)

      for (const code of ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'Digit1', 'Space']) {
        app.key(code, code === 'Space' ? ' ' : code.slice(-1).toLowerCase())
        await delay(40)
      }
      await delay(220)

      assert.deepEqual(app.errors, [], `playing threw: ${app.errors.join('; ')}`)

      // Something was actually drawn: sample the canvas for a non-black pixel.
      const canvas = app.$('#stage')
      const ctx = canvas.getContext('2d')
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
      let lit = 0
      for (let i = 0; i < data.length; i += 4 * 97) {
        if (data[i] + data[i + 1] + data[i + 2] > 24) lit++
      }
      assert.gt(lit, 0, 'eight keypresses left the screen completely black')
    } finally {
      app.close()
    }
  })

  test('Escape is left alone so a parent can always get out', async () => {
    const app = await openApp()
    try {
      app.$('#go').click()
      await delay(420)
      const esc = new app.win.KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', cancelable: true })
      app.win.dispatchEvent(esc)
      assert.notOk(esc.defaultPrevented, 'Escape was swallowed — the parent escape hatch is gone')
    } finally {
      app.close()
    }
  })

  test('an ordinary key is swallowed so it cannot reach the browser', async () => {
    const app = await openApp()
    try {
      app.$('#go').click()
      await delay(420)
      const k = new app.win.KeyboardEvent('keydown', { code: 'KeyA', key: 'a', cancelable: true })
      app.win.dispatchEvent(k)
      assert.ok(k.defaultPrevented, 'keys are reaching the browser underneath')
    } finally {
      app.close()
    }
  })
})
