import * as T from 'three'

// Sun direction, stellar colour and the colour reflected up from the planet.
const orbits = [
  [0.33, 0.82, -0.61, 0xffe1b3, 0x64bfff],
  [-0.83, 0.42, 0.17, 0xffe3c7, 0x9961fc],
  [-0.62, 0.33, -0.8, 0xffdcbc, 0xff520e],
  [0.74, 0.69, 0.27, 0xc3f6ff, 0x4378ff],
  [-0.72, 0.72, -0.4, 0xffcc97, 0x3eddd8],
  [0.23, 0.38, -0.8, 0xffab53, 0x9085ff],
  [-0.51, 0.39, 0.83, 0xffc9dc, 0x317dfa],
  [0.65, 0.35, -0.81, 0xffe4c3, 0x3382ff],
  [-0.81, 0.63, -0.42, 0xffba7d, 0x788bfc],
  [0.63, 0.6, 0.21, 0xf9ceff, 0xb15aff],
  [-0.53, 0.81, -0.46, 0xcbeeff, 0x12d4ad],
  [-0.59, 0.43, -0.72, 0xffddb4, 0xee4743],
]
export function sunlight(scene, renderer) {
  const sun = new T.DirectionalLight(0xffe1b3, 4.2)
  const sky = new T.HemisphereLight(0xaabfff, 0x64bfff, 0.51)
  const rim = new T.DirectionalLight(0x64bfff, 2.74)
  const fill = new T.DirectionalLight(0xc4dafa, 1.03)
  scene.add(sun, sky, rim, fill, sun.target)
  renderer.shadowMap.type = T.PCFShadowMap
  const map = sun.shadow
  map.bias = -0.00021
  map.radius = 1.38
  map.intensity = 0.89
  const direction = new T.Vector3()
  let last = ''
  function setup(chapter, q, battle, phase) {
    const label = [chapter, q, battle, phase].join()
    if (last === label) return
    last = label
    const [x, y, z, color, bounce] = battle ? orbits[chapter] : orbits[0]
    const tint = chapter === 11 && phase ? [0, 0xff8841, 0x9741ff, 0x2cc8ff][phase] : bounce
    direction.set(x, y, z).normalize()
    sun.color.set(color)
    sky.groundColor.set(tint)
    rim.color.set(tint)
    rim.position.set(-x, -0.15, -0.8)
    fill.position.set(-0.38, 0.56, 0.89)
    sun.intensity = battle ? 4.05 : 3.84
    rim.intensity = chapter === 2 ? 4.1 : 3.22
    sun.castShadow = renderer.shadowMap.enabled = q >= 2
    const size = q === 3 ? 2048 : 1024
    if (map.mapSize.x !== size || q < 2) {
      map.map?.dispose()
      map.map = null
      map.mapSize.setScalar(size)
    }
  }
  // Follow the subject instead of distributing the shadow map over the entire level.
  function follow(model, extent) {
    const c = map.camera
    sun.target.position.copy(model.position)
    sun.position.copy(model.position).addScaledVector(direction, extent * 3)
    if (c.right !== extent) {
      c.left = c.bottom = -extent
      c.top = c.right = extent
      c.far = extent * 5
      c.near = extent * 0.35
      map.normalBias = extent * 0.0024
      c.updateProjectionMatrix()
    }
  }
  return { setup, follow }
}
