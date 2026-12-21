/**
 * Stop an AudioParam's scheduled automation at `when`, keeping where it got to.
 *
 * `cancelScheduledValues` does not do that. It removes the whole ramp event,
 * including the part that has already elapsed, so the parameter reverts to the
 * last value set before the ramp began. In a live context that is invisible —
 * the past has already been played — but under an OfflineAudioContext the
 * whole buffer is computed at once, so cancelling a fade halfway through
 * deletes the fade entirely and the render disagrees with what a listener
 * would have heard.
 *
 * `cancelAndHoldAtTime` is the method that means what we want. Chrome and
 * Safari have it; Firefox still does not, so fall back there — the fallback is
 * correct in realtime, which is the only place Firefox runs this.
 */
export function cancelFrom(param, when) {
  if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(when)
  else param.cancelScheduledValues(when)
}
