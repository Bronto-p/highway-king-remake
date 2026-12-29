import { MeshBatch, type P } from "./mesh"

const black = 0x0d161f,
  carbon = 0x283543,
  alloy = 0x96acb6,
  white = 0xffffff,
  blue = 0x65f6ff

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
    lights.box(k * 0.811, base - 0.325, end + 0.082, 0.16, 0.041, 0.017, 0xffdea4, true)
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

export function wing(
  body: MeshBatch,
  trim: MeshBatch,
  glass: MeshBatch,
  lights: MeshBatch,
  tail: MeshBatch,
) {
  const rows = [
    [-2.43, 0.29, 0.37, 0.46],
    [-2.1, 0.875, 0.216, 0.63],
    [-1.73, 0.917, 0.294, 0.711],
    [-1.32, 0.89, 0.417, 0.845],
    [-0.842, 0.937, 0.157, 0.798],
    [-0.248, 0.822, 0.169, 0.765],
    [0.43, 0.822, 0.17, 0.799],
    [0.908, 0.953, 0.237, 0.879],
    [1.361, 0.884, 0.398, 0.99],
    [1.883, 0.96, 0.189, 0.954],
    [2.26, 0.922, 0.264, 0.868],
  ]
  trim.box(0, 0.177, 0, 1.575, 0.111, 4.218, black)
  for (const side of [-1, 1]) {
    const ring = ([z, w, b, t]: number[]): P[] => [
      [0, b, z],
      [side * (w - 0.138), b, z],
      [side * w, b + 0.122, z],
      [side * w, t - 0.089, z],
      [side * w * 0.777, t, z],
      [0, t + 0.062, z],
    ]
    for (let i = 1; i < rows.length; i++) {
      const a = ring(rows[i - 1]),
        b = ring(rows[i])
      for (let j = 0; j < 5; j++)
        (j < 2 ? trim : body).quad(a[j], b[j], b[j + 1], a[j + 1], j < 2 ? carbon : white)
    }
    const edge = (x: number, y: number, z: number): P => [x * side, y, z]
    glass.quad(
      edge(0.644, 0.789, -1.248),
      edge(0.725, 0.86, 0.897),
      edge(0.535, 1.236, 0.389),
      edge(0.483, 1.255, -0.197),
      white,
    )
    body.beam(edge(0.645, 0.799, -1.245), edge(0.49, 1.235, -0.194), 0.036, white)
    trim.beam(edge(0.72, 0.87, 0.9), edge(0.54, 1.248, 0.393), 0.052, carbon)
    body.quad(
      edge(0.964, 0.914, 0.402),
      edge(0.97, 0.828, 1.872),
      edge(1.28, 0.888, 2.286),
      edge(1.223, 0.945, 1.019),
      white,
    )
    trim.tri(edge(1.03, 0.904, 1.047), edge(1.03, 0.913, 2.08), edge(1.17, 1.353, 1.991), carbon)
    lights.beam(edge(1.047, 0.914, 1.087), edge(1.171, 1.353, 1.991), 0.019, blue)
    trim.box(side * 0.909, 0.837, -1.327, 0.36, 0.105, 0.933, black)
    lights.box(side * 0.915, 0.887, -1.327, 0.058, 0.011, 0.796, blue)
    trim.box(side * 0.915, 0.187, 0.0, 0.178, 0.115, 1.644, carbon)
    lights.box(side * 1.01, 0.203, 0.0, 0.034, 0.034, 1.513, blue)
    trim.box(side * 0.619, 0.44, 2.254, 0.603, 0.394, 0.14, carbon)
    for (let i = 0; i < 8; i++) {
      const p = (n: number, r: number): P => [
        side * 0.619 + Math.sin((n * Math.PI) / 4) * r,
        0.459 + Math.cos((n * Math.PI) / 4) * r,
        2.347,
      ]
      trim.quad(p(i, 0.224), p(i + 1, 0.224), p(i + 1, 0.178), p(i, 0.178), alloy)
      lights.quad(p(i, 0.178), p(i + 1, 0.178), p(i + 1, 0.145), p(i, 0.145), blue)
      trim.tri(p(i, 0.143), p(i + 1, 0.143), [side * 0.619, 0.459, 2.334], black)
    }
    tail.beam(edge(0.176, 0.746, 2.319), edge(0.896, 0.812, 2.319), 0.041, 0xff3311)
    lights.beam(edge(0.19, 0.547, -2.239), edge(0.843, 0.561, -2.106), 0.045, blue)
  }
  glass.quad(
    [-0.644, 0.789, -1.248],
    [0.644, 0.789, -1.248],
    [0.483, 1.255, -0.197],
    [-0.483, 1.255, -0.197],
    white,
  )
  glass.quad(
    [-0.725, 0.86, 0.897],
    [0.725, 0.86, 0.897],
    [0.535, 1.236, 0.389],
    [-0.535, 1.236, 0.389],
    white,
  )
  glass.quad(
    [-0.535, 1.236, 0.389],
    [0.535, 1.236, 0.389],
    [0.483, 1.255, -0.197],
    [-0.483, 1.255, -0.197],
    white,
  )
  trim.box(0, 0.566, 2.224, 1.839, 0.575, 0.148, black)
  for (let j = 0; j < 7; j++) trim.box(0, 0.929 + j * 0.015, 1.991 - j * 0.134, 1.24, 0.081, 0.073, carbon)
  lights.box(0, 0.717, 2.304, 0.281, 0.037, 0.01, blue)
}
