import { facade } from './facades.js'
import { basalt, asteroid, crystal, belt, coast } from './minerals.js'
import { disk } from './worlds.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const PI = Math.PI,
  group = () => new T.Group()
const paper = 0xe5efff,
  grey = 0x768ba5,
  metal = 0x35455f,
  black = 0x0b1428,
  orange = 0xff5214,
  cyan = 0x20deff
const mats = new Map()
function mat(c, lit = false) {
  const key = c + ':' + lit
  if (!mats.has(key))
    mats.set(
      key,
      lit
        ? new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })
        : new T.MeshStandardMaterial({
            color: c,
            metalness: 0.61,
            roughness: 0.39,
            side: T.DoubleSide,
            flatShading: true,
          }),
    )
  return mats.get(key)
}
function mesh(g, geo, c, x = 0, y = 0, z = 0, lit = false) {
  const m = new T.Mesh(geo, mat(c, lit))
  g.add(m)
  m.position.set(x, y, z)
  return m
}
function block(g, c, x, y, z, w, h, d, lit = false) {
  return mesh(g, new T.BoxGeometry(w, h, d), c, x, y, z, lit)
}
function tube(g, c, x, y, z, r, l, n = 12, lit = false) {
  const m = mesh(g, new T.CylinderGeometry(r, r * 0.87, l, n), c, x, y, z, lit)
  m.rotation.x = PI / 2
  return m
}
function ring(g, c, x, y, z, r, w, lit = false, n = 40) {
  return mesh(g, new T.TorusGeometry(r, w, 6, n), c, x, y, z, lit)
}
// Extruded, chamfered armor plates in the XZ plane
function plate(g, c, pts, y, h, b = 0.025, lit = false) {
  const sh = new T.Shape(pts.map(([x, z]) => new T.Vector2(x, -z)))
  let geo = new T.ExtrudeGeometry(sh, { depth: h, bevelSize: b, bevelThickness: b, bevelSegments: 1 })
  geo.rotateX(-PI / 2)
  return mesh(g, geo, c, 0, y, 0, lit)
}
// Combine fixed panels by material and bake transforms once per design.
function bake(g) {
  const by = new Map()
  g.updateMatrixWorld()
  g.traverse((m) => {
    if (!m.isMesh) return
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
    geo.applyMatrix4(m.matrixWorld)
    if (m.matrixWorld.determinant() < 0) {
      for (const a of Object.values(geo.attributes))
        for (let i = 0; i < a.count; i += 3)
          for (let j = 0; j < a.itemSize; j++) {
            const k = i * a.itemSize + j
            const v = a.array[k]
            a.array[k] = a.array[k + a.itemSize]
            a.array[k + a.itemSize] = v
          }
    }
    if (!by.has(m.material)) by.set(m.material, [])
    by.get(m.material).push(geo)
  })
  const out = group()
  for (const [m, gs] of by) out.add(new T.Mesh(mergeGeometries(gs), m))
  return out
}
const cv = document.createElement('canvas')
cv.width = cv.height = 128
const ctx = cv.getContext('2d'),
  grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
for (let [r, a] of [
  [0, 1],
  [0.13, 0.8],
  [0.32, 0.32],
  [0.65, 0.07],
  [1, 0],
])
  grad.addColorStop(r, 'rgba(255,255,255,' + a + ')')
ctx.fillStyle = grad
ctx.fillRect(0, 0, 128, 128)
const glowMap = new T.CanvasTexture(cv),
  sprites = new Map()
export function glow(g, c, x, y, z, size) {
  if (!sprites.has(c))
    sprites.set(
      c,
      new T.SpriteMaterial({ color: c, map: glowMap, blending: T.AdditiveBlending, depthWrite: false }),
    )
  const m = new T.Sprite(sprites.get(c))
  g.add(m)
  m.position.set(x, y, z)
  m.scale.setScalar(size)
  return m
}
export const colors = [0x16ceff, 0xff642d, 0xa47aff, 0x39ffb7, 0xff288a, 0xffdb56, 0xffffff]
// Faction silhouettes stay distinct at range. Batch armor and lamps separately.
function fleetMesh(g, scale = 0.12) {
  const hull = bake(g),
    out = group()
  for (const lamps of [false, true]) {
    const parts = []
    for (const m of hull.children) {
      if (!!m.material.isMeshBasicMaterial !== lamps) continue
      const geo = m.geometry,
        colors = new Float32Array(geo.attributes.position.count * 3)
      const c = m.material.color.clone().multiplyScalar(lamps ? 2.55 : 1)
      for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
      geo.setAttribute('color', new T.BufferAttribute(colors, 3))
      parts.push(geo)
    }
    if (parts.length) {
      const geo = mergeGeometries(parts)
      out.add(new T.Mesh(geo, lamps ? lights : facade(geo, scale)))
    }
  }
  return out
}
const lights = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
export function objectModel(a) {
  const g = group(),
    gold = 0xffbc32
  switch (a.type) {
    case 'pod':
      tube(g, paper, 0, 0, 0, 1, 2.8, 8)
      tube(g, 0x0cf98b, 0, 0, 1.5, 0.78, 0.15, 8, true)
      ring(g, 0x51ffb4, 0, 0, 0, 2.45, 0.1, true, 24)
      block(g, black, 0, 0, 1.68, 0.88, 0.22, 0.13)
      block(g, black, 0, 0, 1.69, 0.22, 0.88, 0.13)
      glow(g, 0x12ff87, 0, 0, 0.7, 5)
      break
    case 'gem':
      mesh(g, new T.OctahedronGeometry(0.6), 0x08b9e6).scale.y = 1.55
      g.add(
        new T.LineSegments(
          new T.EdgesGeometry(g.children[0].geometry),
          new T.LineBasicMaterial({ color: 0xefffff }),
        ),
      )
      g.children[1].scale.y = 1.55
      glow(g, cyan, 0, 0, 0, 2)
      break
    case 'route':
      ring(g, gold, 0, 0, 0, 3, 0.18, true)
      ring(g, gold, 0, 0, 0, 3.5, 0.05, true, 8)
      break
    case 'box':
      block(g, grey, 0, 0, 0, 2.3, 2.3, 2.3)
      for (let x of [-0.72, 0.72]) block(g, gold, x, 0, 0, 0.23, 2.4, 2.4, true)
      break
    case 'gate':
      for (let y of [-0.4, 0, 0.4]) block(g, 0xff3039, 0, y, 0, 44, 0.14, 0.21, true)
      if (a.env === 2)
        for (let i = 0; i < 24; i++) mesh(g, new T.ConeGeometry(1.22, 6, 5), 0xff5010, i * 2 - 23, 1, 0, true)
      break
    case 'rock':
      if (a.env === 8) {
        block(g, metal, 0, 0, 0, 4, 4, 4)
        for (let y = -1.6; y < 2; y += 0.5) block(g, gold, 0, y, 0, 3, 0.09, 4.1, true)
      } else if (a.env === 3) g.add(new T.Mesh(crystal(1.86), basalt(3)))
      else if (a.env === 6) {
        mesh(g, new T.IcosahedronGeometry(1.4), metal)
        ring(g, orange, 0, 0, 0, 1.6, 0.17, true)
      } else g.add(new T.Mesh(asteroid(2.42, 3, 17), basalt(1)))
      break
  }
  return g
}
function relay(id) {
  const g = group(),
    station = id === 0 || id === 11
  const signal = [0, 4].includes(id) ? 0x43cfff : id === 9 ? 0xcb48ff : 0xff5128
  // Nested axial rails with radial airlocks and a separate service band.
  for (const [r, z, w] of [
    [19, -1, 0.51],
    [20, -2, 0.31],
    [21.2, 1, 0.66],
    [23.6, -2, 1.9],
    [25.5, 0.7, 1.47],
    [28, -1, 0.42],
    [29, -2, 0.12],
    [31, -4, 0.46],
  ]) {
    ring(g, metal, 0, 0, z, r, w, false, 112)
    if (w > 0.4) ring(g, r === 31 ? orange : signal, 0, 0, z + w, r, 0.051, true, 112)
  }
  for (let j = 0; j < 80; j++) {
    const m = group()
    m.rotation.z = (j * PI) / 40
    g.add(m)
    const major = j % 10 === 0
    const len = major ? 11.3 : j % 5 === 0 ? 6.9 : 3.7
    const tint = major ? grey : j % 5 === 0 ? 0xad8157 : j % 3 ? 0x536584 : 0x29374c
    block(m, metal, 24.3, 0, -0.5, len, 1.95, 6.1)
    block(m, tint, 24.8, 0, 2.83, len * 0.91, 1.8, 0.64)
    block(m, black, 24.4, 0, 3.18, len * 0.63, 1.28, 0.14)
    for (let k = 0; k < 3; k++) block(m, k === 0 ? grey : tint, 23.1 + k * 0.93, 0, 3.32, 0.56, 1.04, 0.19)
    block(m, black, 20.5, 0, -0.1, 1.94, 1.61, 3.66)
    block(m, j % 5 === 0 ? orange : signal, 20.5, 0, 1.81, 0.125, 1.34, 0.15, true)
    if (j % 2 === 0) {
      block(m, grey, 27.36, 0, -2.7, 6.84, 0.32, 0.43)
      block(m, metal, 30.44, 0, -4, 2.31, 0.92, 2.95)
      block(m, j % 4 ? orange : signal, 30.63, 0, -2.46, 0.58, 0.25, 0.13, true)
    }
    if (!major) continue
    const length = station ? 16 : 26
    for (const side of [-1, 1]) {
      block(m, grey, 29 + length * 0.5, side * 0.69, -2, length, 0.34, 0.6)
      block(m, black, 24.5, side * 0.77, 3.6, 8.7, 0.31, 0.51)
      block(m, signal, 24.5, side * 0.77, 3.9, 5.7, 0.095, 0.11, true)
      for (let k = 0; k < 6; k++) {
        block(m, 0x172647, 32.4 + k * 1.56, side * 2.25, -2, 1.41, 2.95, 0.33)
        block(m, 0x9aa2ae, 32.4 + k * 1.56, side * 3.67, -1.84, 1.41, 0.095, 0.096)
        block(m, grey, 32.4 + k * 1.56, 0, -2, 1.94, 0.13, 0.21).rotation.z = k % 2 ? 0.73 : -0.73
      }
    }
    const u = 28 + length
    block(m, metal, u, 0, -0.5, 4, 2.95, 7.3)
    tube(m, grey, u, 0, 3, 1.43, 3.21, 8)
    tube(m, black, u, 0, 4.68, 1.07, 0.38)
    tube(m, signal, u, 0, 4.92, 0.624, 0.21, 10, true)
    block(m, grey, u + 3.8, 0, -0.46, 6, 0.17, 0.21)
    block(m, orange, u + 6.82, 0, -0.46, 0.32, 0.18, 0.31, true)
  }
  return fleetMesh(g, 0.115)
}
function arcology() {
  const g = group()
  for (let j = 0; j < 38; j++) {
    const side = j % 2 ? 1 : -1,
      x = side * (23 + ((j * 31) % 29)),
      z = j * 1.47 - 28
    const h = 13 + ((j * 13) % 18) + 11 * Math.sin(j * 1.32),
      w = 3 + (j % 4) * 1.33,
      y = h - 24
    const accent = j % 6 === 0 ? orange : 0x9fe5ff
    block(g, j % 5 === 0 ? grey : metal, x, y - h * 0.5, z, w, h, 5)
    block(g, black, x, y + 0.6, z, w * 0.74, 1.32, 4)
    block(g, grey, x, y + 1.36, z, w * 0.68, 0.31, 3.85)
    block(g, accent, x, y + 1.17, z, w * 0.81, 0.089, 4.04, true)
    for (let i = 0; i < 3; i++) {
      const top = 1 + ((i + j) % 4)
      block(g, i % 2 ? metal : grey, x + w * (i - 1) * 0.21, y + 1.5 + top * 0.5, z, 0.65, top, 2.4)
      block(g, black, x - side * w * 0.47, y - h * 0.5, z - 1.55 + i * 1.55, w * 0.14, h * 0.872, 0.26)
    }
    if (j % 3 === 0) {
      block(g, grey, x, y + 4, z, 0.18, 7, 0.16)
      block(g, orange, x, y + 7.51, z, 0.24, 0.36, 0.22, true)
      block(g, metal, x - side * w * 0.5, y - h * 0.3, z, 2.4, h * 0.58, 1.36)
      block(g, accent, x - side * (w * 0.5 + 1.22), y - h * 0.28, z, 0.12, h * 0.4, 0.23, true)
    }
  }
  // Recessed service decks, transit rails and paired navigation strips.
  // Each 56-unit section meets its neighbors at the same height.
  const road = group()
  block(road, 0x090f1c, 0, -26, 0, 120, 3.94, 56)
  for (const side of [-1, 1]) {
    block(road, metal, side * 36, -23, 0, 40, 2, 56)
    block(road, grey, side * 16, -22.55, 0, 1, 4.2, 56)
    block(g, cyan, side * 15.43, -21.04, 0, 0.16, 0.106, 56, true)
    block(road, metal, side * 10, -22.29, 0, 2, 0.9, 56)
    block(road, black, side * 10, -21.76, 0, 1.65, 0.24, 56)
    block(g, side === 1 ? orange : cyan, side * 10.79, -21.61, 0, 0.126, 0.073, 56, true)
    for (let j = 0; j < 8; j++) {
      const z = -24.5 + 7 * j
      block(road, metal, side * 10, -23, z, 1, 2.1, 0.89)
      block(road, grey, side * 15.6, -22, z, 1.52, 4, 0.59)
      block(g, 0xbef7ff, side * 14.78, -20.14, z, 0.17, 0.55, 0.22, true)
      block(g, orange, side * 4.73, -23.93, z, 0.154, 0.074, 3.9, true)
    }
  }
  const model = fleetMesh(g, 0.151)
  model.add(bake(road))
  return model
}

export function scenery(id) {
  if (id === 5) return disk()
  if (id === 7 || id === 8) return flotilla()
  if (id === 2) return group()
  if ([0, 4, 9, 10, 11].includes(id)) return relay(id)
  return belt(id, true)
}

export function corridor(id) {
  if (id === 8) return arcology()
  if (id === 2) return coast()
  if (id === 1 || id === 3) return belt(id)
  const g = group()
  if ([4, 9, 10, 11].includes(id)) {
    const radius = id === 9 ? 30 : 22
    for (let i = 0; i < 4; i++) {
      const z = i * 14 - 28
      ring(g, metal, 0, 0, z, radius, 1.2, false, 12)
      ring(g, id === 9 ? 0xe26bff : id === 4 ? cyan : 0xff5043, 0, 0, z + 1.2, radius, 0.145, true, 12)
    }
    if (id !== 9)
      for (let j = 0; j < 12; j++) {
        const a = group()
        a.rotation.z = (j * PI) / 6
        g.add(a)
        block(a, black, 25, 0, 0, 5, 12, 56)
        for (let k = 0; k < 8; k++) block(a, metal, 22, 0, k * 7 - 25, 1, 9, 5)
        block(a, id === 4 ? cyan : orange, 21.6, 4, 0, 0.5, 0.18, 56, true)
      }
  }
  return fleetMesh(g, 0.091)
}
export function transport() {
  const g = group()
  tube(g, black, 0, 0, 0, 0.86, 6.9, 8)
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      block(g, j % 3 ? grey : 0xff8331, sign * 0.98, 0, -2.35 + j, 1.18, 1.48, 0.92)
      block(g, metal, sign * 1.54, 0, -2.35 + j, 0.22, 0.72, 0.86)
      block(g, cyan, sign * 1.66, 0.2, -2.35 + j, 0.05, 0.12, 0.56, true)
    }
    tube(g, metal, sign * 0.97, 0, 2.19, 0.691, 2.22)
    tube(g, grey, sign * 0.97, 0, 3.1, 0.588, 1)
    tube(g, cyan, sign * 0.97, 0, 3.65, 0.412, 0.13, 16, true)
    block(g, paper, sign * 0.63, 0.713, -2.29, 0.76, 1.02, 2.3)
    block(g, black, sign * 0.58, 1.16, -2.36, 0.69, 0.42, 1.48)
  }
  const model = fleetMesh(g, 0.38)
  for (const side of [-1, 1]) glow(model, cyan, side * 0.97, 0, 3.9, 3.4)
  return model
}
// The distant engagement is staged outside the playable corridor.
function dreadnought(friendly, variant) {
  const g = group(),
    main = friendly ? 0x758aa2 : 0x624458,
    trace = friendly ? cyan : 0xff4733
  const length = 15 + variant * 3
  tube(g, black, 0, 0, 0, 2.22, length * 1.6, 8)
  for (const side of [-1, 1]) {
    const wing = group()
    g.add(wing)
    wing.scale.x = side
    plate(
      wing,
      main,
      [
        [0, -length],
        [2, -length * 0.64],
        [4, -3],
        [5, 7],
        [3.2, 10],
        [0, 12],
      ],
      -1,
      2,
      0.34,
    )
    plate(
      wing,
      metal,
      [
        [0.3, -length * 0.78],
        [1.5, -6],
        [2.8, 3],
        [1.2, 10],
        [0.3, 8],
      ],
      1,
      1,
      0.25,
    )
    for (let k = 0; k < 19; k++) {
      const z = k * 1.04 - 10
      const x = 4.79 - Math.max(0, -z - 1) * 0.253
      block(wing, k % 4 === 0 ? grey : metal, x, 0.12, z, 0.45, 0.83 + (k % 3) * 0.27, 0.95)
      block(wing, black, x + 0.19, 0.34, z, 0.2, 0.41, 0.81)
      block(wing, trace, x + 0.32, 0.34, z, 0.068, 0.076, 0.47, true)
      if (k % 2 === 0) block(wing, metal, 1.41, -1.21, z, 1.44, 0.86, 0.8)
    }
    for (let k = 0; k < 9; k++) {
      const y = Math.sin(k * 1.3 + variant)
      block(wing, k % 2 ? black : metal, 3 + 0.3 * y, 0.35, k * 1.56 - 5, 1.4, 2.5 + 0.8 * y, 1.27)
      block(wing, trace, 3.8 + 0.3 * y, 0.27, k * 1.56 - 5, 0.17, 0.18, 0.95, true)
      block(wing, grey, 1.5, 1.8, k * 1.36 - 6, 1.7, 1.3 + y * 0.6, 0.98)
    }
    for (let j = 0; j < 3; j++) {
      tube(wing, black, 1.14 + j * 1.23, 0, 9, 0.94, 6 - j, 10)
      tube(wing, trace, 1.14 + j * 1.23, 0, 12.1 - 0.5 * j, 0.62, 0.35, 8, true)
    }
    block(wing, metal, 1.75, 3, 4, 1, 2.7, 1.4)
    block(wing, trace, 1.72, 4.2, 4, 1.22, 0.24, 1.64, true)
    block(wing, grey, 0.4, 4.7, 5, 0.14, 4, 0.21)
  }
  block(g, black, 0, 3.8, 4, 3.65, 1.74, 3)
  block(g, trace, 0, 4, 4, 3.86, 0.2, 3.16, true)
  return fleetMesh(g)
}
export function flotilla() {
  const formation = group()
  const team = [dreadnought(true, 1), dreadnought(false, 2), dreadnought(true, 0), dreadnought(false, 0)]
  const paths = [
    [-45, 17, -63, 1.75, 0.74, -0.32],
    [58, -14, -78, 2.1, -1.1, 0.14],
    [-29, -12, -65, 0.57, 0.91, -0.18],
    [43, 20, -85, 1.05, -0.5, 0.36],
    [-55, -35, -118, 1.23, 1.14, 0.24],
    [68, 34, -121, 1.19, -0.9, -0.36],
    [-76, 31, -127, 1.33, 0.51, 0.32],
    [82, -39, -132, 1.55, -1.2, 0.23],
    [-33, 6, -103, 0.43, 0.7, -0.3],
    [36, 0, -112, 0.54, -0.72, 0.24],
  ]
  for (let i = 0; i < paths.length; i++) {
    const [x, y, z, s, yaw, pitch] = paths[i],
      m = team[i % 4].clone()
    m.position.set(x, y, z)
    m.rotation.set(pitch, -yaw, pitch * 0.36)
    m.scale.setScalar(s)
    formation.add(m)
  }
  const volleys = []
  for (let i = 0; i < 16; i++) {
    const b = group()
    const color = i % 2 ? 0xff5626 : cyan
    tube(b, color, 0, 0, 0, 0.086, 6, 6, true)
    glow(b, color, 0, 0, 2.9, 1.78)
    formation.add(b)
    volleys.push(b)
  }
  formation.userData.update = (t) => {
    for (let j = 0; j < paths.length; j++) {
      const ship = formation.children[j]
      ship.position.y = paths[j][1] + Math.sin(t * 0.21 + j) * 2
      ship.position.x = paths[j][0] + Math.sin(t * 0.125 + j) * 6
    }
    volleys.forEach((b, j) => {
      const a = formation.children[j % 10].position,
        q = formation.children[(j + 3) % 10].position
      const v = (t * 0.54 + j * 0.113) % 1
      b.visible = v < 0.78
      b.position.lerpVectors(a, q, v / 0.78)
      b.lookAt(q)
    })
  }
  return formation
}
export function outriders(proto) {
  const squad = group()
  for (let i = 0; i < 2; i++) {
    const m = proto.clone()
    m.children.forEach((child) => {
      if (child.userData.jet) child.scale.z = 5 / child.userData.jet
    })
    squad.add(m)
  }
  squad.userData.update = (time, z) => {
    const t = time % 37
    squad.visible = t < 8
    squad.children.forEach((m, i) => {
      const s = i ? 1 : -1,
        u = Math.max(0, t - i * 0.38)
      m.position.set(
        s * (6 + u * 2 + Math.pow(u * 0.55, 2)),
        0.65 + u * 1.18 + i * 2.1,
        10 - z - 10 * u - u * u,
      )
      m.rotation.set(0.06, -s * 0.23, -s * (0.17 + Math.sin(u) * 0.26 + Math.max(0, u - 3) * 1.95))
      m.scale.setScalar(0.295)
      for (const part of m.children) if (part.userData.jet) part.material.uniforms.time.value = time
    })
  }
  return squad
}
