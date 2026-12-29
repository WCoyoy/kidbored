/**
 * Everything we can legitimately do to keep a toddler inside the page.
 *
 * Hard truth, stated once here so nobody re-litigates it later: a web page
 * CANNOT become a kiosk. Ctrl+Alt+Del, the power button, Caps Lock and the
 * macOS trackpad space-switch gestures are owned by the OS and are not
 * interceptable from script at any permission level. Alt+Tab / Cmd+Tab are
 * sometimes captured by keyboard lock and sometimes not, depending on platform.
 *
 * What we get is "toddler-resistant". For genuinely locked-down, the parent
 * needs an OS-level mechanism (Chrome --kiosk, Windows Assigned Access, iPad
 * Guided Access) - which is why supportNote() tells them so.
 */

let pointerRetry = 0
let wantPointer = false

export async function engage(el) {
  const state = { fullscreen: false, keyboard: 'none', pointer: false }

  // The keyboardLock option is the newer, more portable path (Firefox and
  // Safari have it; navigator.keyboard.lock() is Chromium-only). Ask for both:
  // unknown options are ignored, so this degrades silently.
  try {
    await el.requestFullscreen({ navigationUI: 'hide', keyboardLock: true })
    state.fullscreen = true
    state.keyboard = 'fullscreen-option'
  } catch {
    try {
      await el.requestFullscreen()
      state.fullscreen = true
    } catch {
      /* user denied, or we're not in a gesture - play windowed */
    }
  }

  if (navigator.keyboard && navigator.keyboard.lock) {
    try {
      await navigator.keyboard.lock()
      state.keyboard = 'keyboard-api'
    } catch {
      /* non-fatal */
    }
  }

  wantPointer = true
  state.pointer = await lockPointer(el)
  return state
}

/**
 * Give the mouse back without leaving fullscreen, and stop asking for it.
 *
 * Under pointer lock every click goes to the locked element, so a screen with
 * buttons on it is unusable until this runs. Dropping the lock alone is not
 * enough: keepPointerLocked() would see it go and take it back 1.4s later,
 * partway through a parent's two-second hold.
 */
export function releasePointer() {
  wantPointer = false
  window.clearTimeout(pointerRetry)
  if (document.pointerLockElement) document.exitPointerLock()
}

export async function release() {
  releasePointer()
  try {
    if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock()
  } catch {
    /* ignore */
  }
  if (document.fullscreenElement) {
    try {
      await document.exitFullscreen()
    } catch {
      /* ignore */
    }
  }
}

async function lockPointer(el) {
  try {
    // unadjustedMovement skips OS pointer acceleration; Chromium returns a
    // promise here, older engines return undefined.
    const r = el.requestPointerLock({ unadjustedMovement: true })
    if (r && typeof r.then === 'function') await r
    return keepIfWanted()
  } catch {
    // Not every engine takes the options form, so retry bare. This has to be
    // awaited as well: a bare requestPointerLock() also returns a promise in
    // Chromium, and leaving it unhandled surfaced as a page-level error the
    // first time the app was ever actually run. Pointer lock is refused for
    // plenty of ordinary reasons — no gesture, a cooldown after Esc — and
    // none of them should put an error on a parent's console.
    try {
      const r = el.requestPointerLock()
      if (r && typeof r.then === 'function') await r
      return keepIfWanted()
    } catch {
      return false
    }
  }
}

/** Play can stop while a request is in flight; a late grant is handed back. */
function keepIfWanted() {
  if (!wantPointer) releasePointer()
  return wantPointer
}

/**
 * Esc drops pointer lock. Re-acquire it, but respect the browser's cooldown -
 * hammering requestPointerLock() after a user-initiated exit gets the page
 * throttled, and in Chrome prints a console error every time.
 */
export function keepPointerLocked(el) {
  document.addEventListener('pointerlockchange', () => {
    if (!wantPointer || document.pointerLockElement) return
    window.clearTimeout(pointerRetry)
    pointerRetry = window.setTimeout(() => {
      if (wantPointer && !document.pointerLockElement) void lockPointer(el)
    }, 1400)
  })
}

export function onFullscreenExit(cb) {
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) cb()
  })
}

/** Honest, parent-facing description of how good the lock will actually be. */
export function supportNote() {
  const hasApi = typeof navigator !== 'undefined' && !!(navigator.keyboard && navigator.keyboard.lock)
  if (hasApi) {
    return 'Most keys will be captured, and Esc will need a long hold to exit. ' +
      'Cmd/Alt+Tab and Ctrl+Alt+Del can never be blocked by a website \u2014 for a true lock, run this in Chrome kiosk mode.'
  }
  return 'This browser gives a weaker lock: Esc and some browser shortcuts may still work. ' +
    'Chrome or Edge capture more keys. For a true lock, use kiosk mode or Guided Access.'
}
