export type Car = {
  id: string
  name: string
  kind: "car" | "moto" | "truck"
  color: number
  top: number
  power: number
  brake: number
  grip: number
  armor: number
  mass: number
  width: number
  length: number
  fly: boolean
  requirement: number
  spec: string
}
export const cars: Car[] = [
  {
    id: "sedan",
    name: "轿车",
    kind: "car",
    color: 0xe9e2c6,
    top: 58,
    power: 7.4,
    brake: 12.5,
    grip: 1,
    armor: 1,
    mass: 1,
    width: 1.84,
    length: 4.5,
    fly: false,
    requirement: 0,
    spec: "方方正正的老伙计。均衡灵活，去哪都稳。",
  },
  {
    id: "moto",
    name: "摩托车",
    kind: "moto",
    color: 0xe39a34,
    top: 69,
    power: 10.6,
    brake: 11.5,
    grip: 1.35,
    armor: 0.55,
    mass: 0.32,
    width: 0.78,
    length: 2.15,
    fly: false,
    requirement: 0,
    spec: "能钻车缝，能翘头、翘尾、出腿。皮薄，别硬撞。",
  },
  {
    id: "sky",
    name: "飞天车",
    kind: "car",
    color: 0xd9dee0,
    top: 64,
    power: 9.4,
    brake: 13,
    grip: 1.05,
    armor: 0.9,
    mass: 1.05,
    width: 1.92,
    length: 4.4,
    fly: true,
    requirement: 0,
    spec: "按住飞行喷射升空，松开缓缓滑翔。落地后回充能量。",
  },
  {
    id: "truck",
    name: "重卡",
    kind: "truck",
    color: 0x3567a6,
    top: 39,
    power: 3.9,
    brake: 8.2,
    grip: 0.72,
    armor: 3.4,
    mass: 6.5,
    width: 2.5,
    length: 9.6,
    fly: false,
    requirement: 0,
    spec: "起步慢，刹车长。但一路上没有谁撞得动它。",
  },
  {
    id: "aurora",
    name: "逐浪 GT",
    kind: "car",
    color: 0xff4609,
    top: 78,
    power: 12.8,
    brake: 16,
    grip: 1.3,
    armor: 0.85,
    mass: 0.95,
    width: 2.05,
    length: 4.6,
    fly: false,
    requirement: 10000,
    spec: "低趴后驱跑车，推背感最强，直线最快。",
  },
  {
    id: "rally",
    name: "白沙 RS",
    kind: "car",
    color: 0xf6dc44,
    top: 66,
    power: 10.8,
    brake: 15,
    grip: 1.5,
    armor: 1.15,
    mass: 0.95,
    width: 1.96,
    length: 4.1,
    fly: false,
    requirement: 25000,
    spec: "短轴拉力车，雨雪天抓地也不打滑。",
  },
  {
    id: "haul",
    name: "磐石 4×4",
    kind: "car",
    color: 0x36b4c9,
    top: 54,
    power: 8.6,
    brake: 12,
    grip: 1.05,
    armor: 1.9,
    mass: 2,
    width: 2.1,
    length: 4.6,
    fly: false,
    requirement: 50000,
    spec: "加高越野皮卡，厚护板，适合莽着开。",
  },
]
export const carById = (id: string) => cars.find((c) => c.id === id) ?? cars[0]
export const finishes = [
  { name: "原厂", color: 0, requirement: 0 },
  { name: "奶油", color: 0xefe3c0, requirement: 0 },
  { name: "湖蓝", color: 0x2f7fb8, requirement: 0 },
  { name: "番茄", color: 0xd5402f, requirement: 0 },
  { name: "松绿", color: 0x2f7a5c, requirement: 5000 },
  { name: "樱粉", color: 0xf08fae, requirement: 12000 },
  { name: "夜紫", color: 0x6f4fc4, requirement: 30000 },
]
