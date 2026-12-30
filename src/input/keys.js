/**
 * Maps a physical key to a point on screen and a note in the scale.
 *
 * The whole design rests on this being *spatially honest*: a key on the left of
 * the keyboard lights up the left of the screen and plays a low note; a key on
 * the right lights the right and plays high. That consistency is the only thing
 * a pre-verbal kid can actually learn here, so it's worth getting right.
 *
 * @typedef {object} KeyPoint
 * @property {string} code
 * @property {string} char
 * @property {number} x        0..1 across the screen
 * @property {number} y        0..1 down the screen
 * @property {number} row      0 = number row, 3 = bottom letter row
 * @property {number} noteIndex Index into the pentatonic scale
 * @property {boolean} isLetter
 * @property {boolean} isSpace
 */

const ROWS = [
  ['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0'],
  ['KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP'],
  ['KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL'],
  ['KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM','Comma','Period'],
]

/**
 * Every key is the same width, and each row starts a little further right, as
 * on a real keyboard. So M sits between J and K, and the space to the right of
 * the bottom row stays empty: that is where Shift is, not where M is.
 */
const ROW_STAGGER = [0, 0.5, 0.75, 1.25]

/** Width of the screen in keys: ten, plus the stagger, plus a margin. */
const KEYS_ACROSS = 10.6
const LEFT_MARGIN = 0.55

/** Centres of the number row and the Z row, as fractions of the height. */
export const ROW_TOP = 0.156
export const ROW_BOTTOM = 0.752

const PUNCTUATION = { Comma: ',', Period: '.' }

const MODIFIERS = new Set([
  'Shift','Control','Alt','Meta','CapsLock','NumLock','ScrollLock',
  'Fn','FnLock','Hyper','Super','AltGraph','Dead','Unidentified',
])

/** @type {Map<string, KeyPoint>} */
const table = new Map()

for (let row = 0; row < ROWS.length; row++) {
  const keys = ROWS[row]
  const rowsFromBottom = ROWS.length - 1 - row

  for (let col = 0; col < keys.length; col++) {
    const code = keys[col]
    // Letters only: comma and period share M's note rather than flattening
    // the pitch of the whole row to make room for themselves.
    const span = keys.filter((c) => !(c in PUNCTUATION)).length - 1
    const t = Math.min(col / span, 1)

    // Each row up starts ~4 pentatonic steps higher; within a row we climb ~5
    // more. Rows overlap slightly, which keeps neighbouring rows harmonious.
    const noteIndex = rowsFromBottom * 4 + Math.round(t * 5)
    const char = PUNCTUATION[code] ?? (code.startsWith('Key') ? code.slice(3) : code.slice(5))

    table.set(code, {
      code,
      char,
      x: (col + ROW_STAGGER[row] + LEFT_MARGIN) / KEYS_ACROSS,
      y: ROW_TOP + (row / (ROWS.length - 1)) * (ROW_BOTTOM - ROW_TOP),
      row,
      noteIndex,
      isLetter: code.startsWith('Key'),
      isSpace: false,
    })
  }
}

/**
 * Every other key, as [x, y] counted in keys and rows on the same grid: 1.5 is
 * the gap between Q's row and A's. They go in the gaps between the letters,
 * a half step apart, so their small flowers fit beside each other.
 *
 * A real keyboard is wider than the screen has room for, so the right-hand
 * keys are pulled in. What has to survive is the order: left stays left of
 * right, and up stays above down.
 */
const OTHER_KEYS = {
  // The numpad, as the grid it is, on the right.
  NumLock: [6.8, -0.42], NumpadDivide: [7.8, -0.42], NumpadMultiply: [8.8, -0.42], NumpadSubtract: [9.8, -0.42],
  Numpad7: [6.8, 0.5], Numpad8: [7.8, 0.5], Numpad9: [8.8, 0.5], NumpadAdd: [9.8, 0.5],
  Numpad4: [6.8, 1.5], Numpad5: [7.8, 1.5], Numpad6: [8.8, 1.5], NumpadEqual: [9.8, 1.5],
  Numpad1: [6.8, 2.5], Numpad2: [7.8, 2.5], Numpad3: [8.8, 2.5], NumpadEnter: [9.8, 2.5],
  Numpad0: [7.3, 3.35], NumpadDecimal: [9.3, 3.35],

  // Up and Down in one column, a little left of Space's big star.
  ArrowUp: [4.3, 2.5], ArrowLeft: [3.3, 3.35], ArrowDown: [4.3, 3.35], ArrowRight: [6.3, 3.35],

  Insert: [5.3, 0.5], Home: [5.8, 0.5], PageUp: [6.3, 0.5],
  Delete: [5.3, 1.5], End: [5.8, 1.5], PageDown: [6.3, 1.5],

  Backquote: [0.55, 0.5], Tab: [0.55, 1.5], IntlBackslash: [0.8, 3],
  Minus: [10.3, 0], Equal: [9.3, 0.5], Backspace: [10.3, 0.5],
  BracketLeft: [8.3, 1.5], BracketRight: [9.3, 1.5], Backslash: [10.3, 1.5],
  Semicolon: [10.1, 2], Quote: [9.3, 2.5], Enter: [10.3, 2.5], Slash: [10.3, 3.35],
}
for (let i = 0; i < 12; i++) OTHER_KEYS[`F${i + 1}`] = [0.8 + i / 2, -0.42]

/** The same climb as the letters: four steps a row, five across. */
const noteAt = (x, row) => Math.max(0, Math.min(17, Math.round((3 - row) * 4 + (x / KEYS_ACROSS) * 5)))

/** Cheap stable hash so keys we have never heard of still land somewhere consistent. */
function hash(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  // Stir once more, or names that differ only at the end (F13, F14) land together.
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

/**
 * Resolve a keydown into a point, or null if it should produce nothing.
 * Returns null for modifier keys, auto-repeat, and modifier combos (we still
 * swallow those at the event level; we just don't reward them with a bloom).
 *
 * @param {KeyboardEvent} e
 * @returns {KeyPoint | null}
 */
export function resolveKey(e) {
  if (e.repeat) return null
  if (MODIFIERS.has(e.key)) return null
  if (e.ctrlKey || e.metaKey || e.altKey) return null

  const known = table.get(e.code)
  if (known) return known

  if (e.code === 'Space') {
    return { code: 'Space', char: ' ', x: 0.5, y: 0.908, row: 3, noteIndex: 0, isLetter: false, isSpace: true }
  }

  const char = e.key.length === 1 ? e.key.toUpperCase() : ''
  const other = Object.hasOwn(OTHER_KEYS, e.code) && OTHER_KEYS[e.code]
  if (other) {
    const [x, row] = other
    return {
      code: e.code,
      char,
      x: x / KEYS_ACROSS,
      y: ROW_TOP + (row / (ROWS.length - 1)) * (ROW_BOTTOM - ROW_TOP),
      row: Math.max(0, Math.min(3, Math.round(row))),
      noteIndex: noteAt(x, row),
      isLetter: false,
      isSpace: false,
    }
  }

  // Media keys and the like: scattered but deterministic.
  const h = hash(e.code)
  return {
    code: e.code,
    char,
    x: 0.08 + h * 0.84,
    y: 0.1 + hash(e.code + '!') * 0.8,
    row: Math.floor(h * 4),
    noteIndex: Math.round(h * 17),
    isLetter: false,
    isSpace: false,
  }
}

/** A-Z, for preschool target prompts. @type {KeyPoint[]} */
export const LETTER_KEYS = [...table.values()]
  .filter((k) => k.isLetter)
  .sort((a, b) => a.char.localeCompare(b.char))
