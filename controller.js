// Standard Gamepad mapping. Axes are normalized radially so that diagonals
// and small stick deflections behave consistently across controllers.
function stick(x = 0, y = 0) {
  const r = Math.hypot(x, y)
  if (r <= 0.17) return { x: 0, y: 0 }
  const gain = Math.min(1, (r - 0.17) / 0.83) / r
  return { x: x * gain, y: -y * gain }
}
export function samplePad(pad, prev = {}) {
  const move = stick(pad.axes[0], pad.axes[1]),
    aim = stick(pad.axes[2], pad.axes[3])
  const down = pad.buttons.map((b) => b.pressed || b.value > 0.4)
  const pressed = (i) => !!down[i] && !prev.down?.[i]
  const nav =
    down[12] || down[14] || move.y > 0.6 || move.x < -0.6
      ? -1
      : down[13] || down[15] || move.y < -0.6 || move.x > 0.6
        ? 1
        : 0
  return {
    move,
    aim,
    down,
    nav,
    step: nav !== prev.nav ? nav : 0,
    accept: pressed(0),
    cancel: pressed(1),
    pause: pressed(9),
    actions: [null, null, null, null, 0, 1, 4, 5, 3, 2, 7, 6, 13, 12].map((i) => i !== null && !!down[i]),
  }
}
let previous = null
export function pollPad() {
  let pad
  try {
    pad = Array.from(navigator.getGamepads?.() || []).find((p) => p?.mapping === 'standard')
  } catch {
    return null
  }
  if (!pad) {
    const lost = !!previous
    previous = null
    return lost ? { lost: true } : null
  }
  previous = samplePad(pad, previous || {})
  return previous
}
export function navigate(pad, root, back) {
  if (pad.cancel || pad.pause) {
    back?.()
    return
  }
  const controls = [...root.querySelectorAll('button:enabled,select,input[type=range]')]
  if (!controls.length) return
  const selected = controls.indexOf(document.activeElement)
  if (pad.step) {
    const dest =
      selected === -1
        ? pad.step > 0
          ? 0
          : controls.length - 1
        : (selected + pad.step + controls.length) % controls.length
    controls[dest].focus()
  }
  if (pad.accept) {
    const el = controls[selected] || root.querySelector('button.primary:enabled') || controls[0]
    if (el.tagName === 'BUTTON') el.click()
  }
}
