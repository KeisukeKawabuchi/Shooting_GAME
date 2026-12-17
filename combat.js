import { chapters, enemyNames, equipment, performanceOf } from './data.js'
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const duration = 264
export const scrambleTime = 90
const sin = Math.sin,
  cos = Math.cos,
  tau = Math.PI * 2
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const at = (x, y, z) => ({ x, y, z })
export const report = () => ({
  kills: 0,
  shots: 0,
  hits: 0,
  max: 0,
  damage: 0,
  ac: 0,
  time: 0,
  hidden: 0,
  score: 0,
  dodge: 0,
  items: 0,
  escort: 100,
  rescues: 0,
  perfect: 0,
  elites: 0,
})
export function result(r, c) {
  const accuracy = Math.min(100, Math.round((r.hits * 100) / Math.max(1, r.shots)))
  const mission = 60 + Math.min(20, r.items * 2) + Math.min(20, Math.floor(r.kills / 4))
  const score = Math.round(
    r.score +
      accuracy * 90 +
      mission * 120 +
      r.max * 75 +
      Math.max(0, 420 - r.time) * 20 +
      r.hidden * 2000 -
      r.damage * 10,
  )
  const grade =
    mission === 100 && r.hidden && accuracy >= 60 && r.damage < 75 && r.max >= 12
      ? 'S+'
      : score > 45500 && r.damage < 185
        ? 'S'
        : score > 35500
          ? 'A'
          : score > 25500
            ? 'B'
            : score > 15500
              ? 'C'
              : 'D'
  return {
    score,
    accuracy,
    mission,
    grade,
    bonus: 300 + c * 45 + ['D', 'C', 'B', 'A', 'S', 'S+'].indexOf(grade) * 95,
  }
}
// Coordinates in flight space: +z is forward. Objects are integrated at <=1/60s.
export class Flight {
  constructor(save, c, mode = '', checkpoint = null, emit = () => {}) {
    this.s = save
    this.c = c
    this.mode = mode
    this.emit = emit
    this.st = performanceOf(save)
    this.gear = equipment(save)
    this.d = save.diff
    this.factor = [0.58, 1, 1.32, 1.68][this.d] * (1 + save.ng * 0.32)
    if (checkpoint?.st) this.st = [...checkpoint.st]
    this.r = checkpoint ? { ...checkpoint.r } : report()
    this.t = checkpoint?.t ?? (mode === 'rush' ? duration : 0)
    this.checkpoint = checkpoint
    this.p = {
      ...at(0, 0, 0),
      hp: this.st[3],
      shield: this.st[5],
      energy: this.st[9],
      fuel: this.st[8],
      drive: 0,
      bank: 0,
    }
    this.nextPod = this.t + 15
    this.nextElite = mode === 'scramble' ? 5 : this.t + 31

    this.objects = []
    this.shots = []
    this.pool = []
    this.serial = 0
    this.clock = 0
    this.speed = 1
    this.combo = 0
    this.charge = 0
    this.stage = -1
    this.cd = {}
    this.wave = Math.floor(this.t / 6)
    this.travel = 0
    this.bossTime = 0
    this.next = this.t + 1
    this.nextRock = this.t + 4
    this.nextGem = this.t + 2
    this.message = ''
    this.warning = ''
    this.aim = null
  }
  timer(key) {
    return this.cd[key] > 0
  }
  say(msg, time = 3, warning = false) {
    this[warning ? 'warning' : 'message'] = msg
    this.cd[warning ? 'warn' : 'msg'] = time
    if (warning) this.emit('alert')
  }
  spawn(type, x, y, z, r, hp = 1, extra = {}) {
    const a = { type, x, y, z, r, hp, max: hp, age: 0, ox: x, oy: y, ...extra }
    this.objects.push(a)
    return a
  }
  reward(n) {
    this.r.ac += n
    this.p.drive = Math.min(100, this.p.drive + n * 0.45)
  }
  hit(n) {
    const p = this.p
    if (this.timer('safe') || this.timer('roll') || this.timer('wall')) return
    let amount = n * this.factor * (1 - this.st[4] / 100)
    if (this.timer('guard')) amount *= 0.18
    const absorbed = Math.min(p.shield, amount)
    p.shield -= absorbed
    p.hp -= amount - absorbed
    this.r.damage += amount
    this.cd.safe = 0.55
    this.cd.regen = 3.8
    this.emit('damage', p)
    if (p.hp <= 0) this.end = 'lost'
  }
  hurt(a, n) {
    if (a.dead || a.protected) return
    a.flash = 0.09
    if (a.type === 'enemy' && a.kind !== 15 && this.warden(a)) n *= 0.35
    a.hp -= n
    if (a.hp > 0) return
    a.dead = true
    if (a.type === 'core') {
      this.emit('boom', a)
      if (this.stage + 1 < this.forms) this.form(this.stage + 1)
      else {
        this.reward(240)
        this.r.score += 4000
        this.end = 'won'
      }
      return
    }
    this.combo++
    this.cd.combo = 4
    this.r.max = Math.max(this.r.max, this.combo)
    this.r.score += 120 + Math.min(20, this.combo) * 14
    this.reward(
      (a.type === 'part' ? 36 : a.type === 'box' ? 55 : 4) + Math.min(6, Math.floor(this.combo / 5)),
    )
    if (a.type === 'enemy') {
      this.r.kills++
      if (a.elite) {
        this.r.elites++
        this.reward(65)
        this.r.score += 1300
        this.emit('boom', a)
        this.say('精鋭撃破　 /　 +65 AC', 1.8)
      }
      if (a.kind === 13 && a.z > 10) this.deploy(a)
      if (this.mode === 'endless' && this.r.kills % 15 === 0) this.factor *= 1.055
    }
    if (a.type === 'box') {
      this.p.hp = Math.min(this.st[3], this.p.hp + 22)
      const index = Math.floor(Math.random() * 4),
        k = [0, 2, 6, 12][index]
      this.st[k] += [1, 5, 0.4, 0.3][index]
      this.say(
        '補給　 /　' + ['攻撃力 +1', '弾速 +5', '防壁回復 +0.4', '吸引 +0.3'][index] + '　この出撃中有効',
        2,
      )
    }
    if (a.type === 'part' || a.type === 'turret') this.emit('boom', a)
    else this.emit('kill', a)
  }
  fire(a, b, v, n, kind = 'red', extra = {}) {
    const len = dist(a, b) || 1
    const o = this.pool.pop() || {}
    Object.assign(o, at(a.x, a.y, a.z), {
      serial: ++this.serial,
      ox: a.x,
      oy: a.y,
      oz: a.z,
      lane: 0,
      vx: ((b.x - a.x) * v) / len,
      vy: ((b.y - a.y) * v) / len,
      vz: ((b.z - a.z) * v) / len,
      n,
      kind,
      limit: 150,
      range: 0,
      target: null,
      pierce: false,
      last: null,
      dead: false,
      hostile: ['red', 'pink'].includes(kind),
      ...extra,
    })
    this.shots.push(o)
    if (!o.hostile && kind !== 'ally') this.r.shots++
  }
  move(dt, k) {
    const { p, st, cd } = this
    for (const id in cd) cd[id] -= dt
    if (!this.timer('combo')) this.combo = 0
    if (k[13] && p.drive >= 100) {
      cd.drive = 10
      p.drive = 0
      this.emit('drive')
    }
    if (k[9] && p.energy >= 20 && !this.timer('guard')) {
      p.energy -= 20
      cd.guard = 2.3
      this.emit('guard')
    }
    if ((k[6] || k[7]) && !this.timer('evade')) {
      if (
        this.shots.some(
          (o) =>
            o.hostile &&
            o.z >= p.z &&
            dist(o, p) < 4.8 &&
            o.vz < 0 &&
            Math.hypot(o.x - p.x, o.y - p.y) < 2.35,
        )
      ) {
        cd.focus = 1.8
        this.r.perfect++
        this.r.score += 500
        p.energy = Math.min(st[9], p.energy + 20)
        this.reward(14)
        this.emit('perfect', p)
      }
      this.dir = k[6] ? -1 : 1
      cd.roll = 0.42
      cd.evade = 1.05
      this.emit('boost')
    }
    const boosted = k[4] && p.fuel > 1 && !this.timer('empty')
    p.fuel = clamp(p.fuel + dt * (boosted ? -26 : 15), 0, st[8])
    if (p.fuel <= 1) cd.empty = 0.9
    const v = boosted ? 1 + st[8] / 125 : k[5] ? 0.5 : 1
    this.speed += (v - this.speed) * dt * 7
    this.travel += this.speed * dt * 17
    if (this.core) p.z = clamp(p.z + dt * (boosted ? 14 : k[5] ? -14 : 0), -6, 22)
    const dx = Number(k[3] || 0) - Number(k[2] || 0),
      dy = (Number(k[0] || 0) - Number(k[1] || 0)) * (this.s.settings.invert ? -1 : 1)
    const speed = st[7] * (this.timer('drive') ? 1.55 : 1) * (boosted ? 1.2 : 1)
    const gravity = this.env === 5 || (this.env === 11 && this.stage === 2)
    p.x = clamp(
      p.x +
        dt * (this.timer('roll') ? this.dir * 19 : dx * speed + (gravity ? 6 * sin(this.clock * 1.5) : 0)),
      -12,
      12,
    )
    p.y = clamp(p.y + dt * (dy * speed + (gravity ? 3 * cos(this.clock * 2) : 0)), -6.4, 6.4)
    p.bank += (-dx * 0.55 - p.bank) * dt * 10
    p.energy = Math.min(st[9], p.energy + dt * 11)
    if (!this.timer('regen')) p.shield = Math.min(st[5], p.shield + dt * st[6])
  }
  targetable(a) {
    return !a.dead && !a.protected && a.z > this.p.z + 1 && !['gem', 'gate', 'route', 'pod'].includes(a.type)
  }
  attack(dt, k, aim) {
    const { p, cd, st, objects, s, gear } = this
    const list = objects.filter((a) => this.targetable(a))
    const cost = (a) =>
      aim
        ? Math.hypot(a.x - aim.x(a.z), a.y - aim.y(a.z)) / (a.z - p.z + 17)
        : a.z * 0.01 - (a.kind === 15 ? 0.65 : 0) + (a.type === 'rock' ? 0.4 : a.type === 'turret' ? -0.2 : 0)
    list.sort((a, b) => cost(a) - cost(b))
    this.lock = this.timer('jam') ? list.find((a) => !a.dim) : list[0]
    const b =
      aim && (!this.lock || cost(this.lock) > 0.108)
        ? at(aim.x(p.z + 80), aim.y(p.z + 80), p.z + 80)
        : this.lock || at(p.x, p.y, p.z + 80)
    this.aim = b
    if (k[12]) {
      const prev = this.charge
      this.charge = Math.min(1, prev + dt)
      if (prev <= 0.3 && this.charge > 0.3) this.emit('charging', p)
      if (prev < 1 && this.charge === 1) this.emit('ready', p)
    }
    const charged = !k[12] && this.charge > 0.3
    if (
      (charged || (k[10] && (aim || this.lock) && !k[12] && !this.timer('gun'))) &&
      p.energy >= gear[0][4]
    ) {
      const id = s.eq[0],
        g = gear[0],
        drive = this.timer('drive') || this.timer('focus')
      cd.gun = ((g[3] * 8) / st[1]) * (drive ? 0.62 : 1)
      p.energy -= g[4]
      const n =
        st[0] *
        (charged ? this.charge * 13 : g[1]) *
        (drive ? 1.65 : 1) *
        (Math.random() * 100 < st[13] ? 2 : 1)
      const speed = st[2] * (id === 3 || id === 4 ? 2 : 1)
      const lead = Math.min(0.45, dist(p, b) / speed)
      for (let i of !charged && (id === 2 || id === 6) ? [-1, 0, 1] : [0]) {
        const dest = at(b.x + i * 2.2 + (b.mx || 0) * lead, b.y + (b.my || 0) * lead, b.z)
        this.fire(p, dest, speed, n, charged ? 'charge' : 'laser', {
          limit: g[2],
          lane: i,
          pierce: charged || id === 5,
        })
      }
      this.emit(charged ? 'charge' : 'fire', p, id)
    }
    if (!k[12]) this.charge = 0
    if (k[11] && !this.timer('missile') && p.energy >= gear[1][4] && list.length) {
      const id = s.eq[1],
        g = gear[1]
      p.energy -= g[4]
      cd.missile = g[3]
      if (id === 2) cd.emp = 1.6
      for (let i = 0; i < st[11] + (id === 1 ? 2 : 0); i++) {
        const t = list[i % list.length]
        this.fire(at(p.x + (i % 2 ? 1 : -1), p.y, p.z), t, 48 + st[10] * 0.3, g[1] * st[10], 'missile', {
          target: t,
          lane: i % 2 ? 1 : -1,
          limit: g[2],
        })
      }
      this.emit('missile', p)
    }
    if (k[8] && !this.timer('special') && p.energy >= gear[2][4]) {
      const id = s.eq[2],
        g = gear[2]
      p.energy -= g[4]
      cd.special = g[3]
      if (id === 0) {
        for (const a of list) if (dist(p, a) < g[2]) this.hurt(a, g[1])
        this.shots = this.shots.filter((a) => !a.hostile)
      } else cd[['', 'slow', 'drive', 'wall', 'absorb'][id]] = 6
      this.emit('wave', p)
    }
  }
  projectiles(dt, world) {
    const { p } = this
    for (const o of this.shots) {
      const t = o.hostile ? world : dt
      if (o.target && !o.target.dead) {
        const b = o.target,
          d = dist(b, o) || 1,
          v = Math.hypot(o.vx, o.vy, o.vz)
        const f = Math.min(1, t * (o.hostile ? 1.5 : 13))
        for (const k of ['x', 'y', 'z']) o['v' + k] += ((v * (b[k] - o[k])) / d - o['v' + k]) * f
        if (o.hostile && o.z < p.z + 6) o.target = null
      }
      const dx = o.vx * t,
        dy = o.vy * t,
        dz = o.vz * t
      const len = dx * dx + dy * dy + dz * dz
      const gap = (a) => {
        const x = a.x - o.x,
          y = a.y - o.y,
          z = a.z - o.z
        const f = clamp((x * dx + y * dy + z * dz) / (len || 1), 0, 1)
        return Math.hypot(x - f * dx, y - f * dy, z - f * dz)
      }
      if (o.hostile) {
        if (this.c === 8 && !this.core && Math.hypot(o.x, o.y + 2, o.z - 7) < 1.65) {
          this.r.escort = Math.max(0, this.r.escort - 2)
          o.dead = true
        } else if (this.timer('absorb') && gap(p) < 6) {
          o.dead = true
          p.energy = Math.min(this.st[9], p.energy + 5)
        } else if (gap(p) < 0.96) {
          this.hit(o.n)
          o.dead = true
        } else if (o.z >= p.z && o.z + dz < p.z) {
          this.r.dodge++
          this.r.score += 4
          p.drive = Math.min(100, p.drive + 0.4)
          if (gap(p) < 2.55) {
            this.reward(3)
            this.r.score += 75
            this.cd.near = 0.75
          }
        }
        if (this.objects.some((a) => a.type === 'rock' && gap(a) < a.r)) o.dead = true
      } else
        for (const a of this.objects) {
          if (
            !this.targetable(a) ||
            o.last === a ||
            Math.abs(a.z - o.z) > a.r + Math.abs(dz) + 1 ||
            gap(a) > a.r + (o.kind === 'charge' ? 0.85 : 0.26)
          )
            continue
          if (!o.last && o.kind !== 'ally') this.r.hits++
          o.last = a
          o.dead = !o.pierce
          this.hurt(a, o.n * (a.kind % 3 === this.s.eq[0] % 3 ? 1.45 : 1))
          if (o.kind === 'missile' && this.s.eq[1] === 3)
            for (const b of this.objects)
              if (this.targetable(b) && b !== a && dist(a, b) < 8) this.hurt(b, o.n * 0.6)
          // Project the visual contact onto the near surface of the collision sphere.
          const u = clamp((a.z - o.z) / (dz || 1), 0, 1)
          const ox = o.x + dx * u - a.x,
            oy = o.y + dy * u - a.y
          const k = Math.min(1, (a.r * 0.82) / (Math.hypot(ox, oy) || 1))
          const front = Math.sqrt(Math.max(0, a.r * a.r - k * k * (ox * ox + oy * oy)))
          this.emit('hit', at(a.x + ox * k, a.y + oy * k, a.z - front - 0.27))
          if (o.kind === 'missile' || o.kind === 'charge') this.emit('detonate', at(a.x, a.y, a.z - a.r))
          if (o.dead) break
        }
      o.x += dx
      o.y += dy
      o.z += dz
      o.range += Math.sqrt(len)
      if (o.z < p.z - 5 || o.range > o.limit) o.dead = true
      if (o.dead) this.pool.push(o)
    }
    this.shots = this.shots.filter((o) => !o.dead)
  }
  warden(a) {
    return this.objects.find((b) => b.kind === 15 && !b.dead && b !== a && dist(a, b) < 17)
  }
  deploy(carrier) {
    if (!this.s.seen.includes(3)) this.s.seen.push(3)
    for (const side of [-1, 1])
      this.spawn('enemy', carrier.x + side * 2, carrier.y, carrier.z, 0.94, 13 * this.factor, {
        kind: 3,
        fire: 99,
        side,
        style: 0,
        drone: true,
      })
  }
  // One optional rescue and one elite intercept per flight sector.
  objectives() {
    if (this.t >= this.nextPod) {
      const side = Math.floor(this.t / 66) % 2 === 0 ? -1 : 1
      this.spawn('pod', side * 8, side * 3, 78, 3)
      this.nextPod += 66
      this.say('SOS　緑の救命艇に接近して救助', 3.5)
    }
    if (this.t >= this.nextElite) {
      const fast = this.mode === 'scramble'
      const index = fast ? Math.floor(this.nextElite / 15) : Math.floor(this.t / 66)
      const kind = 12 + ((index + this.c * 2) % 6)
      const hp = (180 + this.c * 44) * this.factor
      this.spawn('enemy', 0, 1, 72, 2.6, hp, {
        kind,
        elite: true,
        fire: 1.85,
        style: 1,
        side: index % 2 ? 1 : -1,
      })
      if (!this.s.seen.includes(kind)) this.s.seen.push(kind)
      this.nextElite += fast ? 15 : 66
      this.emit('elite')
      this.say('精鋭接近　 /　' + enemyNames[kind], 3, true)
    }
  }
  specialist(a, dt, oldX, oldY) {
    const { kind: id, age: t, side } = a
    const p = this.p,
      angle = t * (id === 12 ? 1.48 : 0.86) + side
    if (a.elite && t < 10) a.z += dt * 5.4 * this.speed
    if (id === 12) {
      a.x = 14 * cos(angle)
      a.y = 4.8 * sin(angle)
    } else if (id === 14 || id === 17) {
      a.x = a.ox + side * 5 * cos(angle * 0.65)
      a.y = a.oy + sin(angle) * 2.6
    } else if (id === 16) {
      a.x = 7 * sin(angle)
      a.y = 4 * cos(angle)
    }
    a.mx = (a.x - oldX) / dt
    a.my = (a.y - oldY) / dt
    if (this.timer('emp')) {
      a.sight = null
      a.fire = Math.max(a.fire, t + 1)
      return
    }
    if (id === 14 && !a.sight && t >= a.fire - 1.08 && a.z > 10) {
      a.sight = at(p.x, p.y, p.z)
      this.emit('alert', a)
    }
    if (t < a.fire || a.z < 8 || a.z > 81) return
    const v = 21 + this.d * 2
    if (id === 12) {
      for (let j = -1; j <= 1; j++) this.fire(a, at(p.x + j * 2.3, p.y + j * 1.6, p.z), v + 4, 12, 'red')
    } else if (id === 14) {
      for (const k of [1, 0.84, 0.69]) this.fire(a, a.sight || p, 68 * k, 19, 'pink')
      a.sight = null
    } else if (id === 16) {
      for (let j = 0; j < 5; j++) {
        const theta = t * 1.65 + (j * tau) / 5
        this.fire(a, at(6 * cos(theta), 5 * sin(theta), p.z), v, 10, 'pink')
      }
    } else if (id === 17 && a.z > 22) this.deploy(a)
    else this.fire(a, p, v, 12, 'red')
    a.fire = t + (id === 16 ? 0.52 : id === 14 ? 3.5 : 2.45)
  }
  waveSpawn() {
    const { c, d, t } = this,
      w = this.wave++,
      side = w % 2 ? 1 : -1
    const count = Math.min(
      8,
      3 + Math.floor((c + t / 110) / 4) + (d > 1 ? d - 1 : 0) + (this.env === 10 ? 1 : 0),
    )
    const kind =
      c === 7 && w % 4 === 3 ? 9 : w % 3 === 0 ? this.env : w % 3 === 1 ? 0 : (w + c) % Math.min(12, c + 3)
    for (let i = 0; i < count; i++) {
      let id = i === 0 ? kind : i === 1 && c > 3 ? (w + 3) % 12 : 0
      if (w >= 2 && i === 1 && w % 2 === 0) id = 12 + ((w / 2 - 1 + c) % Math.min(6, 2 + c))
      if (w % 5 === 4 && i >= 2) id = [4, 1, 3, 7, 6][(i + c) % 5]
      const x = (i - (count - 1) / 2) * 4 * side,
        y = sin(w + i * 0.6) * 4
      const hp =
        [22, 85, 24, 15, 45, 72, 32, 40, 110, 145, 54, 65, 38, 39, 58, 76, 62, 104][id] *
        this.factor *
        (1 + c * 0.065)
      const a = this.spawn(
        'enemy',
        x,
        y,
        (w % 4 === 3 && d > 0 ? 65 : 95) + i * 4,
        id === 9 ? 3 : id === 8 || id >= 13 ? 2 : 1.32,
        hp,
        { kind: id, fire: (w % 4 === 3 ? 1 : 2) + i * 0.27, side, style: w % 4 },
      )
      if (!this.s.seen.includes(id)) this.s.seen.push(id)
      if (id === 9)
        for (let sign of [-1, 1])
          this.spawn('turret', x + sign * 4, y, 95, 1.45, 32 * this.factor, { parent: a, sign, fire: 3 })
    }
  }
  hazard(e) {
    const x = this.p.x,
      y = this.p.y
    const warn = [
      '漂流デブリ',
      '岩礁群',
      '熱波上昇 ↑',
      '氷柱落下',
      '可動レーザー',
      '重力波',
      '光学機雷',
      '砲撃帯',
      '都市片落下',
      '時空転移',
      '隔壁閉鎖',
      '侵食波',
    ]
    this.say('⚠  ' + warn[e], 2, true)
    if ([2, 4, 7, 10, 11].includes(e)) this.spawn('gate', 0, e === 2 ? -4 : y, 82, 1, 1, { env: e })
    else
      for (let i = 0; i < (e === 1 ? 5 : 2); i++) {
        this.spawn(
          'rock',
          i ? Math.random() * 24 - 12 : x,
          e === 3 || e === 8 ? 11 : i ? Math.random() * 12 - 6 : y,
          75 + i * 6,
          e === 6 ? 1.5 : 2.45,
          44 + this.c * 6,
          { env: e },
        )
      }
  }
  scramble() {
    this.t = this.r.time
    this.objectives()
    if (this.t >= this.next) {
      this.waveSpawn()
      this.next = this.t + (this.t < 30 ? 5 : this.t < 60 ? 4 : 3)
    }
    if (this.t >= this.nextGem) {
      for (let i = 0; i < 7; i++)
        this.spawn('gem', Math.sin(this.t + i * 0.3) * 8, Math.cos(this.t + i * 0.3) * 5, 60 + i * 3, 0.6)
      this.nextGem = this.t + 7
    }
    if (this.t >= this.nextRock) {
      this.hazard([0, 1, 4, 6, 10][Math.floor(this.t / 18) % 5])
      this.nextRock = this.t + 10
    }
    if (this.t >= scrambleTime) this.end = 'won'
  }
  route() {
    this.objectives()
    const { t, c } = this
    if (this.env === 6 && t % 16 < 4) this.cd.jam = 0.5
    if (t >= this.next) {
      this.waveSpawn()
      this.next = t + (t < 20 && c === 0 ? 8 : c >= 7 ? 4.8 : 6)
    }
    if (t >= this.nextGem) {
      const x = sin(t * 0.5) * 9,
        y = cos(t * 0.7) * 4
      for (let i = 0; i < 4; i++) this.spawn('gem', x + i * 0.58, y + i * 0.34, 60 + i * 4, 0.6)
      if (this.wave % 4 === 2) this.spawn('box', -x, -y, 72, 1.5, 26)
      this.nextGem = t + 5.75
    }
    if (t >= this.nextRock) {
      this.hazard(this.env)
      this.nextRock = t + (this.env === 1 ? 5 : 11)
    }
    if (t >= this.stageNext || this.stageNext === undefined) {
      this.stageNext = (Math.floor(t / 66) + 1) * 66
      const section = Math.floor(t / 66)
      if (section > 0) {
        this.checkpoint = { t: section * 66, r: { ...this.r }, st: [...this.st] }
        this.p.hp = Math.min(this.st[3], this.p.hp + 40)
      }
      this.say(
        c === 0 && section === 0
          ? 'WASD / 矢印で移動　左クリック / J 長押しで射撃'
          : section === 2
            ? chapters[c][6] + '  :  ' + chapters[c][7]
            : 'SECTOR 0' + ((section % 4) + 1) + '   /   ' + chapters[c][3],
        7,
      )
    }
    if (t % 66 > 43 && !this.secret) {
      this.secret = true
      const x = this.wave % 2 ? 10 : -10
      this.spawn('route', x, 4, 89, 3)
      for (let i of [-1, 1]) this.spawn('rock', x + i * 5, 4, 89, 2, 80, { env: 1 })
      this.say('金色の環をくぐれ  /  未知の航路', 4)
    }
    if (t % 66 < 10) this.secret = false
    if ([7, 10].includes(c) && !this.timer('assist')) {
      const a = this.objects.find((a) => a.type === 'enemy' && a.z > 10 && !a.dead)
      if (a) {
        this.fire(at(8, 2, 6), a, 110, 16, 'ally', { target: a })
        this.cd.assist = 0.72
      }
    }
    if (c === 0 && t > 9 && t < 10) this.say('水色の結晶に接近して AC を回収　右クリック / K で追尾弾', 5)
    if (t > 90 && t < 91) this.say('ノイ　 /　中継点を通過。補給コンテナを狙ってください。', 5)
    if (t > 225 && t < 226) this.say('ミナ　 /　前方に巨大な反応。' + chapters[c][1] + 'です！', 5)
    if (c === 0 && t > 23 && t < 24) this.say('Q / E で回避　R で防御　F で衝撃波　X でドライブ', 6)
  }
  form(i) {
    const { c, objects } = this
    this.stage = i
    this.forms = c === 11 ? 4 : 2
    this.shots = []
    this.objects = objects.filter((a) => a.type === 'gem')
    this.windup = null
    this.bossTime = 0
    this.volley = 0
    this.nextFire = 3
    this.nextRock = 7
    this.curtainAt = 5.8
    this.curtain = null
    const hp = (1660 + c * 315 + i * 330) * this.factor
    this.core = this.spawn('core', 0, 0, 68, 3.3, hp, { protected: true })
    const count = [2, 3, 2, 4, 3, 4, 2, 2, 3, 4, 5, 3][c] + (c === 11 ? i : 0)
    for (let j = 0; j < count; j++)
      this.spawn('part', 0, 0, 65, 1.8, hp * 0.235, { angle: (j * tau) / count })
    if (c === 7) this.spawn('part', 0, 0, 65, 2, hp * 0.35, { generator: true, protected: true })
    this.say(chapters[c][9], 6)
    this.emit('boss')
    this.cd.arrival = 2.1
  }
  boss(dt) {
    const { c, core, stage, p } = this
    const t = (this.bossTime += dt)
    core.x = sin(t * (0.35 + 0.04 * stage)) * (c === 9 ? 10 : 6) * (this.jump ? -1 : 1)
    core.y = cos(t * 0.65) * 2.7
    core.z = 49 + 19 * Math.max(0, 1 - t / 3) + sin(t * 0.58) * 5
    const parts = this.objects.filter((a) => a.type === 'part' && !a.dead)
    core.protected = parts.length > 0
    for (const a of parts) {
      const ang = a.angle + ([3, 5, 9, 11].includes(c) ? t * (0.34 + 0.11 * stage) : sin(t * 0.6) * 0.27)
      a.x = core.x + (a.generator ? 0 : cos(ang) * (6 + (c % 3)))
      a.y = core.y + (a.generator ? -3 : sin(ang) * 5)
      a.z = core.z - 3
      if (a.generator) a.protected = parts.length > 1
      if (c === 6) a.dim = sin(t * 2 + ang) > 0.3
    }
    // Delayed bullet curtains leave a visible passage. Alternate the axis by phase.
    if ((stage > 0 || c >= 2) && t >= this.curtainAt - 1.65 && !this.curtain) {
      const vertical = (stage + c + Math.floor(this.curtainAt)) % 2 === 0
      const axis = vertical ? 'x' : 'y'
      this.curtain = { axis, opening: p[axis] >= 0 ? (vertical ? -6 : -3) : vertical ? 6 : 3 }
    }
    if (this.curtain && t >= this.curtainAt) {
      const { axis, opening } = this.curtain
      for (let j = -12; j <= 12; j += 2)
        for (let k = -6; k <= 6; k += 2) {
          const a = at(j, k, core.z)
          if (Math.abs(a[axis] - opening) > 2.5) this.fire(a, at(j, k, p.z), 22 + this.d * 2, 16, 'pink')
        }
      this.curtain = null
      this.curtainAt = t + 10.8 - this.d * 0.52
    }
    // Countermeasures vary by flagship. Crossing a band or changing depth avoids the sweep.
    if (t >= this.nextRock && [1, 2, 3, 4, 6, 8, 10, 11].includes(c)) {
      this.hazard(c)
      this.nextRock = t + 9
    }
    if (t >= this.nextFire - 0.95 && !this.windup) {
      this.windup = { ...p }
      this.say(
        [
          '連装弾　左右へ回避',
          '穿孔弾　上下へ回避',
          '噴炎弾　上昇',
          '回転氷針　ロール',
          '縦列レーザー　横移動',
          '引力波　逆方向へ',
          '幻影弾　本体を追え',
          '一斉砲撃　急減速',
          '収束弾　左右へ回避',
          '空間跳躍　照準追従',
          '十字砲火　斜め移動',
          '侵食爆発　防御展開',
        ][c],
        0.9,
        true,
      )
    }
    if (t >= this.nextFire) {
      const aim = this.windup
      this.windup = null
      const index = this.volley++,
        pattern = (c + stage + (index % 2)) % 6
      const n = 6 + stage * 2 + this.d * 2 + parts.length
      for (let j = 0; j < n; j++) {
        const angle = (j * tau) / n + t,
          dist = j === 0 ? 0 : 4 + stage
        const dx = [
          cos(angle) * dist,
          (j - n / 2) * 2,
          sin(j + t) * 7,
          cos(angle) * j,
          0,
          (j - n / 2) * 1.65,
        ][pattern]
        const dy = [sin(angle) * dist, 0, (j - n / 2) * 1.5, sin(angle) * j, (j - n / 2) * 1.6, sin(j) * 3][
          pattern
        ]
        const src = parts[j % parts.length] || core
        this.fire(
          src,
          at(aim.x + dx, aim.y + dy, aim.z),
          20 + this.d * 4 + stage * 2 + c * 0.35,
          17 + c * 0.6,
          'pink',
          { target: pattern === 3 && j === 0 ? p : null },
        )
      }
      if (c === 7 && parts.length > 1) this.fire(core, p, 23, 24, 'pink', { target: p })
      if (c === 10 || c === 11 || (stage > 0 && c >= 4)) {
        // Volley from intact wing nodes, followed by the central beam.
        for (const part of parts) this.fire(part, p, 32, 17, 'pink')
        if (c === 10 || c === 11)
          for (let j = -3; j <= 3; j++) this.fire(core, at(aim.x + j * 2, aim.y, aim.z), 33, 18, 'pink')
      }
      if (c === 5 || (c === 11 && stage === 2)) p.x *= 0.55
      if (c === 6 || c === 9) this.jump = !this.jump
      this.nextFire = t + Math.max(1.48, 3.55 - this.d * 0.38 - stage * 0.22 - c * 0.044)
    }
  }
  advance(a, dt) {
    const { p, c, env } = this
    a.age += dt
    a.flash -= dt
    if (a.type === 'core' || a.type === 'part') return
    if (a.type === 'enemy' || a.type === 'turret') {
      const id = a.kind,
        t = a.age,
        oldX = a.x,
        oldY = a.y
      if (a.parent) {
        if (a.parent.dead) {
          a.dead = true
          return
        }
        Object.assign(a, at(a.parent.x + a.sign * 4, a.parent.y, a.parent.z))
      } else {
        a.z -= dt * (id === 3 ? 27 : a.z > 46 ? 17 : id === 2 ? 3 : 7.8) * this.speed
        const track = id === 3 ? Math.min(1, dt * 2) : 0
        a.x =
          a.style === 1
            ? cos(t * 0.94) * a.ox
            : a.style === 2
              ? a.side * 12 * sin(t * 0.63 + a.ox * 0.13)
              : a.ox + sin(t * 1.4 + a.ox) * 3
        a.y = a.oy + sin(t * 1.8 + a.ox) * 2
        if (id === 3) {
          a.x = oldX + (p.x - oldX) * track
          a.y = oldY + (p.y - oldY) * track
        }
        if (env === 9 && Math.floor(t) % 4 === 3) a.x = -a.x
        a.dim = (id === 6 || env === 6) && sin(t * 2 + a.oy) > 0.2
        a.protected = id === 5 && t % 4 < 1.8
        a.mx = (a.x - oldX) / dt
        a.my = (a.y - oldY) / dt
        if (Math.abs(a.mx) > 30) a.mx = 0
      }
      if (id >= 12) this.specialist(a, dt, oldX, oldY)
      else if (t > a.fire && a.z > 6 && a.z < 78 && !this.timer('emp')) {
        if (id === 7) for (const b of this.objects) if (b.type === 'enemy') b.hp = Math.min(b.max, b.hp + 18)
        if (id === 10 && dist(p, a) < 44) p.energy = Math.max(0, p.energy - 18)
        if (id !== 7 && id !== 3) {
          const v = (id === 2 ? 39 : 19) + this.d * 3 + c * 0.44
          this.fire(a, p, v, id === 2 ? 22 : 12, 'red', { target: id === 4 ? p : null })
          if (this.d > 1 || id === 8 || id === 11 || (c > 6 && a.style === 1))
            for (let q of [-1, 1]) this.fire(a, at(p.x + 3 * q, p.y + q, p.z), v, 10, 'red')
        }
        a.fire = t + 3.9 - this.d * 0.54
      }
    } else {
      a.z -= dt * this.speed * (a.env === 1 ? 23 : 17)
      if (a.env === 3 || a.env === 8) a.y = 11 - 2.6 * a.age
      if (a.env === 4 || a.env === 10) a.y = 4 * sin(a.age * 1.3)
      if (a.env === 6) a.dim = sin(a.age * 5) > 0.1
    }
    const d = dist(p, a)
    if (a.type === 'pod') {
      if (d < a.r) {
        a.dead = true
        this.r.rescues++
        this.r.score += 1200
        this.reward(75)
        this.emit('rescue', a)
        p.shield = this.st[5]
        this.say('救助成功　 /　シールド全回復　+75 AC', 2)
      }
    } else if (a.type === 'gem') {
      if (d < this.st[12] * (this.timer('drive') ? 3 : 1) + 1) {
        this.r.items++
        this.reward(9)
        this.cd.pickup = 0.55
        this.emit('gem', a)
        a.dead = true
      }
    } else if (a.type === 'route') {
      if (d < a.r) {
        this.r.hidden++
        this.reward(100)
        a.dead = true
        this.say('SECRET   +100 AC  /  磁束コイル発見')
        for (let j = 0; j < 20; j++) this.spawn('gem', p.x + sin(j * 0.3) * 2, p.y, 8 + 3 * j, 0.6)
      }
    } else if (a.type === 'gate') {
      if (Math.abs(a.z - p.z) < 1.1 && (a.env === 2 ? p.y < 0 : Math.abs(p.y - a.y) < 1.45)) {
        this.hit(23)
        a.dead = true
      }
    } else if (d < a.r + 0.7) {
      this.hit(a.kind === 3 ? 28 : 17)
      a.dead = true
    }
    if (a.z < p.z - 3) {
      a.dead = true
      if (c === 8 && a.type === 'enemy' && Math.abs(a.x) < 4) {
        this.r.escort = Math.max(0, this.r.escort - 5)
        this.say('輸送船被弾　中央航路を守れ', 2, true)
      }
    }
  }
  tick(dt, k = [], aim = null) {
    if (this.end) return
    this.clock += dt
    this.r.time += dt
    this.env =
      this.mode === 'endless'
        ? Math.floor(this.t / 66) % 12
        : this.c === 10
          ? Math.floor(this.t / 22) % 11
          : this.c
    this.move(dt, k)
    const world =
      dt *
      (this.timer('focus')
        ? 0.34
        : this.timer('slow')
          ? 0.32
          : this.env === 9
            ? 1 + 0.38 * sin(this.clock)
            : 1)
    if (this.mode === 'scramble') {
      this.scramble()
      if (this.end) return
    } else if (this.t >= duration && this.mode !== 'endless') {
      if (!this.core) {
        this.shots = []
        this.checkpoint = { t: duration, r: { ...this.r }, st: [...this.st] }
        this.form(0)
      }
      this.boss(world)
    } else {
      this.t += world * (0.8 + 0.2 * this.speed)
      this.route()
    }
    for (const a of this.objects) if (!a.dead) this.advance(a, world)
    this.attack(dt, k, aim)
    this.projectiles(dt, world)
    this.objects = this.objects.filter((a) => !a.dead)
    if (this.r.escort <= 0) this.end = 'lost'
  }
}
