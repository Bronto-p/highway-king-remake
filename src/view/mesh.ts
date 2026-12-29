import * as T from "three"

export type P = [number, number, number]
export type Paint = number | T.Color
const dyes = new Map<number, T.Color>()
const unit = new T.Vector3(1, 1, 1)
export function rgb(c: Paint) {
  if (typeof c !== "number") return c
  let color = dyes.get(c)
  if (!color) {
    color = new T.Color(c)
    dyes.set(c, color)
  }
  return color
}
export function shade(c: Paint, factor: number) {
  return rgb(c).clone().multiplyScalar(factor)
}

// Collect all facets for a material before uploading. One draw per scenery layer per sector.
export class MeshBatch {
  private xyz: number[] = []
  private colors: number[] = []
  private uv: number[] = []
  private faces: number[] = []
  get size() {
    return this.faces.length / 3
  }
  private point(p: P, color: Paint, u: number, v: number) {
    const c = rgb(color)
    this.xyz.push(...p)
    this.colors.push(c.r, c.g, c.b)
    this.uv.push(u, v)
  }
  quad(a: P, b: P, c: P, d: P, color: Paint, upper = color, u = 1, v = 1, u0 = 0, v0 = 0) {
    const i = this.xyz.length / 3
    this.point(a, color, u0, v0)
    this.point(b, color, u, v0)
    this.point(c, upper, u, v)
    this.point(d, upper, u0, v)
    this.faces.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  tri(a: P, b: P, c: P, color: Paint, tip = color) {
    const i = this.xyz.length / 3
    this.point(a, color, 0, 0)
    this.point(b, color, 1, 0)
    this.point(c, tip, 0.5, 1)
    this.faces.push(i, i + 1, i + 2)
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: Paint, unlit = false) {
    const l = x - w / 2,
      r = x + w / 2,
      f = z + d / 2,
      b = z - d / 2,
      t = y + h / 2,
      g = y - h / 2
    const tone = (k: number) => (unlit ? col : shade(col, k))
    this.quad([l, g, f], [r, g, f], [r, t, f], [l, t, f], tone(0.8))
    this.quad([r, g, b], [l, g, b], [l, t, b], [r, t, b], tone(0.59))
    this.quad([r, g, f], [r, g, b], [r, t, b], [r, t, f], tone(1.02))
    this.quad([l, g, b], [l, g, f], [l, t, f], [l, t, b], tone(0.48))
    this.quad([l, t, f], [r, t, f], [r, t, b], [l, t, b], tone(1.26))
    this.quad([r, g, f], [l, g, f], [l, g, b], [r, g, b], tone(0.31))
  }
  beam(a: P, b: P, radius: number, color: Paint, sides = 5, end = radius) {
    const n = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
    const u = new T.Vector3()
      .crossVectors(n, Math.abs(n.y) > 0.95 ? unit : new T.Vector3(0, 1, 0))
      .normalize()
    const v = new T.Vector3().crossVectors(n, u)
    const point = (p: P, i: number, scale: number): P => {
      const theta = (i * Math.PI * 2) / sides,
        c = scale * Math.cos(theta),
        s = scale * Math.sin(theta)
      return [p[0] + u.x * c + v.x * s, p[1] + u.y * c + v.y * s, p[2] + u.z * c + v.z * s]
    }
    for (let i = 0; i < sides; i++) {
      this.quad(
        point(a, i, radius),
        point(a, i + 1, radius),
        point(b, i + 1, end),
        point(b, i, end),
        shade(color, 0.87 + 0.25 * Math.sin(((i + 0.5) * 2 * Math.PI) / sides)),
      )
    }
  }
  geometry() {
    const geom = new T.BufferGeometry()
    geom.setAttribute("position", new T.Float32BufferAttribute(this.xyz, 3))
    geom.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3))
    geom.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2))
    geom.setIndex(this.faces)
    geom.computeVertexNormals()
    geom.computeBoundingSphere()
    return geom
  }
  add(parent: T.Object3D, material: T.Material) {
    const mesh = new T.Mesh(this.geometry(), material)
    parent.add(mesh)
    return mesh
  }
}
export function canvasMap(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext("2d")!)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
export function basic(map?: T.Texture) {
  return new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, map: map ?? null })
}
export function softSpot() {
  return canvasMap(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, "rgba(255,255,255,1)")
    g.addColorStop(0.42, "rgba(255,255,255,.73)")
    g.addColorStop(1, "rgba(255,255,255,0)")
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
