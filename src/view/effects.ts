import * as T from "three"
import { damp } from "../game/road"
import { Glows, lit, U } from "./light"
import { MeshBatch, softSpot } from "./mesh"

type Bit = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  life: number
  size: number
  floor: number
  kind: 0 | 1 | 2
  tone: T.Color
}
const spark = new T.Color(0xffb04a),
  o = new T.Object3D()
const pieces = [0x2a3038, 0xd5dbe0, 0xc0392f, 0x9fb7c4, 0xe9e4d4].map((c) => new T.Color(c))
// Sparks, torn-off pieces and tyre smoke share one small pool.
export class Effects {
  private readonly bits: Bit[] = []
  private readonly debris: T.InstancedMesh
  private readonly mist: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly cloud = new T.InstancedBufferAttribute(new Float32Array(80 * 4), 4)
  private readonly veil = new T.InstancedBufferAttribute(new Float32Array(80 * 2), 2)
  constructor(scene: T.Scene) {
    const b = new MeshBatch().surface(0, 0.4)
    b.bevel(0, 0, 0, 1, 0.35, 0.7, 0.1, 0xffffff)
    this.debris = new T.InstancedMesh(b.geometry(), lit(), 90)
    const quad = new T.InstancedBufferGeometry()
    quad.setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    quad.setIndex([0, 1, 2, 0, 2, 3])
    quad.setAttribute("cloud", this.cloud)
    quad.setAttribute("veil", this.veil)
    this.mist = new T.Mesh(
      quad,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: U,
        vertexShader: `attribute vec4 cloud; attribute vec2 veil; varying vec2 q; varying vec2 k;
          void main(){ q=position.xy; k=veil; vec4 v=viewMatrix*vec4(cloud.xyz,1.); v.xy+=q*cloud.w; gl_Position=projectionMatrix*v; }`,
        fragmentShader: `uniform sampler2D uNoise; uniform vec3 uHorizon,uSunColor,uHaze; varying vec2 q; varying vec2 k;
          void main(){
            float r=length(q); if(r>1.) discard;
            float n=texture2D(uNoise,q*.11+k.y).r;
            float a=smoothstep(1.,.15,r)*smoothstep(.28,.72,n+.22*(1.-r))*k.x;
            gl_FragColor=vec4(uHaze*.55+uHorizon*.25+uSunColor*.22+.03,a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.mist.renderOrder = 5
    this.debris.count = 0
    this.debris.frustumCulled = this.mist.frustumCulled = false
    scene.add(this.debris, this.mist)
    this.debris.castShadow = true
    this.debris.setColorAt(0, pieces[0])
  }
  private put(
    kind: 0 | 1 | 2,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    floor: number,
    tone = spark,
  ) {
    if (this.bits.length > 220) this.bits.shift()
    this.bits.push({ x, y, z, vx, vy, vz, age: 0, life, size, floor, kind, tone })
  }
  sparks(p: T.Vector3, forward: T.Vector3, speed: number, count: number, floor: number) {
    for (let i = 0; i < count; i++) {
      const k = Math.random()
      this.put(
        0,
        p.x + (Math.random() - 0.5) * 0.5,
        p.y + Math.random() * 0.4,
        p.z + (Math.random() - 0.5) * 1.4,
        forward.x * speed * k + (Math.random() - 0.5) * 7,
        1 + Math.random() * 5,
        forward.z * speed * k + (Math.random() - 0.5) * 7,
        0.25 + Math.random() * 0.4,
        0.07 + Math.random() * 0.09,
        floor,
      )
    }
  }
  crash(p: T.Vector3, forward: T.Vector3, speed: number, power: number, floor: number) {
    this.sparks(p, forward, speed, Math.round(26 * power), floor)
    for (let i = 0; i < 13 * power; i++)
      this.put(
        1,
        p.x + (Math.random() - 0.5) * 1.6,
        p.y + Math.random(),
        p.z + (Math.random() - 0.5) * 2,
        forward.x * speed * (0.7 + Math.random() * 0.6) + (Math.random() - 0.5) * 9,
        2 + Math.random() * 7,
        forward.z * speed * (0.7 + Math.random() * 0.6) + (Math.random() - 0.5) * 9,
        1 + Math.random() * 0.9,
        0.09 + Math.random() * 0.24,
        floor,
        pieces[Math.floor(Math.random() * pieces.length)],
      )
    for (let i = 0; i < 6; i++)
      this.puff(p.x, p.y, p.z, forward.x * speed * 0.5, forward.z * speed * 0.5, 0.7, floor)
  }
  puff(x: number, y: number, z: number, vx: number, vz: number, size: number, floor: number) {
    this.put(
      2,
      x + (Math.random() - 0.5) * 0.4,
      y,
      z,
      vx + (Math.random() - 0.5) * 1.6,
      0.6 + Math.random(),
      vz + (Math.random() - 0.5) * 1.6,
      0.5 + Math.random() * 0.45,
      size,
      floor,
    )
  }
  update(dt: number, glows: Glows) {
    let n = 0,
      s = 0
    for (let i = this.bits.length; i--;) {
      const b = this.bits[i]
      b.age += dt
      if (b.age > b.life) {
        this.bits.splice(i, 1)
        continue
      }
      const t = b.age / b.life
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      if (b.kind !== 2) {
        b.vy -= 17 * dt
        if (b.y < b.floor + 0.05) {
          b.y = b.floor + 0.05
          b.vy *= -0.42
          b.vx *= 0.7
          b.vz *= 0.7
        }
      } else {
        b.vx = damp(b.vx, 0, 2, dt)
        b.vz = damp(b.vz, 0, 2, dt)
      }
      if (b.kind === 0) glows.add(b.x, b.y, b.z, b.size * (1.3 - t), b.tone, 2.4 * (1 - t))
      else if (b.kind === 1 && n < 90) {
        o.position.set(b.x, b.y, b.z)
        o.rotation.set(b.age * 11 + i, b.age * 7, b.age * 5)
        o.scale.setScalar(b.size * (1 - t * t))
        o.updateMatrix()
        this.debris.setMatrixAt(n, o.matrix)
        this.debris.setColorAt(n++, b.tone)
      } else if (s < 80) {
        this.cloud.setXYZW(s, b.x, b.y + b.size * t * 0.5, b.z, b.size * (0.4 + t * 1.7))
        this.veil.setXY(s++, Math.min(0.5, b.size * 0.42) * (1 - t) * Math.min(1, t * 8), i * 0.37)
      }
    }
    this.debris.count = n
    this.mist.geometry.instanceCount = s
    this.cloud.needsUpdate = this.veil.needsUpdate = true
    this.debris.instanceMatrix.needsUpdate = true
    if (this.debris.instanceColor) this.debris.instanceColor.needsUpdate = true
  }
}
// Contact shadows ground every vehicle, with or without the shadow map.
export class Contacts {
  private readonly mesh: T.InstancedMesh<T.PlaneGeometry, T.MeshBasicMaterial>
  private n = 0
  constructor(scene: T.Scene) {
    const g = new T.PlaneGeometry(1, 1)
    g.rotateX(-Math.PI / 2)
    this.mesh = new T.InstancedMesh(
      g,
      new T.MeshBasicMaterial({
        map: softSpot(),
        color: 0x04070b,
        transparent: true,
        depthWrite: false,
        opacity: 0.8,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      90,
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
    scene.add(this.mesh)
  }
  clear() {
    this.n = 0
  }
  add(x: number, y: number, z: number, turn: number, tilt: number, w: number, l: number, height = 0) {
    if (this.n >= 90 || height > 5) return
    const k = 1 / (1 + height * 0.35)
    o.position.set(x, y + 0.035, z)
    o.rotation.set(tilt, turn, 0, "YXZ")
    o.scale.set(w * k, 1, l * k)
    o.updateMatrix()
    o.rotation.order = "XYZ"
    this.mesh.setMatrixAt(this.n++, o.matrix)
  }
  commit() {
    this.mesh.count = this.n
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.material.opacity = 0.8 - U.uNight.value * 0.2
  }
}
