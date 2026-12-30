/**
 * A Mode is one age band's behaviour. Both modes share the same stage, audio
 * engine and Music; they differ only in what a keypress means and shows.
 *
 * Expected shape:
 *   label        string
 *   letters      true to write letters on the flowers and keep the top clear
 *   onKey(k)                 k is a KeyPoint from input/keys.js
 *   onPointerMove(x, y, speed, id)   id tells one finger from another
 *   onPointerDown(x, y, id)
 *   update(dt, time)
 *   progress     getter, 0..1 toward the next celebration
 *   drawOver(ctx, cursor)    optional: on top of the frame, never in the picture.
 *                            It draws its own cursor, in place of the usual glow
 *   overLook     getter, with drawOver: changes whenever it would draw differently
 *   summary()    string, shown on the end screen
 */

/**
 * Answer a press right where it landed. The flower and this ring respond on
 * the next frame, which is what lets the glow behind them take its time.
 *
 * @param spot what Garden.press() returned
 */
export function pulse(stage, { x, y, r, hue, mark }) {
  stage.spawn({ x, y, shape: 'ring', size: r * 1.15, hue, maxLife: 0.5, light: 72 })
  // Space also shows where this particular press went.
  if (mark && mark.kind !== 'centre') {
    stage.spawn({ x: mark.x, y: mark.y, shape: 'ring', size: r * 0.6, hue, maxLife: 0.5, light: 72 })
  }
}
