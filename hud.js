import { ctx as g, screen } from './graphics.js'
import { chapters } from './data.js'
import { duration, clamp } from './combat.js'
const ice = '#5ef4ff',
  red = '#ff6a63',
  gold = '#ffd475',
  white = '#f3fcff',
  dark = '#041224dd'
export function drawHUD(f, mouse) {
  const { p, r, st, core, c } = f,
    w = innerWidth,
    h = innerHeight,
    u = clamp(h / 800, 0.72, 1.7)
  g.clearRect(0, 0, w, h)
  g.save()
  g.scale(u, u)
  const W = w / u,
    H = h / u
  function text(str, x, y, size = 15, color = white, align = 'left') {
    g.font = 'bold ' + size + 'px Rajdhani,sans-serif'
    g.fillStyle = color
    g.textAlign = align
    g.shadowColor = 'black'
    g.shadowBlur = 5
    g.fillText(str, x, y)
    g.shadowBlur = 0
  }
  function rect(x, y, w, h, col) {
    g.fillStyle = col
    g.fillRect(x, y, w, h)
  }
  function bar(x, y, w, ratio, col = ice) {
    rect(x, y, w, 5, '#354968')
    rect(x, y, w * clamp(ratio, 0, 1), 5, col)
  }
  function circle(x, y, r, color) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.strokeStyle = color
    g.lineWidth = 1.6
    g.stroke()
  }
  if (f.env === 3) {
    const alpha = Math.max(0, Math.sin(f.clock * 0.55)) * 0.28
    rect(0, 0, W, H, 'rgba(181,214,255,' + alpha + ')')
    for (let i = 0; i < 130; i++)
      rect((i * 973 + f.clock * 446) % W, (i * 73 + f.clock * 155) % H, 9, 2, '#ddeeff78')
  }
  if (f.timer('jam')) text('⚠ RADAR JAMMED', W / 2, 118, 16, red, 'center')
  if (f.speed > 1.2) {
    g.strokeStyle = '#83eaff55'
    g.beginPath()
    for (let i = 0; i < (78 * f.s.settings.fx) / 100; i++) {
      const t = i * 57,
        a = 0.31 + ((f.travel * 0.02 + i * 0.77) % 1) * 0.5
      const x = Math.sin(t) * W,
        y = Math.cos(t) * H
      g.moveTo(W / 2 + x * a, H / 2 + y * a)
      g.lineTo(W / 2 + x * (a + 0.12), H / 2 + y * (a + 0.12))
    }
    g.stroke()
  }
  for (const a of f.objects) {
    if (f.timer('jam') && a.type === 'enemy') continue
    if (!['enemy', 'part', 'core', 'turret', 'box', 'route'].includes(a.type) || a.z <= p.z || a.dim) continue
    let [x, y] = screen(a).map((n) => n / u)
    if (x < 0 || x > W || y < 0 || y > H) {
      text('◆', clamp(x, 12, W - 12), clamp(y, 90, H - 105), 14, red, 'center')
      continue
    }
    let size = clamp((a.r * H) / (a.z - p.z + 17), 10, 145)
    const color = a.protected ? ice : a.type === 'enemy' ? red : gold
    if (a.flash > 0) circle(x, y, size, white)
    if (a === f.lock || a.type === 'part' || a.type === 'route') {
      circle(x, y, size + 4, color)
      text(
        a.type === 'route' ? 'SECRET' : a.protected ? 'SHIELD' : a === f.lock ? 'LOCK' : 'WEAK',
        x,
        y - size - 13,
        13,
        color,
        'center',
      )
    } else if (a.type !== 'core') text('⌄', x, y - size - 4, 18, color, 'center')
    if (a.type !== 'core' && a.type !== 'route') bar(x - 14, y - size - 9, 28, a.hp / a.max, color)
  }
  if (f.windup) {
    const [x, y] = screen(f.windup).map((n) => n / u)
    circle(x, y, 52, red)
    circle(x, y, 48 + 34 * (f.nextFire - f.bossTime), red)
  }
  const aim = mouse
    ? [((1 + mouse.x) * W) / 2, ((1 - mouse.y) * H) / 2]
    : screen(f.aim || p).map((n) => n / u)
  const [x, y] = aim
  circle(x, y, 14, ice)
  circle(x, y, 2, white)
  for (const d of [-1, 1]) {
    rect(x - 1, y + d * 18, 2, d * 7, white)
    rect(x + d * 18, y - 1, d * 7, 2, white)
  }
  if (f.charge) bar(x - 27, y + 30, 54, f.charge, gold)
  rect(22, 22, 305, 72, dark)
  rect(22, 22, 3, 72, ice)
  text('CH. ' + String(c + 1).padStart(2, '0') + '　' + chapters[c][0], 38, 47, 17, ice)
  text(chapters[c][3], 38, 74, 13)
  bar(22, 94, 305, f.mode === 'endless' ? (f.t % 66) / 66 : f.t / duration)
  if (c === 8) text('輸送船　' + r.escort + '%', 35, 120, 16, gold)
  text('SCORE　' + String(r.score).padStart(7, '0'), W - 28, 42, 24, white, 'right')
  text('KILL  ' + r.kills + '　 /　 ' + (f.s.ac + r.ac) + ' AC', W - 28, 69, 18, ice, 'right')
  if (f.combo > 1) text(f.combo + '  COMBO', W - 28, 106, 26, gold, 'right')
  if (core) {
    const len = W * 0.36
    text(chapters[c][1] + '　 /　 PHASE 0' + (f.stage + 1), W / 2, 40, 19, white, 'center')
    bar((W - len) / 2, 55, len, core.hp / core.max, red)
    text(core.protected ? '障壁作動　 /　黄色の部位を破壊' : 'CORE EXPOSED', W / 2, 80, 14, gold, 'center')
  }
  if (f.timer('warn') || p.hp < st[3] * 0.25)
    text(f.timer('warn') ? f.warning : '警告　機体損傷', W / 2, 133, 19, red, 'center')
  if (f.timer('arrival')) text('◆  ' + chapters[c][1] + '  ◆', W / 2, H * 0.31, 30, gold, 'center')
  if (f.timer('near')) text('NEAR MISS  +75', W / 2, H * 0.68, 17, gold, 'center')
  if (f.timer('pickup')) text('+9 AC', W - 35, 135, 18, ice, 'right')
  if (f.timer('msg')) text(f.message, W / 2, H - 144, 16, white, 'center')
  rect(22, H - 116, 230, 94, dark)
  ;['HULL', 'SHIELD', 'ENERGY', 'BOOST'].forEach((label, i) => {
    const v = [p.hp, p.shield, p.energy, p.fuel][i],
      max = st[[3, 5, 9, 8][i]],
      y = H - 95 + i * 20
    text(label, 35, y, 14)
    bar(97, y - 8, 106, v / max, [p.hp < 40 ? red : '#63ffb7', ice, gold, '#9baeff'][i])
    text(Math.ceil(v), 240, y, 14, white, 'right')
  })
  const key = (i) => f.s.settings.keys[i].replace('Key', '')
  text(
    '[' + key(13) + ']   ASTRA DRIVE　' + (f.timer('drive') ? 'ACTIVE' : Math.floor(p.drive) + ' %'),
    W / 2,
    H - 51,
    17,
    p.drive >= 100 ? gold : ice,
    'center',
  )
  bar(
    W / 2 - 114,
    H - 40,
    228,
    f.timer('drive') ? f.cd.drive / 10 : p.drive / 100,
    p.drive >= 100 ? gold : ice,
  )
  rect(W - 271, H - 110, 249, 88, dark)
  ;[1, 2].forEach((i, j) => {
    const id = j ? 'special' : 'missile',
      v = f.timer(id) ? f.cd[id] : 0
    text('[' + key(j ? 8 : 11) + ']  ' + f.gear[i][0], W - 258, H - 86 + j * 39, 14)
    text(
      v ? v.toFixed(1) : p.energy >= f.gear[i][4] ? 'READY' : 'LOW',
      W - 35,
      H - 86 + j * 39,
      15,
      v ? gold : ice,
      'right',
    )
    bar(W - 258, H - 77 + j * 39, 220, 1 - v / f.gear[i][3])
  })
  g.restore()
}
