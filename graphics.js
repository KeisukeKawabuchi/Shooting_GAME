import * as T from 'three'
import { ally, corridor, fighter, foe, glow, scenery, objectModel, colors } from './art.js'
import { chapters } from './data.js'
const sky = document.querySelector('#sky'),
  view = document.querySelector('#view'),
  hud = document.querySelector('#hud')
export const ctx = hud.getContext('2d')
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(36, 1, 0.1, 400)
const renderer = new T.WebGLRenderer({
  canvas: view,
  alpha: true,
  antialias: true,
  powerPreference: 'high-performance',
})
scene.add(new T.HemisphereLight(0xcde4ff, 0x536dba, 2.05))
for (let [x, y, z, color, power] of [
  [4, 7, -3, 0xfff7e8, 3.3],
  [-6, 1, 4, 0x77aeff, 2],
  [1, 1, -6, 0xb4fbff, 3],
]) {
  const sun = new T.DirectionalLight(color, power)
  scene.add(sun)
  sun.position.set(x, y, z)
}
const stars = new T.BufferGeometry(),
  arr = []
for (let i = 0; i < 1200; i++)
  arr.push(Math.random() * 180 - 90, Math.random() * 120 - 60, -Math.random() * 130)
stars.setAttribute('position', new T.Float32BufferAttribute(arr, 3))
const dust = new T.Points(
  stars,
  new T.PointsMaterial({ color: 0x9edaff, size: 0.092, transparent: true, opacity: 0.8 }),
)
scene.add(dust)
let lanes,
  escort,
  ship,
  key,
  quality,
  back,
  bgId,
  shake = 0,
  fx = 1
const barrier = new T.Mesh(
  new T.IcosahedronGeometry(2.15, 2),
  new T.MeshBasicMaterial({ color: 0x37dfff, transparent: true, opacity: 0.27, wireframe: true }),
)
scene.add(barrier)
const pool = new Map(),
  active = new Map(),
  templates = new Map()
const particles = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), 600)
particles.frustumCulled = false
scene.add(particles)
const temp = new T.Object3D(),
  bits = []
export function effect(type, p) {
  if (!p) return
  if (type === 'damage' || type === 'boom') shake = 0.36
  const n = { damage: 14, kill: 28, hit: 4, gem: 13, boom: 105, wave: 100, missile: 5 }[type]
  if (!n) return
  for (let i = 0; i < n * fx && bits.length < 600; i++) {
    const a = Math.random() * 6.28,
      s = type === 'wave' ? 36 : 2 + Math.random() * 14
    bits.push({
      x: p.x,
      y: p.y,
      z: -p.z,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      vz: Math.random() * 10 - 5,
      life: Math.random() * 0.54 + 0.18,
      size: type === 'boom' ? 0.64 : 0.23,
      color: new T.Color(['gem', 'wave', 'missile'].includes(type) ? 0x36edff : i % 2 ? 0xff7623 : 0xffeb93),
    })
  }
}
function clear() {
  for (const [a, m] of active) {
    scene.remove(m)
    pool.get(m.userData.key).push(m)
  }
  active.clear()
}
function dispose(o) {
  o.traverse((m) => {
    if (m.isMesh) {
      m.geometry.dispose()
      if (m.material.isShaderMaterial) m.material.dispose()
    }
  })
}
export function resize(q = quality ?? 2) {
  quality = q
  const w = innerWidth,
    h = innerHeight
  renderer.setPixelRatio(Math.min(devicePixelRatio, [0.62, 0.85, 1.25, 2][q]))
  renderer.setSize(w, h, false)
  cam.aspect = w / h
  cam.updateProjectionMatrix()
  hud.width = w
  hud.height = h
}
addEventListener('resize', () => resize())
resize()
function sync(s) {
  const next = [s.ship, s.color, ...s.eq].join('-')
  if (next !== key) {
    if (ship) {
      scene.remove(ship)
      dispose(ship)
    }
    ship = fighter(s)
    scene.add(ship)
    key = next
  }
  if (s.settings.quality !== quality) resize(s.settings.quality)
  fx = s.settings.fx / 100
}
export function background(c = 0, battle = false, phase = 0) {
  let id = [c, battle, phase].join()
  if (bgId === id) return
  bgId = id
  const neb = [1, 5, 6, 9, 11].includes(c)
  sky.dataset.sky = neb ? 'nebula' : 'orbit'
  if (!document.body.classList.contains('offline'))
    sky.style.backgroundImage = 'url(/' + (neb ? 'nebula' : 'orbit') + '.webp)'
  sky.style.filter =
    'hue-rotate(' + (chapters[c][10] + phase * 43) + 'deg) brightness(' + (battle ? 0.59 : 1) + ')'
  for (const m of [back, lanes, escort])
    if (m) {
      scene.remove(m)
      dispose(m)
    }
  back = lanes = escort = null
  if (battle) {
    back = scenery(c)
    scene.add(back)
    lanes = new T.Group()
    const segment = corridor(c)
    for (let i = 0; i < 5; i++) lanes.add(segment.clone())
    scene.add(lanes)
    if ([7, 8, 10].includes(c)) {
      escort = ally(c === 8)
      scene.add(escort)
    }
  }
}
export function menu(s, time, hangar, angle) {
  sync(s)
  clear()
  barrier.visible = false
  particles.count = 0
  const aspect = cam.aspect
  cam.fov = 36
  cam.updateProjectionMatrix()
  cam.position.set(0, 0, 16)
  ship.scale.setScalar(Math.min(1, aspect / 1.74) * (hangar ? 0.87 : 0.94))
  ship.position.set(
    (hangar ? -0.21 : 0.208) * 10.4 * aspect,
    (hangar ? 0.1 : 0.18) + Math.sin(time * 0.85) * 0.13,
    0,
  )
  ship.rotation.set(
    hangar ? angle[1] : 0.36 + Math.sin(time * 0.5) * 0.042,
    hangar ? angle[0] : -1.02 + Math.cos(time * 0.32) * 0.058,
    hangar ? 0 : -0.23,
    'YXZ',
  )
  for (const m of ship.children)
    if (m.userData.jet) m.scale.z = (hangar ? 1.4 : 8.8) / m.userData.jet + Math.sin(time * 17) * 0.22
  dust.position.z = ((time * 1.8) % 100) - 80
  renderer.render(scene, cam)
}
const traceGeo = new T.SphereGeometry(1, 7, 5)
function make(a, f) {
  const k = a.type || a.kind
  if (k === 'enemy') return foe(a.kind)
  if (k === 'core') return foe(f.c, true, f.stage)
  if (a.type) return objectModel(a)
  const g = new T.Group(),
    red = a.hostile,
    col = red ? 0xff1842 : k === 'missile' ? 0xffb941 : colors[f.s.eq[0]],
    r = red ? 0.29 : k === 'charge' ? 0.48 : 0.115
  const line = new T.Mesh(traceGeo, new T.MeshBasicMaterial({ color: red ? 0xffcca0 : 0xd8ffff }))
  line.scale.set(r, r, red ? 0.56 : 1.45)
  g.add(line)
  const m = glow(g, col, 0, 0, 0, r * 7)
  if (!red) m.scale.y *= 1.35
  if (k === 'missile') for (let i = 1; i < 6; i++) glow(g, col, 0, 0, -i * 0.69, 0.85 - i * 0.09)
  return g
}
const vec = new T.Vector3()
export function screen(a) {
  vec.set(a.x, a.y, -a.z).project(cam)
  return [((1 + vec.x) * innerWidth) / 2, ((1 - vec.y) * innerHeight) / 2]
}
export function ray(mouse) {
  if (!mouse) return null
  const h = Math.tan((cam.fov * Math.PI) / 360)
  return {
    x: (z) => cam.position.x + mouse.x * h * cam.aspect * (z + cam.position.z),
    y: (z) => cam.position.y + mouse.y * h * (z + cam.position.z),
  }
}
export function battle(f, dt) {
  sync(f.s)
  background(f.c, true, f.c === 11 ? Math.max(0, f.stage) : 0)
  const { p } = f
  shake = Math.max(0, shake - dt * 1.6)
  const jitter = () => shake * fx * (Math.random() - 0.5)
  cam.position.set(p.x * 0.59 + jitter(), p.y * 0.63 + 3.1 + jitter(), 17 - p.z)
  cam.fov = 54 + (f.speed - 1) * 12
  cam.updateProjectionMatrix()
  ship.scale.setScalar(0.41)
  ship.position.set(p.x, p.y, -p.z)
  ship.rotation.set(
    0.14,
    p.bank * 0.22,
    p.bank + (f.timer('roll') ? (f.dir * 6.283 * f.cd.roll) / 0.42 : 0),
    'YXZ',
  )
  for (const m of ship.children)
    if (m.userData.jet) m.scale.z = (f.timer('drive') ? 10 : 4 * f.speed) / m.userData.jet
  barrier.visible = ['guard', 'wall', 'absorb', 'drive', 'safe'].some((id) => f.timer(id))
  barrier.position.copy(ship.position)
  barrier.rotation.y = f.clock
  lanes.children.forEach((g, i) => (g.position.z = (f.travel % 56) - 56 * i - p.z))
  lanes.visible = !((f.c === 11 && f.stage > 0) || (f.c === 10 && f.t < 130) || (f.c === 4 && f.t < 65))
  if (escort) {
    escort.visible = !f.core
    escort.position.set(f.c === 8 ? 0 : 8, f.c === 8 ? -2 : 2, f.c === 8 ? -7 : -6)
    escort.scale.setScalar(f.c === 8 ? 0.8 : 0.57)
  }
  back.position.set(f.c === 0 ? 28 : 0, 0, -112 + Math.sin(f.clock * 0.07) * 13)
  back.rotation.z = f.clock * 0.026
  back.scale.setScalar(f.c === 0 ? 0.69 : 1.32)
  dust.position.z = 0
  const pos = stars.attributes.position
  for (let i = 0; i < pos.count; i++) {
    let z = pos.getZ(i) + f.speed * dt * 27
    pos.setZ(i, z > 17 ? -110 : z)
  }
  pos.needsUpdate = true
  const current = new Set([...f.objects, ...f.shots])
  for (const [a, m] of active)
    if (!current.has(a)) {
      scene.remove(m)
      active.delete(a)
      pool.get(m.userData.key).push(m)
    }
  for (const a of current) {
    let m = active.get(a)
    const id =
      a.type === 'core'
        ? 'boss' + f.c + '-' + f.stage
        : a.type === 'enemy'
          ? 'enemy' + a.kind
          : a.type
            ? a.type + a.env
            : a.kind + f.s.eq[0]
    if (m && m.userData.key !== id) {
      scene.remove(m)
      pool.get(m.userData.key).push(m)
      m = null
    }
    if (!m) {
      if (!pool.has(id)) {
        pool.set(id, [])
        templates.set(id, make(a, f))
      }
      m = pool.get(id).pop() || templates.get(id).clone()
      m.userData.key = id
      active.set(a, m)
      scene.add(m)
    }
    m.position.set(a.x, a.y, -a.z)
    m.visible = !a.dim || Math.floor(f.clock * 12) % 4 === 0
    if (a.type) {
      const scale = a.flash > 0 ? 1.16 : 1
      m.scale.setScalar(scale)
      m.rotation.z = ['enemy', 'core'].includes(a.type)
        ? Math.sin(a.age) * 0.22
        : a.type === 'gate'
          ? 0
          : a.age * 0.67
      if (a.type === 'gem' || a.type === 'rock') m.rotation.y = a.age
    } else m.lookAt(a.x + a.vx, a.y + a.vy, -a.z - a.vz)
  }
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i]
    b.life -= dt
    if (b.life <= 0) {
      bits.splice(i, 1)
      continue
    }
    b.x += b.vx * dt
    b.y += b.vy * dt
    b.z += b.vz * dt
  }
  particles.count = bits.length
  bits.forEach((b, i) => {
    temp.position.set(b.x, b.y, b.z)
    temp.scale.setScalar(b.life * b.size)
    temp.updateMatrix()
    particles.setMatrixAt(i, temp.matrix)
    particles.setColorAt(i, b.color)
  })
  particles.instanceMatrix.needsUpdate = true
  if (particles.instanceColor) particles.instanceColor.needsUpdate = true
  renderer.render(scene, cam)
}
