import { fresh, gear, load, enemyNames } from './data.js'
const id = 'astral-vanguard-1'
export function decode(raw) {
  const a = JSON.parse(raw),
    s = fresh()
  const ok = (x, k = 1e9) => Number.isInteger(x) && x >= 0 && x <= k
  const arr = (x, n) => Array.isArray(x) && x.length === n
  const equip = (e) =>
    arr(e, 3) && e.every((v, i) => ok(v, gear[i].length - 1)) && load({ eq: e }).every((v) => v <= 13)
  if (
    !ok(a.level, 12) ||
    (a.arcadeBest !== undefined && !ok(a.arcadeBest)) ||
    !ok(a.ac) ||
    !ok(a.diff, 3) ||
    !ok(a.ng) ||
    !ok(a.color, 6) ||
    !ok(a.ship, 1) ||
    !arr(a.up, 14) ||
    !a.up.every((v) => ok(v, 5)) ||
    !equip(a.eq) ||
    !Array.isArray(a.builds) ||
    a.builds.length > 3 ||
    !a.builds.every((e) => e === null || equip(e)) ||
    !Array.isArray(a.seen) ||
    !a.seen.every((v) => ok(v, enemyNames.length - 1)) ||
    !Array.isArray(a.scores) ||
    a.scores.length > 12 ||
    !a.scores.every((r) => !r || (ok(r.score) && ['S+', 'S', 'A', 'B', 'C', 'D'].includes(r.grade)))
  )
    throw Error('data')
  const cfg = a.settings
  if (
    !arr(cfg.keys, 15) ||
    !cfg.keys.every((k) => typeof k === 'string' && /^[a-zA-Z0-9]{1,25}$/.test(k)) ||
    !ok(cfg.quality, 3) ||
    !['vol', 'music', 'sfx', 'fx', 'sens'].every((k) => ok(cfg[k], k === 'sens' ? 200 : 100)) ||
    cfg.sens < 25
  )
    throw Error('config')
  return { ...s, ...a }
}
export function read() {
  const raw = localStorage.getItem(id)
  return raw ? decode(raw) : fresh()
}
export function save(s) {
  localStorage.setItem(id, JSON.stringify(s))
}
