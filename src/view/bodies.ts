import { MeshBatch, shade, type P } from "./mesh"

const rubber = 0x111a23,
  graphite = 0x28323d,
  bright = 0xe1e6e9,
  rim = 0xc1ced4
const black = 0x0d161f,
  carbon = 0x283543,
  alloy = 0x96acb6,
  white = 0xffffff

// A separate body shell is built for each chassis. All share the wheel geometry and contact points.
export function utility(
  body: MeshBatch,
  trim: MeshBatch,
  glass: MeshBatch,
  lights: MeshBatch,
  tail: MeshBatch,
  pickup: boolean,
) {
  const roof = pickup ? 1.91 : 1.635,
    back = pickup ? 0.49 : 1.52,
    base = pickup ? 1.18 : 1.008,
    end = pickup ? 2.25 : 1.968
  const track = pickup ? 1.055 : 0.967
  trim.box(0, 0.363, 0, 1.68, 0.267, 4.04, carbon)
  body.box(0, 0.707, -0.035, 1.69, 0.61, 3.79, white)
  body.box(0, base - 0.12, (end - 2.1) / 2, track * 2, 0.24, end + 2.1, white)
  body.box(0, 0.578, 0, track * 2, 0.57, 1.577, white)
  body.box(0, 0.669, -1.962, track * 1.9, 0.595, 0.364, white)
  body.box(0, 0.704, end - 0.126, track * 1.95, 0.692, 0.29, white)
  trim.box(0, 0.363, end - 0.047, track * 2.02, 0.189, 0.24, black)
  trim.box(0, 0.342, -2.09, 2, 0.178, 0.225, black)
  body.box(0, roof, 0.5 * (back - 0.481), 1.66, 0.102, back + 0.54, white)
  glass.quad(
    [-0.947, base, -1.26],
    [0.947, base, -1.26],
    [0.815, roof, -0.456],
    [-0.815, roof, -0.456],
    0x90bcd6,
  )
  const rearEdge = pickup ? back + 0.084 : end - 0.067
  glass.quad(
    [-0.917, base, rearEdge],
    [0.917, base, rearEdge],
    [0.826, roof, back],
    [-0.826, roof, back],
    0x90bcd6,
  )
  for (const k of [-1, 1]) {
    const point = (x: number, y: number, z: number): P => [k * x, y, z]
    glass.quad(
      point(0.937, base, -1.27),
      point(0.917, base, rearEdge),
      point(0.816, roof, back),
      point(0.81, roof, -0.46),
      0x83a1bd,
    )
    body.beam(point(0.944, base, -1.265), point(0.81, roof, -0.46), 0.059, white)
    body.beam(point(0.922, base, rearEdge), point(0.814, roof, back), pickup ? 0.095 : 0.117, white)
    trim.beam(point(0.935, base, 0.19), point(0.818, roof, 0.19), 0.054, black)
    trim.beam(point(0.967, base, -1.26), point(0.967, base, rearEdge), 0.029, black, 4)
    trim.box(k * (track + 0.006), base - 0.148, 0.089, 0.038, 0.051, 0.227, black)
    trim.box(k * track, 0.313, 0.0, 0.106, 0.12, 1.856, black)
    trim.box(k * (track + 0.012), 0.403, 0.0, 0.041, 0.04, 1.852, alloy)
    trim.box(k * (track + 0.035), base + 0.077, -0.993, 0.249, 0.126, 0.177, black)
    glass.box(k * (track + 0.035), base + 0.084, -0.897, 0.196, 0.094, 0.008, white)
    for (const z of [-1.335, 1.33]) {
      const pos = (i: number, r: number, x: number): P => [
        k * x,
        0.367 + r * Math.sin((i * Math.PI) / 10),
        z + r * Math.cos((i * Math.PI) / 10),
      ]
      for (let i = 0; i < 10; i++) {
        const rad = pickup ? 0.469 : 0.407,
          high = rad + 0.113
        trim.quad(
          pos(i, rad, track + 0.077),
          pos(i + 1, rad, track + 0.077),
          pos(i + 1, high, track + 0.082),
          pos(i, high, track + 0.082),
          carbon,
        )
        trim.quad(
          pos(i, high, track + 0.08),
          pos(i + 1, high, track + 0.08),
          pos(i + 1, high, 0.74),
          pos(i, high, 0.74),
          black,
        )
      }
      trim.box(k * track, 0.19, z + 0.443, 0.129, 0.34, 0.063, black)
    }
    trim.box(k * 0.79, base - 0.26, end + 0.026, 0.33, 0.435, 0.066, black)
    tail.box(k * 0.811, base - 0.197, end + 0.067, 0.163, 0.262, 0.024, 0xff3f1d)
    lights.box(k * 0.811, base - 0.325, end + 0.082, 0.16, 0.041, 0.017, 0xffdea4)
    trim.box(k * 0.739, 0.792, -2.142, 0.469, 0.23, 0.057, carbon)
    lights.box(k * 0.74, 0.798, -2.184, 0.409, 0.153, 0.018, 0xffedd0)
    trim.box(k * 0.68, 0.256, end + 0.018, 0.24, 0.114, 0.135, alloy)
    trim.box(k * 0.68, 0.256, end + 0.09, 0.19, 0.081, 0.02, black)
  }
  if (pickup) {
    trim.box(0, base + 0.013, 1.39, 1.86, 0.028, 1.64, black)
    for (let i = -7; i <= 7; i++) trim.box(i * 0.126, base + 0.039, 1.39, 0.031, 0.023, 1.62, carbon)
    for (const side of [-1, 1]) {
      body.box(side * 0.978, base + 0.076, 1.412, 0.153, 0.185, 1.683, white)
      trim.box(side * 0.979, base + 0.181, 1.412, 0.18, 0.034, 1.689, black)
      trim.beam([side * 0.77, base, 0.863], [side * 0.77, 1.858, 0.867], 0.063, carbon)
      trim.beam([side * 0.77, 1.858, 0.867], [side * 0.77, base + 0.118, 1.66], 0.063, carbon)
      trim.box(side * 0.704, roof + 0.102, -0.012, 0.087, 0.118, 1.07, black)
    }
    trim.beam([-0.77, 1.858, 0.867], [0.77, 1.858, 0.867], 0.064, carbon)
    trim.box(0, roof + 0.165, -0.416, 1.465, 0.13, 0.115, carbon)
    for (let j = -5; j <= 5; j++) lights.box(j * 0.121, roof + 0.157, -0.481, 0.108, 0.071, 0.015, 0xffefc3)
    body.box(0, base + 0.084, 2.18, 1.899, 0.201, 0.163, white)
    trim.box(0, base - 0.073, end + 0.024, 0.483, 0.093, 0.032, black)
    trim.box(0, 0.873, end + 0.026, 1.072, 0.05, 0.03, black)
    trim.box(0, 0.531, end + 0.023, 0.789, 0.218, 0.051, black)
    trim.box(0, base + 0.196, 0.864, 1.427, 0.316, 0.441, alloy)
  } else {
    trim.box(0, roof + 0.032, 1.596, 1.825, 0.072, 0.373, black)
    tail.box(0, roof + 0.036, 1.791, 0.588, 0.038, 0.015, 0xff4125)
    trim.box(0, base + 0.038, 1.912, 1.57, 0.069, 0.081, black)
    trim.box(0, 0.611, end + 0.028, 0.797, 0.255, 0.041, black)
    trim.box(0, roof + 0.081, 0.014, 0.541, 0.127, 0.494, carbon)
    trim.box(0, roof + 0.1, -0.235, 0.444, 0.062, 0.02, black)
    for (let k of [-1, 1]) {
      trim.box(k * 0.289, roof + 0.056, 0.565, 0.12, 0.013, 2.006, carbon)
      trim.box(k * 0.289, base + 0.009, -1.681, 0.12, 0.017, 0.81, carbon)
      trim.box(k * (track + 0.009), 0.582, 0, 0.021, 0.168, 1.681, black)
      for (let j = 0; j < 3; j++)
        lights.box(k * (track + 0.025), 0.582, j * 0.142 - 0.518, 0.015, 0.146, 0.068, 0xff9836)
      trim.box(k * 0.931, 0.801, end - 0.077, 0.026, 0.382, 0.198, black)
    }
  }
  trim.box(0, 0.687, -2.144, 1.05, 0.338, 0.052, black)
  for (let j = 0; j < 5; j++) trim.box(0, 0.548 + j * 0.069, -2.186, 0.977, 0.019, 0.027, alloy)
}

// Low sports car.
export function shell(
  body: MeshBatch,
  trim: MeshBatch,
  windows: MeshBatch,
  lights: MeshBatch,
  rear: MeshBatch,
) {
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
