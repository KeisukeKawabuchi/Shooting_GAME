import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// A split-sum PBR probe: an illuminated planetary limb below the craft,
// warmer stellar reflections and large dark regions between the light sources.
export function environment(renderer, scene) {
  const w = 768,
    h = 384,
    data = new Float32Array(w * h * 4)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = i / w,
        v = j / h,
        k = (j * w + i) * 4
      const horizon = 0.398 + 0.114 * Math.sin(u * Math.PI * 2 + 0.7)
      const y = v - horizon
      const limb = 2.45 * Math.exp(-Math.abs(y) * 72) + 0.52 * Math.exp(-Math.abs(y) * 11)
      const clouds = Math.max(0, Math.sin(92 * u + 6 * Math.cos(55 * v)) + Math.sin(33 * u + 19 * v))
      const land = y < 0 ? 0.15 + 0.32 * clouds : 0
      const flare = (x, y, width, height) => Math.exp(-Math.hypot((u - x) / width, (v - y) / height))
      const warm = 33 * flare(0.92, 0.74, 0.012, 0.016) + 4 * flare(0.32, 0.68, 0.09, 0.014)
      const ice = 16 * flare(0.67, 0.6, 0.01, 0.103) + 3 * flare(0.53, 0.81, 0.075, 0.035)
      data.set(
        [
          0.014 + warm + land * 0.52 + limb * 0.14 + ice * 0.55,
          0.024 + warm * 0.78 + land * 0.68 + limb * 0.56 + ice * 0.82,
          0.06 + warm * 0.52 + land + limb * 1.44 + ice,
          1,
        ],
        k,
      )
    }
  const env = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType)
  env.mapping = T.EquirectangularReflectionMapping
  env.needsUpdate = true
  const gen = new T.PMREMGenerator(renderer)
  scene.environment = gen.fromEquirectangular(env).texture
  scene.environmentIntensity = 0.91
  env.dispose()
  gen.dispose()
}
const vertexShader = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'
function pass(body, uniforms = {}, prefix = '') {
  return new FullScreenQuad(
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      vertexShader,
      uniforms: {
        src: { value: null },
        texel: { value: new T.Vector2() },
        strength: { value: 1 },
        ...uniforms,
      },
      fragmentShader: `varying vec2 v;uniform sampler2D src;uniform vec2 texel;uniform float strength;
  ${prefix}
  void main(){${body}}`,
    }),
  )
}

// Estimate local occlusion in pairs on opposite sides of the pixel. On a
// sloping plane the signed elevations cancel. Reject unrelated distant layers.
const shading = `
 uniform sampler2D depthMap,detail,halo;
 uniform vec2 clip;
 uniform float projectionScale;
 uniform int steps;
 uniform float focus;
 // At very high pixel counts, resolve silhouette edges along their local
 // tangent instead of allocating four full-resolution HDR and depth samples.
 uniform bool smoothEdges;
 float luma(vec4 c){
   float y=dot(c.rgb,vec3(.21,.71,.08));
   return sqrt(y/(1.+y))+.15*c.a;
 }
 vec4 resolve(vec4 center){
   vec2 d=.65*texel;
   float nw=luma(texture2D(src,v-d));
   float ne=luma(texture2D(src,v+vec2(d.x,-d.y)));
   float sw=luma(texture2D(src,v+vec2(-d.x,d.y)));
   float se=luma(texture2D(src,v+d));
   vec2 along=vec2(nw+ne-sw-se,nw+sw-ne-se);
   float contrast=length(along);
   if(contrast<.12)return center;
   along*=texel*min(3.5,.55/(.03+min(abs(along.x),abs(along.y))));
   vec4 a=.5*(texture2D(src,v-along*.4)+texture2D(src,v+along*.4));
   vec4 b=a*.5+.25*(texture2D(src,v-along)+texture2D(src,v+along));
   float lo=min(min(nw,ne),min(sw,se)),hi=max(max(nw,ne),max(sw,se));
   vec4 edge=(luma(b)<lo||luma(b)>hi)?a:b;
   return mix(center,edge,.73*smoothstep(.12,.39,contrast));
 }

 float eye(vec2 uv){
   return clip.x*clip.y/mix(clip.y,clip.x,texture2D(depthMap,uv).r);
 }
 float slope(float dz, float r, float range){
   return dz*inversesqrt(dz*dz+r*r)*(1.-smoothstep(.3,1.,abs(dz)/range));
 }
 float occlusion(float z){
   float px=z*projectionScale;
   vec2 axis=vec2(1.,0.);
   float sum=0.;
   for(int i=0;i<8;i++){
     if(i>=steps)break;
     float pixels=(2.1+float(i%4)*3.)*max(.85,.001/texel.y);
     vec2 d=axis*texel*pixels;
     float a=z-eye(v+d),b=z-eye(v-d);
     float r=pixels*px;
     sum+=max(0.,slope(a,r,7.*r)+slope(b,r,7.*r)-.12);
     axis=mat2(.38268,.92388,-.92388,.38268)*axis;
   }
   return min(.66,1.38*sum/float(steps));
 }`
export function optics(renderer) {
  const support = renderer.extensions.has('EXT_color_buffer_float')
  const target = (depthBuffer = false) =>
    new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer })
  const color = target(true),
    near = target(),
    mid = target(),
    far = target()
  color.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const blur = pass(`
 vec3 x=texture2D(src,v).rgb*4.;
 x+=texture2D(src,v+texel).rgb+texture2D(src,v-texel).rgb;
 x+=texture2D(src,v+vec2(-texel.x,texel.y)).rgb+texture2D(src,v+vec2(texel.x,-texel.y)).rgb;
 x*=.125;
 float peak=max(x.r,max(x.g,x.b));
 gl_FragColor=vec4(x*max(0.,1.-strength/max(peak,.0001)),1.);`)
  const composite = pass(
    `
 vec4 base=texture2D(src,v);
 if(smoothEdges)base=resolve(base);
 float z=eye(v);
 if(z<clip.y*.95){
   base.rgb*=1.-occlusion(z);
   // Scatter distant structures into the blue-black haze, preserving emissive cores.
   float haze=smoothstep(33.,177.,z)*.45;
   base.rgb=mix(base.rgb,vec3(.017,.036,.085),haze);
 }
 if(focus>0. && z>1.12*focus){
    float coc=clamp(1.-focus/z,0.,1.);
    float weight=1.;
    vec4 accum=base;
    vec2 axis=vec2(1.,0.);
    for(int i=0;i<18;i++){
      vec2 point=v+axis*sqrt(float(i)+1.)*coc*.00142*vec2(texel.x/texel.y,1.);
      float valid=smoothstep(focus,focus*1.25,eye(point));
      weight+=valid;
      accum+=texture2D(src,point)*valid;
      axis=mat2(-.737,.675,-.675,-.737)*axis;
    }
    base=mix(base,accum/weight,smoothstep(.12,.57,coc));
 }
 vec3 glow=texture2D(detail,v).rgb*.35+texture2D(halo,v).rgb*.67;
 vec3 streak=vec3(0.);
 for(int i=1;i<=5;i++){
   vec2 dx=vec2(texel.x*float(i*i)*3.,0.);
   streak+=(texture2D(detail,v+dx).rgb+texture2D(detail,v-dx).rgb)*(6.-float(i));
 }
 vec3 fog=(glow+streak*.006)*strength;
 float mask=clamp(base.a+dot(fog,vec3(.24,.42,.22)),0.,1.);
 vec3 c=(base.rgb+fog)/max(.001,mask);
 c=clamp((c*(1.86*c+.13))/(c*(1.84*c+.68)+.21),0.,1.);
 gl_FragColor=vec4(c,mask);
 #include <colorspace_fragment>
 gl_FragColor.rgb*=mask;`,
    {
      clip: { value: new T.Vector2() },
      projectionScale: { value: 1 },
      depthMap: { value: color.depthTexture },
      smoothEdges: { value: false },
      focus: { value: 0 },
      steps: { value: 4 },
      detail: { value: mid.texture },
      halo: { value: far.texture },
    },
    shading,
  )
  let level = 0
  function resize(q) {
    level = support ? q : 0
    const { x: w, y: h } = renderer.getDrawingBufferSize(new T.Vector2())
    const samples =
      (level === 3 && w * h <= 4100000) || (level === 2 && w * h <= 2100000)
        ? Math.min(4, renderer.capabilities.maxSamples)
        : 0
    if (samples !== color.samples) {
      color.dispose()
      color.samples = samples
    }
    for (const [i, rt] of [color, near, mid, far].entries()) {
      const k = 2 ** i
      rt.setSize(level < 2 ? 1 : Math.max(1, (w / k) | 0), level < 2 ? 1 : Math.max(1, (h / k) | 0))
    }
  }
  function draw(scene, cam, fx, focus = 0) {
    if (level < 2) {
      renderer.render(scene, cam)
      return
    }
    renderer.setRenderTarget(color)
    renderer.render(scene, cam)
    let prev = color
    for (const rt of [near, mid, far]) {
      const u = blur.material.uniforms
      u.src.value = prev.texture
      u.texel.value.set(1.4 / prev.width, 1.4 / prev.height)
      u.strength.value = prev === color ? 0.91 : 0
      renderer.setRenderTarget(rt)
      blur.render(renderer)
      prev = rt
    }
    const u = composite.material.uniforms
    u.focus.value = focus
    u.smoothEdges.value = color.samples === 0
    u.src.value = color.texture
    u.texel.value.set(1 / color.width, 1 / color.height)
    u.projectionScale.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / color.height
    u.clip.value.set(cam.near, cam.far)
    u.steps.value = level === 3 ? 8 : 4
    u.strength.value = fx
    renderer.setRenderTarget(null)
    composite.render(renderer)
  }
  return { resize, draw }
}
// Turbulent sheath and a pulsing, narrower inner jet. Local coordinates keep
// the flow attached to the emitter while the ship rolls or boosts.
export function plume(tint, inner) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { tint: { value: new T.Color(tint) }, time: { value: 0 }, core: { value: inner } },
    vertexShader: `
      varying vec3 local;
      varying float facing;
      uniform float time,core;
      void main(){
        local=position;
        float z=position.z;
        vec3 p=position;
        p.xy*=1.+(.077+.14*z)*sin(39.*z-9.*time+core)+.043*sin(z*103.-time*26.);
        vec4 pt=modelViewMatrix*vec4(p,1.);
        facing=dot(normalize(normalMatrix*normal),normalize(-pt.xyz));
        gl_Position=projectionMatrix*pt;
      }`,
    fragmentShader: `
      varying vec3 local;
      varying float facing;
      uniform vec3 tint;
      uniform float time,core;
      void main(){
        float z=local.z;
        float radius=abs(facing);
        float angle=atan(local.y,local.x);
        float eddy=sin(z*29.-time*16.+angle*4.)*.04+sin(angle*13.+z*32.-time*18.)*.08;
        float strand=.68+.25*sin(21.*angle+14.*z+eddy*3.)+.07*cos(angle*53.-time*4.);
        float diamonds=pow(.5+.5*cos(32.*sqrt(z+.12)-11.),5.);
        float heat=pow(1.-z,1.77)*pow(radius,1.58);
        float envelope=mix(.42+strand*.42,.73+diamonds*.65,core);
        vec3 flame=mix(tint*.98,vec3(.085,.19,1.),smoothstep(.04,.83,z)*.81);
        vec3 color=flame*(1.24+core)+vec3(1.,1.09,1.06)*exp(-14.*z);
        color+=core*(.49+diamonds*.6)*vec3(.65,.96,1.);
        gl_FragColor=vec4(color,clamp(heat*(envelope+eddy),0.,1.));
        #include <colorspace_fragment>
      }`,
  })
}
export function deflector() {
  return new T.Mesh(
    new T.SphereGeometry(2.18, 40, 24),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { time: { value: 0 }, pulse: { value: 0 }, drive: { value: 0 } },
      vertexShader: `varying vec3 n;varying vec3 local;varying vec3 view;varying vec2 coord;
  void main(){n=normalMatrix*normal;local=normal;coord=uv;vec4 v=modelViewMatrix*vec4(position,1.);view=-v.xyz;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `varying vec3 n;varying vec3 local;varying vec3 view;varying vec2 coord;uniform float time,pulse,drive;
  void main(){
    float edge=pow(1.-max(dot(normalize(n),normalize(view)),0.),2.5);
    float ripple=smoothstep(.88,1.,cos(coord.y*63.-time*13.));
    vec2 cell=(coord+vec2(time*.076,0.))*vec2(30.,15.);cell.x+=mod(floor(cell.y),2.)*.5;
    float grid=smoothstep(.44,.50,max(abs(fract(cell.x)-.5),abs(fract(cell.y)-.5)));
    vec3 c=mix(vec3(.09,1.6,3.),vec3(1.9,.6,3.),drive);
    float arc=acos(clamp(-normalize(local).z,-1.,1.));
    float gap=arc-7.3*(.55-pulse);
    float wave=pulse*(exp(-125.*gap*gap)+.42*exp(-80.*(gap+.38)*(gap+.38)));
    gl_FragColor=vec4(c+wave*vec3(2.,.98,.08),.03+edge*.57+ripple*.08+grid*.06+pulse*.09+wave);}`,
    }),
  )
}
