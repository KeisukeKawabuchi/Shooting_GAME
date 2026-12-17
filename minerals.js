import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Tileable ridged multifractal plus eroded crater rims. The same height field
// supplies albedo and surface normals for rock, ice and volcanic slopes.
let mineral
function relief() {
  if (mineral) return mineral
  let state = 8236
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const n = 512,
    mask = n - 1,
    h = new Float32Array(n * n)
  const smooth = (t) => t * t * (3 - 2 * t)
  for (let step = 64; step >= 1; step /= 2) {
    const count = n / step,
      grid = Float32Array.from({ length: count * count }, random)
    const at = (x, y) => grid[(x % count) + count * (y % count)]
    for (let y = 0; y < n; y++) {
      const j = Math.floor(y / step),
        t = smooth(y / step - j)
      for (let x = 0; x < n; x++) {
        const i = Math.floor(x / step),
          u = smooth(x / step - i)
        const a = at(i, j) * (1 - u) + at(i + 1, j) * u
        const b = at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u
        const v = a + (b - a) * t
        h[x + n * y] += (0.36 - Math.abs(v - 0.48)) * step ** 0.53 * 0.103
      }
    }
  }
  const p = (x, y) => (x & mask) + n * (y & mask)
  for (let k = 0; k < 195; k++) {
    const radius = 3 + 34 * random() ** 4
    const x0 = Math.floor(n * random()),
      y0 = Math.floor(n * random())
    const l = Math.ceil(radius * 1.39)
    for (let y = -l; y <= l; y++)
      for (let x = -l; x <= l; x++) {
        const i = p(x + x0, y + y0)
        const d = Math.hypot(x, y) / radius + 0.15 * h[i] - 0.05
        h[i] +=
          (Math.exp(-55 * (d - 0.97) ** 2) * 0.16 - 0.38 * Math.max(0, 1 - d * d)) * Math.min(1, radius / 12)
      }
  }
  const albedo = new Uint8Array(4 * n * n),
    normals = new Uint8Array(albedo.length)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = p(x, y),
        a = (h[i] - 0.34) * 132 + 141 + random() * 53
      const dx = (h[p(x - 1, y)] - h[p(x + 1, y)]) * 7,
        dy = (h[p(x, y - 1)] - h[p(x, y + 1)]) * 7
      const len = Math.hypot(dx, dy, 1)
      for (let c = 0; c < 3; c++) albedo[4 * i + c] = Math.max(36, Math.min(255, a))
      normals.set([128 + (127 * dx) / len, 128 + (127 * dy) / len, 128 + 127 / len, 255], i * 4)
      albedo[4 * i + 3] = 255
    }
  function texture(data) {
    const tex = new T.DataTexture(data, n, n)
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.generateMipmaps = true
    tex.minFilter = T.LinearMipmapLinearFilter
    tex.magFilter = T.LinearFilter
    tex.needsUpdate = true
    return tex
  }
  mineral = { map: texture(albedo), normalMap: texture(normals) }
  return mineral
}
const materials = new Map()
export function basalt(id) {
  const kind = id === 2 || id === 3 ? id : 1
  if (!materials.has(kind)) {
    const ice = kind === 3,
      hot = kind === 2
    const mat = new T.MeshStandardMaterial({
      ...relief(),
      vertexColors: true,
      normalScale: new T.Vector2().setScalar(ice ? 0.17 : hot ? 1 : 1.32),
      color: ice ? 0x75cfee : hot ? 0x493838 : 0x796f65,
      metalness: ice ? 0.47 : 0.069,
      roughness: ice ? 0.18 : 0.92,
    })
    if (hot) {
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'varying float altitude;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n altitude=position.y;',
          )
        shader.fragmentShader =
          'varying float altitude;\n' +
          shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `
     float lava=texture2D(map,vMapUv).g;
     float bank=exp(-max(0.,altitude+12.)*1.38);
     totalEmissiveRadiance+=vec3(1.45,.106,.004)*bank*(.08+smoothstep(.75,1.,lava)*1.55);
     totalEmissiveRadiance+=vec3(.13,.009,.002)*smoothstep(.86,.99,lava);
    `,
          )
      }
    }
    materials.set(kind, mat)
  }
  return materials.get(kind)
}
function colors(geo, values) {
  geo.setAttribute('color', new T.Float32BufferAttribute(values, 3))
  return geo
}
export function asteroid(r, seed = 0, detail = 10) {
  const geo = new T.SphereGeometry(r, detail * 2, detail + 1)
  const { position: pos } = geo.attributes
  const v = new T.Vector3(),
    tones = []
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize()
    const { x, y, z } = v
    const bulge =
      0.9 + 0.14 * Math.sin(3.8 * x + 2.43 * y + seed) + 0.125 * Math.cos(4.1 * z + seed * 3.2 - 3 * x)
    const size = bulge + 0.058 * Math.cos(y * 9 + x * 6 - z * 4) + 0.033 * Math.sin(z * 17 - y * 9 + seed)
    const shade = Math.min(1, 0.83 + (size - 0.91) * 1.3)
    tones.push(shade, shade, shade)
    pos.setXYZ(i, x * size * r, y * size * r * (0.85 + 0.17 * Math.cos(seed)), z * size * r)
  }
  geo.computeVertexNormals()
  return colors(geo, tones)
}
export function crystal(radius, seed = 0) {
  const pieces = []
  for (let j = 0; j < 5; j++) {
    const g = new T.CylinderGeometry(0.62, 1, 2, 6, 4, true)
    const { position: p, uv } = g.attributes
    const tones = [],
      angle = seed + j * 2.4
    const r = j ? radius * (0.26 + 0.105 * Math.cos(angle)) : radius * 0.76
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const edge = Math.abs(y) > 0.98
      const f = edge ? 0.016 : 1
      p.setXYZ(i, r * (x * f + (edge ? 0.4 * y : 0)), r * (3.55 * y + 0.48 * x), r * z * f)
      const value = 0.37 + 0.46 * y + 0.23 * Math.cos(x * 4.7 + angle)
      tones.push(Math.max(0.072, value), 0.51 + value * 0.62, 1.22 + value)
      uv.setXY(i, uv.getX(i) * 0.72, (y + 1) * 0.62)
    }
    g.rotateZ(j ? 0.58 : 0.074)
    if (j) g.translate(-0.58 * radius, -0.31 * radius, 0)
    g.rotateY(angle)
    const gem = colors(g, tones).toNonIndexed()
    gem.computeVertexNormals()
    pieces.push(gem)
  }
  return mergeGeometries(pieces)
}

// Sample the same periodic function at the two ends of every 56-unit tile.
// Normals also sample beyond the tile so there is no seam at a wrap.
export function coast() {
  const geo = new T.PlaneGeometry(144, 56, 182, 78).rotateX(-Math.PI / 2)
  const { position: p, uv, normal } = geo.attributes
  const tones = []
  // Blend periodic ridges at three scales without repeating straight striations.
  function ridge(x, z, freq) {
    const a = (x * freq) / 56,
      b = (z * freq) / 56
    const i = Math.floor(a),
      j = Math.floor(b)
    const smooth = (t) => t * t * (3 - 2 * t)
    const u = smooth(a - i),
      v = smooth(b - j)
    const noise = (x, y) => Math.sin(x * 42.17 + (((y % freq) + freq) % freq) * 245.3 + freq)
    const l = noise(i, j) * (1 - u) + noise(i + 1, j) * u
    const r = noise(i, j + 1) * (1 - u) + noise(i + 1, j + 1) * u
    return 0.39 - Math.abs(l + (r - l) * v)
  }
  function elevation(x, z) {
    const t = (z * Math.PI) / 28
    const margin = Math.max(0, Math.abs(x) - 13 - 3.8 * Math.sin(t * 2))
    const slope = 0.72 + 0.78 * ridge(x, z, 5) + 0.37 * ridge(x, z, 11) + 0.21 * ridge(x, z, 29)
    return (
      -12.88 +
      Math.min(18, margin * 0.72) * slope +
      1.23 * Math.cos(0.44 * x + 5 * t) +
      0.87 * ridge(x, z, 17) +
      0.33 * Math.sin(1.17 * x - 9 * t)
    )
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    const y = elevation(x, z)
    p.setY(i, y)
    const v = new T.Vector3(
      elevation(x - 0.36, z) - elevation(x + 0.36, z),
      0.72,
      elevation(x, z - 0.36) - elevation(x, z + 0.36),
    ).normalize()
    normal.setXYZ(i, v.x, v.y, v.z)
    uv.setXY(i, x / 19, z / 14)
    const a = 0.58 + Math.min(0.46, (y + 13) * 0.052)
    tones.push(a, a, a)
  }
  return new T.Mesh(colors(geo, tones), basalt(2))
}
export function belt(id, distant = false) {
  const parts = []
  const ice = id === 3
  const count = distant ? 55 : 23
  for (let j = 0; j < count; j++) {
    const a = j * 7.25,
      d = 28 + (j % 34)
    const x = distant ? d * Math.cos(a) : (j % 2 ? 1 : -1) * (22 + ((j * 7) % 25))
    const y = distant ? d * Math.sin(a) : Math.sin(j * 253) * 18
    const z = distant ? -j * 1.39 : j * 2.47 - 28
    const r = distant ? 1 + (j % 5) : 1.31 + (j % 4)
    let g = ice ? crystal(r * 0.86, j) : asteroid(r, j, distant ? 6 : 11)
    if (g.index) g = g.toNonIndexed()
    g.rotateZ(0.65 * Math.sin(j))
    g.rotateY(j * 1.87)
    g.translate(x, y, z)
    parts.push(g)
  }
  return new T.Mesh(mergeGeometries(parts), basalt(id))
}
