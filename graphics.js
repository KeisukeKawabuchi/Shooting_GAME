import { sunlight } from './sunlight.js'
import { trails } from './trails.js'
import { foe, flagship, weakPoint, articulate } from './noctis.js'
import { fighter } from './fighter.js'
import { magma } from './worlds.js'
import { impacts, barrage } from './impact.js'
import { environment, optics, deflector } from './optics.js'
import * as T from 'three'
import { outriders, transport, corridor, scenery, objectModel } from './art.js'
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
export const depthAvailable = renderer.extensions.has('EXT_color_buffer_float')
if (depthAvailable) environment(renderer, scene)
const lens = optics(renderer)
const lightRig = sunlight(scene, renderer)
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
let lastFlight
let lanes,
  escort,
  ship,
  key,
  quality,
  back,
  bgId,
  shake = 0,
  fx = 1
const wing = outriders(fighter({ ship: 0, color: 0, eq: [0, 0, 0] })),
  surface = magma()
scene.add(wing, surface)
const barrier = deflector(),
  impact = impacts(scene),
  tracers = trails(scene),
  drawBarrage = barrage(scene)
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
  impact.add(type, p)
  tracers.burst(type, p)
  if (type === 'damage' || type === 'boom') shake = 0.36
  const n = { damage: 14, kill: 36, detonate: 18, hit: 7, gem: 13, boom: 105, wave: 100, missile: 5 }[type]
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
      life: type === 'hit' ? 0.09 + Math.random() * 0.16 : Math.random() * 0.54 + 0.18,
      size: type === 'boom' ? 0.41 : 0.21,
      color: new T.Color(
        ['gem', 'wave', 'missile'].includes(type) ? 0x36edff : i % 3 ? 0xff6816 : 0xffeb93,
      ).multiplyScalar(3),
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
      if (m.material.isShaderMaterial || m.material.userData.owned) m.material.dispose()
    }
  })
}
export function resize(q = quality ?? 2) {
  quality = q
  const w = innerWidth,
    h = innerHeight
  // Keep float targets and MSAA within a finite budget even on HiDPI 4K screens.
  const pixels = [1000000, 2100000, 4100000, 8300000][q]
  renderer.setPixelRatio(Math.min(devicePixelRatio, [0.62, 0.85, 1.25, 2][q], Math.sqrt(pixels / (w * h))))
  renderer.setSize(w, h, false)
  lens.resize(quality)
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
  surface.visible = battle && c === 2
  bgId = id
  sky.style.transform = ''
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
      escort = c === 8 ? transport() : fighter({ ship: 0, color: 3, eq: [0, 0, 0] })
      scene.add(escort)
    }
  }
}
let exhibit
function clearExhibit() {
  if (!exhibit) return
  scene.remove(exhibit)
  exhibit = null
}
function displayModel(index, time, angle, zoom) {
  const boss = index > 18,
    id = boss ? Math.min(11, index - 19) : index - 1,
    stage = Math.max(0, index - 30)
  if (exhibit?.userData.index !== index) {
    clearExhibit()
    const key = boss ? 'boss' + id + '-' + stage : 'enemy' + id
    exhibit = template(key, () => (boss ? flagship(id, stage) : foe(id))).clone()
    exhibit.userData.index = index
    exhibit.userData.extent = new T.Box3().setFromObject(exhibit).getSize(new T.Vector3()).length()
    scene.add(exhibit)
  }
  exhibit.position.copy(ship.position)
  exhibit.scale.setScalar((zoom * Math.min(1, cam.aspect / 1.74) * 9.36) / exhibit.userData.extent)
  exhibit.rotation.set(angle[1], angle[0] - 0.26, 0, 'YXZ')
  articulate(exhibit, time)
}
function template(key, create) {
  if (!templates.has(key)) {
    templates.set(key, create())
    pool.set(key, [])
  }
  return templates.get(key)
}
export function menu(s, time, hangar, angle, index = 0, zoom = 1) {
  sync(s)
  clear()
  barrier.visible = false
  wing.visible = false
  particles.count = 0
  drawBarrage([])
  tracers.reset()
  impact.update(2, 0)
  bits.length = 0
  const aspect = cam.aspect
  const intro = document.body.dataset.page === 'cinema' || document.body.dataset.page === 'ending'
  if (intro) wing.userData.update(time % 6, 0)
  cam.fov = 36
  cam.updateProjectionMatrix()
  cam.position.set(0, 0, 16)
  ship.scale.setScalar(Math.min(1, aspect / 1.74) * (hangar ? 0.87 : 0.936))
  ship.position.set(
    (hangar ? -0.21 : 0.18) * 10.4 * aspect,
    (hangar ? 0.1 : 0.18) + Math.sin(time * 0.85) * 0.13,
    0,
  )
  ship.rotation.set(
    hangar ? angle[1] : 0.49 + Math.sin(time * 0.5) * 0.06,
    hangar ? angle[0] : -0.866 + Math.cos(time * 0.32) * 0.103,
    hangar ? 0 : -0.23,
    'YXZ',
  )
  ship.visible = !index
  if (index) displayModel(index, time, angle, zoom)
  else {
    clearExhibit()
    ship.scale.multiplyScalar(zoom)
  }
  if (intro) {
    ship.position.set(
      6 * Math.sin(time * 0.18),
      0.5 + 2 * Math.sin(time * 0.22),
      -1 + 4 * Math.cos(time * 0.25),
    )
    ship.rotation.set(0.31, -time * 0.18, Math.sin(time * 0.2) * 0.36, 'YXZ')
  }
  for (const m of ship.children)
    if (m.userData.jet) m.scale.z = (hangar ? 1.4 : 11.1) / m.userData.jet + Math.sin(time * 17) * 0.22
  ship.children.forEach((m) => {
    if (m.userData.jet) m.material.uniforms.time.value = time
  })
  dust.position.z = ((time * 1.8) % 100) - 80
  lightRig.setup(0, quality, false, 0)
  lightRig.follow(exhibit || ship, 6.25 * zoom)
  lens.draw(scene, cam, fx)
}
function make(a, f) {
  const k = a.type
  if (k === 'enemy') return foe(a.kind)
  if (k === 'core') return flagship(f.c, f.stage)
  if (k === 'part' || k === 'turret') return weakPoint(a.generator)
  return objectModel(a)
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
  clearExhibit()
  ship.visible = true
  if (f !== lastFlight) {
    bits.length = 0
    tracers.reset()
    impact.update(2, 0)
    shake = 0
    lastFlight = f
  }
  background(f.c, true, f.c === 11 ? Math.max(0, f.stage) : 0)
  const { p } = f
  shake = Math.max(0, shake - dt * 1.6)
  const jitter = () => shake * fx * (Math.random() - 0.5)
  cam.position.set(p.x * 0.59 + jitter(), p.y * 0.72 + 3.6 + jitter(), 17 - p.z)
  cam.fov =
    54 +
    (f.speed - 1) * 12 +
    fx *
      ((f.timer('focus') ? (6 * f.cd.focus) / 1.8 : 0) -
        (f.timer('arrival') ? 9 * Math.sin((Math.PI * f.cd.arrival) / 2.1) : 0))
  cam.updateProjectionMatrix()
  ship.scale.setScalar(0.455)
  ship.position.set(p.x, p.y, -p.z)
  ship.rotation.set(
    0.22,
    p.bank * 0.22,
    p.bank + (f.timer('roll') ? (f.dir * 6.283 * f.cd.roll) / 0.42 : 0),
    'YXZ',
  )
  for (const m of ship.children)
    if (m.userData.jet) m.scale.z = (f.timer('drive') ? 10 : 4 * f.speed) / m.userData.jet
  barrier.visible = ['guard', 'wall', 'absorb', 'drive', 'safe'].some((id) => f.timer(id))
  ship.children.forEach((m) => {
    if (m.userData.jet) m.material.uniforms.time.value = f.clock
  })
  barrier.material.uniforms.time.value = f.clock
  barrier.material.uniforms.pulse.value = f.cd.safe > 0 ? f.cd.safe : 0
  barrier.material.uniforms.drive.value = f.timer('drive') ? 1 : 0
  barrier.position.copy(ship.position)

  lanes.children.forEach((g, i) => (g.position.z = (f.travel % 56) - 56 * i - p.z))
  lanes.visible = !((f.c === 11 && f.stage > 0) || (f.c === 10 && f.t < 130) || (f.c === 4 && f.t < 65))
  if (escort) {
    escort.visible = !f.core
    escort.position.set(f.c === 8 ? 0 : 8, f.c === 8 ? -2 : 2, f.c === 8 ? -7 : -6)
    escort.scale.setScalar(f.c === 8 ? 0.8 : 0.304)
    for (const part of escort.children)
      if (part.userData.jet) {
        part.scale.z = 5 / part.userData.jet
        part.material.uniforms.time.value = f.clock
      }
  }
  if (surface.visible) {
    surface.position.set(0, -12, -70 - p.z)
    surface.material.uniforms.clock.value = f.clock
    surface.material.uniforms.travel.value = f.travel
  }
  if (f.c === 5) {
    back.position.set(-7, 12, -128)
    back.rotation.z = 0.12
    back.material.uniforms.clock.value = f.clock
  } else if (f.c === 7 || f.c === 8) back.userData.update(f.clock)
  else {
    const station = f.c === 0
    back.position.set(
      station ? 61 + 11 * Math.sin(f.clock * 0.12) : 0,
      station ? 15 : 0,
      -112 + Math.sin(f.clock * 0.07) * 13,
    )
    back.rotation.set(station ? 0.35 : 0, station ? -0.94 : 0, f.clock * 0.026)
    back.scale.setScalar(station ? 1.26 : f.c === 11 ? 1.92 : 1.32)
  }
  wing.userData.update(f.clock, p.z)
  if (f.core || f.c === 9) wing.visible = false
  sky.style.transform =
    'scale(1.06) translate(' + -p.x * 0.09 + '%,' + (0.1 * p.y + 1.15 * Math.sin(f.clock * 0.07)) + '%)'
  dust.position.z = 0
  const pos = stars.attributes.position
  for (let i = 0; i < pos.count; i++) {
    let z = pos.getZ(i) + f.speed * dt * 27
    pos.setZ(i, z > 17 ? -110 : z)
  }
  pos.needsUpdate = true
  drawBarrage(f.shots)
  impact.update(dt, fx)
  tracers.draw(f, ship, dt, fx)
  const current = new Set(f.objects)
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
          : a.type + a.env + (a.generator ? 'generator' : '')
    if (m && m.userData.key !== id) {
      scene.remove(m)
      pool.get(m.userData.key).push(m)
      m = null
    }
    if (!m) {
      const original = template(id, () => make(a, f))
      m = pool.get(id).pop() || original.clone()
      m.userData.key = id
      active.set(a, m)
      scene.add(m)
    }
    m.position.set(a.x, a.y, -a.z)
    m.visible = !a.dim || Math.floor(f.clock * 5) % 5 === 0
    const scale = a.elite ? 1.44 : a.drone ? 0.74 : 1
    if (a.type === 'core') articulate(m, f.clock * (f.stage + 1))
    m.scale.setScalar(scale)
    m.rotation.z = ['enemy', 'core'].includes(a.type)
      ? Math.sin(a.age) * 0.22
      : a.type === 'gate'
        ? 0
        : a.age * 0.67
    if (a.type === 'enemy') {
      if ([3, 10, 11, 13, 16].includes(a.kind)) m.rotation.z = a.age * (a.kind === 16 ? 1.65 : 0.96)
      else m.rotation.z = -Math.max(-0.7, Math.min(0.7, (a.mx || 0) * 0.04))
      m.rotation.x = 0.19 + 0.11 * Math.sin(a.age * 2.5)
      m.rotation.y = -Math.max(-0.5, Math.min(0.5, (a.mx || 0) * 0.028))
    }
    if (a.type === 'gem' || a.type === 'rock') m.rotation.y = a.age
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
    temp.rotation.z = Math.atan2(b.vy, b.vx)
    temp.scale.set(b.life * b.size * 6.9, b.life * b.size * 0.44, b.life * b.size)
    temp.updateMatrix()
    particles.setMatrixAt(i, temp.matrix)
    particles.setColorAt(i, b.color)
  })
  particles.instanceMatrix.needsUpdate = true
  if (particles.instanceColor) particles.instanceColor.needsUpdate = true
  lightRig.setup(f.c, quality, true, Math.max(0, f.stage))
  const boss = active.get(f.core)
  lightRig.follow(boss || ship, boss ? 18 : 3.18)
  lens.draw(scene, cam, fx)
}
// Still photography reuses the frozen scene. Keep a separate camera so that
// free orbit cannot change the aiming ray or the next frame's chase camera.
const still = new T.PerspectiveCamera(39, 1, 0.1, 400)
export function photograph(f, pose) {
  const target = pose.boss && active.get(f.core)
  const subject = target || ship
  const radius = target ? 18 : 2.74
  const distance = ((target ? 37 : 7.15) / pose.zoom) * Math.max(1, 1.54 / cam.aspect)
  still.aspect = cam.aspect
  still.position
    .setFromSphericalCoords(distance, Math.PI / 2 - pose.elevation, pose.yaw)
    .add(subject.position)
  still.lookAt(subject.position)
  still.updateProjectionMatrix()
  lightRig.follow(subject, radius * 1.12)
  lens.draw(scene, still, fx, pose.focus ? distance : 0)
}
function skyImage() {
  const src = getComputedStyle(sky).backgroundImage.match(/url\(["']?(.*?)["']?\)/)?.[1]
  if (!src) throw Error('Sky unavailable')
  const image = new Image()
  image.src = src
  return image
}
export async function capture(f, pose) {
  const image = skyImage()
  await image.decode()
  const limit = Math.min(
    3840,
    renderer.capabilities.maxTextureSize,
    renderer.capabilities.maxRenderbufferSize || 3840,
  )
  const scale = Math.min(
    limit / Math.max(innerWidth, innerHeight),
    Math.sqrt(8294400 / (innerWidth * innerHeight)),
  )
  const w = Math.max(1, Math.floor(innerWidth * scale)),
    h = Math.max(1, Math.floor(innerHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const context = canvas.getContext('2d')
  const cover = Math.max(w / image.width, h / image.height)
  const transform = new DOMMatrix(getComputedStyle(sky).transform)
  context.save()
  context.translate(w / 2, h / 2)
  context.transform(
    transform.a,
    transform.b,
    transform.c,
    transform.d,
    transform.e * scale,
    transform.f * scale,
  )
  context.filter = sky.style.filter
  context.drawImage(
    image,
    (-cover * image.width) / 2,
    (-cover * image.height) / 2,
    cover * image.width,
    cover * image.height,
  )
  context.restore()
  try {
    renderer.setDrawingBufferSize(w, h, 1)
    lens.resize(quality)
    photograph(f, pose)
    context.drawImage(view, 0, 0)
  } finally {
    resize()
    photograph(f, pose)
  }
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw Error('PNG unavailable')
  const link = document.createElement('a')
  link.download = 'Astral-Vanguard-' + Date.now() + '.png'
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  return w + ' × ' + h
}
