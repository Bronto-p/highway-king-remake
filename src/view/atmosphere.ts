import * as T from "three"
import { rng } from "../game/road"
import { canvasMap } from "./mesh"

const skyVert = `
varying vec3 vDir;
void main(){
  vDir=position;
  vec4 p=projectionMatrix * modelViewMatrix * vec4(position,1.);
  gl_Position=p.xyww;
}`
const skyFrag = `
varying vec3 vDir;
uniform float rain;
uniform float time;
uniform sampler2D map;
void main(){
  vec3 d = normalize(vDir);
  float h = max(d.y,0.);
  vec3 sun = normalize(vec3(.58,.177,-1.));
  float dist = length(d-sun);
  vec3 horizon = mix(vec3(.59,.78,.86),vec3(1.,.68,.36),.75*exp(-2.8*dist));
  vec3 sky=mix(horizon,vec3(.026,.29,.61),smoothstep(0.,.38,h));
  sky=mix(sky,vec3(.012,.115,.35),smoothstep(.44,.93,h));
  vec2 uv = d.xz / (h+.065)*.079+vec2(time*.0015,0.);
  float n=texture2D(map,uv).r;
  float cloud = smoothstep(.49,.58,n)*smoothstep(.028,.125,h)*(1.-smoothstep(.4,.86,h));
  sky=mix(sky,mix(vec3(.66,.8,.88),vec3(1.,.985,.91),smoothstep(.49,.61,n)),cloud*.88);
  sky+=vec3(1.,.56,.15)*(.37*exp(-5.*dist)+.72*exp(-17.*dist));
  sky=mix(sky,vec3(1.8,1.6,1.05),1.-smoothstep(.048,.05,dist));
  vec3 storm=mix(vec3(.49,.6,.7),vec3(.055,.1,.18),smoothstep(.0,.53,h));
  sky=mix(sky,storm*(1.12-.62*n)+vec3(.25,.23,.19)*exp(-5.*dist),rain);
  gl_FragColor=vec4(sky,1.);
  #include <colorspace_fragment>
}`

const seaVert = `
varying vec3 vPos;
void main(){
  vPos=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}`
const seaFrag = `
varying vec3 vPos;
uniform float time;
uniform float rain;
uniform sampler2D map;
uniform vec3 haze;
void main() {
  vec3 ray=vPos-cameraPosition;
  vec2 uv=vPos.xz * vec2(.016,.043);
  float a = texture2D(map,uv+vec2(.006,.04)*time).g;
  float b = texture2D(map,uv*2.6+vec2(.015,-.012)*time).g;
  vec3 ocean=mix(vec3(.004,.20,.28),vec3(.02,.65,.68),a*.65+b*.32);
  float path=smoothstep(.79,1.,dot(normalize(ray.xz),normalize(vec2(.47,-1.))));
  float spark=smoothstep(.78,.98,a+b*.21);
  ocean+=vec3(1.,.9,.56)*path*(spark+.1)+vec3(.31)*spark;
  ocean=mix(ocean,vec3(.05,.11,.18),rain*.73);
  gl_FragColor=vec4(mix(ocean,haze,smoothstep(35.,540.,length(ray))),1.);
  #include <colorspace_fragment>
}`

function noiseMap() {
  const rand = rng(321)
  const texture = canvasMap(256, 256, (c) => {
    const pixels = c.createImageData(256, 256)
    const smooth = (x: number) => x * x * (3 - 2 * x)
    const blend = (x: number, y: number, t: number) => x + (y - x) * t
    for (let n = 4; n <= 128; n *= 2) {
      const grid = Array.from({ length: n * n }, () => rand())
      const get = (x: number, y: number) => grid[(y % n) * n + (x % n)]
      for (let y = 0; y < 256; y++)
        for (let x = 0; x < 256; x++) {
          const i = (y * 256 + x) * 4,
            u = (x * n) / 256,
            v = (y * n) / 256
          const a = Math.floor(u),
            b = Math.floor(v),
            dx = smooth(u - a),
            dy = smooth(v - b)
          const value = blend(
            blend(get(a, b), get(a + 1, b), dx),
            blend(get(a, b + 1), get(a + 1, b + 1), dx),
            dy,
          )
          pixels.data[i] += value * (510 / n)
          if (n >= 32) pixels.data[i + 1] += value * 84
          pixels.data[i + 3] = 255
        }
    }
    c.putImageData(pixels, 0, 0)
  })
  texture.colorSpace = T.NoColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  return texture
}
export class Atmosphere {
  readonly fog = new T.Fog(0xc4e0df, 65, 415)
  private readonly map = noiseMap()
  private readonly uniforms = {
    rain: { value: 0 },
    time: { value: 0 },
    map: { value: this.map },
    haze: { value: this.fog.color },
  }
  readonly sky = new T.Mesh(
    new T.SphereGeometry(800, 32, 20),
    new T.ShaderMaterial({
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      side: T.BackSide,
      depthWrite: false,
      uniforms: this.uniforms,
    }),
  )
  readonly sea = new T.Mesh(
    new T.PlaneGeometry(2500, 2500),
    new T.ShaderMaterial({
      vertexShader: seaVert,
      fragmentShader: seaFrag,
      uniforms: this.uniforms,
    }),
  )
  private readonly drops: T.LineSegments<T.BufferGeometry, T.LineBasicMaterial>
  constructor(scene: T.Scene) {
    this.sky.renderOrder = -1000
    this.sea.rotation.x = -Math.PI / 2
    this.sea.position.y = -8.5
    const geom = new T.BufferGeometry(),
      seeds = rng(778),
      pos = []
    for (let j = 0; j < 530; j++) {
      const x = seeds() * 30 - 15,
        y = seeds() * 20 - 9,
        z = seeds() * 32 - 26
      pos.push(x, y, z, x + 0.055, y + 0.6, z - 0.2)
    }
    geom.setAttribute("position", new T.Float32BufferAttribute(pos, 3))
    this.drops = new T.LineSegments(
      geom,
      new T.LineBasicMaterial({ color: 0xb3dafe, transparent: true, opacity: 0.32, depthWrite: false }),
    )
    this.drops.frustumCulled = false
    scene.add(this.sky, this.sea, this.drops)
    scene.fog = this.fog
  }
  weather(wet: boolean) {
    this.uniforms.rain.value = +wet
    this.fog.color.setHex(wet ? 0x93abbd : 0xc4e0df)
    this.fog.near = wet ? 32 : 75
    this.fog.far = wet ? 266 : 445
    this.drops.visible = wet
  }
  update(camera: T.Camera, dt: number) {
    this.uniforms.time.value += dt
    this.sky.position.copy(camera.position)
    this.sea.position.z = camera.position.z
    if (!this.drops.visible) return
    this.drops.position.copy(camera.position)
    const p = this.drops.geometry.getAttribute("position") as T.BufferAttribute
    for (let i = 0; i < p.count; i += 2) {
      let y = p.getY(i) - dt * 22
      if (y < -9) y += 20
      p.setY(i, y)
      p.setY(i + 1, y + 0.61)
    }
    p.needsUpdate = true
  }
}
