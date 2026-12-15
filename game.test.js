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
