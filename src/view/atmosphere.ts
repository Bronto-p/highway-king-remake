import * as T from "three"
import { clamp, damp, mix, rng, type Biome } from "../game/road"
import { common, U } from "./light"

// hour, zenith, horizon, haze, cloud, sun colour, sun strength, sky fill, ground fill, fill strength, night
type Key = [number, number, number, number, number, number, number, number, number, number, number]
const keys: Key[] = [
  [0, 0x070d2b, 0x1b2650, 0x151e42, 0x232d58, 0xb4c2f2, 0.5, 0x7682ae, 0x343a50, 1.42, 1],
  [4.6, 0x0c1438, 0x2b3565, 0x222b56, 0x303a68, 0xb4c2f2, 0.48, 0x7a86b2, 0x363c52, 1.42, 1],
  [6, 0x3d5c9c, 0xffa679, 0xd99c8f, 0xffb493, 0xff9c5e, 1.6, 0xa7a9d6, 0x54433f, 1.5, 0.45],
  [7.4, 0x3f86cc, 0xffdcab, 0xe5d2bd, 0xfff0da, 0xffd29a, 3, 0xb9d0ee, 0x7a6a54, 1.65, 0],
  [10, 0x2f7fd0, 0xb9dcf0, 0xb7d6e6, 0xffffff, 0xfff1d6, 3.5, 0xc2dcf6, 0x84775c, 1.75, 0],
  [14, 0x2c7acc, 0xb4d9ef, 0xb4d4e4, 0xffffff, 0xffefcf, 3.5, 0xc2dcf6, 0x84775c, 1.75, 0],
  [16.8, 0x3b7cc0, 0xffe0ab, 0xe3cdab, 0xfff0d2, 0xffd08a, 3.2, 0xbccbe6, 0x82694b, 1.6, 0],
  [18.4, 0x374b8e, 0xff9a6c, 0xc88782, 0xf79a83, 0xff8b4a, 2.3, 0xa294c6, 0x5b4242, 1.5, 0.35],
  [19.4, 0x1f2a62, 0xc9707a, 0x7a5a7c, 0x8c6082, 0xff7c5c, 0.9, 0x8480c4, 0x453c50, 1.6, 0.85],
  [20.6, 0x0a1132, 0x25305f, 0x1c2650, 0x2b3563, 0xb4c2f2, 0.48, 0x7884b0, 0x353b51, 1.42, 1],
  [24, 0x070d2b, 0x1b2650, 0x151e42, 0x232d58, 0xb4c2f2, 0.5, 0x7682ae, 0x343a50, 1.42, 1],
]
const tone = (k: Key, i: number) => new T.Color(k[i])
const palettes = keys.map((k) => ({
  at: k[0],
  zenith: tone(k, 1),
  horizon: tone(k, 2),
  haze: tone(k, 3),
  cloud: tone(k, 4),
  sun: tone(k, 5),
  sunPower: k[6],
  fill: tone(k, 7),
  floor: tone(k, 8),
  fillPower: k[9],
  night: k[10],
}))
const storm = { day: new T.Color(0x8d9ba8), deep: new T.Color(0x5b6c7e) }
const tints: Partial<Record<Biome, [number, number]>> = {
  desert: [0xe9b98a, 0.32],
  industry: [0x9a9a8c, 0.3],
  redwood: [0x9fb8a0, 0.3],
  snow: [0xdfe8f2, 0.4],
  sakura: [0xf3cfd6, 0.16],
  causeway: [0xa9d9e6, 0.2],
}
const skyFrag = `
${common}
varying vec3 vDir;
uniform vec3 uCloud; uniform float uCover;
float hash3(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
void main(){
  vec3 d=normalize(vDir);
  float h=max(d.y,0.);
  float toSun=max(dot(d,uSun),0.);
  vec3 sky=mix(uHorizon,uZenith,smoothstep(0.,.62,sqrt(h)*.8));
  sky=mix(uHaze+uGlare*pow(toSun,5.)*.6,sky,smoothstep(-.005,.13,d.y));
  sky+=uGlare*(pow(toSun,9.)*.5+pow(toSun,60.)*.5);
  float clear=1.-uWet;
  if(uNight>.3){
    // Faces of a fine grid on the dome carry one star each.
    vec3 g=d*150.; vec3 c=floor(g); vec3 f=fract(g)-.5;
    float r=hash3(c);
    float star=step(.9925,r)*smoothstep(.28,.0,length(f))*(.5+.5*sin(uTime*(1.+r*3.)+r*90.));
    sky+=vec3(.85,.9,1.)*star*smoothstep(.3,1.,uNight)*smoothstep(.02,.3,h)*clear*1.3;
    float moon=smoothstep(.9992,.99945,dot(d,uSun));
    float halo=pow(toSun,400.)*.35+pow(toSun,40.)*.12;
    sky+=(vec3(.95,.95,.85)*moon*(.8+.3*texture2D(uNoise,d.xy*9.).r)+vec3(.45,.55,.9)*halo)*smoothstep(.75,1.,uNight)*clear;
  }
  float day=1.-smoothstep(.6,.95,uNight);
  sky+=(uSunColor*.9+.5)*smoothstep(.9988,.9993,toSun)*day*clear*3.;
  // Two sheets of cloud: broad banks and a finer broken deck.
  vec2 p=d.xz/(h+.16);
  float a=texture2D(uNoise,p*.052+vec2(uTime*.0009,0.)).r;
  float b=texture2D(uNoise,p*.17+vec2(uTime*.0016,.3)).g;
  float n=a*.72+b*.32;
  float edge=mix(.64,.35,uCover);
  float cloud=smoothstep(edge,edge+.15,n)*smoothstep(.015,.17,h);
  float thick=smoothstep(edge+.04,edge+.3,n);
  vec3 body=mix(uCloud*1.12+uGlare*pow(toSun,6.)*.5,mix(uCloud,uZenith,.5)*.8,thick*(.6+.4*uWet));
  sky=mix(sky,body,cloud*.92);
  gl_FragColor=vec4(sky,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const seaFrag = `
${common}
varying vec3 vWorld;
void main(){
  vec3 d=vWorld-cameraPosition;
  float l=length(d);
  vec3 v=d/l;
  vec2 q=vWorld.xz;
  vec2 a=texture2D(uNoise,q*.012+vec2(uTime*.006,uTime*.011)).rg;
  vec2 b=texture2D(uNoise,q*.057+vec2(-uTime*.014,uTime*.009)).gr;
  vec2 c=texture2D(uNoise,q*.21+vec2(uTime*.03,-uTime*.02)).gr;
  float calm=1./(1.+l*.012);
  vec2 slope=((a-.5)*.5+(b-.5)*.5+(c-.5)*.45)*(.25+.55*calm);
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  vec3 r=reflect(v,n); r.y=abs(r.y);
  float f=.03+.97*pow(1.-max(dot(n,-v),0.),5.);
  vec3 light=uHorizon*.55+uSunColor*.32;
  vec3 deep=mix(vec3(.012,.11,.17),vec3(.03,.36,.38),smoothstep(.35,.75,a.x))*light;
  vec3 col=mix(deep,skyTone(r),f*.86);
  float spark=pow(max(dot(r,uSun),0.),260.);
  col+=uSunColor*spark*3.*(1.-uWet);
  float crest=smoothstep(.66,.8,b.x*.6+c.x*.5)*calm;
  col+=vec3(.55)*light*crest*.5;
  gl_FragColor=vec4(haze(col,vWorld),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
export type Fall = "none" | "petal" | "leaf" | "snow"
export class Atmosphere {
  readonly sky: T.Mesh
  readonly sea: T.Mesh
  readonly sun = new T.DirectionalLight(0xffffff, 1)
  // Shadow casting direction. It never drops low enough for the ground to shade itself.
  readonly light = new T.Vector3(0, 1, 0)
  readonly fill = new T.HemisphereLight(0xffffff, 0x888888, 1)
  private readonly rain: T.LineSegments<T.BufferGeometry, T.LineBasicMaterial>
  private readonly flakes: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private readonly tint = new T.Color(1, 1, 1)
  private tintPower = 0
  private fall: Fall = "none"
  private readonly tmp = new T.Color()
  private readonly dome = new T.Vector3()
  constructor(scene: T.Scene) {
    this.sky = new T.Mesh(
      new T.SphereGeometry(900, 32, 18),
      new T.ShaderMaterial({
        vertexShader: `varying vec3 vDir; void main(){ vDir=position; gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww; }`,
        fragmentShader: skyFrag,
        side: T.BackSide,
        depthWrite: false,
        uniforms: U,
      }),
    )
    this.sky.renderOrder = 4 // after opaque geometry, so hidden sky costs nothing
    this.sky.frustumCulled = false
    this.sea = new T.Mesh(
      new T.PlaneGeometry(2400, 2400),
      new T.ShaderMaterial({
        vertexShader: `varying vec3 vWorld; void main(){ vWorld=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.); }`,
        fragmentShader: seaFrag,
        uniforms: U,
      }),
    )
    this.sea.rotation.x = -Math.PI / 2
    const rand = rng(778),
      line: number[] = [],
      spots: number[] = []
    for (let i = 0; i < 700; i++) {
      const x = rand() * 26 - 13,
        y = rand() * 18 - 7,
        z = rand() * 32 - 28
      line.push(x, y, z, x + 0.03, y + 0.75, z - 0.12)
    }
    for (let i = 0; i < 520; i++) spots.push(rand() * 40 - 20, rand() * 16 - 5, rand() * 46 - 40)
    const drops = new T.BufferGeometry()
    drops.setAttribute("position", new T.Float32BufferAttribute(line, 3))
    this.rain = new T.LineSegments(
      drops,
      new T.LineBasicMaterial({ color: 0xc4dcf0, transparent: true, opacity: 0, depthWrite: false }),
    )
    const dots = new T.BufferGeometry()
    dots.setAttribute("position", new T.Float32BufferAttribute(spots, 3))
    this.flakes = new T.Points(
      dots,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          ...U,
          uShade: { value: new T.Color() },
          uKind: { value: 0 },
          uAmount: { value: 0 },
          uCentre: { value: new T.Vector3() },
          uScale: { value: 1 },
        },
        vertexShader: `
          uniform vec3 uCentre; uniform float uTime,uKind,uScale; varying float spin, near;
          void main(){
            vec3 box=vec3(40.,16.,46.);
            float speed=uKind>1.5?2.6:1.3;
            vec3 p=position;
            p.y-=uTime*speed*(.7+fract(position.x*7.)*.6);
            p.x+=sin(uTime*.9+position.z)*1.3+uTime*.7;
            // Wrap in world space so the field hangs in the air as the car drives through it.
            p=mod(p-uCentre+box*.5,box)-box*.5+uCentre;
            spin=uTime*(1.+fract(position.y*3.)*2.)+position.x*9.;
            vec4 v=viewMatrix*vec4(p,1.);
            near=smoothstep(.8,3.,-v.z)*(1.-smoothstep(16.,24.,-v.z));
            gl_PointSize=(uKind>1.5?.075:.13)*uScale/max(.4,-v.z);
            gl_Position=projectionMatrix*v;
          }`,
        fragmentShader: `
          uniform vec3 uShade,uHorizon,uSunColor; uniform float uAmount,uKind; varying float spin, near;
          void main(){
            vec2 q=gl_PointCoord*2.-1.;
            float c=cos(spin),s=sin(spin); q=mat2(c,-s,s,c)*q;
            if(uKind<1.5) q.y*=1.6+1.2*abs(sin(spin*.7));
            float a=1.-smoothstep(.65,1.,length(q));
            gl_FragColor=vec4(uShade*(uHorizon*.5+uSunColor*.24+.1),a*uAmount*near);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.rain.frustumCulled = this.flakes.frustumCulled = false
    this.rain.renderOrder = this.flakes.renderOrder = 7
    scene.add(this.sky, this.sea, this.rain, this.flakes, this.fill, this.sun, this.sun.target)
  }
  // Blend the hour's palette, then let weather and the landscape tint it.
  mood(hour: number, wet: number, biome: Biome, dt: number) {
    let i = 1
    while (palettes[i].at < hour) i++
    const a = palettes[i - 1],
      b = palettes[i],
      t = (hour - a.at) / (b.at - a.at)
    const night = mix(a.night, b.night, t)
    U.uNight.value = clamp(night + wet * 0.25)
    U.uWet.value = wet
    U.uCover.value = 0.42 + wet * 0.58
    const dark = 1 - night * 0.82
    const cover = (c: T.Color, target: T.Color, k: number) =>
      c.lerp(this.tmp.copy(target).multiplyScalar(dark), wet * k)
    cover(U.uZenith.value.lerpColors(a.zenith, b.zenith, t), storm.deep, 0.85)
    cover(U.uHorizon.value.lerpColors(a.horizon, b.horizon, t), storm.day, 0.8)
    cover(U.uHaze.value.lerpColors(a.haze, b.haze, t), storm.day, 0.8)
    cover(U.uCloud.value.lerpColors(a.cloud, b.cloud, t), storm.day, 0.75)
    const [tint, power] = tints[biome] ?? [0xffffff, 0]
    this.tint.lerp(this.tmp.setHex(tint), 1 - Math.exp(-dt * 0.8))
    this.tintPower = damp(this.tintPower, power, 0.8, dt)
    const lum = U.uHaze.value.r * 0.3 + U.uHaze.value.g * 0.6 + U.uHaze.value.b * 0.1
    U.uHaze.value.lerp(this.tmp.copy(this.tint).multiplyScalar(lum * 1.5), this.tintPower)
    // The sun rises on the right of the road and sets ahead on the left. The moon takes its place at night.
    const isNight = hour < 5.3 || hour > 19.7
    const arc = isNight ? (((hour + 24 - 19.7) % 24) / 9.6) * Math.PI : ((hour - 5.3) / 14.4) * Math.PI
    const high = Math.sin(arc)
    this.dome.set(Math.cos(arc) * 0.75, 0.05 + high * 0.8, -0.55 - 0.25 * (1 - high)).normalize()
    U.uSun.value.copy(this.dome)
    this.light.copy(this.dome)
    this.light.y = Math.max(0.42, this.light.y)
    this.light.normalize()
    const swap = Math.min(1, Math.abs(hour - 5.3) * 2, Math.abs(hour - 19.7) * 2)
    const strength = mix(a.sunPower, b.sunPower, t) * (1 - wet * 0.78) * swap
    this.sun.color.lerpColors(a.sun, b.sun, t)
    this.sun.intensity = strength
    U.uSunColor.value.copy(this.sun.color).multiplyScalar(strength / 3)
    U.uGlare.value.copy(this.sun.color).multiplyScalar((1 - wet) * (isNight ? 0.1 : 0.62) * swap)
    this.fill.color.lerpColors(a.fill, b.fill, t)
    this.fill.groundColor.lerpColors(a.floor, b.floor, t)
    this.fill.intensity = mix(a.fillPower, b.fillPower, t) * (1 + wet * 0.08)
    U.uLampOn.value = clamp((U.uNight.value - 0.2) * 1.6)
    U.uFog.value = damp(U.uFog.value, (biome === "city" ? 0.0033 : 0.0029) * (1 + wet * 0.75), 1, dt)
  }
  air(fall: Fall, jumped = false) {
    if (jumped) this.flakes.material.uniforms.uAmount.value = fall === "none" ? 0 : 0.95
    if (fall === this.fall) return
    this.fall = fall
    if (fall === "none") return
    const u = this.flakes.material.uniforms
    u.uKind.value = fall === "snow" ? 2 : 1
    u.uShade.value.setHex(fall === "snow" ? 0xffffff : fall === "petal" ? 0xffb7c9 : 0xe0772c)
  }
  update(camera: T.PerspectiveCamera, dt: number, speed: number, height: number) {
    U.uTime.value += dt
    this.sky.position.copy(camera.position)
    this.sea.position.set(camera.position.x, -7.5, camera.position.z)
    const wet = this.fall === "snow" ? 0 : U.uWet.value
    this.rain.visible = wet > 0.03
    this.rain.material.opacity = wet * (0.34 - U.uNight.value * 0.14)
    if (this.rain.visible) {
      this.rain.position.copy(camera.position)
      const p = this.rain.geometry.getAttribute("position") as T.BufferAttribute
      const lean = Math.min(1.7, speed * 0.028)
      for (let i = 0; i < p.count; i += 2) {
        let y = p.getY(i) - dt * 21,
          z = p.getZ(i) + dt * speed * 0.8
        if (y < -7) y += 18
        if (z > 4) z -= 32
        p.setY(i, y)
        p.setZ(i, z)
        p.setY(i + 1, y + 0.75)
        p.setZ(i + 1, z - lean)
      }
      p.needsUpdate = true
    }
    const u = this.flakes.material.uniforms
    u.uAmount.value = damp(u.uAmount.value, this.fall === "none" ? 0 : 0.95, 1.2, dt)
    this.flakes.visible = u.uAmount.value > 0.02
    // A local origin keeps the wrap arithmetic precise on long trips.
    u.uCentre.value.set(camera.position.x, camera.position.y + 1, camera.position.z - 17)
    u.uScale.value = height / Math.tan((camera.fov * Math.PI) / 360)
  }
}
