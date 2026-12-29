import * as T from "three"
import { utility, wing } from "./bodies"
import { basic, canvasMap, MeshBatch, shade, softSpot, type P } from "./mesh"
import type { Drive, Traffic } from "../game/drive"
import { clamp, grade, roadX, roadY, yaw } from "../game/road"

export function reflections() {
  const map = canvasMap(512, 256, (c) => {
    const sky = c.createLinearGradient(0, 0, 0, 256)
    for (const [offset, color] of [
      [0, "#72bffd"],
      [0.26, "#a5d9ff"],
      [0.43, "#faffff"],
      [0.49, "#e8eaff"],
      [0.51, "#263849"],
      [0.56, "#788795"],
      [1, "#0a111b"],
    ] as const)
      sky.addColorStop(offset, color)
    c.fillStyle = sky
    c.fillRect(0, 0, 512, 256)
    for (let i = 0; i < 50; i++) {
      c.fillStyle = i % 2 ? "#556577" : "#263953"
      const h = (Math.cos(i * 22.78) * 0.5 + 0.5) * 33 + 9
      c.fillRect(i * 10, 136 - h, 8, h)
    }
    c.fillStyle = "white"
    c.fillRect(135, 56, 80, 23)
    c.fillStyle = "#ffebdd"
    c.fillRect(340, 84, 130, 9)
  })
  map.wrapS = T.RepeatWrapping
  return map
}
const rubber = 0x111a23,
  graphite = 0x28323d,
  bright = 0xe1e6e9,
  rim = 0xc1ced4
const colors = [0x68aac2, 0xf6ba46, 0xede8db, 0x37516c, 0xdb5235, 0xe7e9e9]
function doorGraphic() {
  return canvasMap(512, 192, (c) => {
    c.clearRect(0, 0, 512, 192)
    c.translate(47, 0)
    c.transform(1, 0, -0.28, 1, 0, 0)
    c.fillStyle = "#0c2330"
    c.fillRect(0, 141, 512, 27)
    c.fillStyle = "#fdf4e4"
    c.fillRect(0, 171, 512, 6)
    for (let i = 0; i < 3; i++) c.fillRect(307 + i * 37, 136, 21, 37)
    c.font = "italic 900 106px Arial"
    c.fillText("07", 27, 127)
    c.font = "900 28px Arial"
    c.fillText("TIDAL", 174, 125)
    c.fillStyle = "#0c2330"
    c.fillRect(28, 23, 67, 8)
    c.fillRect(105, 23, 39, 8)
  })
}
const plate = () =>
  canvasMap(256, 72, (c) => {
    c.fillStyle = "#172134"
    c.fillRect(0, 0, 256, 72)
    c.strokeStyle = "#f2ecd7"
    c.lineWidth = 3
    c.strokeRect(3, 3, 250, 66)
    c.fillStyle = "#fff7d5"
    c.font = "bold 50px monospace"
    c.textAlign = "center"
    c.fillText("TIDE·07", 128, 54)
  })
function panel(parent: T.Object3D, map: T.Texture, width: number, height: number, p: P) {
  const m = new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map }))
  m.position.set(...p)
  parent.add(m)
}
function wheel() {
  const b = new MeshBatch()
  for (const side of [-1, 1]) {
    const p = (i: number, r: number, x: number): P => [
      side * x,
      Math.cos((i * Math.PI) / 12) * r,
      Math.sin((i * Math.PI) / 12) * r,
    ]
    for (let i = 0; i < 24; i++) {
      b.quad(
        p(i, 0.362, 0.128),
        p(i + 1, 0.362, 0.128),
        p(i + 1, 0.362, 0),
        p(i, 0.362, 0),
        i % 2 ? rubber : 0x151c25,
      )
      b.quad(
        p(i, 0.362, 0.128),
        p(i + 1, 0.362, 0.128),
        p(i + 1, 0.326, 0.154),
        p(i, 0.326, 0.154),
        graphite,
      )
      b.quad(p(i, 0.326, 0.154), p(i + 1, 0.326, 0.154), p(i + 1, 0.266, 0.154), p(i, 0.266, 0.154), rubber)
      b.quad(p(i, 0.266, 0.154), p(i + 1, 0.266, 0.154), p(i + 1, 0.241, 0.16), p(i, 0.241, 0.16), rim)
      b.tri(p(i, 0.241, 0.123), p(i + 1, 0.241, 0.123), p(0, 0, 0.125), graphite)
      b.tri(p(i, 0.067, 0.176), p(i + 1, 0.067, 0.176), p(0, 0, 0.188), i % 4 ? 0x778088 : bright)
      if (i % 4 === 0) {
        b.quad(
          p(i, 0.25, 0.155),
          p(i + 0.8, 0.25, 0.155),
          p(i - 0.4, 0.043, 0.173),
          p(i - 2, 0.043, 0.173),
          bright,
          rim,
        )
        b.quad(
          p(i + 1.15, 0.25, 0.155),
          p(i + 1.55, 0.25, 0.155),
          p(i - 0.5, 0.045, 0.172),
          p(i - 0.9, 0.045, 0.172),
          rim,
        )
      }
    }
    b.box(side * 0.137, 0, 0.167, 0.025, 0.22, 0.066, 0xf94e25)
  }
  return b.geometry()
}
function shadowMesh(map: T.Texture, w: number, l: number) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(w, l),
    new T.MeshBasicMaterial({
      map,
      color: 0x081223,
      transparent: true,
      depthWrite: false,
      opacity: 0.94,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.045
  return mesh
}

function shell(body: MeshBatch, trim: MeshBatch, windows: MeshBatch, lights: MeshBatch, rear: MeshBatch) {
  // Longitudinal stations define wheel-arch cutouts, haunches, belt line and deck.
  const rows = [
    [-2.29, 0.81, 0.27, 0.52, 0.56],
    [-2.18, 0.985, 0.19, 0.61, 0.67],
    [-1.91, 1.015, 0.17, 0.69, 0.761],
    [-1.793, 1.03, 0.55, 0.72, 0.78],
    [-1.66, 1.04, 0.718, 0.78, 0.808],
    [-1.46, 1.049, 0.79, 0.837, 0.85],
    [-1.24, 1.046, 0.79, 0.845, 0.87],
    [-1.02, 1.012, 0.694, 0.81, 0.876],
    [-0.92, 1.0, 0.55, 0.8, 0.88],
    [-0.81, 0.984, 0.174, 0.785, 0.9],
    [0.77, 1.003, 0.167, 0.817, 0.93],
    [0.87, 1.04, 0.55, 0.86, 0.961],
    [1.001, 1.056, 0.71, 0.895, 0.98],
    [1.25, 1.075, 0.782, 0.901, 0.965],
    [1.45, 1.074, 0.78, 0.884, 0.965],
    [1.65, 1.065, 0.69, 0.88, 0.966],
    [1.77, 1.052, 0.55, 0.872, 0.963],
    [1.89, 1.03, 0.18, 0.878, 0.94],
    [2.16, 0.994, 0.2, 0.854, 0.92],
    [2.245, 0.918, 0.277, 0.778, 0.855],
  ]
  const cross = ([z, w, b, m, t]: number[], sign: number): P[] => [
    [sign * (w - 0.082), b, z],
    [sign * w, b + 0.24 * (m - b), z],
    [sign * w, m, z],
    [sign * w * 0.92, t, z],
    [sign * w * 0.68, t - 0.027, z],
    [0, t - 0.009, z],
  ]
  for (let side of [-1, 1]) {
    for (let j = 1; j < rows.length; j++) {
      const a = cross(rows[j - 1], side),
        b = cross(rows[j], side)
      for (let i = 0; i < 5; i++) {
        body.quad(a[i], a[i + 1], b[i + 1], b[i], shade(0xffffff, [0.61, 0.9, 1.07, 1, 0.91][i]))
      }
      trim.quad(a[0], b[0], [0, b[0][1] - 0.025, b[0][2]], [0, a[0][1] - 0.025, a[0][2]], rubber)
    }
    for (const z of [-1.335, 1.33]) {
      for (let j = 0; j < 12; j++) {
        const arch = (n: number, r: number): P => [
          side * (z < 0 ? 1.047 : 1.069),
          0.355 + Math.sin((Math.PI * n) / 12) * r,
          z + Math.cos((Math.PI * n) / 12) * r,
        ]
        trim.quad(arch(j, 0.4), arch(j + 1, 0.4), arch(j + 1, 0.422), arch(j, 0.422), graphite)
      }
    }
    trim.beam([side * 0.988, 0.292, -0.784], [side * 0.991, 0.776, -0.786], 0.007, graphite, 4)
    trim.beam([side * 0.991, 0.776, -0.786], [side * 0.916, 0.884, -0.77], 0.007, graphite, 4)
    trim.beam([side * 1.007, 0.295, 0.463], [side * 1.005, 0.773, 0.705], 0.007, graphite, 4)
    trim.box(side * 0.97, 0.164, -0.015, 0.125, 0.105, 1.77, rubber)
    body.box(side * 1.035, 0.201, 0, 0.022, 0.044, 1.69, 0xffffff)
    trim.quad(
      [side * 1.022, 0.3, 0.75],
      [side * 1.044, 0.69, 0.88],
      [side * 1.021, 0.736, 0.485],
      [side * 1.009, 0.437, 0.515],
      rubber,
    )
    trim.beam([side * 0.992, 0.8, 0.41], [side * 1.01, 0.802, 0.65], 0.021, graphite, 5)
    trim.beam([side * 0.93, 0.941, -0.73], [side * 1.145, 1.016, -0.724], 0.036, graphite)
    body.box(side * 1.161, 1.048, -0.73, 0.21, 0.097, 0.169, 0xffffff)
    trim.box(side * 1.16, 1.003, -0.73, 0.207, 0.055, 0.172, rubber)
    windows.box(side * 1.16, 1.04, -0.639, 0.18, 0.077, 0.01, 0xa6c6d9)
    const belt = (s: number, y: number, z: number): P => [side * s, y, z]
    windows.quad(
      belt(0.914, 0.893, -0.97),
      belt(0.939, 0.924, 1.04),
      belt(0.729, 1.342, 0.568),
      belt(0.718, 1.344, -0.217),
      0xb1d4e5,
    )
    body.quad(
      belt(0.937, 0.927, 0.92),
      belt(0.891, 0.926, 1.59),
      belt(0.707, 1.384, 0.522),
      belt(0.727, 1.352, 0.388),
      0xfffaf4,
    )
    trim.beam(belt(0.919, 0.895, -0.96), belt(0.94, 0.936, 1.061), 0.022, rubber, 4)
    trim.beam(belt(0.927, 0.92, 0.54), belt(0.731, 1.344, 0.342), 0.036, rubber, 4)
    body.beam(belt(0.906, 0.88, -1.047), belt(0.71, 1.365, -0.243), 0.053, 0xffffff, 6)
    body.beam(belt(0.714, 1.355, -0.24), belt(0.723, 1.356, 0.53), 0.048, 0xffffff, 6)
    trim.beam(belt(0.909, 0.929, 1.427), belt(0.702, 1.333, 0.57), 0.032, rubber, 4)
    trim.box(side * 0.688, 0.148, 2.16, 0.46, 0.143, 0.2, rubber)
    trim.box(side * 0.711, 0.247, 2.237, 0.263, 0.1, 0.08, rim)
    trim.box(side * 0.711, 0.247, 2.285, 0.218, 0.073, 0.03, 0x05090c)
    trim.box(side * 0.794, 0.584, 2.256, 0.23, 0.33, 0.06, rubber)
    for (let i = 0; i < 4; i++)
      trim.box(side * 0.787, 0.452 + 0.05 * i, 2.297, 0.18, 0.019, 0.014, 0x414959)
    trim.box(side * 0.689, 0.713, 2.271, 0.43, 0.141, 0.045, 0x340f1c)
    for (let i = 0; i < 3; i++) {
      const x = side * (0.556 + i * 0.124)
      rear.quad(
        [x - side * 0.047, 0.673, 2.301],
        [x + side * 0.026, 0.673, 2.301],
        [x + side * 0.064, 0.753, 2.301],
        [x - side * 0.01, 0.753, 2.301],
        0xff4427,
      )
    }
    trim.box(side * 0.659, 0.546, -2.242, 0.437, 0.17, 0.081, rubber)
    lights.box(side * 0.64, 0.588, -2.289, 0.406, 0.052, 0.022, 0xe0faff)
    lights.box(side * 0.807, 0.516, -2.292, 0.048, 0.115, 0.019, 0xbfeeff)
    trim.box(side * 0.689, 0.331, -2.253, 0.335, 0.16, 0.046, 0x161d25)
    for (let j = 0; j < 3; j++)
      trim.box(side * 0.687, 0.27 + j * 0.054, -2.28, 0.303, 0.017, 0.045, 0x3e4d59)
  }
  windows.quad(
    [-0.92, 0.876, -1.043],
    [0.92, 0.876, -1.043],
    [0.715, 1.349, -0.244],
    [-0.715, 1.349, -0.244],
    0xc5e2f8,
  )
  windows.quad(
    [-0.856, 0.946, 1.5],
    [0.856, 0.946, 1.5],
    [0.732, 1.353, 0.533],
    [-0.732, 1.353, 0.533],
    0xb5d4eb,
  )
  body.quad(
    [-0.729, 1.36, 0.55],
    [0.729, 1.36, 0.55],
    [0.716, 1.365, -0.249],
    [-0.716, 1.365, -0.249],
    0xffffff,
  )
  trim.quad(
    [-0.537, 1.372, 0.459],
    [0.537, 1.372, 0.459],
    [0.569, 1.373, -0.148],
    [-0.569, 1.373, -0.148],
    graphite,
  )
  trim.tri([-0.035, 1.383, 0.535], [0.035, 1.383, 0.535], [0, 1.492, 0.569], rubber)
  for (let i = 0; i < 4; i++)
    trim.box(0, 0.978 + i * 0.038, 1.44 - i * 0.088, 1.48 - 0.028 * i, 0.024, 0.04, graphite)
  trim.box(0, 0.193, 0, 1.73, 0.144, 4.33, rubber)
  body.box(0, 0.486, -2.225, 1.76, 0.425, 0.127, 0xffffff)
  trim.box(0, 0.32, -2.304, 1.01, 0.245, 0.03, rubber)
  trim.box(0, 0.162, -2.177, 1.982, 0.083, 0.354, graphite)
  body.box(0, 0.553, 2.187, 1.87, 0.509, 0.156, 0xffffff)
  trim.box(0, 0.709, 2.27, 1.85, 0.128, 0.05, rubber)
  for (const side of [-1, 1]) {
    trim.box(side * 0.315, 0.441, 2.31, 0.013, 0.13, 0.012, 0x85969b)
    trim.box(side * 0.603, 0.342, 2.277, 0.255, 0.04, 0.022, 0xffede1)
    for (let j = 0; j < 4; j++)
      trim.box(side * (0.363 + j * 0.046), 0.48, 2.305, 0.015, 0.14, 0.005, 0x09121a)
    trim.box(side * 0.833, 0.183, 2.166, 0.176, 0.033, 0.27, 0x3b4349)
  }
  rear.box(0, 0.739, 2.305, 1.775, 0.027, 0.014, 0xff2e1d)
  trim.box(0, 0.735, 2.318, 0.162, 0.103, 0.014, graphite)
  trim.beam([-0.052, 0.732, 2.335], [0.052, 0.732, 2.335], 0.018, bright, 4)
  trim.box(0, 0.444, 2.269, 1.156, 0.288, 0.052, graphite)
  trim.box(0, 0.24, 2.202, 1.875, 0.198, 0.155, rubber)
  for (let i = -3; i <= 3; i++) trim.box(i * 0.13, 0.17, 2.257, 0.032, 0.196, 0.242, 0x363e43)
  for (let i of [-1, 1]) trim.box(i * 0.586, 0.971, 1.99, 0.083, 0.201, 0.201, rubber)
  trim.box(0, 1.084, 2.048, 2.014, 0.049, 0.22, graphite)
  for (let i of [-1, 1]) body.box(i * 1.01, 1.066, 2.06, 0.035, 0.134, 0.27, 0xffffff)
}
// One compact program for both coated paint and tinted glass. Sample the hand-built
// panorama directly, avoiding the cost of convolving an HDR environment on startup.
function coating(environment: T.Texture, glass: boolean) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    uniforms: {
      tint: { value: new T.Color(0xff4609) },
      environment: { value: environment },
      pane: { value: +glass },
      wet: { value: 0 },
    },
    vertexShader: `
      varying vec3 surface, nrm, base;
      varying float height;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        nrm=normalize(mat3(modelMatrix)*normal);
        surface=world.xyz;
        base=color;
        height=position.y;
        gl_Position=projectionMatrix*viewMatrix*world;
      }
    `,
    fragmentShader: `
      varying vec3 surface, nrm, base;
      varying float height;
      uniform sampler2D environment;
      uniform vec3 tint;
      uniform float pane, wet;
      void main(){
        vec3 v=normalize(cameraPosition-surface);
        vec3 n=normalize(nrm);
        if(dot(n,v)<0.) n=-n;
        vec3 r=reflect(-v,n);
        float rim=pow(1.-max(dot(n,v),0.),3.);
        vec2 envUV=vec2(.5+atan(r.z,r.x)*.159155,.5+asin(clamp(r.y,-1.,1.))*.31831);
        vec3 sky=texture2D(environment,envUV).rgb;
        vec3 light=normalize(vec3(10.,14.,-6.));
        float diffuse=.46+.26*n.y+.68*max(dot(n,light),0.);
        float highlight=pow(max(dot(r,light),0.),90.);
        float occ=smoothstep(.08,.64,height)*.44+.56;
        vec3 coat=tint*base*diffuse*occ+sky*(.034+.39*rim)+vec3(highlight*.73);
        vec3 windowColor=vec3(.006,.019,.038)+sky*vec3(.13,.22,.34)*(.7+rim*1.2)*smoothstep(.1,1.3,height);
        vec3 col=mix(coat,windowColor,pane);
        gl_FragColor=vec4(col*mix(vec3(1.),vec3(.52,.66,.8),wet),1.);
        #include <colorspace_fragment>
      }
    `,
  })
}

export class PlayerCar {
  readonly root = new T.Group()
  readonly model = new T.Group()
  readonly shadow = shadowMesh(softSpot(), 4.55, 8.6)
  private readonly tires: T.Mesh[] = []
  private readonly fire: T.Sprite[] = []
  private readonly glows: T.Sprite[] = []
  private readonly finish: T.ShaderMaterial
  private readonly glass: T.ShaderMaterial
  private readonly taillight = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  private spin = 0
  constructor(
    scene: T.Scene,
    environment: T.Texture,
    readonly id: string,
  ) {
    const truck = id === "haul",
      rally = id === "rally",
      jet = id === "jet"
    const body = new MeshBatch(),
      trim = new MeshBatch(),
      windows = new MeshBatch(),
      lights = new MeshBatch(),
      rear = new MeshBatch()
    if (truck || rally) utility(body, trim, windows, lights, rear, truck)
    else if (jet) wing(body, trim, windows, lights, rear)
    else shell(body, trim, windows, lights, rear)
    this.finish = coating(environment, false)
    this.glass = coating(environment, true)
    const metal = new T.MeshPhongMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      shininess: 44,
      specular: 0x313641,
    })
    body.add(this.model, this.finish)
    trim.add(this.model, metal)
    windows.add(this.model, this.glass)
    lights.add(this.model, basic())
    rear.add(this.model, this.taillight)
    const livery = new T.MeshBasicMaterial({
      map: doorGraphic(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
    if (id === "aurora")
      for (const side of [-1, 1]) {
        const graphic = new T.Mesh(new T.PlaneGeometry(1.425, 0.504), livery)
        graphic.rotation.y = side * (Math.PI / 2 - 0.012)
        graphic.position.set(side * 0.999, 0.518, 0.01)
        this.model.add(graphic)
      }
    panel(this.model, plate(), jet ? 0.531 : 0.593, 0.166, [
      0,
      truck ? 0.539 : rally ? 0.61 : 0.477,
      truck ? 2.307 : rally ? 2.03 : 2.307,
    ])
    this.root.add(this.model)
    const geo = wheel(),
      spot = softSpot()
    for (let side of [-1, 1]) {
      for (let z of [-1.335, 1.33]) {
        const m = new T.Mesh(geo, metal)
        m.position.set(side * (truck ? 0.965 : rally ? 0.896 : 0.919), truck ? 0.427 : 0.366, z)
        if (truck) m.scale.setScalar(1.16)
        m.rotation.order = "YXZ"
        this.tires.push(m)
        this.root.add(m)
      }
      const flare = (color: number, z: number, y: number) => {
        const m = new T.Sprite(
          new T.SpriteMaterial({ map: spot, color, depthWrite: false, blending: T.AdditiveBlending }),
        )
        m.position.set(side * 0.7, y, z)
        this.model.add(m)
        return m
      }
      this.glows.push(flare(0xff3111, rally ? 2.08 : 2.33, truck ? 0.962 : rally ? 0.823 : 0.729))
      this.fire.push(flare(0x40eaff, rally ? 2.144 : 2.44, jet ? 0.455 : 0.241))
    }
    this.root.traverse((m) => {
      if (m instanceof T.Mesh && m.material !== livery) m.castShadow = true
    })
    scene.add(this.root, this.shadow)
  }
  dispose(scene: T.Scene) {
    const removed = new Set<T.Material>()
    for (const group of [this.root, this.shadow]) {
      scene.remove(group)
      group.traverse((child) => {
        if (child instanceof T.Mesh) child.geometry.dispose()
        if (!(child instanceof T.Mesh || child instanceof T.Sprite)) return
        const mat = child.material
        if (Array.isArray(mat) || removed.has(mat)) return
        removed.add(mat)
        if (mat.map instanceof T.Texture) mat.map.dispose()
        mat.dispose()
      })
    }
  }
  paint(color: number, wet: boolean) {
    this.finish.uniforms.tint.value.setHex(color)
    this.glass.uniforms.wet.value = this.finish.uniforms.wet.value = +wet
  }
  update(d: Drive, dt: number, brake: boolean, display: boolean) {
    const ground = roadY(d.s),
      heading = yaw(d.s),
      pitch = grade(d.s)
    this.root.position.set(roadX(d.s) + d.x, ground + d.y + 0.027, -d.s)
    const launch = clamp(d.vy * 0.018, -0.16, 0.2)
    this.root.rotation.set(
      pitch + launch,
      heading - Math.atan2(d.vx, Math.max(32, d.speed)) * 0.76,
      0,
      "YXZ",
    )
    this.model.rotation.z = d.steer * clamp(d.speed / 20) * (d.flying ? 0.24 : 0.042)
    this.model.rotation.x = brake && d.speed > 2 ? -0.029 : d.throttle * 0.007
    this.model.position.y = Math.sin(d.s * 1.4) * clamp(d.speed / 30) * 0.006
    this.shadow.position.set(this.root.position.x, ground + 0.077, -d.s)
    this.shadow.rotation.set(pitch - Math.PI / 2, heading, 0, "YXZ")
    this.shadow.material.opacity = 0.96 / (1 + d.y * 0.55)
    this.spin = (this.spin - (d.speed * dt) / 0.36) % (2 * Math.PI)
    this.tires.forEach((m, i) => {
      m.rotation.x = this.spin
      if (this.id === "jet") m.position.y = 0.366 + clamp(d.y / 3) * 0.198
      if (i % 2 === 0) m.rotation.y = display ? 0.19 : -d.steer * 0.39
    })
    this.taillight.color.setScalar(brake ? 2.8 : 1.25)
    for (const glow of this.glows) {
      glow.material.opacity = brake ? 0.84 : 0.35
      glow.scale.set(brake ? 1.2 : 0.8, brake ? 0.72 : 0.33, 1)
    }
    for (const fire of this.fire) {
      fire.visible = d.boosting
      fire.scale.set(0.36, 0.44 + 0.09 * Math.sin(d.elapsed * 60), 1)
    }
  }
}
function trafficGeometry(type: number) {
  const b = new MeshBatch(),
    col = colors[type],
    glass = 0x243d50,
    truck = type === 5,
    suv = type === 0 || type === 3
  const w = truck ? 2.14 : suv ? 1.94 : 1.84,
    d = truck ? 6.2 : 4.2
  b.box(0, 0.6, 0, w, 0.81, d, col)
  b.box(0, 0.28, 0, w + 0.006, 0.19, d + 0.043, rubber)
  if (truck) {
    b.box(0, 1.91, 0.72, 2.22, 2.72, 4.9, 0xe4e4dc)
    b.box(0, 1.37, -2.3, w, 1.68, 1.55, 0x38749d)
    b.box(0, 1.77, -2.32, w + 0.03, 0.65, 1.61, glass)
    b.box(0, 2.26, -2.32, w + 0.08, 0.26, 1.61, col)
    b.box(0, 1.9, 3.19, 0.04, 2.65, 0.05, steelGray)
    for (const s of [-1, 1]) {
      b.box(s * 1.122, 1.51, 0.71, 0.032, 0.4, 4.76, 0x318a9c)
      b.box(s * 0.32, 1.94, 3.205, 0.043, 2.41, 0.035, steelGray)
      b.box(s * 0.76, 0.88, 3.205, 0.61, 0.144, 0.021, 0xe89927)
    }
  } else {
    const tall = suv ? 1.69 : 1.48
    const z0 = suv ? 1.95 : 1.43
    b.quad(
      [-0.88, 0.98, z0],
      [0.88, 0.98, z0],
      [0.73, tall, suv ? 1.6 : 0.76],
      [-0.73, tall, suv ? 1.6 : 0.76],
      glass,
      0x435b6a,
    )
    b.quad([-0.88, 0.98, -1.38], [0.88, 0.98, -1.38], [0.73, tall, -0.56], [-0.73, tall, -0.56], glass)
    b.box(0, tall, 0.5 * (suv ? 1.04 : 0.2), 1.52, 0.094, suv ? 2.2 : 1.4, col)
    for (let s of [-1, 1]) {
      b.quad(
        [s * 0.88, 0.98, z0],
        [s * 0.88, 0.98, -1.38],
        [s * 0.73, tall, -0.56],
        [s * 0.73, tall, suv ? 1.6 : 0.76],
        glass,
      )
      b.beam([s * 0.88, 0.98, z0], [s * 0.73, tall, suv ? 1.6 : 0.76], 0.072, col)
      b.beam([s * 0.88, 0.98, -1.38], [s * 0.73, tall, -0.56], 0.047, col)
      b.beam([s * 0.88, 0.98, 0.34], [s * 0.73, tall, 0.34], 0.04, rubber)
    }
  }
  for (const s of [-1, 1]) {
    b.box(s * (w / 2 - 0.1), 0.335, -d * 0.3, 0.25, 0.63, 0.73, rubber)
    b.box(s * (w / 2 - 0.1), 0.335, d * 0.3, 0.25, 0.63, 0.73, rubber)
    b.box(s * (w / 2 - 0.186), truck ? 0.422 : 0.816, d / 2 + 0.027, 0.369, 0.145, 0.09, 0xff2b1a, true)
    b.box(s * (w / 2 - 0.186), 0.739, -d / 2 - 0.027, 0.35, 0.131, 0.09, 0xf6f9ef, true)
  }
  b.box(0, 0.53, d / 2 + 0.055, 0.47, 0.14, 0.04, 0x1b435c)
  return b.geometry()
}
const steelGray = 0x586674
export class TrafficView {
  private readonly vehicles: T.Mesh[] = []
  private readonly shadows: ReturnType<typeof shadowMesh>[] = []
  private readonly geometries = colors.map((_, i) => trafficGeometry(i))
  private readonly mat = basic()
  private readonly spot = softSpot()
  constructor(private scene: T.Scene) {}
  update(cars: Traffic[], s: number, x0: number, inside: boolean) {
    while (this.vehicles.length < cars.length) {
      const m = new T.Mesh(this.geometries[0], this.mat)
      const shadow = shadowMesh(this.spot, 3.75, 7.6)
      this.vehicles.push(m)
      this.shadows.push(shadow)
      this.scene.add(m, shadow)
    }
    for (let i = 0; i < this.vehicles.length; i++) {
      const car = cars[i],
        m = this.vehicles[i],
        sh = this.shadows[i]
      sh.visible = m.visible =
        !!car &&
        car.s - s < 360 &&
        car.s - s > -12 &&
        car.tossed < 1.65 &&
        !(Math.abs(car.x - x0) < 2.05 && car.s - s < (inside ? 3.32 : -1.35))
      if (!m.visible) continue
      m.geometry = this.geometries[car.kind]
      const angle = yaw(car.s),
        slope = grade(car.s),
        t = car.tossed
      const x = roadX(car.s) + car.x + Math.sign(car.x || 1) * t * 6
      m.position.set(x, roadY(car.s) + 0.04 + t * (10 - 6 * t), -car.s)
      m.rotation.set(slope + t * 4, angle + t * 2, t * 6, "YXZ")
      sh.position.set(x, roadY(car.s) + 0.044, -car.s)
      sh.rotation.set(slope - Math.PI / 2, angle, 0, "YXZ")
      sh.material.opacity = clamp(0.96 - t)
    }
  }
}
