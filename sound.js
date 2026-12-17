// Long-form cues play on the audio clock, independently of render frame rate.
export const cues = {
  horizon: ['星路の彼方', 80, 50],
  ascent: ['蒼穹を裂く', 132, 50],
  prism: ['鏡面回廊', 144, 52],
  eclipse: ['侵食の鼓動', 150, 48],
  origin: ['最後の帰還信号', 156, 50],
  return: ['翼を二度', 72, 50],
}
let ac, master, music, sfx, noise, engine, filter, delay, active, requested, chosen, beat, duck
const last = {},
  buffers = new Map()
export function volume(cfg) {
  if (!ac) return
  master.gain.setTargetAtTime(cfg.mute ? 0 : cfg.vol * 0.01, ac.currentTime, 0.025)
  music.gain.setTargetAtTime(cfg.music * 0.01, ac.currentTime, 0.02)
  sfx.gain.setTargetAtTime(cfg.sfx * 0.01, ac.currentTime, 0.02)
}
function gain(out, v = 1) {
  const node = ac.createGain()
  node.gain.value = v
  node.connect(out)
  return node
}
export function init(cfg) {
  if (!window.AudioContext) return
  if (!ac) {
    ac = new AudioContext()
    const limiter = ac.createDynamicsCompressor()
    limiter.threshold.value = -9
    limiter.ratio.value = 8
    limiter.attack.value = 0.004
    limiter.connect(ac.destination)
    master = gain(limiter)
    music = gain(master)
    sfx = gain(master)
    filter = ac.createBiquadFilter()
    filter.frequency.value = 18000
    filter.connect(music)
    duck = gain(filter)
    delay = ac.createDelay()
    delay.delayTime.value = 0.21
    const damp = ac.createBiquadFilter()
    damp.frequency.value = 2700
    delay.connect(damp)
    damp.connect(gain(delay, 0.26))
    damp.connect(gain(sfx, 0.23))
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    const air = ac.createBufferSource(),
      low = ac.createBiquadFilter()
    air.buffer = noise
    air.loop = true
    low.frequency.value = 165
    engine = gain(sfx, 0)
    air.connect(low)
    low.connect(engine)
    air.start()
  }
  if (ac.state === 'suspended') ac.resume()
  volume(cfg)
}
async function transition(name) {
  requested = name
  try {
    if (!buffers.has(name)) {
      const payload = document.getElementById('cue-' + name)?.textContent
      const bytes = payload
        ? Uint8Array.from(atob(payload), (x) => x.charCodeAt(0)).buffer
        : await (await fetch('/score/' + name + '.ogg')).arrayBuffer()
      const data = await ac.decodeAudioData(bytes)
      if (buffers.size >= 3) buffers.delete(buffers.keys().next().value)
      buffers.set(name, data)
    }
    if (requested !== name) return
    const start = ac.currentTime + 0.045
    if (active) {
      active.level.gain.cancelScheduledValues(start)
      active.level.gain.setTargetAtTime(0, start, 0.19)
      active.src.stop(start + 1.3)
    }
    const src = ac.createBufferSource(),
      level = gain(duck, 0)
    src.buffer = buffers.get(name)
    src.loop = true
    src.connect(level)
    level.gain.setTargetAtTime(0.92, start, 0.21)
    src.start(start)
    active = { name, src, level, start }
    beat = -1
  } catch (error) {
    console.warn('BGM', name, error)
    if (requested === name) window.dispatchEvent(new Event('score-error'))
  }
}
function voice(
  freq,
  to,
  duration,
  vol,
  type = 'sine',
  pan = 0,
  at = ac.currentTime,
  echo = false,
  bus = sfx,
) {
  const src = type === 'noise' ? ac.createBufferSource() : ac.createOscillator()
  const position = ac.createStereoPanner()
  position.pan.value = Math.max(-1, Math.min(1, pan))
  position.connect(bus)
  const level = gain(position, 0.00001)
  if (echo) position.connect(delay)
  if (type === 'noise') {
    src.buffer = noise
    src.loop = true
    const low = ac.createBiquadFilter()
    low.frequency.setValueAtTime(freq, at)
    low.frequency.exponentialRampToValueAtTime(to, at + duration)
    src.connect(low)
    low.connect(level)
  } else {
    src.type = type
    src.frequency.setValueAtTime(freq, at)
    src.frequency.exponentialRampToValueAtTime(to, at + duration)
    src.connect(level)
  }
  level.gain.setValueAtTime(0.00001, at)
  level.gain.exponentialRampToValueAtTime(vol, at + 0.006)
  level.gain.exponentialRampToValueAtTime(0.00001, at + duration)
  src.start(at)
  src.stop(at + duration + 0.01)
}
function hz(n) {
  return 440 * 2 ** ((n - 69) / 12)
}
export function sound(type, point, weapon = 0) {
  if (!ac) return
  const t = ac.currentTime,
    pan = (point?.x || 0) / 16
  if (t - (last[type] ?? -1) < (type === 'fire' ? 0.075 : type === 'kill' ? 0.06 : 0.035)) return
  last[type] = t
  const root = cues[active?.name || 'horizon'][2]
  const note = (key, i = 0, vol = 0.088) =>
    voice(hz(root + key), hz(root + key), 0.65, vol, 'sine', pan, t + i * 0.078, true)
  if (type === 'kill' || type === 'boom' || type === 'damage') {
    const big = type === 'boom'
    voice(big ? 132 : 205, 33, big ? 1.47 : 0.56, big ? 0.52 : 0.29, 'sine', pan)
    voice(5300, 120, big ? 1.98 : 0.61, big ? 0.53 : 0.34, 'noise', pan, t, true)
    voice(635, 65, 0.15, 0.075, 'triangle', pan)
    if (big) {
      voice(2600, 80, 1.53, 0.53, 'noise', pan, t + 0.28)
      duck.gain.setTargetAtTime(0.38, t, 0.012)
      duck.gain.setTargetAtTime(1, t + 0.24, 0.32)
    }
  } else if (type === 'charging') {
    voice(206, 1244, 1.42, 0.082, 'sine', pan, t, true)
  } else if (type === 'ready') {
    note(31, 0, 0.057)
    note(38, 1, 0.045)
  } else if (type === 'hit') {
    voice(4600, 1110, 0.087, 0.077, 'noise', pan)
    voice(999, 271, 0.078, 0.043, 'sine', pan)
  } else if (type === 'detonate') {
    voice(132, 41, 0.575, 0.21, 'sine', pan)
    voice(1350, 135, 0.42, 0.25, 'noise', pan, t, true)
  } else if (type === 'fire' || type === 'charge') {
    const charged = type === 'charge'
    const [from, to, length] = charged
      ? [1680, 77, 0.64]
      : [
          [860, 113, 0.185],
          [542, 142, 0.137],
          [1135, 216, 0.26],
          [1960, 63, 0.453],
          [1372, 580, 0.169],
          [681, 56, 0.31],
          [1148, 442, 0.21],
        ][weapon]
    voice(from, to, length, 0.104, weapon === 4 ? 'sine' : 'triangle', pan)
    voice(from * 3, 480, 0.092, 0.112, 'noise', pan)
    voice(182, 81, 0.13, 0.07, 'sine', pan)
    if (charged || weapon === 3) voice(121, 37, 0.62, 0.254, 'sine', pan, t + 0.017, true)
    if (weapon === 2 || weapon === 6)
      for (const side of [-1, 1])
        voice(from * (1 + 0.23 * side), to * 1.5, length, 0.047, 'sine', pan + side * 0.37, t + 0.012)
  } else if (type === 'gem' || type === 'lock' || type === 'click') {
    note(type === 'gem' ? 31 : type === 'lock' ? 24 : 19, 0, 0.063)
    if (type === 'gem') note(36, 1, 0.05)
  } else if (['rescue', 'perfect', 'drive', 'clear'].includes(type)) {
    ;[12, 19, 26, 27, 31].forEach((n, i) => note(n, i, 0.145))
    voice(136, 940, 0.87, 0.13, 'triangle', pan, t, true)
  } else if (type === 'alert' || type === 'boss' || type === 'elite') {
    voice(604, 456, 0.24, 0.103, 'triangle', pan)
    voice(604, 456, 0.24, 0.09, 'triangle', pan, t + 0.15)
    if (type !== 'alert') voice(153, 29, 1.56, 0.27, 'sawtooth', 0, t, true)
  } else if (type === 'guard' || type === 'wave') {
    voice(235, 1720, 0.72, 0.15, 'sine', pan, t, true)
    voice(140, 31, 1, 0.33)
  } else if (type === 'missile' || type === 'boost') {
    voice(3000, 175, 0.8, 0.24, 'noise', pan)
    voice(265, 42, 0.65, 0.13, 'triangle', pan)
  }
}
export function audition(name) {
  chosen = name
}
export function score(page, c, f) {
  if (!ac) return
  const fight = page === 'battle',
    boss = fight && f.core
  const name =
    page === 'archive' && chosen
      ? chosen
      : page === 'ending' || page === 'clear' || page === 'results'
        ? 'return'
        : (fight || page === 'pause' || page === 'photo') && f
          ? f.core
            ? c === 11
              ? 'origin'
              : 'eclipse'
            : [2, 4, 6, 8, 9, 10].includes(c)
              ? 'prism'
              : 'ascent'
          : 'horizon'
  if (requested !== name) transition(name)
  const t = ac.currentTime
  engine.gain.setTargetAtTime(fight ? 0.22 * f.speed : 0, t, 0.1)
  filter.frequency.setTargetAtTime(
    page === 'pause' || page === 'photo' ? 720 : fight && f.timer('slow') ? 2400 : 18000,
    t,
    0.08,
  )
  if (!active || !fight) return
  const [, bpm, root] = cues[active.name],
    step = 30 / bpm
  const i = Math.ceil((t - active.start) / step)
  if (i <= beat || i < 0) return
  beat = i
  const at = active.start + i * step
  if (f.timer('drive') || f.timer('focus') || (boss && f.stage >= 1)) {
    const n = hz(root + [12, 19, 24, 26, 27, 26, 19, 15][i % 8])
    voice(n, n, 0.29, 0.063, 'triangle', 0.61 * Math.sin(i), at, false, music)
    if (i % 4 === 0) voice(133, 44, 0.32, 0.19, 'sine', 0, at, false, music)
  }
}
