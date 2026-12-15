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
            metalness: 0.44,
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
export function fighter(s) {
  const g = group(),
    light = colors[(s.eq[0] + s.color) % 7],
    white = s.ship ? 0x46577e : paper
  // Keel, faceted cockpit and long split prow
  plate(
    g,
    black,
    [
      [0, -5.65],
      [0.73, -1.7],
      [0.82, 2.3],
      [0, 2.94],
      [-0.82, 2.3],
      [-0.73, -1.7],
    ],
    -0.24,
    0.48,
    0.09,
  )
  plate(
    g,
    white,
    [
      [0, -5.85],
      [0.62, -1.6],
      [0.48, 0.5],
      [-0.48, 0.5],
      [-0.62, -1.6],
    ],
    0.14,
    0.25,
    0.065,
  )
  plate(
    g,
    metal,
    [
      [0, -3.34],
      [0.46, -1.44],
      [0.39, -0.42],
      [0, 0.14],
      [-0.39, -0.42],
      [-0.46, -1.44],
    ],
    0.38,
    0.14,
  )
  const glass = mesh(g, new T.SphereGeometry(1, 12, 8), 0x0b4263, 0, 0.47, -1.52)
  glass.scale.set(0.395, 0.46, 1.47)
  glass.rotation.x = 0.1
  for (let i = 0; i < 3; i++)
    plate(
      g,
      i === 0 ? white : grey,
      [
        [-0.43, -0.2 + i * 0.7],
        [0.43, -0.2 + i * 0.7],
        [0.54, 0.38 + i * 0.7],
        [-0.54, 0.38 + i * 0.7],
      ],
      0.45 - i * 0.055,
      0.18,
    )
  for (let sign of [-1, 1]) {
    const a = group()
    g.add(a)
    a.scale.x = sign
    // Swept main wing, spar, separate control surfaces and running lights
    plate(
      a,
      metal,
      [
        [0.64, -2.35],
        [4.93, 2.02],
        [5.45, 3.46],
        [1.4, 2.58],
        [0.7, 1.9],
      ],
      -0.19,
      0.22,
    )
    plate(
      a,
      white,
      [
        [1, -1.85],
        [4.86, 2.08],
        [5.19, 3.12],
        [3.93, 2.68],
        [2.73, 1.87],
        [1.18, 1.45],
      ],
      0.045,
      0.085,
    )
    plate(
      a,
      white,
      [
        [1.82, 1.68],
        [2.71, 1.98],
        [3.87, 2.8],
        [1.86, 2.37],
      ],
      0.02,
      0.1,
    )
    plate(
      a,
      black,
      [
        [1.4, -1.06],
        [3.82, 1.44],
        [3.23, 1.22],
        [1.6, 0.28],
      ],
      0.145,
      0.024,
    )
    plate(
      a,
      orange,
      [
        [2.89, 0.12],
        [3.24, 0.47],
        [3.64, 2.46],
        [3.3, 2.23],
      ],
      0.15,
      0.012,
    )
    plate(
      a,
      black,
      [
        [4.19, 1.49],
        [4.89, 2.17],
        [5.23, 3.18],
        [4.51, 2.87],
      ],
      0.14,
      0.04,
    )
    plate(
      a,
      light,
      [
        [4.52, 2.13],
        [4.73, 2.27],
        [5, 3.04],
        [4.85, 3],
      ],
      0.2,
      0.015,
      0.005,
      true,
    )
    for (let j = 0; j < 4; j++)
      block(a, grey, 2.12 + j * 0.14, 0.182, 1.19 + j * 0.05, 0.065, 0.025, 0.55).rotation.y = -0.31
    const x = 1.24
    tube(a, black, x, 0, 1.04, 0.63, 3.68, 8)
    for (let j = 0; j < 3; j++)
      tube(a, j === 1 ? grey : metal, x, 0, 2.6 + j * 0.18, 0.64 - j * 0.05, 0.17, 12)
    tube(a, black, x, 0, 3.06, 0.45, 0.18)
    ring(a, light, x, 0, 3.17, 0.37, 0.06, true)
    tube(a, 0xefffff, x, 0, 3.18, 0.31, 0.05, 16, true)
    plate(
      a,
      white,
      [
        [0.61, -2.21],
        [1.38, -1.29],
        [1.8, -0.3],
        [1.84, 1.98],
        [1.25, 2.47],
        [0.68, 2.29],
      ],
      0.25,
      0.24,
      0.09,
    )
    plate(
      a,
      metal,
      [
        [0.8, -1.42],
        [1.26, -1.06],
        [1.6, -0.14],
        [0.82, -0.34],
      ],
      0.56,
      0.055,
    )
    for (let i = 0; i < 5; i++) block(a, black, 1.13, 0.62, -0.9 + i * 0.106, 0.41, 0.025, 0.059)
    block(a, orange, 0.82, 0.594, 1, 0.125, 0.02, 2.21)
    block(a, light, 0.61, 0.45, -1.28, 0.046, 0.035, 2, true)
    // Canted tail fins
    const fin = group()
    a.add(fin)
    fin.position.set(1.43, 0.53, 0.55)
    fin.rotation.z = 1.12
    plate(
      fin,
      white,
      [
        [0, 0],
        [1.38, 1.73],
        [1.46, 2.45],
        [0, 1.63],
      ],
      0,
      0.09,
    )
    plate(
      fin,
      black,
      [
        [0.72, 0.97],
        [1.38, 1.76],
        [1.43, 2.37],
        [0.72, 1.97],
      ],
      0.1,
      0.02,
    )
    block(fin, orange, 1.06, 0.14, 1.82, 0.14, 0.03, 0.59)
    const gx = 2.25
    tube(a, metal, gx, -0.02, 0.85, 0.17, 0.96 + s.eq[0] * 0.18, 8)
    tube(a, black, gx, 0, -0.16, 0.08, 1.35 + s.eq[0] * 0.27, 8)
    for (let j = 0; j <= s.eq[1]; j++) tube(a, grey, 2.65 + j * 0.24, -0.28, 1.43, 0.115, 1.68, 6)
    if (s.ship)
      plate(
        a,
        grey,
        [
          [1, -3.5],
          [3.9, -1.3],
          [1, 0.1],
        ],
        -0.32,
        0.175,
      )
  }
  const model = bake(g)
  for (const x of [-1.24, 1.24]) {
    glow(model, light, x, 0, 3.28, 2.9)
    glow(model, 0x66eeff, x, 0, 3.31, 1.3)
    for (let i = 0; i < 2; i++) {
      const jet = new T.Mesh(
        new T.ConeGeometry(i ? 0.18 : 0.41, 1, 16, 1, true).translate(0, 0.5, 0).rotateX(PI / 2),
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          side: T.DoubleSide,
          uniforms: { color: { value: new T.Color(i ? 0xafffff : light) } },
          vertexShader:
            'varying float f; void main(){f=position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader:
            'uniform vec3 color;varying float f;void main(){gl_FragColor=vec4(color,0.86*pow(1.-f,1.6));}',
        }),
      )
      jet.userData.jet = i + 1
      jet.position.set(x, 0, 3.17)
      model.add(jet)
    }
  }
  return model
}
export function foe(id, boss = false, stage = 0) {
  const g = group(),
    red = boss ? [0xff394e, 0xff8722, 0xdd45ff, 0x54ffff][stage] : 0xff275a
  const n = boss ? [2, 3, 5, 6, 4, 8, 2, 4, 5, 3, 7, 4 + stage * 2][id] : id === 3 ? 6 : 2
  const scale = boss ? 1 : 0.32
  tube(g, metal, 0, 0, 0, 2.7, 4, 6 + (id % 5))
  ring(g, red, 0, 0, 2, 2, 0.16, true)
  mesh(g, new T.OctahedronGeometry(1.65), red, 0, 0, 2, true)
  if (boss) {
    ring(g, metal, 0, 0, -1, 4 + (id % 4), 0.4, false, n * 4)
    ring(g, red, 0, 0, -1, 4.5 + (id % 4), 0.075, true, n * 4)
  }
  for (let j = 0; j < n; j++) {
    const a = group()
    g.add(a)
    a.rotation.z = (j * 2 * PI) / n
    const l = boss ? 8 + (id % 5) : 5 + (id % 3),
      z = ((id % 3) - 1) * 3
    plate(
      a,
      id % 2 ? 0x775475 : 0x6a778f,
      [
        [1, -3],
        [l, -3 + z],
        [l + 1, z],
        [3, 2],
      ],
      -0.5,
      1,
      0.12,
    )
    plate(
      a,
      black,
      [
        [2, -1],
        [l - 1, z - 1],
        [l - 1, z],
        [3, 3],
      ],
      0.47,
      0.45,
    )
    block(a, red, l * 0.68, 0, 1 + z / 2, l * 0.59, 0.36, 0.36, true).rotation.y = -Math.atan(z / l)
    tube(a, metal, l - 0.6, 0, z, 0.81, 3 + (id % 4), 6)
    tube(a, red, l - 0.6, 0, z + 1.55 + (id % 4) / 2, 0.52, 0.24, 8, true)
    if (boss)
      for (let i = 0; i < 4; i++)
        block(a, i % 2 ? grey : black, 3 + i * 1.25, 0, -1, 1, 2.8 - i * 0.43, 6 + z - i * 0.7)
  }
  const out = bake(g)
  out.scale.setScalar(scale)
  glow(out, red, 0, 0, 2.8, 6)
  if (!boss) {
    // Distant silhouettes share one unlit draw call; near models keep the armor.
    const shell = new T.Group()
    plate(
      shell,
      0x9e3c63,
      [
        [-5, 2],
        [-2, -3],
        [0, -1],
        [2, -3],
        [5, 2],
        [0, 0.6],
      ],
      0,
      0.45,
      0,
      true,
    )
    const far = bake(shell)
    far.scale.setScalar(scale)
    glow(far, red, 0, 0, 1, 6)
    const lod = new T.LOD()
    lod.addLevel(out, 0)
    lod.addLevel(far, 89)
    return lod
  }
  return out
}
export function objectModel(a) {
  const g = group(),
    gold = 0xffbc32
  switch (a.type) {
    case 'part':
    case 'turret':
      tube(g, black, 0, 0, 0, 1.8, 2, 8)
      ring(g, gold, 0, 0, 1, 1.45, 0.16, true, 8)
      mesh(g, new T.OctahedronGeometry(1.24), a.generator ? cyan : orange, 0, 0, 1, true)
      glow(g, gold, 0, 0, 2, 4)
      break
    case 'gem':
      mesh(g, new T.OctahedronGeometry(0.58), 0x78fffc, 0, 0, 0, true).scale.y = 1.55
      glow(g, cyan, 0, 0, 0, 3)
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
      } else if (a.env === 3) mesh(g, new T.OctahedronGeometry(2.3), cyan).scale.y = 2
      else if (a.env === 6) {
        mesh(g, new T.IcosahedronGeometry(1.4), metal)
        ring(g, orange, 0, 0, 0, 1.6, 0.17, true)
      } else mesh(g, new T.DodecahedronGeometry(2.42, 1), 0x786965).scale.set(0.88, 1.1, 1)
      break
  }
  return g
}
export function scenery(id) {
  const g = group()
  if ([0, 4, 5, 9, 10, 11].includes(id)) {
    const blackHole = id === 5
    if (blackHole) mesh(g, new T.CircleGeometry(21, 64), 0x000000, 0, 0, 0, true)
    for (let i = 0; i < 4; i++) {
      ring(g, metal, 0, 0, -i * 2, 23 + i * 2, 1.1)
      ring(g, blackHole ? 0xffbb55 : cyan, 0, 0, 1 - i * 2, 23 + i * 2, 0.32, true)
    }
    if (!blackHole)
      for (let j = 0; j < 24; j++) {
        const m = group()
        g.add(m)
        m.rotation.z = (j * PI) / 12
        block(m, grey, 26, 0, 0, 10, 3, 8)
        block(m, metal, 26, 0, 4, 7, 2, 1)
        block(m, cyan, 26, 0, 5, 4, 0.4, 0.4, true)
        if (j % 4 === 0) block(m, metal, 42, 0, -5, 24, 1, 3)
      }
  } else if (id === 7 || id === 8) {
    for (let i = 0; i < 11; i++) {
      const m = group()
      g.add(m)
      m.position.set((i % 2 ? 1 : -1) * (28 + i * 3), i * 5 - 25, -i * 2)
      m.rotation.y = i % 2 ? 1 : -1
      tube(m, metal, 0, 0, 0, 2.7, 29, 6)
      for (let z = -10; z <= 10; z += 3) {
        block(m, grey, 0, 0, z, 7, 5, 2)
        block(m, i % 2 ? cyan : orange, 0, 0, z, 7.2, 0.4, 1, true)
      }
    }
  } else
    for (let i = 0; i < 75; i++) {
      const a = i * 7.25,
        r = 24 + (i % 33)
      mesh(
        g,
        new T.DodecahedronGeometry(1 + (i % 5)),
        id === 3 ? 0x74ddff : metal,
        r * Math.cos(a),
        r * Math.sin(a),
        -i,
      ).scale.y = id === 3 ? 3 : 1
    }
  return bake(g)
}

// Repeating 56-unit scenery modules leave a clear flight envelope.
export function corridor(id) {
  const g = group()
  if (id === 2) {
    block(g, 0xe13908, 0, -12, 0, 145, 0.2, 56, true)
    for (let i = 0; i < 190; i++) {
      const x = Math.sin(i * 137) * 53,
        z = ((i * 3.67) % 56) - 28
      const m = mesh(g, new T.IcosahedronGeometry(1), i % 2 ? 0x421f25 : 0x2b202a, x, -12, z)
      m.scale.set(3 + (i % 4), 1 + Math.max(0, Math.abs(x) - 15) * 0.35, 4 + (i % 5))
    }
  } else if (id === 3 || id === 1 || id === 8) {
    for (let j = 0; j < 34; j++) {
      const x = (j % 2 ? 1 : -1) * (22 + ((j * 7) % 25)),
        z = j * 1.72 - 28,
        y = Math.sin(j * 253) * 18
      if (id === 8) {
        block(g, metal, x, y - 12, z, 5, 21, 4)
        for (let k = 0; k < 9; k++) block(g, 0xffc965, x, y - k * 2 - 5, z, 5.1, 0.24, 4.1, true)
      } else {
        const m = mesh(
          g,
          id === 3 ? new T.OctahedronGeometry(3) : new T.DodecahedronGeometry(2 + (j % 4)),
          id === 3 ? 0x7dccef : 0x66574d,
          x,
          y,
          z,
        )
        m.rotation.z = Math.sin(j) * 0.65
        if (id === 3) m.scale.y = 3.8
      }
    }
  } else if ([4, 9, 10, 11].includes(id)) {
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
  return bake(g)
}
export function ally(transport) {
  const g = group()
  tube(g, grey, 0, 0, 0, 1, 6, 8)
  for (let sign of [-1, 1]) {
    block(g, paper, sign, 0, 0, 1, 1, transport ? 4 : 2)
    tube(g, cyan, sign, 0, 2.1, 0.34, 0.4, 8, true)
    if (!transport) block(g, paper, sign * 2, 0, 0.6, 3, 0.16, 1).rotation.y = sign * -0.36
  }
  return bake(g)
}
