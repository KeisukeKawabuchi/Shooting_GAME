import * as T from 'three'
import { colors } from './art.js'

// Each instance packs endpoints, two half-widths, linear tint, energy and a
// billboard mode into four vec4s. All ribbons and flares share one draw.
const vertexShader = `
varying vec2 coord;
varying vec4 ink;
varying float mode;
void main(){
 vec4 a=instanceMatrix[0],b=instanceMatrix[1];
 ink=instanceMatrix[2];
 mode=instanceMatrix[3].x;
 coord=uv*2.-1.;
 vec3 start=(viewMatrix*vec4(a.xyz,1.)).xyz;
 vec3 end=(viewMatrix*vec4(b.xyz,1.)).xyz;
 vec3 v=mix(start,end,uv.x);
 if(mode<0.5){
   vec2 span=end.xy*start.z-start.xy*end.z;
   vec2 perp=vec2(-span.y,span.x)/max(.00001,length(span));
   v.xy+=perp*coord.y*max(mix(a.w,b.w,uv.x),-v.z*.0013);
 }else v.xy+=coord*vec2(a.w,b.w);
 gl_Position=projectionMatrix*vec4(v,1.);
}`
const fragmentShader = `
varying vec2 coord;
varying vec4 ink;
varying float mode;
void main(){
 float d=abs(coord.y);
 float fade=1.;
 if(mode<-.5)fade=1.;
 else if(mode<.5)fade=smoothstep(-1.,-.36,coord.x)*(1.-smoothstep(.89,1.,coord.x));
 else {
   d=length(coord);
   if(mode>1.5)d=abs(d-.82)*6.;
 }
 float hot=exp(-d*d*62.);
 float halo=max(0.,1.-d);
 vec3 color=ink.rgb*(.88+halo*1.34)+vec3(.94,.98,1.)*hot;
 float alpha=(hot+.79*halo*halo*halo)*ink.w*fade;
 gl_FragColor=vec4(color,min(alpha,1.));
 #include <colorspace_fragment>
}`

const palette = new Map()
function tint(hex) {
  if (!palette.has(hex)) palette.set(hex, new T.Color(hex))
  return palette.get(hex)
}
export function trails(scene) {
  const pool = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      vertexShader,
      fragmentShader,
    }),
    2048,
  )
  pool.instanceMatrix.setUsage(T.DynamicDrawUsage)
  pool.frustumCulled = false
  pool.renderOrder = 2
  const lamp = new T.PointLight(0x46dfff, 0, 4)
  scene.add(pool, lamp)
  const missileTracks = new Map()
  const head = new T.Vector3(),
    base = new T.Vector3(),
    dir = new T.Vector3(),
    v = new T.Vector3(),
    w = new T.Vector3(),
    pivot = new T.Vector3()
  const mounts = [new T.Vector3(), new T.Vector3()]
  let flash = 0,
    release = 0,
    fx = 1
  // Keep both wing tips in world space. Advect the samples with the local
  // star field so rolls and turns leave curved twin vortices.
  const history = Array.from({ length: 24 }, () => ({
    age: Infinity,
    strength: 0,
    points: [new T.Vector3(), new T.Vector3()],
  }))
  let newest = 0
  function wake(f, ship, dt) {
    const boost = T.MathUtils.clamp(f.speed - 1, 0, 1)
    const drive = f.timer('drive')
    const power = fx * Math.min(1, boost + 0.76 * Math.abs(f.p.bank) + (drive || f.timer('roll') ? 1 : 0))
    for (const sample of history) {
      sample.age += dt
      if (sample.age >= 0.32) continue
      for (const point of sample.points) point.z += dt * (14 + 9 * boost)
    }
    if (history[newest].age >= 1 / 72) {
      newest = (newest + 1) % history.length
      const node = history[newest]
      node.age = 0
      node.strength = power
      for (let side = 0; side < 2; side++) {
        node.points[side].set(side ? 5.38 : -5.38, 0.28, 3.36).applyMatrix4(ship.matrixWorld)
      }
    }
    for (let side = 0; side < 2; side++) {
      v.set(side ? 5.38 : -5.38, 0.28, 3.36).applyMatrix4(ship.matrixWorld)
      let width = 0.089
      for (let i = 0; i < history.length; i++) {
        const node = history[(newest - i + history.length) % history.length]
        if (node.age >= 0.32) break
        const u = node.age / 0.32,
          point = node.points[side]
        const end = 0.089 + 0.15 * u
        if (node.age > 0)
          segment(v, point, width, end, drive ? 0x9675ff : 0x5acfff, node.strength * (1 - u) ** 2 * 0.42, -1)
        v.copy(point)
        width = end
      }
    }
    const rush = drive ? 1 : boost
    if (rush < 0.06 || !fx) return
    for (let i = 0; i < 89; i++) {
      const angle = 2.4 * i
      const t = (i * 0.5963 + f.travel * 0.053) % 1
      const radius = 10 + 9 * ((i * 0.3121) % 1)
      v.set(
        0.59 * f.p.x + 1.45 * radius * Math.cos(angle),
        3.6 + 0.72 * f.p.y + radius * Math.sin(angle),
        40 * t - 26 - f.p.z,
      )
      w.copy(v)
      w.z += rush * (2 + 5 * ((i * 0.176) % 1))
      segment(v, w, 0.013, 0.049, drive ? 0xdf92ff : 0x97caff, fx * rush * 0.39 * Math.sin(Math.PI * t))
    }
  }
  // Draw short, cooling streaks at the point of contact, alongside the
  // expanding blast sprites. Bursts reuse the shot buffer and a bounded pool.
  const strikes = Array.from({ length: 16 }, () => ({ center: new T.Vector3(), age: Infinity }))
  let nextStrike = 0
  function sparks(dt) {
    for (const strike of strikes) {
      if (strike.age >= 0.23) continue
      const t = strike.age / 0.23
      const intensity = fx * (1 - t) ** 2
      flare(strike.center, 1.57, 0xff8b25, intensity)
      for (let j = 0; j < 9; j++) {
        const a = 2.4 * j + strike.spin
        dir.set(Math.cos(a), Math.sin(a), 0.32 + 0.29 * Math.sin(2 * a))
        const length = (2.85 + 1.95 * Math.cos(j * 47)) * t * (2 - t)
        v.copy(strike.center).addScaledVector(dir, length)
        w.copy(v).addScaledVector(dir, -Math.min(length, 0.92 * (1 - t)))
        segment(w, v, 0.034, 0.118, j % 3 ? 0xff6312 : 0xffcc63, intensity)
      }
      strike.age += dt
    }
  }
  function reset() {
    for (const strike of strikes) strike.age = Infinity
    for (const node of history) node.age = Infinity
    pool.count = 0
    lamp.intensity = flash = release = 0
    missileTracks.clear()
  }
  reset()
  function burst(type, p) {
    if (type === 'hit' && p) {
      const strike = strikes[nextStrike++ % strikes.length]
      strike.center.set(p.x, p.y, -p.z)
      strike.age = 0
      strike.spin = nextStrike * 1.412
    }
    if (type === 'fire' || type === 'charge') flash = 1
    if (type === 'charge') release = 1
  }
  function segment(a, b, r1, r2, col, power = 1, mode = 0) {
    const attr = pool.instanceMatrix
    if (pool.count >= attr.count || power <= 0) return
    const c = tint(col),
      i = pool.count++ * 16,
      d = attr.array
    a.toArray(d, i)
    d[i + 3] = r1
    b.toArray(d, i + 4)
    d[i + 7] = r2
    c.toArray(d, i + 8)
    d[i + 11] = power
    d[i + 12] = mode
  }
  function flare(p, r, col, k = 1) {
    segment(p, p, r, r, col, k, 1)
    segment(p, p, 2.8 * r, 0.145 * r, col, k * 0.61 * fx, 1)
  }
  function helix(start, end, r, col, t) {
    for (const side of [-1, 1]) {
      for (let j = 0; j <= 24; j++) {
        const u = j / 24,
          a = t * 15 + u * 13
        v.lerpVectors(start, end, u)
        v.x += side * Math.cos(a) * r * Math.sin(Math.PI * u)
        v.y += side * Math.sin(a) * r * Math.sin(Math.PI * u)
        if (j) segment(w, v, 0.105, 0.117, col, 0.81 * fx, -1)
        w.copy(v)
      }
    }
  }
  function missile(o) {
    let path = missileTracks.get(o)
    if (!path || path.seq !== o.serial) {
      path = { seq: o.serial, at: 0, points: [new T.Vector3(o.ox, o.oy, -o.oz)] }
      missileTracks.set(o, path)
    }
    const d = o.range
    head.set(o.x, o.y, -o.z)
    // Separate the initial exhaust plumes, converging on the simulated path.
    const spread = Math.min(1, d / 5) * Math.max(0, 1 - d / 21)
    head.x += o.lane * spread * 2.1
    head.y += spread * Math.sin(o.serial * 2.6) * 1.65
    const pts = path.points
    if (d - path.at > 0.72) {
      const node = pts.length >= 17 ? pts.shift() : new T.Vector3()
      pts.push(node.copy(head))
      path.at = d
    }
    w.copy(head)
    for (let j = pts.length - 1; j >= 0; j--) {
      const u = (pts.length - j) / 17
      segment(
        pts[j],
        w,
        0.23 + 0.27 * u,
        0.26 + 0.29 * u,
        j >= pts.length - 4 ? 0xffae3c : 0x92bafa,
        (1 - u) ** 2 * (0.22 + fx * 0.78),
        -1,
      )
      w.copy(pts[j])
    }
    flare(head, 0.64, 0xff9518)
  }
  function shot(o, id, t) {
    head.set(o.x, o.y, -o.z)
    dir.set(o.vx, o.vy, -o.vz).normalize()
    if (o.hostile) {
      base.copy(head).addScaledVector(dir, -Math.min(o.range, o.kind === 'pink' ? 4.5 : 3))
      segment(base, head, 0.05, 0.443, o.kind === 'pink' ? 0xff1265 : 0xff2404, fx * 0.64)
      return
    }
    if (o.kind === 'missile') {
      missile(o)
      return
    }
    const charge = o.kind === 'charge',
      ally = o.kind === 'ally',
      split = id === 2 || id === 6
    const col = charge
      ? 0x18caff
      : ally
        ? 0x31ffb8
        : id === 6
          ? [0xff43b8, 0x67fff4, 0xffb117][o.lane + 1]
          : colors[id]
    const tail = charge ? 39 : ally ? 10 : [11, 6, 13, 52, 21, 23, 11][id]
    const width = charge ? 0.86 : ally ? 0.286 : [0.36, 0.41, 0.28, 0.593, 0.353, 0.482, 0.3][id]
    const d = o.range
    for (const side of charge || ally
      ? [0]
      : split
        ? [o.lane]
        : id === 1
          ? [o.serial % 2 ? 1 : -1]
          : [-1, 1]) {
      const place = (v, r) => {
        const fade = Math.max(0, 1 - r / 29) ** 2
        return v
          .set(o.ox + side * 1.09 * fade, o.oy + 0.19 * fade, -o.oz - 0.75 * fade)
          .addScaledVector(dir, r)
      }
      place(base, Math.max(0, d - tail))
      place(head, d)
      if (!ally && d < tail) {
        if (side) base.copy(mounts[side > 0 ? 1 : 0])
        else base.copy(pivot)
      }
      segment(base, head, width * (id === 4 ? 0.92 : 0.28), width, col, 0.9)
      flare(head, width * (id === 1 ? 2.27 : 1.47), col, 0.83)
      if (charge || (!ally && id === 5 && side > 0)) helix(base, head, charge ? 0.87 : 0.431, col, t)
      if (!ally && id === 3 && side === 1) {
        for (let j = 1; j < 6; j++) {
          v.lerpVectors(base, head, j / 6)
          segment(v, v, 0.856, 0.642, col, 0.652 * fx, 2)
        }
      }
    }
  }
  function draw(f, ship, dt, strength) {
    fx = strength
    pool.count = 0
    const id = f.s.eq[0],
      color = colors[id],
      t = f.clock
    ship.updateMatrixWorld()
    const [x, y, z] = ship.userData.muzzle
    mounts[0].set(-x, y, z).applyMatrix4(ship.matrixWorld)
    mounts[1].set(x, y, z).applyMatrix4(ship.matrixWorld)
    pivot.set(0, 0.221, -5.965).applyMatrix4(ship.matrixWorld)
    for (const o of f.shots) shot(o, id, t)
    for (const [o, path] of missileTracks)
      if (o.dead || o.serial !== path.seq || !f.shots.includes(o)) missileTracks.delete(o)
    if (flash > 0.02 || f.charge) {
      for (const mount of mounts) {
        flare(mount, 0.752 + flash * 0.364, color, fx * (flash * 0.76 + 0.28 * f.charge))
        if (f.charge) segment(mount, pivot, 0.062, 0.106, color, fx * f.charge)
      }
    }
    const q = f.charge
    if (q || release > 0.02) {
      const intensity = q + release
      flare(pivot, 1.62 * intensity, 0x28daff, fx)
      const r = release > 0.02 ? 3.64 * (1 - release) : 1.38 - q * 0.642
      segment(pivot, pivot, r, r, 0x4ddaff, intensity * fx, 2)
      for (let j = 0; j < 16 && q; j++) {
        const angle = j * 2.4 + t * 2.63,
          a = (j * 0.387 + t * 1.77) % 1
        v.set(Math.cos(angle), Math.sin(angle), -0.25)
        w.copy(pivot).addScaledVector(v, 2.88 * a)
        v.multiplyScalar(a * 2.213).add(pivot)
        segment(w, v, 0.031, 0.063, 0x27bfff, q * fx)
      }
    }
    lamp.position.copy(ship.position)
    lamp.position.y += 1
    lamp.position.z -= 1.56
    lamp.color.set(q || release > 0.1 ? 0x18caff : color)
    lamp.intensity = (flash * 2.57 + q * 4 + release * 6) * fx
    flash *= Math.exp(-dt * 21)
    release *= Math.exp(-dt * 8)
    for (const a of f.objects) {
      if (a.dim || a.dead) continue
      if ((a.type === 'core' && f.windup) || (a.type === 'enemy' && a.sight)) {
        const r = a.type === 'core' ? 4 : 1.5
        v.set(a.x, a.y, -a.z + r)
        flare(v, r * (1 + 0.23 * Math.sin(t * 25)), 0xff1236, 0.89 * fx)
        segment(v, v, r, r, 0xff084f, 0.92 * fx, 2)
      }
    }
    sparks(dt)
    wake(f, ship, dt)
    pool.instanceMatrix.clearUpdateRanges()
    if (pool.count) pool.instanceMatrix.addUpdateRange(0, pool.count * 16)
    pool.instanceMatrix.needsUpdate = true
  }
  return { reset, draw, burst }
}
