import { holdToConfirm } from './hold.js'

/**
 * Wires the pause screen.
 *
 * Continue is a plain click: when a kid bashes the screen, resuming is exactly
 * what we want to happen. Restart and Back-to-menu are hold-gated, because
 * either one destroys the picture they just spent ten minutes making, and a
 * mashing toddler would hit both within a second of the screen appearing.
 */
export function wirePause(root, { onContinue, onRestart, onMenu, holdSeconds = 2 }) {
  const find = (action) => root.querySelector(`[data-action="${action}"]`)

  const keepPlaying = find('continue')
  const restart = find('restart')
  const menu = find('menu')

  keepPlaying.addEventListener('click', (e) => {
    e.stopPropagation()
    onContinue()
  })

  // The dimmed backdrop resumes too, but only the backdrop itself — a click
  // that landed on the panel must not fall through and dismiss the screen.
  root.addEventListener('click', (e) => {
    if (e.target === root) onContinue()
  })

  holdToConfirm(restart, holdSeconds, onRestart)
  holdToConfirm(menu, holdSeconds, onMenu)

  return { keepPlaying, restart, menu }
}
