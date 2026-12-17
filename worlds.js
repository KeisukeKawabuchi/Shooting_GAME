import * as T from 'three'

// Seamless value noise for turbulent flows. All layers use world coordinates.
const noise = `
float hash(vec2 v){vec3 p=fract(vec3(v.xyx)*vec3(.1031,.103,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float noise2(vec2 p){
 vec2 k=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(k),hash(k+vec2(1,0)),f.x),mix(hash(k+vec2(0,1)),hash(k+1.),f.x),f.y);
}
float field(vec2 p){
 float v=0.,s=.54;
 for(int i=0;i<5;i++){v+=s*noise2(p);p=mat2(1.73,-1.1,1.1,1.73)*p;s*=.49;}
 return v;
}`
function flow(body) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { clock: { value: 0 }, travel: { value: 0 } },
    vertexShader:
      'varying vec2 pt; void main(){pt=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      'varying vec2 pt;uniform float clock,travel;' +
      noise +
      '\nvoid main(){' +
      body +
      '\n#include <colorspace_fragment>\n}',
  })
}
export function disk() {
  const m = new T.Mesh(
    new T.PlaneGeometry(200, 135),
    flow(`
  vec2 p=pt*vec2(3.8,2.565);
  float r=length(p);
  float angle=atan(p.y,p.x);
  float corona=pow(max(0.,1.-abs(r-.91)),8.);
  float arc=field(vec2(cos(angle),sin(angle))*4.+r*2.-.32*clock);
  float dy=p.y+.09*p.x+.32*exp(-abs(p.x));
  float band=length(vec2(p.x,dy*5.8));
  float n=field(vec2(band*8.-clock*.6,.5*p.x+sin(angle)*3.));
  float dust=exp(-abs(dy)*4.)*(1.-smoothstep(1.,3.7,band))*(.25+n*1.55);
  vec3 c=vec3(1.,.34,.08)*(dust+.74*corona*arc)+vec3(2.,.97,.29)*exp(-abs(r-.91)*54.);
  c+=vec3(1.,.48,.12)*.27*exp(-abs(dy)*19.)*dust;
  c*=smoothstep(.86,.91,r);
  gl_FragColor=vec4(c,max(1.-smoothstep(.91,1.45,r),min(1.,dust*1.9)));
 `),
  )
  return m
}
export function magma() {
  const m = new T.Mesh(
    new T.PlaneGeometry(196, 180),
    flow(`
  vec2 uv=pt*vec2(20.,18.)+vec2(0.,travel*.2);
  float n=field(uv*.28+clock*.06);
  float f=field(uv*1.34+vec2(n*3.,clock*.08));
  float heat=1.-smoothstep(.008,.14,abs(f-.46));
  vec3 crust=mix(vec3(.042,.003,.009),vec3(.26,.012,.001),n);
  vec3 color=crust+vec3(1.35,.13,.006)*heat+vec3(1.3,.56,.07)*pow(heat,5.);
  gl_FragColor=vec4(color,smoothstep(-1.,-.4,-pt.y));
 `),
  )
  m.rotation.x = -Math.PI / 2
  return m
}
