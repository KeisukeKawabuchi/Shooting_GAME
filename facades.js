import * as T from 'three'

// A reusable hull tile, with independent light and relief channels. Project
// onto the dominant axis of each triangle for a consistent window size.
let alloy
function buildAlloy() {
  const tile = () => {
    const m = document.createElement('canvas')
    m.width = m.height = 768
    return m.getContext('2d')
  }
  const cladding = tile(),
    glass = tile()
  let seed = 934
  const rnd = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  cladding.fillStyle = '#50555d'
  glass.fillStyle = '#000'
  for (const ctx of [cladding, glass]) ctx.fillRect(0, 0, 768, 768)
  for (let j = 0; j < 16; j++) {
    let i = 0
    const y = j * 48
    while (i < 32) {
      const n = Math.min(32 - i, 1 + Math.floor(rnd() * 6)),
        x = i * 24,
        w = n * 24
      i += n
      const shade = 113 + Math.floor(rnd() * 124)
      cladding.fillStyle = 'rgb(' + [shade, shade, shade] + ')'
      cladding.fillRect(x + 1, y + 2, w - 2, 44)
      cladding.fillStyle = '#e3eaff'
      cladding.fillRect(x + 2, y + 2, w - 3, 1.4)
      if (rnd() < 0.6) {
        cladding.fillStyle = '#282c32'
        cladding.fillRect(x + 2, y + 9, w - 4, 15)
        for (let k = 0; k < n * 2 - 1; k++) {
          if (rnd() < 0.58) continue
          glass.fillStyle = rnd() < 0.25 ? '#ffb053' : rnd() < 0.54 ? '#86d2ff' : '#fef8f6'
          glass.fillRect(x + 6 + k * 12, y + 11, 4 + Math.floor(rnd() * 6), 8)
        }
      } else {
        cladding.fillStyle = '#525359'
        for (let k = 0; k < n * 2; k++) cladding.fillRect(x + 6 + k * 11, y + 7, 6, 10)
      }
      cladding.fillStyle = '#303544'
      cladding.fillRect(x + 6, y + 39, w - 12, 1)
      cladding.fillRect(x + 6, y + 33, w * 0.22, 4)
    }
  }
  const texture = (c) => {
    const t = new T.CanvasTexture(c.canvas)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 4
    t.colorSpace = T.SRGBColorSpace
    return t
  }
  const map = texture(cladding)
  return new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    metalness: 0.48,
    roughness: 0.53,
    map,
    bumpMap: map,
    bumpScale: 0.014,
    emissive: 0xffffff,
    emissiveMap: texture(glass),
    emissiveIntensity: 1.24,
  })
}
export function facade(geo, scale) {
  alloy ??= buildAlloy()
  const { position: p, uv } = geo.attributes
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1)
    c.fromBufferAttribute(p, i + 2)
    const n = b.sub(a).cross(c.sub(a))
    const x = Math.abs(n.x),
      y = Math.abs(n.y),
      z = Math.abs(n.z)
    for (let k = i; k < i + 3; k++) {
      const u = x > y && x > z ? p.getZ(k) : p.getX(k)
      const v = y > x && y > z ? p.getZ(k) : p.getY(k)
      uv.setXY(k, u * scale, v * scale)
    }
  }
  return alloy
}
