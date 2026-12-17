import * as T from 'three'
import { Hull, coat, glass, lamp } from './hull.js'
import { glow } from './art.js'

const tau = 2 * Math.PI,
  black = 0x111222,
  iron = 0x40455b,
  nickel = 0xafb4c6,
  brass = 0xffac51
const palettes = [
  [0xe22c30, 0xff1927],
  [0xff7334, 0xff3a10],
  [0xb5bde1, 0xff1640],
  [0xbd3144, 0xff3918],
  [0xcb6076, 0xff2a32],
  [0x9363fe, 0xbd49ff],
  [0x6150ae, 0xff21a9],
  [0xa2b5f3, 0xeb35ff],
  [0xb94833, 0xff3c27],
  [0x9cacc2, 0xff5218],
  [0x9329c8, 0xd546ff],
  [0xf2c070, 0xff7307],
  [0xff304f, 0xff153c],
  [0xff9358, 0xff6427],
  [0xe4ecfe, 0xff2447],
  [0x8b87fb, 0x982dff],
  [0xdf6199, 0xff109d],
  [0xdb7657, 0xff3013],
]
function iris(h, r, light, detail) {
  h.barrel(black, 0, 0, -r, r * 0.68, r * 1.31, r, 12)
  h.barrel(iron, 0, 0, r * 0.31, r, r * 0.38, r * 0.84, 12)
  h.barrel(lamp(light), 0, 0, 0.69 * r, r * 0.81, 0.043 * r, r * 0.78, 24)
  h.barrel(black, 0, 0, 0.734 * r, 0.731 * r, 0.122 * r, 0.618 * r, 24)
  h.loft(
    detail ? glass(light) : lamp(light),
    [
      [0.856 * r, 0, 0, 0.576 * r],
      [1.043 * r, 0, 0, 0.45 * r],
      [1.13 * r, 0, 0, 0.21 * r],
    ],
    16,
  )
  h.barrel(lamp(light), 0, 0, 1.044 * r, 0.434 * r, 0.039 * r, 0.396 * r, 32)
  h.barrel(black, 0, 0, 1.086 * r, 0.372 * r, 0.047 * r, 0.337 * r, 24)
  h.barrel(lamp(light), 0, 0, 1.134 * r, 0.236 * r, 0.037 * r, 0.183 * r, 16)
  h.loft(
    lamp(0xffeee0, 4),
    [
      [1.17 * r, 0, 0, 0.097 * r, 0.216 * r],
      [1.206 * r, 0, 0, 0.057 * r, 0.151 * r],
    ],
    8,
  )
  if (!detail) return
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12
    h.loft(
      j % 3 ? nickel : brass,
      [
        [-0.71 * r, 0.852 * r, 0, 0.105 * r, 0.148 * r],
        [0.24 * r, 1.037 * r, 0, 0.118 * r, 0.226 * r],
        [0.66 * r, 0.919 * r, 0, 0.122 * r, 0.152 * r],
        [0.923 * r, 0.675 * r, 0, 0.034 * r, 0.089 * r],
      ],
      6,
      2,
      a,
    )
    h.barrel(j % 3 ? nickel : lamp(light), 0.314 * r, 0, 1.129 * r, 0.042 * r, 0.043 * r, 0.028 * r, 6, a)
    h.barrel(lamp(light), 0.964 * r, 0, 0.643 * r, 0.038 * r, 0.071 * r, 0.027 * r, 6, a)
  }
}

// A segmented curved spar. The light runs along its inner edge, under the shell.
function claw(h, a, start, end, lift, sweep, w, shell, light, hook = 0) {
  const strip = (col, rows) =>
    h.blade(
      col,
      rows.map(([u, y, z, t, d]) => {
        const x = start + u * (end - start),
          center = sweep * u
        return [
          x,
          lift * u + hook * Math.sin(u * Math.PI) + w * y,
          center + w * (z - d),
          center + w * (z + d),
          w * t,
        ]
      }),
      false,
      a,
    )
  strip(black, [
    [0, 0, 0, 0.44, 0.74],
    [0.33, 0, 0, 1, 1.22],
    [0.62, 0, 0, 0.78, 0.8],
    [1, 0, 0, 0.012, 0.014],
  ])
  strip(shell, [
    [0.07, 0.21, 0.05, 0.25, 0.79],
    [0.33, 0.36, 0.12, 0.85, 1.27],
    [0.59, 0.38, 0.073, 0.53, 0.98],
    [0.81, 0.214, 0.08, 0.23, 0.48],
    [1, 0.02, 0, 0.013, 0.021],
  ])
  strip(lamp(light), [
    [0.16, -0.384, 0.94, 0.062, 0.132],
    [0.38, -0.536, 1.08, 0.139, 0.09],
    [0.56, -0.333, 0.829, 0.092, 0.066],
    [0.978, 0, 0.03, 0.01, 0.019],
  ])
  if (h.simple) return
  strip(nickel, [
    [0.41, 0.82, 0.59, 0.18, 0.356],
    [0.61, 0.69, 0.4, 0.266, 0.547],
    [0.94, 0.08, 0.1, 0.04, 0.08],
  ])
  strip(brass, [
    [0.09, 0.429, 0.911, 0.109, 0.096],
    [0.29, 0.986, 0.967, 0.167, 0.214],
    [0.48, 0.813, 0.81, 0.026, 0.096],
  ])
  for (let i = 0; i < 4; i++) {
    const t = 0.228 + i * 0.067
    strip(i === 1 ? lamp(light) : iron, [
      [t, -0.587, 1.041, 0.12, 0.122],
      [t + 0.043, -0.729, 1.069, 0.194, 0.149],
      [t + 0.115, -1.23, 0.703, 0.014, 0.017],
    ])
  }
}
function halo(h, r, z, width, col, n) {
  for (let j = 0; j < n; j++) {
    const a = (j * tau) / n
    h.loft(
      col,
      [
        [z, r, 0, width, (r * 3.24) / n],
        [z + width, r, 0, width * 0.92, (r * 3.14) / n],
      ],
      6,
      2,
      a,
    )
  }
}
function hostile(id, far) {
  const h = new Hull(far),
    [paint, light] = palettes[id],
    shell = coat(paint)
  const n = [0, 0, 0, 6, 0, 3, 0, 4, 0, 0, 7, 3, 0, 4, 0, 6, 8, 0][id]
  const heavy = [8, 9, 17].includes(id),
    scope = id === 2 || id === 14
  const r = heavy ? 1.1 : id === 3 ? 0.59 : scope ? 0.58 : 0.78
  iris(h, r, light, !far)
  if (n) {
    const span = id === 3 ? 1.49 : id === 13 ? 1.97 : 2.36
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n + (id === 13 ? Math.PI / 4 : Math.PI / 2)
      claw(
        h,
        a,
        r * 0.46,
        span,
        id === 16 ? 1.26 : id === 13 ? 0.1 : 0.43,
        id === 13 ? 1.62 : id === 3 ? 0.29 : -0.76,
        id === 3 ? 0.265 : id === 13 ? 0.667 : 0.437,
        shell,
        light,
        id === 13 ? 0.44 : -0.23,
      )
    }
    if ([5, 11, 15, 16].includes(id)) {
      halo(h, span * 0.86, -0.4, 0.087, iron, 18)
      halo(h, span * 0.85, -0.32, 0.042, lamp(light), 18)
    }
  } else
    for (let side of [-1, 1]) {
      h.side = side
      const span = heavy ? 3.65 : scope ? 1.73 : id === 12 ? 3.05 : 2.69
      const rise = [0.7, -0.73, 1.08, 0, -0.9, 0, 0.34, 0, -0.24, 0.66, 0, 0, 1.37, 0, 1.67, 0, 0, -0.75][id]
      const sweep = [-1.57, 1.2, -1.08, 0, -1.34, 0, -2.18, 0, 0.56, -1.43, 0, 0, 1.76, 0, 1.3, 0, 0, 1.79][
        id
      ]
      claw(
        h,
        0,
        r * 0.34,
        span,
        rise,
        sweep,
        heavy ? 0.935 : id === 1 ? 0.73 : 0.473,
        shell,
        light,
        id === 0 ? -0.428 : 0.23,
      )
      if (id !== 0 && id !== 1)
        claw(
          h,
          0,
          r * 0.41,
          span * (id === 12 ? 0.89 : 0.74),
          -rise - 0.29,
          -sweep * 0.8,
          heavy ? 0.64 : 0.33,
          shell,
          light,
          -0.34,
        )
      if (scope || heavy || id === 1 || id === 4) {
        const x = span * 0.61,
          z = scope ? 2.31 : heavy ? 1.64 : 1.13,
          b = heavy ? 0.595 : 0.296
        h.loft(iron, [
          [-1.87, x, 0, b * 0.34, b],
          [-0.28, x, 0, b * 1.36, b * 1.47],
          [z * 0.83, x, 0, b, b * 1.23],
          [z, x, 0, b * 0.66, b * 0.74],
        ])
        h.barrel(black, x, 0, z, b * 0.657, 0.085)
        h.barrel(lamp(light), x, 0, z + 0.085, b * 0.457, 0.051)
        if (!far)
          for (let j = 0; j < 4; j++)
            h.barrel(j === 3 ? brass : black, x, 0, z * 0.21 + j * 0.213, b * 1.35, 0.097, b * 1.29, 8)
      }
      if (heavy) {
        for (let j = 0; j < (id === 9 ? 5 : 3); j++) {
          const x = 0.74 + j * 0.379
          h.loft(j % 2 ? nickel : shell, [
            [-2.15, x, 0.42, 0.13, 0.47],
            [-0.39, x, 0.47, 0.262, 1.22 - 0.09 * j],
            [0.72, x, 0.19, 0.218, 1.076 - 0.071 * j],
            [1.49, x, 0.14, 0.134, 0.4],
          ])
          h.barrel(lamp(light), x, 0.27, 1.49, 0.09, 0.077)
        }
      }
      if (!far) {
        h.loft(shell, [
          [-1.97, 0.392, 0.268, 0.072, 0.131],
          [-0.23, 0.468, 0.566, 0.362, 0.306],
          [0.416, 0.428, 0.513, 0.377, 0.267],
          [r * 1.16, 0.274, 0.297, 0.081, 0.095],
        ])
        h.loft(nickel, [
          [-1.38, 0.414, -0.228, 0.082, 0.054],
          [0.047, 0.418, -0.546, 0.327, 0.241],
          [r * 1.31, 0.248, -0.381, 0.08, 0.023],
        ])
      }
    }
  const g = h.mesh()
  if (!far) glow(g, light, 0, 0, r * 1.32, r * 1.21)
  return g
}
export function foe(id) {
  const lod = new T.LOD()
  lod.addLevel(hostile(id, false), 0)
  lod.addLevel(hostile(id, true), 57, 0.08)
  return lod
}
export function weakPoint(generator) {
  const h = new Hull(),
    light = generator ? 0x17eaff : 0xff9e09
  iris(h, 1.34, light, true)
  for (let j = 0; j < 6; j++) {
    const a = (j * tau) / 6
    h.loft(
      coat(generator ? nickel : brass),
      [
        [-1, 1.55, 0, 0.26, 0.42],
        [0.14, 1.63, 0, 0.394, 0.73],
        [1.08, 1.21, 0, 0.16, 0.45],
        [1.61, 0.99, 0, 0.051, 0.29],
      ],
      6,
      2,
      a,
    )
    h.barrel(lamp(light), 1.46, 0, 0.66, 0.166, 0.463, 0.108, 6, a)
  }
  const g = h.mesh()
  glow(g, light, 0, 0, 1.75, 2.2)
  return g
}

// Each capital ship has a fixed skeleton, two independently moving collars,
// and either articulated pinions or a radial array of swept blades.
export function flagship(id, stage) {
  const h = new Hull(),
    light = [0xff192d, 0xff7519, 0xd426ff, 0x36faff][stage]
  const shell = coat(
    [
      0xc52d41, 0xd07c42, 0xfc4e21, 0x93dafa, 0xe7af54, 0x874ec7, 0xa488f2, 0xb5bcc5, 0xa33b41, 0xfbe6bc,
      0xd8adfc, 0xffdfae,
    ][id],
  )
  const winged = [0, 6, 7, 8].includes(id)
  iris(h, 3.13, light, true)
  if (winged) {
    for (const side of [-1, 1]) {
      h.side = side
      for (let i = 0; i < 5; i++) {
        const x = 2.34 + i * 0.782
        h.loft(i % 2 ? iron : black, [
          [-4.1, x, 0.26, 0.45, 0.79],
          [0.13, x, 0.43, 0.696, 2.62 - i * 0.22],
          [1.92, x, 0.36, 0.36, 1.71 - i * 0.23],
        ])
      }
      claw(h, 0, 1.62, 11, -4.74, 1.25, 1.64, iron, light, -1.16)
      claw(h, 0, 1.84, 7.39, 6.82, -3.57, 1.39, shell, light, 1.15)
      if (id === 7 || id === 8) {
        for (let i = 0; i < 3; i++)
          claw(h, 0, 4 + i * 2, 8 + i * 2, -6 + i * 1.29, 5, 1.23, shell, light, -0.3)
      } else claw(h, 0, 1.33, 4.96, -7.02, 0.14, 1.16, shell, light, -0.797)
    }
  } else {
    const n = [0, 3, 5, 6, 4, 8, 0, 0, 0, 3, 7, 4 + stage * 2][id]
    for (let j = 0; j < n; j++) {
      const a = (j * tau) / n + Math.PI / 2
      const reach = 10.9 + (id % 3) + stage * 0.699
      claw(h, a, 1.4, reach, id === 4 ? 0 : 3, ((id % 3) - 1) * 4, 1.89, shell, light, -1.13)
      claw(h, a - 0.102, 3.18, reach * 0.85, -2.28, -2.41, 1.233, iron, light, -1.61)
      if (n < 6) claw(h, a + 0.397, 3.05, reach * 0.82, 3.68, 1.12, 0.87, nickel, light, 1.074)
    }
  }
  const g = h.mesh()
  if (winged)
    for (const side of [-1, 1]) {
      const wing = new Hull()
      wing.side = side
      for (let i = 0; i < 4; i++) {
        claw(
          wing,
          0,
          3.03 + i * 0.68,
          17.84 - 1.227 * i,
          7.69 - i * 2.89,
          -4.21 + i * 1.34,
          1.715,
          i % 2 ? nickel : shell,
          light,
          1.49,
        )
      }
      const pinion = wing.mesh()
      pinion.userData.flap = side
      g.add(pinion)
    }
  for (const side of [-1, 1]) {
    const collar = new Hull(),
      r = side === 1 ? 3.74 : 5.38
    halo(collar, r, -1.16, 0.23, iron, 40)
    halo(collar, r, -0.916, 0.095, lamp(light), 40)
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12
      collar.loft(
        i % 3 ? iron : brass,
        [
          [-1.24, r, 0, 0.411, 0.74],
          [0.24, r, 0, 0.516, 0.643],
          [1.18, r - 0.16, 0, 0.232, 0.386],
        ],
        6,
        2,
        a,
      )
      collar.barrel(lamp(light), r - 0.16, 0, 1.18, 0.165, 0.081, 0.119, 6, a)
    }
    const m = collar.mesh()
    m.userData.spin = side * 0.403
    g.add(m)
  }
  glow(g, light, 0, 0, 3.95, 5.28)
  glow(g, light, 0, 0, 4, 1).scale.set(12, 0.14, 1)
  return g
}
export function articulate(g, t) {
  for (const m of g.children) {
    if (m.userData.spin) m.rotation.z = m.userData.spin * t
    if (m.userData.flap) m.rotation.z = m.userData.flap * (0.165 * Math.sin(1.86 * t) - 0.085)
  }
}
