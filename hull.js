import * as T from 'three'
import { livery, plating } from './paint.js'

// Loft cross sections along the length, span or height of the craft. Duplicating
// the rim at each crease leaves a hard chine but smooths the curve along a panel.
const chine = [
  [1, 0],
  [0.93, 0.49],
  [0.61, 0.92],
  [0.28, 1],
  [-0.28, 1],
  [-0.61, 0.92],
  [-0.93, 0.49],
  [-1, 0],
  [-0.8, -0.61],
  [-0.46, -0.94],
  [0.46, -0.94],
  [0.8, -0.61],
]
const foil = [
  [1, 0],
  [0.81, 0.73],
  [0.44, 1],
  [-0.5, 0.94],
  [-0.93, 0.48],
  [-1, 0],
  [-0.66, -0.81],
  [0.57, -0.76],
]
const basic = [
  [1, 0],
  [0.61, 0.89],
  [-0.61, 0.89],
  [-1, 0],
  [-0.52, -0.82],
  [0.52, -0.82],
]
const circles = new Map()
function circle(n) {
  if (!circles.has(n))
    circles.set(
      n,
      Array.from({ length: n }, (_, i) => [Math.cos((i * Math.PI * 2) / n), Math.sin((i * Math.PI * 2) / n)]),
    )
  return circles.get(n)
}

const metals = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.66, roughness: 0.32 })
let enamel
const lens = new T.MeshPhysicalMaterial({
  vertexColors: true,
  metalness: 0.7,
  roughness: 0.106,
  clearcoat: 0.43,
  iridescence: 0.54,
  iridescenceThicknessRange: [180, 380],
  clearcoatRoughness: 0.07,
})
const lit = new T.MeshBasicMaterial({ vertexColors: true })
const finishes = []
export class Hull {
  constructor(simple = false) {
    this.batches = new Map()
    this.simple = simple
    this.side = 1
  }
  // Each station is [axis, center U, center V, radius U, radius V].
  loft(col, stations, profile = chine, axis = 2, rotation = 0) {
    const [hex, mat = metals, power = 1] = Array.isArray(col) ? col : [col]
    const color = new T.Color(hex).multiplyScalar(power)
    if (!this.batches.has(mat)) this.batches.set(mat, { pos: [], idx: [], rgb: [], uv: [] })
    const { pos, idx, rgb, uv } = this.batches.get(mat)
    const round = typeof profile === 'number'
    const ring = round ? circle(profile) : this.simple ? basic : profile
    const c = Math.cos(rotation),
      s = Math.sin(rotation)
    const vert = ([u, v], [d, a, b, w, h = w], occlusion = 1, perimeter = 0) => {
      const x = a + w * u,
        y = b + h * v
      const [X, Y, Z] = axis === 2 ? [x, y, d] : axis === 0 ? [d, y, -x] : [x, d, -y]
      pos.push(this.side * (X * c - Y * s), X * s + Y * c, Z)
      rgb.push(color.r * occlusion, color.g * occlusion, color.b * occlusion)
      if (mat === enamel) uv.push((d - stations[0][0]) / (stations.at(-1)[0] - stations[0][0]), perimeter)
      return pos.length / 3 - 1
    }
    const tri = (i, j, k) => (this.side < 0 ? idx.push(i, k, j) : idx.push(i, j, k))
    const n = ring.length,
      start = pos.length / 3
    for (let j = 0; j < stations.length; j++) {
      const section = stations[j]
      for (let k = 0; k < n; k++) {
        const a = ring[k],
          b = ring[(k + 1) % n]
        const shade = mat === lit ? 1 : 0.89 + 0.11 * a[1]
        const i = vert(a, section, shade, k / n)
        if (!round) vert(b, section, shade, (k + 1) / n)
        if (j > 0) {
          const next = round ? i - k + ((k + 1) % n) : i + 1
          const count = n * (round ? 1 : 2)
          tri(i - count, next - count, next)
          tri(i - count, next, i)
        }
      }
    }
    const step = round ? 1 : 2,
      end = start + (stations.length - 1) * step * n
    for (const [index, section] of [
      [start, stations[0]],
      [end, stations.at(-1)],
    ]) {
      const i = pos.length / 3
      for (const pt of ring) vert(pt, section)
      for (let j = 1; j < n - 1; j++) index === start ? tri(i, i + j + 1, i + j) : tri(i, i + j, i + j + 1)
    }
  }
  // Sections supplied as [span/height, offset, leading edge, trailing edge, thickness].
  blade(col, rows, vertical = false, rotation = 0) {
    this.loft(
      col,
      rows.map(([d, h, l, r, t]) =>
        vertical ? [d, h, -(l + r) / 2, t, (r - l) / 2] : [d, -(l + r) / 2, h, (r - l) / 2, t],
      ),
      foil,
      vertical ? 1 : 0,
      rotation,
    )
  }
  barrel(col, x, y, z, r, l, r2 = r, n = 16, rot = 0) {
    this.loft(
      col,
      [
        [z, x, y, r],
        [z + l, x, y, r2],
      ],
      this.simple ? 6 : n,
      2,
      rot,
    )
  }
  mesh() {
    const g = new T.Group()
    for (const [mat, { pos, idx, rgb, uv }] of this.batches) {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
      geo.setIndex(idx)
      geo.computeVertexNormals()
      if (uv.length) geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      else if (mat.map) {
        const uv = []
        for (let i = 0; i < pos.length; i += 3) uv.push(0.5 + pos[i] / 12, 0.5 + pos[i + 2] / 12)
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      }
      const m = new T.Mesh(geo, mat)
      m.castShadow = m.receiveShadow = mat !== lit && !this.simple
      g.add(m)
    }
    return g
  }
}
export const lamp = (color, brightness = 2.4) => [color, lit, brightness]
export const glass = (color) => [color, lens]
export function coat(color) {
  if (!enamel) {
    const map = plating()
    enamel = new T.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.43,
      roughness: 0.325,
      map,
      bumpMap: map,
      bumpScale: 0.0028,
    })
  }
  return [color, enamel]
}
export function painted(color, variant) {
  if (!finishes[variant]) {
    const map = livery(variant)
    finishes[variant] = new T.MeshPhysicalMaterial({
      vertexColors: true,
      clearcoat: 0.39,
      clearcoatRoughness: 0.31,
      map,
      bumpMap: map,
      bumpScale: 0.0035,
      roughness: 0.435,
      metalness: 0.48,
    })
  }
  return [color, finishes[variant]]
}
