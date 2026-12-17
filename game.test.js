import test from 'node:test'
import assert from 'node:assert/strict'
import { Flight, duration, result } from './combat.js'
import { fresh, performanceOf, gear } from './data.js'
import { decode } from './save.js'

function pilot(f, frame) {
  const input = []
  input[8] = input[9] = input[10] = input[11] = input[13] = true
  input[2 + (Math.floor(frame / 95) % 2)] = true
  input[Math.floor((frame + 20) / 50) % 2] = true
  f.tick(1 / 60, input)
}
test('NORMAL campaign, all sectors and boss phases', () => {
  const original = Math.random
  let seed = 42
  Math.random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  try {
    for (let c = 0; c < 12; c++) {
      const s = fresh()
      s.up = s.up.map((_, i) => ([0, 1, 3, 4, 6].includes(i) ? Math.min(5, c) : 0))
      const f = new Flight(s, c)
      for (let frame = 0; frame < 54000 && !f.end; frame++) pilot(f, frame)
      assert.equal(f.end, 'won', 'chapter ' + (c + 1))
      assert.equal(f.stage, c === 11 ? 3 : 1)
      assert.ok(f.r.kills > 50 && f.r.ac > 1000 && f.r.items > 0)
      assert.ok(result(f.r, c).score > 0)
      assert.equal(f.checkpoint.t, duration)
    }
  } finally {
    Math.random = original
  }
})
test('shield and hull, dodge, checkpoint retry', () => {
  const s = fresh(),
    f = new Flight(s, 1)
  for (let i = 0; i < 4100; i++) pilot(f, i)
  const cp = f.checkpoint
  assert.equal(cp.t, 66)
  f.cd = { roll: 0.3 }
  const hp = f.p.hp
  f.hit(500)
  assert.equal(f.p.hp, hp)
  f.cd = {}
  f.hit(500)
  assert.equal(f.end, 'lost')
  const retry = new Flight(s, 1, '', cp)
  assert.equal(retry.p.hp, performanceOf(s)[3])
  assert.equal(retry.r.ac, cp.r.ac)
  assert.equal(retry.t, 66)
})
test('swept shot collision, miss, and AC pickup', () => {
  const f = new Flight(fresh(), 0)
  const a = f.spawn('enemy', 0, 0, 10, 1, 20)
  f.fire(f.p, { x: 0, y: 0, z: 15 }, 1000, 30, 'charge')
  f.projectiles(0.02, 0.02)
  assert.equal(a.dead, true)
  f.fire({ x: 3, y: 0, z: 10 }, { x: 3, y: 0, z: 0 }, 1000, 20, 'red')
  f.projectiles(0.02, 0.02)
  assert.equal(f.p.shield, 65)
  f.fire({ x: 0, y: 0, z: 10 }, f.p, 1000, 20, 'red')
  f.projectiles(0.02, 0.02)
  assert.equal(f.p.shield, 45)
  const gem = f.spawn('gem', 1, 1, 1, 0.5)
  f.advance(gem, 0.01)
  assert.ok(gem.dead)
  assert.equal(f.r.items, 1)
})
test('progress, settings, loadouts, upgrades and save validation', () => {
  const s = fresh()
  s.level = 12
  s.eq = [1, 2, 0]
  s.up[0] = 4
  s.started = true
  s.ac = 25
  s.settings.vol = 50
  s.builds.push([...s.eq])
  assert.deepEqual(decode(JSON.stringify(s)), s)
  assert.equal(new Flight(s, 0).st[0], 22)
  assert.throws(() => decode('{}'))
  assert.throws(() => decode(JSON.stringify({ ...s, eq: [5, 4, 4] })))
})
test('all weapon options activate and consume energy', () => {
  for (let group = 0; group < 3; group++)
    for (let i = 0; i < gear[group].length; i++) {
      const s = fresh()
      s.eq[group] = i
      const f = new Flight(s, 0)
      const a = f.spawn('enemy', 0, 0, 30, 1, 100)
      const k = []
      k[[10, 11, 8][group]] = true
      f.attack(0.01, k, null)
      assert.ok(f.timer(['gun', 'missile', 'special'][group]))
      if (group < 2) assert.ok(f.shots.length)
      if (group === 2 && i === 0) assert.ok(a.dead)
      assert.equal(f.p.energy, f.st[9] - gear[group][i][4])
    }
})

test('precision roll is triggered by an incoming close projectile, not a distant one', () => {
  for (const [z, expected] of [
    [3, 1],
    [10, 0],
  ]) {
    const f = new Flight(fresh(), 0)
    f.fire({ x: 0, y: 0, z }, f.p, 22, 10, 'red')
    const keys = []
    keys[6] = true
    f.tick(1 / 60, keys)
    assert.equal(f.r.perfect, expected)
    assert.equal(f.timer('focus'), expected === 1)
    for (let i = 0; i < 111; i++) f.tick(1 / 60)
    assert.equal(f.timer('focus'), false)
  }
})
test('rescue is optional, cannot be targeted, restores shield and pays only once', () => {
  const f = new Flight(fresh(), 0)
  f.t = 15
  f.objectives()
  const a = f.objects[0]
  assert.equal(a.type, 'pod')
  assert.equal(f.targetable(a), false)
  f.p.shield = 0
  f.p.x = a.x
  f.p.y = a.y
  a.z = 0.5
  f.tick(1 / 60)
  f.tick(1 / 60)
  assert.equal(f.r.rescues, 1)
  assert.equal(f.p.shield, f.st[5])
  assert.equal(f.r.ac, 75)
})
test('specialists deploy additional drones, reduce damage and telegraph shots', () => {
  const f = new Flight(fresh(), 4)
  const tank = f.spawn('enemy', 0, 0, 30, 1, 50, { kind: 15 })
  const pod = f.spawn('enemy', 2, 0, 30, 1, 50, { kind: 13 })
  f.hurt(pod, 20)
  assert.equal(pod.hp, 43)
  f.hurt(tank, 60)
  f.hurt(pod, 50)
  assert.equal(f.objects.filter((o) => o.kind === 3).length, 2)
  const gun = f.spawn('enemy', 0, 0, 40, 1, 50, { kind: 14, side: 1, fire: 1 })
  f.advance(gun, 0.1)
  assert.equal(gun.sight.x, 0)
  f.p.x = 10
  f.advance(gun, 1)
  assert.equal(f.shots.length, 3)
  assert.equal(gun.sight, null)
})
test('scramble lasts 90 seconds with six elites and valid unlock data', () => {
  const s = fresh()
  s.up.fill(3)
  const f = new Flight(s, 0, 'scramble')
  const elite = new Set()
  for (let j = 0; !f.end && j < 5600; j++) {
    pilot(f, j)
    for (const a of f.objects) if (a.elite) elite.add(a.kind)
  }
  assert.equal(f.end, 'won')
  assert.ok(Math.abs(f.r.time - 90) < 0.02)
  assert.equal(elite.size, 6)
  assert.deepEqual(decode(JSON.stringify(s)), s)
})
test('boss curtain has a traversable opening along the indicated axis', () => {
  const f = new Flight(fresh(), 5, 'rush')
  f.form(1)
  f.nextFire = 100
  f.bossTime = f.curtainAt - 1
  f.boss(0.01)
  const { axis, opening } = f.curtain
  f.boss(1)
  assert.ok(f.shots.length > 25)
  assert.ok(f.shots.every((o) => Math.abs(o[axis] - opening) > 2.5))
})

import { samplePad } from './controller.js'
test('standard controller movement, dead zone, buttons, and edge triggering', () => {
  const gamepad = {
    axes: [0.1, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
  }
  const neutral = samplePad(gamepad)
  assert.equal(neutral.move.x, 0)
  gamepad.axes = [0.585, 0, 1, -1]
  for (const i of [7, 6, 9]) gamepad.buttons[i].pressed = true
  const first = samplePad(gamepad, neutral)
  assert.ok(Math.abs(first.move.x - 0.5) < 1e-6)
  assert.ok(first.aim.y > 0.7 && first.aim.x < 0.71)
  assert.ok(first.actions[10] && first.actions[11] && first.pause)
  assert.equal(samplePad(gamepad, first).pause, false)
  const f = new Flight(fresh(), 0)
  f.move(0.01, [0, 0, 0, first.move.x])
  assert.ok(Math.abs(f.p.x - 0.005 * f.st[7]) < 0.0001)
})

test('a pooled projectile starts a new trail at its new emitter and resets the spread lane', () => {
  const f = new Flight(fresh(), 0)
  const at = { x: 1, y: -2, z: 7 }
  f.fire(f.p, at, 100, 1, 'missile', { limit: 0.1, lane: -1 })
  const first = f.shots[0],
    serial = first.serial
  f.projectiles(0.1, 0.1)
  f.fire(at, f.p, 30, 1)
  const next = f.shots[0]
  assert.equal(first, next)
  assert.notEqual(next.serial, serial)
  assert.deepEqual([next.ox, next.oy, next.oz, next.range, next.lane], [1, -2, 7, 0, 0])
})

test('charge cues occur once per threshold and the charged impact emits a single blast', () => {
  const events = []
  const f = new Flight(fresh(), 0, '', null, (type) => events.push(type))
  f.spawn('enemy', 0, 0, 12, 1, 1000, { kind: 0 })
  for (let i = 0; i < 90; i++) f.attack(1 / 60, { 12: true })
  f.attack(1 / 60, {})
  f.projectiles(0.2, 0.2)
  assert.deepEqual(events, ['charging', 'ready', 'charge', 'hit', 'detonate'])
})

test('hit light stays on the near surface for both direct and grazing shots', () => {
  for (const x of [0, 1.13, -1.13]) {
    const hits = []
    const f = new Flight(fresh(), 0, '', null, (type, p) => {
      if (type === 'hit') hits.push(p)
    })
    const target = f.spawn('enemy', 0, 0, 12, 1, 1000, { kind: 1 })
    f.fire({ x, y: 0, z: 0 }, { x, y: 0, z: 12 }, 130, 5, 'laser')
    f.projectiles(0.15, 0.15)
    assert.equal(hits.length, 1)
    const hit = hits[0]
    assert.equal(Math.sign(hit.x), Math.sign(x))
    assert.ok(hit.z < target.z)
    assert.ok(Math.abs(Math.hypot(hit.x, hit.y, hit.z + 0.27 - target.z) - target.r) < 1e-6)
    assert.equal(target.hp, 995)
  }
})
