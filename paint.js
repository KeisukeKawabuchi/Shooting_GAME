import * as T from 'three'
// Project a single weathered livery onto all the fixed hull plates in ship space.
export function livery(variant) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 2048
  const c = cv.getContext('2d')
  let seed = 8731
  const rnd = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  const fill = (col, x, y, w, h) => {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  fill('#f7f9ff', 0, 0, 2048, 2048)
  for (let i = 0; i < 190000; i++) {
    const x = rnd() * 2048,
      y = rnd() * 2048
    fill('rgba(26,35,55,' + rnd() * 0.18 + ')', x, y, 1 + rnd() * 1.5, 1 + rnd() * 4)
  }
  for (let side of [-1, 1]) {
    c.save()
    c.translate(1024, 1024)
    c.scale(side, 1)
    for (let i = 0; i < 56; i++) {
      const x = rnd() * 880,
        y = rnd() * 1800 - 980
      const w = 30 + rnd() * 160,
        h = 36 + rnd() * 214
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + w - 14, y)
      c.lineTo(x + w, y + 14)
      c.lineTo(x + w, y + h)
      c.lineTo(x, y + h)
      c.closePath()
      c.fillStyle = 'rgba(35,63,87,' + rnd() * 0.063 + ')'
      c.fill()
      c.strokeStyle = 'rgba(15,25,38,.45)'
      c.lineWidth = 1.4
      c.stroke()
      for (let j = 0; j < w - 15; j += 16) fill('#5b6571', x + j + 5, y + 5, 2, 2)
      if (i % 4 === 0) {
        fill('#354353', x + 8, y + 14, 26, 5)
        fill('#c24816', x + 9, y + 15, 12, 3)
        for (let j = 0; j < 4; j++) fill('#69727c', x + 8, y + 22 + j * 3, 12 + rnd() * 15, 1)
      }
    }
    for (let i = 0; i < 90; i++) {
      const x = rnd() * 790,
        y = rnd() * 1000 - 500
      const gr = c.createLinearGradient(x, y, x, y + 115)
      gr.addColorStop(0, '#14203750')
      gr.addColorStop(1, '#14203700')
      fill(gr, x, y, 1 + rnd() * 4, 115)
    }
    for (const [x, y] of [
      [368, 258],
      [200, 75],
      [35, -520],
      [678, 345],
    ]) {
      fill('#223548', x, y, 32, 9)
      for (let i = 0; i < 6; i++) fill('#ef9544', x + 1 + 5 * i, y + 1, 2, 7)
    }
    c.save()
    c.translate(537, 315)
    c.rotate(0.36)
    if (side < 0) c.scale(-1, 1)
    c.fillStyle = '#1c2838'
    c.font = 'italic 900 48px sans-serif'
    c.textAlign = 'center'
    c.fillText(variant ? 'AV-02' : 'AV-01', 0, 0)
    c.font = 'bold 10px sans-serif'
    c.fillText('CELESTIA   //   3187', 0, 17)
    c.restore()
    c.restore()
  }
  const tex = new T.CanvasTexture(cv)
  tex.flipY = false
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

// Longitudinal coordinates follow each Noctis shell, including curved pinions.
export function plating() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const c = canvas.getContext('2d')
  const base = c.createLinearGradient(0, 0, 1024, 0)
  for (const [x, color] of [
    [0, '#888'],
    [0.19, '#ddd'],
    [0.55, '#fff'],
    [0.88, '#eee'],
    [1, '#fff'],
  ])
    base.addColorStop(x, color)
  c.fillStyle = base
  c.fillRect(0, 0, 1024, 512)
  for (let y = 0; y < 512; y += 128) {
    c.save()
    c.translate(0, y)
    c.transform(1, 0, -0.52, 1, 42, 0)
    for (let i = 0; i < 4; i++) {
      const x = 161 + i * 221
      c.fillStyle = '#777'
      c.fillRect(x, 0, 3, 128)
      c.fillStyle = '#fff'
      c.fillRect(x + 3, 0, 2, 128)
      c.fillStyle = '#999'
      c.fillRect(x + 2, 43, 164, 1.8)
      c.fillRect(x + 166, 43, 2, 35)
      c.fillRect(x + 166, 78, 54, 1.8)
      c.fillStyle = '#48464a'
      for (let j = 0; j < 3; j++) c.fillRect(x + 11 + j * 9, 20, 5, 14)
    }
    c.fillStyle = '#36323b'
    c.fillRect(172, 55, 132, 36)
    for (let i = 0; i < 7; i++) {
      c.fillStyle = '#888'
      c.fillRect(180 + i * 17, 57, 10, 33)
      c.fillStyle = '#ddd'
      c.fillRect(180 + i * 17, 57, 4, 33)
    }
    c.fillStyle = '#888'
    c.fillRect(0, 111, 1040, 3)
    c.fillStyle = '#fff'
    c.fillRect(0, 114, 1040, 2)
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
