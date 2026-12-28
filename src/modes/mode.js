/**
 * A Mode is one age band's behaviour. Both modes share the same stage, audio
 * engine and Music; they differ only in what a keypress means and shows.
 *
 * Expected shape:
 *   label        string
 *   onKey(k)                 k is a KeyPoint from input/keys.js
 *   onPointerMove(x, y, speed)
 *   onPointerDown(x, y)
 *   update(dt, time)
 *   progress     getter, 0..1 toward the next celebration
 *   summary()    string, shown on the end screen
 */

/** Row colour families: number row cool, bottom row warm. */
export function hueForRow(row, x) {
  const bases = [190, 275, 330, 40]
  return (bases[row] ?? 40) + (x - 0.5) * 36
}
