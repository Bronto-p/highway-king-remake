import * as T from "three"
import { EDGE, EXIT, LAMP_GAP } from "../game/road"
import { noiseMap } from "./mesh"

// One light rig for the whole world. Every material reads these uniforms.
export const U = {
  uSun: { value: new T.Vector3(0, 1, 0) },
  uSunColor: { value: new T.Color() },
  uZenith: { value: new T.Color() },
  uHorizon: { value: new T.Color() },
  uHaze: { value: new T.Color() },
  uGlare: { value: new T.Color() },
  uCloud: { value: new T.Color() },
  uFog: { value: 0.0028 },
  uNight: { value: 0 },
  uWet: { value: 0 },
  uTime: { value: 0 },
  uCover: { value: 0.45 },
  uLampOn: { value: 0 },
  uLampZone: { value: new T.Vector3(0, 1, 1) },
  uHead: { value: new T.Vector4(0, 0, 0, 0) },
  uHeadDir: { value: new T.Vector3(0, 0, -1) },
  uNoise: { value: null as T.Texture | null },
}
export function prepareLight() {
  U.uNoise.value ??= noiseMap()
}
export const common = /* glsl */ `
uniform vec3 uSun, uSunColor, uZenith, uHorizon, uHaze, uGlare, uHeadDir, uLampZone;
uniform float uFog, uNight, uWet, uTime, uLampOn;
uniform vec4 uHead;
uniform sampler2D uNoise;
float roadX(float s){ return 34.*sin(s/268.)+13.*sin(s/119.+1.3)+62.*sin(s/640.); }
float roadY(float s){ return 3.4*sin(s/178.)+1.5*sin(s/87.+.6); }
vec3 skyTone(vec3 r){
  float h=clamp(r.y,0.,1.);
  vec3 c=mix(uHorizon,uZenith,smoothstep(0.,.62,sqrt(h)*.8));
  return c+uGlare*pow(max(dot(r,uSun),0.),7.)*.55;
}
vec3 haze(vec3 col, vec3 world){
  vec3 d=world-cameraPosition;
  float l=length(d);
  float f=1.-exp(-pow(l*uFog,1.55));
  float g=pow(max(dot(d/l,uSun),0.),5.);
  return mix(col,uHaze+uGlare*g*.6,f);
}
vec3 lampLight(vec3 world, vec3 rel, vec3 n){
  vec3 sum=vec3(0.);
  float s=-world.z;
  float zone=s<uLampZone.x?uLampZone.y:uLampZone.z;
  float strength=uLampOn*zone;
  if(strength>.01 && abs(rel.x)<34.){
    float k=floor(s/${LAMP_GAP.toFixed(1)});
    for(int i=0;i<2;i++) for(int j=0;j<2;j++){
      vec3 l=vec3((j==0?-5.2:5.2)-rel.x,8.2-rel.y,s-(k+float(i))*${LAMP_GAP.toFixed(1)});
      float d2=dot(l,l), d=sqrt(d2);
      float cone=smoothstep(.4,.95,l.y/d);
      sum+=(max(dot(n,l)/d,0.)*.9+.1)*cone*170./(d2+10.);
    }
  }
  return sum*strength*vec3(1.,.72,.42);
}
// Lamps mirrored in a wet road stretch into vertical streaks.
vec3 lampStreaks(vec3 world, vec3 rel, vec3 r){
  float s=-world.z;
  float strength=uLampOn*(s<uLampZone.x?uLampZone.y:uLampZone.z);
  if(strength<.01||uWet<.05) return vec3(0.);
  float sum=0.;
  float k=floor(s/${LAMP_GAP.toFixed(1)});
  vec2 h=normalize(r.xz);
  float way=sign(cameraPosition.z-world.z);
  for(int i=0;i<4;i++) for(int j=0;j<2;j++){
    vec3 l=vec3((j==0?-5.2:5.2)-rel.x,8.4-rel.y,s-(k+(way>0.?float(i)+1.:-float(i)))*${LAMP_GAP.toFixed(1)});
    float d=length(l); l/=d;
    float az=dot(normalize(l.xz),h);
    sum+=az<.98?0.:exp((az-1.)*1050.)*exp(-pow((l.y-r.y)*3.1,2.))/(1.+d*.012);
  }
  return sum*strength*uWet*vec3(1.,.66,.34);
}
vec3 headLight(vec3 world, vec3 n){
  if(uHead.w<.01) return vec3(0.);
  vec3 h=world-uHead.xyz;
  float d=length(h);
  h/=d;
  float c=dot(h,uHeadDir);
  float wide=smoothstep(.8,.99,c)*.5+smoothstep(.95,.998,c);
  float lam=pow(max(dot(n,-h),0.),.45);
  return vec3(1.,.94,.8)*uHead.w*wide*lam*15./(5.+d*d*.016)*smoothstep(1.,4.,d);
}
`
const vertexHead = /* glsl */ `
attribute vec2 fx;
varying vec3 vWorld, vRel, vWN;
varying vec2 vFx;
uniform float uTime;
float laneX(float s){ return 34.*sin(s/268.)+13.*sin(s/119.+1.3)+62.*sin(s/640.); }
float laneY(float s){ return 3.4*sin(s/178.)+1.5*sin(s/87.+.6); }
`
const vertexBody = /* glsl */ `
vec4 wp=vec4(transformed,1.);
vec3 wn=normal;
#ifdef USE_INSTANCING
  wp=instanceMatrix*wp;
  wn=mat3(instanceMatrix)*wn;
#endif
wp=modelMatrix*wp;
vWorld=wp.xyz;
vWN=mat3(modelMatrix)*wn;
vRel=vec3(wp.x-laneX(-wp.z),wp.y-laneY(-wp.z),0.);
vFx=fx;
#ifdef PAINTED
  vFx.y=fx.y>=1.9?fx.y-2.:fx.y;
#endif
`
const surface = /* glsl */ `
vec3 N=normalize(vWN);
#ifndef GRASS
if(!gl_FrontFacing) N=-N;
#endif
vec3 V=normalize(cameraPosition-vWorld);
vec3 base=diffuseColor.rgb;
vec3 lit=outgoingLight;
float up=clamp(N.y,0.,1.);
float gloss=vFx.y;
#ifdef ROAD
  float puddle=smoothstep(.5,.66,texture2D(uNoise,vWorld.xz*.021).r)*uWet;
  gloss=uWet*(.34+.66*puddle)+.05;
  base*=1.-.38*uWet;
  lit*=1.-.38*uWet;
#else
  lit*=1.-.2*uWet*up;
  gloss+=uWet*up*.1;
#endif
lit+=base*(lampLight(vWorld,vRel,N)+headLight(vWorld,N));
if(gloss>.01){
  vec3 r=reflect(-V,N);
  #ifdef ROAD
    // Ripples fade with distance, or they alias into torn edges.
    r.xz+=(texture2D(uNoise,vWorld.xz*.09+uTime*.05).gr-.5)*.05*uWet/(1.+length(cameraPosition-vWorld)*.035);
    r=normalize(r);
  #endif
  float f=pow(1.-max(dot(N,V),0.),4.);
  vec3 refl=r.y>=-.03?skyTone(r):mix(uHaze,uHaze*.3,smoothstep(-.03,-.3,r.y));
  #ifdef COAT
    refl=mix(refl,vec3(dot(refl,vec3(.3,.5,.2))),.35);
    refl*=.72+.6*smoothstep(.42,.6,texture2D(uNoise,r.xz/(abs(r.y)+.22)*.11+vWorld.xz*.0012).r);
  #endif
  float k=clamp(gloss*(.07+.93*f),0.,.92);
  lit=mix(lit,refl,k);
  #ifdef ROAD
    lit+=lampStreaks(vWorld,vRel,r)*(.35+.65*puddle)*.85;
  #endif
  float spec=pow(max(dot(r,uSun),0.),120.);
  #ifndef ROAD
    lit+=uSunColor*spec*gloss*2.4*(1.-uWet*.8);
  #endif
}
if(vFx.x>0.){
  float on=vFx.x>1.?1.:step(.02,uNight)*uNight;
  lit+=vFx.x>1.?base*(vFx.x-1.)*(uNight*1.6):mix(vec3(1.,.55,.2),vec3(1.,.8,.52),fract(vFx.x*7.3))*vFx.x*on*.95;
}else if(vFx.x<0.) lit+=base*-vFx.x;
outgoingLight=haze(lit,vWorld);
`
const roadPaint = /* glsl */ `
#include <color_fragment>
{
  // vUv is metres across and along. x above 50 means the slip road.
  float x=vUv.x, y=vUv.y, open=vFx.x;
  float px=fwidth(x)+.0001, py=fwidth(y)+.0001;
  vec3 n1=texture2D(uNoise,vec2(x*.045,y*.02)).rgb;
  float grain=texture2D(uNoise,vec2(x,y)*.55).b;
  float far=smoothstep(.03,.25,py);
  diffuseColor.rgb*=.78+.34*n1.r+mix((grain-.5)*.5,0.,far);
  float lane=x>50.?x-100.:mod(x+2.2,4.4)-2.2;
  float groove=exp(-pow((abs(lane)-.82)/.34,2.));
  diffuseColor.rgb*=1.-.15*groove;
  diffuseColor.rgb*=1.-.13*exp(-pow(lane/.32,2.))*smoothstep(.35,.7,n1.g);
  // Expansion joints and old repairs.
  float joint=min(abs(mod(y+7.,50.)-25.),20.);
  diffuseColor.rgb*=1.-.4*(1.-smoothstep(.05,.05+py,joint));
  float crack=abs(texture2D(uNoise,vec2(x*.03,y*.017)+.37).g-.5);
  diffuseColor.rgb*=1.-.3*(1.-smoothstep(.0,.005+px*.05,crack))*(1.-far)*smoothstep(.6,.7,texture2D(uNoise,vec2(x*.013,y*.006)+.7).r);
  // Resurfaced patches, slightly darker with a sealed edge.
  vec2 cell=vec2(floor((x+6.6)/4.4),floor(y/50.));
  float has=step(.72,fract(sin(dot(cell,vec2(12.7,78.2)))*437.5));
  vec2 q=vec2(abs(mod(x+6.6,4.4)-2.2),abs(mod(y,50.)-19.));
  float patchy=has*(1.-smoothstep(1.7,1.7+px,q.x))*(1.-smoothstep(5.,5.+py,q.y));
  diffuseColor.rgb*=1.-.13*patchy;
  float mark=0., yellow=0.;
  #define BAND(c,w) (1.-smoothstep(w,w+px,abs(x-(c))))
  #define DASH(p,l) (1.-smoothstep(l*.5,l*.5+py,abs(mod(y,p)-l*.5)))
  if(x<50.){
    mark+=(BAND(-2.2,.075)+BAND(2.2,.075))*DASH(10.,4.);
    mark+=BAND(-6.72,.085);
    mark+=BAND(6.72,.085)*(1.-step(.02,open));
    mark+=BAND(6.72,.14)*step(.02,open)*DASH(5.,2.5);
    mark+=BAND(6.72+4.15*open,.085)*step(.02,open);
  }else{
    float t=x-100.;
    mark+=1.-smoothstep(.08,.08+px,abs(abs(t)-2.75));
    // Direction arrow on the slip road.
    float a=mod(y,50.);
    mark+=(1.-smoothstep(.1,.1+px,abs(t)))*step(20.,a)*step(a,23.5);
    mark+=step(23.4,a)*step(a,25.4)*(1.-smoothstep(0.,px,abs(t)-(25.4-a)*.3));
  }
  float wear=.68+.32*smoothstep(.3,.55,n1.g+grain*.18);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.85,.78),clamp(mark,0.,1.)*wear);
}
`
type Kind = {
  road?: boolean
  coat?: boolean
  painted?: boolean
  sway?: boolean
  grass?: boolean
  map?: T.Texture
  transparent?: boolean
}
export function lit(kind: Kind = {}) {
  const m = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    map: kind.map ?? null,
    transparent: !!kind.transparent,
  })
  const defines: Record<string, string> = { USE_UV: "" }
  if (kind.road) defines.ROAD = ""
  if (kind.coat) defines.COAT = ""
  if (kind.painted) defines.PAINTED = ""
  if (kind.sway) defines.SWAY = ""
  if (kind.grass) defines.GRASS = ""
  m.defines = defines
  m.customProgramCacheKey = () => JSON.stringify([defines, !!kind.map])
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U)
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\n" + vertexHead)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef SWAY
          float phase=0.;
          #ifdef USE_INSTANCING
            phase=instanceMatrix[3][0]*.7+instanceMatrix[3][2]*.31;
          #endif
          float bend=transformed.y*transformed.y*.00085;
          transformed.x+=bend*(sin(uTime*1.35+phase)+.4*sin(uTime*3.1+phase*2.+transformed.x*2.));
          transformed.z+=bend*.6*cos(uTime*1.1+phase);
        #endif`,
      )
      .replace("#include <fog_vertex>", vertexBody)
    if (kind.painted)
      shader.vertexShader = shader.vertexShader.replace(
        "#include <color_vertex>",
        `vColor=vec4(color,1.);
        #ifdef USE_INSTANCING_COLOR
          if(fx.y>=1.9) vColor.rgb*=instanceColor;
        #endif`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWorld, vRel, vWN;\nvarying vec2 vFx;\n" + common,
      )
      .replace("#include <opaque_fragment>", surface + "\n#include <opaque_fragment>")
      .replace("#include <fog_fragment>", "")
    if (kind.grass)
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        "float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;",
      )
    if (kind.road)
      shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", roadPaint)
  }
  return m
}
export const zoneEdge = EDGE + EXIT.lane

// Every small light source in the scene, drawn as one batch of camera-facing quads.
export class Glows {
  private readonly cap = 420
  private readonly geo = new T.InstancedBufferGeometry()
  private readonly place = new T.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4)
  private readonly tone = new T.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4)
  private n = 0
  readonly mesh: T.Mesh
  constructor(scene: T.Scene) {
    this.geo.setAttribute(
      "position",
      new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    )
    this.geo.setIndex([0, 1, 2, 0, 2, 3])
    this.place.setUsage(T.DynamicDrawUsage)
    this.tone.setUsage(T.DynamicDrawUsage)
    this.geo.setAttribute("place", this.place)
    this.geo.setAttribute("tone", this.tone)
    this.mesh = new T.Mesh(
      this.geo,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: U,
        vertexShader: `
          attribute vec4 place, tone; varying vec2 q; varying vec4 c; uniform float uFog;
          void main(){
            q=position.xy; 
            vec4 v=viewMatrix*vec4(place.xyz,1.);
            float d=length(v.xyz);
            c=vec4(tone.rgb,exp(-pow(d*uFog*.62,1.5)));
            float k=tone.a>0.?tone.a:1.;
            v.xy+=q*vec2(place.w,place.w*k)*(1.+d*.006);
            v.z+=.25;
            gl_Position=projectionMatrix*v;
          }`,
        fragmentShader: `
          varying vec2 q; varying vec4 c;
          void main(){
            float r=length(q);
            if(r>1.) discard;
            float a=pow(1.-r,2.4)+.7*exp(-r*r*34.);
            gl_FragColor=vec4(c.rgb*a*c.a,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
    scene.add(this.mesh)
  }
  clear() {
    this.n = 0
  }
  add(x: number, y: number, z: number, size: number, color: T.Color, power = 1, stretch = 1) {
    if (this.n >= this.cap || power < 0.01) return
    this.place.setXYZW(this.n, x, y, z, size)
    this.tone.setXYZW(this.n++, color.r * power, color.g * power, color.b * power, stretch)
  }
  commit() {
    this.geo.instanceCount = this.n
    this.place.needsUpdate = this.tone.needsUpdate = true
  }
}
