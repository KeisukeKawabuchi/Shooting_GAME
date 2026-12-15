let ac,
  mix,
  music,
  sfx,
  noise,
  next,
  beat = 0,
  mode = '',
  last = 0
export function volume(cfg) {
  if (!ac) return
  mix.gain.value = cfg.vol * 0.01 * (cfg.mute ? 0 : 1)
  music.gain.value = cfg.music * 0.01
  sfx.gain.value = cfg.sfx * 0.01
}
export function init(cfg) {
  if (!ac && window.AudioContext) {
    ac = new AudioContext()
    mix = ac.createGain()
    mix.connect(ac.destination)
    music = ac.createGain()
    music.connect(mix)
    sfx = ac.createGain()
    sfx.connect(mix)
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
    const row = noise.getChannelData(0)
    for (let i = 0; i < row.length; i++) row[i] = Math.random() * 2 - 1
    next = ac.currentTime
  }
  if (ac?.state === 'suspended') ac.resume()
  volume(cfg)
}
function tone(hz, end, length, amp, type = 'sine', bus = sfx, time = ac.currentTime, attack = 0.008) {
  const osc = type === 'noise' ? ac.createBufferSource() : ac.createOscillator(),
    e = ac.createGain()
  if (type === 'noise') {
    osc.buffer = noise
    osc.loop = true
    osc.playbackRate.value = hz
  } else {
    osc.type = type
    osc.frequency.setValueAtTime(hz, time)
    osc.frequency.exponentialRampToValueAtTime(end, time + length)
  }
  e.gain.setValueAtTime(0.0001, time)
  e.gain.exponentialRampToValueAtTime(amp, time + attack)
  e.gain.exponentialRampToValueAtTime(0.0001, time + length)
  osc.connect(e)
  e.connect(bus)
  osc.start(time)
  osc.stop(time + length + 0.02)
}
export function sound(type) {
  if (!ac) return
  if (type === 'fire' && ac.currentTime - last < 0.1) return
  if (type === 'fire') last = ac.currentTime
  const data = {
    click: [650, 1150, 0.12, 0.13],
    fire: [790, 100, 0.14, 0.065, 'triangle'],
    missile: [0.6, 1, 0.45, 0.08, 'noise'],
    kill: [0.12, 1, 0.52, 0.28, 'noise'],
    damage: [88, 33, 0.32, 0.25, 'sawtooth'],
    gem: [1360, 2110, 0.29, 0.17],
    guard: [240, 850, 0.55, 0.14],
    boost: [0.22, 1, 0.58, 0.12, 'noise'],
    alert: [430, 400, 0.24, 0.14, 'square'],
    boom: [0.065, 1, 1.5, 0.56, 'noise'],
    boss: [134, 34, 2, 0.24, 'sawtooth'],
    wave: [1400, 40, 1, 0.3],
    charge: [840, 65, 0.6, 0.22, 'triangle'],
    drive: [110, 1760, 1, 0.25],
    lock: [1170, 1170, 0.08, 0.09],
  }
  if (data[type]) tone(...data[type])
}
export function score(page, c, f) {
  if (!ac || ac.state !== 'running') return
  const fight = page === 'battle',
    boss = fight && f.core,
    drive = fight && f.timer('drive')
  const id = page + c + (boss ? f.stage : '') + drive
  if (mode !== id) {
    mode = id
    beat = 0
    next = ac.currentTime + 0.02
  }
  const root = 55 * 2 ** (([0, 3, -2, 5, 1, -4, 7, 2, -1, 4, 6, 0][c] + (boss ? f.stage + 2 : 0)) / 12)
  const step = 15 / (fight ? (boss ? 144 + c + f.stage * 7 : 118 + c * 2) + (drive ? 25 : 0) : 76)
  if (next < ac.currentTime) next = ac.currentTime
  while (next < ac.currentTime + 0.17) {
    const b = beat++,
      chord = (page === 'ending' ? [0, 7, 9, 5] : boss ? [0, 1, -4, -2] : [0, -4, 3, -2])[
        Math.floor(b / 16) % 4
      ]
    const bass = root * 2 ** (chord / 12),
      notes = page === 'ending' ? [0, 4, 7, 11, 12, 16] : [0, 3, 7, 10, 12, 15]
    if (b % 16 === 0)
      for (const i of [0, 1, 2, 4]) {
        let h = bass * 2 ** (notes[i] / 12) * 2
        tone(h, h * 1.006, step * 27, 0.105, 'triangle', music, next, step * 3)
      }
    if (b % (fight ? 2 : 4) === 0) {
      const hz = bass * 4 * 2 ** (notes[(Math.floor(b / 2) * ((c % 4) + 1) + Math.floor(b / 8) + c) % 6] / 12)
      tone(hz, hz, step * 5, 0.084, 'sine', music, next)
    }
    if (fight) {
      if (b % 4 === 0 || (boss && b % 8 === 3)) tone(142, 35, 0.27, 0.42, 'sine', music, next)
      if (b % 8 === 4) tone(0.8, 1, 0.16, 0.11, 'noise', music, next)
      if (b % 2 === 0) tone(bass, bass, 0.2, 0.15, 'triangle', music, next)
      if (drive || boss) tone(1, 1, 0.048, 0.05, 'noise', music, next)
      if (b % 8 === 0) tone(0.05, 1, step * 12, 0.05, 'noise', music, next, 0.22)
    }
    next += step
  }
}
