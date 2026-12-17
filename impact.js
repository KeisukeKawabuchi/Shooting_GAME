import * as T from 'three'
import { glow } from './art.js'

// Transient light and shock fronts use a fixed ring buffer, including during the final barrage.
export function impacts(scene) {
  const blast = eruptions(scene)
  const flares = [],
    rings = []
  const geometry = new T.RingGeometry(0.84, 1, 80)
  const key = new T.PointLight(0xff832f, 0, 22, 2)
  scene.add(key)
  let head = 0
  for (let i = 0; i < 24; i++) {
    const m = glow(scene, 0xffffff, 0, 0, 0, 1)
    m.material = m.material.clone()
    m.visible = false
    const r = new T.Mesh(
      geometry,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        uniforms: { tint: { value: new T.Color() }, opacity: { value: 0 } },
        vertexShader:
          'varying float d;void main(){d=length(position.xy);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'uniform vec3 tint; uniform float opacity;varying float d;void main(){gl_FragColor=vec4(tint,opacity*(smoothstep(.84,.989,d)*.29+smoothstep(.956,1.,d)*.71));}',
      }),
    )
    r.visible = false
    scene.add(r)
    flares.push(m)
    rings.push(r)
  }
  function add(type, p) {
    blast.add(type, p)
    const radius = {
      kill: 4.8,
      boom: p.type === 'core' ? 15 : 8,
      detonate: 3.4,
      perfect: 5,
      rescue: 6,
      wave: 28,
      damage: 3.5,
      hit: 1.9,
      charge: 2.4,
    }[type]
    if (!radius) return
    const tint =
      type === 'perfect' || type === 'wave' || type === 'charge'
        ? 0x27ceff
        : type === 'rescue'
          ? 0x35ff9c
          : type === 'damage'
            ? 0xff315f
            : 0xff8933
    const i = head++ % flares.length,
      m = flares[i],
      r = rings[i]
    m.userData = { age: 0, life: type === 'boom' ? 1.06 : type === 'hit' ? 0.11 : 0.48, radius }
    m.position.set(p.x, p.y, -p.z + (type === 'hit' ? 0 : 1.15))
    r.position.copy(m.position)
    m.material.color.set(tint).multiplyScalar(3)
    r.material.uniforms.tint.value.set(tint)
    m.visible = true
    r.visible = type !== 'hit'
    r.renderOrder = 2
    m.renderOrder = 1
    if (type === 'boom' || type === 'kill' || (type === 'hit' && key.intensity < 18)) {
      key.position.copy(m.position)
      if (type === 'hit') key.position.z += 1.05
      key.color.set(tint)
      key.intensity = radius * 12
    }
  }
  function update(dt, fx) {
    blast.update(dt, fx)
    key.intensity *= Math.exp(-10 * dt)
    if (!fx) key.intensity = 0
    for (let i = 0; i < flares.length; i++) {
      const m = flares[i],
        r = rings[i]
      if (!m.visible) continue
      const d = m.userData,
        t = (d.age += dt) / d.life
      if (t >= 1) {
        m.visible = r.visible = false
        continue
      }
      const a = d.radius * (1 - Math.pow(1 - t, 3))
      m.scale.setScalar(d.radius * (0.7 + 1.65 * t))
      m.material.opacity = fx * (1 - t) ** 3
      r.scale.set(a, a * (d.radius >= 4.8 ? 0.42 : 0.86), 1)
      r.material.uniforms.opacity.value = fx * (1 - t) * 0.9
    }
  }
  return { add, update }
}

// All hostile projectiles use one instanced draw, with an emissive edge and a bright pinpoint core.
export function barrage(scene) {
  const geo = new T.PlaneGeometry(1, 1)
  const mesh = new T.InstancedMesh(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 pt; varying vec3 tint;
   void main(){
    pt=uv*2.-1.;tint=instanceColor;
    vec4 v=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
    v.xy+=pt*max(.95,-v.z*.014);gl_Position=projectionMatrix*v;
   }`,
      fragmentShader: `varying vec2 pt;varying vec3 tint;void main(){
    float r=length(pt);
    if(r>1.)discard;
    vec3 c=mix(tint*1.8,vec3(2.6,1.8,1.3),1.-smoothstep(.16,.26,r));
    float rim=smoothstep(.38,.47,r)*(1.-smoothstep(.47,.54,r));
    float a=1.-smoothstep(.24,.39,r)+.55*rim+.46*pow(1.-r,1.3);
    gl_FragColor=vec4(c,clamp(a,0.,1.));
    #include <colorspace_fragment>
   }`,
    }),
    512,
  )
  const mat = new T.Matrix4(),
    red = new T.Color(0xff1809),
    rose = new T.Color(0xff066d)
  mesh.count = 0
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  mesh.setColorAt(0, red)
  scene.add(mesh)
  return (shots) => {
    let n = 0
    for (const o of shots)
      if (o.hostile && n < mesh.instanceMatrix.count) {
        mesh.setMatrixAt(n, mat.makeTranslation(o.x, o.y, -o.z))
        mesh.setColorAt(n++, o.kind === 'pink' ? rose : red)
      }
    mesh.count = n
    mesh.instanceColor.needsUpdate = mesh.instanceMatrix.needsUpdate = true
  }
}

// The same evolving density field drives the white flash, flame and cooling ash.
// Sample it on the surface of an expanding hemisphere to give the rim depth.
function eruptions(scene) {
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { strength: { value: 1 } },
      vertexShader: `
 varying vec2 pos;
 varying float age;
 varying float seed;
 void main(){
   pos=2.*uv-1.;
   age=instanceMatrix[0][0];seed=instanceMatrix[0][1];
   vec4 v=viewMatrix*vec4(instanceMatrix[3].xyz,1.);
   v.xy+=pos*instanceMatrix[0][2];
   gl_Position=projectionMatrix*v;
 }`,
      fragmentShader: `
 varying vec2 pos;
 varying float age;
 varying float seed;
 uniform float strength;
 float hash(vec3 p){
  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
 }
 float noise(vec3 p){
   vec3 cell=floor(p), f=fract(p);
   f=f*f*(3.-2.*f);
   vec3 dx=vec3(1.,0.,0.),dy=dx.yxz,dz=dx.yzx;
   return mix(mix(mix(hash(cell),hash(cell+dx),f.x),
                  mix(hash(cell+dy),hash(cell+dx+dy),f.x),f.y),
              mix(mix(hash(cell+dz),hash(cell+dx+dz),f.x),
                  mix(hash(cell+dy+dz),hash(cell+dx+dy+dz),f.x),f.y),f.z);
 }
 void main(){
   float r=length(pos);
   if(r>1.)discard;
   vec3 p=vec3(pos,sqrt(1.-r*r))*3.6+seed;
   p.z-=age*2.5;
   float n=.52*noise(p)+.28*noise(p*2.14+age)+.135*noise(p*4.39)+.065*noise(p*9.3-age*3.);
   float density=.71-r+1.12*(n-.5);
   float heat=density*.91+1.01-1.83*age-.93*n+.23*(noise(p*6.81)-.5);
   vec3 c=mix(vec3(.027,.025,.045),vec3(.23,.082,.031),smoothstep(-.21,.11,heat));
   c=mix(c,vec3(2.38,.111,.009),smoothstep(.02,.25,heat));
   c=mix(c,vec3(4.15,.96,.039),smoothstep(.24,.59,heat));
   c=mix(c,vec3(5.,4.3,2.93),smoothstep(.55,.91,heat));
   float a=smoothstep(-.065,.14,density)*(1.-smoothstep(.26,.99,age))*(1.-smoothstep(.84,1.,r));
   gl_FragColor=vec4(c,a*strength);
   #include <colorspace_fragment>
 }`,
    }),
    32,
  )
  mesh.count = 0
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  const bursts = []
  function add(type, p) {
    if (!['boom', 'kill', 'detonate'].includes(type)) return
    const big = type === 'boom'
    const radius = big ? (p.type === 'core' ? 12 : 6.5) : type === 'kill' ? 3.88 : 2.39
    for (let j = 0; j < (big ? 6 : 2); j++) {
      if (bursts.length >= mesh.instanceMatrix.count) bursts.shift()
      const a = j * 2.4 + Math.random(),
        offset = j ? radius * (0.18 + Math.random() * 0.42) : 0
      bursts.push({
        x: p.x + Math.cos(a) * offset,
        y: p.y + Math.sin(a) * offset,
        z: -p.z + 1 + j * 0.14,
        radius: j ? radius * (0.35 + Math.random() * 0.28) : radius,
        age: -j * 0.051,
        life: (big ? 1.07 : type === 'kill' ? 0.627 : 0.39) * (0.85 + Math.random() * 0.31),
        seed: Math.random() * 46,
      })
    }
  }
  function update(dt, fx) {
    mesh.count = 0
    mesh.material.uniforms.strength.value = Math.min(1, fx)
    for (let j = bursts.length - 1; j >= 0; j--) {
      const b = bursts[j],
        t = (b.age += dt) / b.life
      if (t >= 1 || !fx) {
        bursts.splice(j, 1)
        continue
      }
      if (t < 0) continue
      const i = mesh.count++ * 16,
        data = mesh.instanceMatrix.array
      data[i] = t
      data[i + 1] = b.seed
      data[i + 2] = b.radius * (0.18 + 0.94 * Math.pow(t, 0.36))
      data[i + 12] = b.x
      data[i + 13] = b.y
      data[i + 14] = b.z
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  return { add, update }
}
