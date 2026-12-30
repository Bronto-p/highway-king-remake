import type { Drive, DriveEvent } from "./drive"
import { clamp, mix } from "./road"

type Voice = {
  idle: number
  red: number
  gears: number[]
  tone: number
  body: number
  gain: number
  rasp: number
}
// Firing frequency from idle to the red line, gear tops in m/s, then the colour of the exhaust.
const voices: Record<string, Voice> = {
  sedan: { idle: 27, red: 128, gears: [11, 20, 31, 44, 62], tone: 520, body: 0.75, gain: 0.2, rasp: 0.25 },
  moto: {
    idle: 42,
    red: 265,
    gears: [15, 25, 36, 48, 60, 76],
    tone: 1150,
    body: 0.42,
    gain: 0.15,
    rasp: 0.6,
  },
  truck: { idle: 19, red: 62, gears: [5, 9, 14, 20, 28, 42], tone: 330, body: 1, gain: 0.28, rasp: 0.35 },
  sky: { idle: 46, red: 170, gears: [70], tone: 700, body: 0.35, gain: 0.13, rasp: 0.1 },
  aurora: {
    idle: 34,
    red: 215,
    gears: [18, 32, 46, 60, 84],
    tone: 1050,
    body: 0.65,
    gain: 0.2,
    rasp: 0.55,
  },
  rally: { idle: 33, red: 190, gears: [13, 23, 34, 46, 70], tone: 900, body: 0.7, gain: 0.2, rasp: 0.5 },
  haul: { idle: 23, red: 104, gears: [9, 17, 27, 39, 58], tone: 440, body: 0.95, gain: 0.24, rasp: 0.35 },
}
export function revs(v: Voice, speed: number) {
  let g = v.gears.findIndex((top) => speed < top)
  if (g < 0) g = v.gears.length - 1
  const low = g ? v.gears[g - 1] * 0.62 : 0
  return { gear: g, rpm: clamp((speed - low) / (v.gears[g] - low), 0, 1.05) }
}
const horns: Record<string, number[]> = { car: [415, 523], moto: [660, 784], truck: [147, 185, 220] }

export class Motor {
  enabled = true
  volume = 0.5 // music, 0 to 1
  onTrackError?: () => void
  private c?: AudioContext
  private master!: GainNode
  private noise!: AudioBuffer
  private engine!: {
    sub: OscillatorNode
    main: OscillatorNode
    edge: OscillatorNode
    low: GainNode
    high: GainNode
    filter: BiquadFilterNode
    out: GainNode
  }
  private beds!: Record<
    "road" | "wind" | "rain" | "skid" | "jet" | "scrape",
    { gain: GainNode; filter: BiquadFilterNode }
  >
  private buzz!: { o: OscillatorNode; gain: GainNode }
  private rpm = 0
  private tick = false
  private loop?: AudioBuffer
  private song?: AudioBufferSourceNode
  private songGain?: GainNode
  private loading = false
  private failed = false
  private wants = false
  private began = 0
  private position = 0

  unlock() {
    if (!window.AudioContext || (!this.enabled && !this.volume)) return
    if (!this.c) this.build()
    if (this.c!.state !== "running") void this.c!.resume().catch(() => {})
  }
  private build() {
    const c = (this.c = new AudioContext())
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -14
    limiter.ratio.value = 5
    limiter.connect(c.destination)
    this.master = c.createGain()
    this.master.gain.value = 0.8
    this.master.connect(limiter)
    const buffer = (this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate))
    const raw = buffer.getChannelData(0)
    let brown = 0
    for (let i = 0; i < raw.length; i++) {
      const white = Math.random() * 2 - 1
      brown = (brown + white * 0.06) / 1.03
      raw[i] = white * 0.45 + brown * 1.6
    }
    const osc = (type: OscillatorType) => {
      const o = c.createOscillator()
      o.type = type
      o.start()
      return o
    }
    const gain = (value = 0) => {
      const g = c.createGain()
      g.gain.value = value
      return g
    }
    // Two layers cross over with load: a round body and a brighter exhaust note through soft clipping.
    const curve = new Float32Array(257)
    for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 2.4)
    const clip = c.createWaveShaper()
    clip.curve = curve
    const filter = c.createBiquadFilter()
    filter.type = "lowpass"
    filter.Q.value = 1.1
    const pulse = c.createPeriodicWave(
      new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 0]),
      new Float32Array([0, 1, 0.72, 0.28, 0.5, 0.12, 0.22, 0.08, 0.16]),
    )
    const sub = osc("sine"),
      main = osc("sawtooth"),
      edge = osc("sawtooth"),
      low = gain(0.5),
      high = gain(0.2),
      out = gain()
    main.setPeriodicWave(pulse)
    edge.detune.value = 9
    sub.connect(low)
    main.connect(low)
    edge.connect(high)
    low.connect(clip)
    high.connect(clip)
    clip.connect(filter).connect(out).connect(this.master)
    this.engine = { sub, main, edge, low, high, filter, out }
    const bed = (type: BiquadFilterType, frequency: number, q = 0.7) => {
      const src = c.createBufferSource(),
        f = c.createBiquadFilter(),
        g = gain()
      src.buffer = buffer
      src.loop = true
      f.type = type
      f.frequency.value = frequency
      f.Q.value = q
      src.connect(f).connect(g).connect(this.master)
      src.start(0, Math.random() * 2.5)
      return { gain: g, filter: f }
    }
    this.beds = {
      road: bed("lowpass", 260),
      wind: bed("bandpass", 900, 0.4),
      rain: bed("highpass", 2400),
      skid: bed("bandpass", 1450, 7),
      jet: bed("bandpass", 620, 0.9),
      scrape: bed("bandpass", 3100, 4),
    }
    const o = osc("sawtooth"),
      g = gain(),
      soften = c.createBiquadFilter()
    soften.frequency.value = 900
    o.frequency.value = 190
    o.connect(soften).connect(g).connect(this.master)
    this.buzz = { o, gain: g }
  }
  private async track(play: boolean) {
    const c = this.c
    if (!c) return
    this.wants = play && this.volume > 0 && !this.failed
    if (!this.wants) {
      if (this.song && this.loop) {
        this.position = (c.currentTime - this.began) % this.loop.duration
        this.songGain?.gain.setTargetAtTime(0, c.currentTime, 0.06)
        this.song.stop(c.currentTime + 0.3)
        this.song = undefined
      }
      return
    }
    if (this.song || this.loading) return
    if (!this.loop) {
      this.loading = true
      try {
        const response = await fetch("./audio/tidal-drive.mp3")
        if (!response.ok) throw Error("Audio unavailable")
        this.loop = await c.decodeAudioData(await response.arrayBuffer())
      } catch {
        // Stay playable if a host blocks media. Do not issue a request on every frame.
        if (this.wants) {
          this.failed = true
          this.wants = false
          this.onTrackError?.()
        }
        return
      } finally {
        this.loading = false
      }
    }
    if (!this.wants || !this.volume) return
    const node = (this.song = c.createBufferSource())
    this.songGain = c.createGain()
    this.songGain.gain.value = 0
    node.buffer = this.loop
    node.loop = true
    node.connect(this.songGain).connect(c.destination)
    this.began = c.currentTime - this.position
    node.start(0, this.position)
  }
  stop() {
    if (!this.c) return
    this.failed = false
    void this.track(false)
    const t = this.c.currentTime
    this.engine.out.gain.setTargetAtTime(0, t, 0.05)
    this.buzz.gain.gain.setTargetAtTime(0, t, 0.05)
    for (const bed of Object.values(this.beds)) bed.gain.gain.setTargetAtTime(0, t, 0.06)
  }
  update(d: Drive, active: boolean, dt: number, blink: boolean) {
    const c = this.c
    if (!c) return
    const t = c.currentTime
    if ((active && this.volume > 0 && !this.failed) !== this.wants) void this.track(active)
    this.songGain?.gain.setTargetAtTime(this.volume * 0.5, t, 0.15)
    this.master.gain.setTargetAtTime(this.enabled ? 0.8 : 0, t, 0.02)
    if (!this.enabled || !active) return
    const { car } = d.config,
      v = voices[car.id] ?? voices.sedan,
      speed = Math.abs(d.speed)
    const goal =
      d.gear === "N" || d.gear === "P"
        ? d.throttle * 0.85
        : Math.max(revs(v, speed).rpm, d.throttle * 0.2 * clamp(1 - speed / 9))
    this.rpm += (goal - this.rpm) * (1 - Math.exp(-dt * (goal > this.rpm ? 9 : 14)))
    const f = mix(v.idle, v.red, this.rpm),
      load = 0.35 + d.throttle * 0.65
    const e = this.engine
    e.sub.frequency.setTargetAtTime(f * 0.5, t, 0.03)
    e.main.frequency.setTargetAtTime(f, t, 0.03)
    e.edge.frequency.setTargetAtTime(f * 1.5, t, 0.03)
    e.low.gain.setTargetAtTime(v.body * 0.5, t, 0.05)
    e.high.gain.setTargetAtTime(v.rasp * load * (0.15 + this.rpm * 0.5), t, 0.05)
    e.filter.frequency.setTargetAtTime(v.tone * (0.5 + load * 0.8 + this.rpm * 1.3), t, 0.05)
    e.out.gain.setTargetAtTime(v.gain * (0.42 + load * 0.45 + this.rpm * 0.18), t, 0.06)
    const ground = d.y < 0.1 ? 1 : 0.15,
      pace = clamp(speed / 60),
      b = this.beds
    const open = car.kind === "moto" || !d.config.car ? 1.7 : 1
    b.road.gain.gain.setTargetAtTime(0.42 * pace * ground, t, 0.12)
    b.road.filter.frequency.setTargetAtTime(170 + 320 * pace + 500 * d.wet, t, 0.2)
    b.wind.gain.gain.setTargetAtTime(0.11 * pace * pace * open, t, 0.2)
    b.wind.filter.frequency.setTargetAtTime(500 + 900 * pace, t, 0.2)
    b.rain.gain.gain.setTargetAtTime(d.wet * (0.05 + 0.05 * pace), t, 0.4)
    const slide = d.trick
      ? 0.9
      : d.braking && speed > 14 && ground === 1
        ? 0.35
        : Math.abs(d.steer) > 0.85 && speed > 32
          ? 0.22
          : 0
    b.skid.gain.gain.setTargetAtTime(slide * 0.42 * (1 - d.wet * 0.6), t, 0.05)
    b.skid.filter.frequency.setTargetAtTime(1150 + speed * 9 + Math.sin(d.elapsed * 23) * 90, t, 0.05)
    b.jet.gain.gain.setTargetAtTime(d.flying ? 0.5 : 0, t, 0.08)
    b.jet.filter.frequency.setTargetAtTime(d.flying ? 780 : 380, t, 0.2)
    b.scrape.gain.gain.setTargetAtTime(0, t, 0.09)
    const drone = d.mission?.drone
    this.buzz.gain.gain.setTargetAtTime(drone?.on ? 0.055 : 0, t, 0.1)
    this.buzz.o.frequency.setTargetAtTime(
      205 + Math.abs(drone?.tilt ?? 0) * 40 + (drone?.h ?? 0) * 3,
      t,
      0.08,
    )
    const ticking = blink && (d.blink !== 0 || d.hazard)
    if (ticking !== this.tick && (d.blink || d.hazard)) this.click(ticking ? 1900 : 1450, 0.05)
    this.tick = ticking
  }
  // ---- One-shots ---------------------------------------------------------
  private envelope(peak: number, length: number, attack = 0.006, delay = 0) {
    const c = this.c!,
      g = c.createGain(),
      t = c.currentTime + delay
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(peak, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    g.connect(this.master)
    return g
  }
  private hiss(
    peak: number,
    length: number,
    type: BiquadFilterType,
    from: number,
    to: number,
    attack = 0.006,
    q = 0.8,
  ) {
    const c = this.c!,
      t = c.currentTime,
      src = c.createBufferSource(),
      f = c.createBiquadFilter()
    src.buffer = this.noise
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(from, t)
    f.frequency.exponentialRampToValueAtTime(to, t + length)
    src.connect(f).connect(this.envelope(peak, length, attack))
    src.start(t, Math.random() * 1.5)
    src.stop(t + length + 0.02)
  }
  private note(
    peak: number,
    length: number,
    from: number,
    to = from,
    type: OscillatorType = "sine",
    delay = 0,
  ) {
    const c = this.c!,
      t = c.currentTime + delay,
      o = c.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(from, t)
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + length)
    o.connect(this.envelope(peak, length, 0.008, delay))
    o.start(t)
    o.stop(t + length + 0.02)
  }
  private click(f: number, peak: number) {
    this.note(peak, 0.03, f, f * 0.6, "square")
  }
  private horn(kind: string) {
    const c = this.c!,
      t = c.currentTime,
      out = c.createGain(),
      f = c.createBiquadFilter()
    f.frequency.value = kind === "truck" ? 1300 : 2300
    out.gain.setValueAtTime(0, t)
    out.gain.linearRampToValueAtTime(0.11, t + 0.018)
    out.gain.setValueAtTime(0.11, t + 0.38)
    out.gain.linearRampToValueAtTime(0, t + 0.46)
    out.connect(f).connect(this.master)
    for (const pitch of horns[kind] ?? horns.car) {
      const o = c.createOscillator()
      o.type = "sawtooth"
      o.frequency.value = pitch
      o.connect(out)
      o.start(t)
      o.stop(t + 0.48)
    }
  }
  fx(type: DriveEvent | "click", kind = "car") {
    if (!this.c || !this.enabled || this.c.state !== "running") return
    switch (type) {
      case "click":
        return this.note(0.05, 0.05, 620, 480, "triangle")
      case "horn":
        return this.horn(kind)
      case "smash":
        this.hiss(0.9, 0.5, "lowpass", 2600, 120)
        this.note(0.7, 0.28, 120, 38)
        for (const [f, l] of [
          [523, 0.22],
          [871, 0.16],
          [1340, 0.12],
        ])
          this.note(0.06, l, f, f * 0.96, "square")
        return
      case "impact":
        this.hiss(0.6, 0.34, "lowpass", 1500, 90)
        return this.note(0.5, 0.2, 100, 42)
      case "wreck":
        this.hiss(1, 1.1, "lowpass", 3000, 60)
        this.note(0.8, 0.6, 90, 28)
        return this.hiss(0.2, 1.8, "highpass", 1800, 5200, 0.3)
      case "scrape":
        this.beds.scrape.gain.gain.setValueAtTime(0.4, this.c.currentTime)
        return this.hiss(0.3, 0.42, "bandpass", 2900, 1700, 0.01, 3)
      case "fall":
        this.note(0.45, 0.2, 110, 45)
        return this.hiss(0.4, 0.8, "bandpass", 2300, 900, 0.01, 2)
      case "land":
        this.note(0.55, 0.24, 84, 36)
        return this.hiss(0.25, 0.2, "lowpass", 700, 120)
      case "bounce":
        return this.note(0.28, 0.24, 160, 420, "triangle")
      case "jump":
      case "lift":
        return this.hiss(0.26, 0.7, "bandpass", 320, 1500, 0.08)
      case "close":
        return this.hiss(0.36, 0.42, "bandpass", 1600, 380, 0.1, 1.2)
      case "pass":
        return this.hiss(0.14, 0.4, "bandpass", 900, 320, 0.1, 1)
      case "kick":
        return this.hiss(0.22, 0.18, "bandpass", 700, 1800, 0.03)
      case "hitkick":
        this.note(0.5, 0.16, 170, 60)
        return this.note(0.16, 0.38, 240, 720, "triangle", 0.05)
      case "gear":
        this.click(900, 0.09)
        return this.note(0.16, 0.07, 190, 90)
      case "refuse":
        this.note(0.1, 0.09, 150, 140, "square")
        return this.note(0.1, 0.1, 150, 140, "square", 0.12)
      case "melon":
        this.note(0.22, 0.1, 230, 85)
        return this.hiss(0.2, 0.16, "lowpass", 1100, 260)
      case "ring":
        this.note(0.17, 0.35, 880, 880, "sine")
        return this.note(0.14, 0.5, 1318, 1318, "sine", 0.07)
      case "pickup":
      case "exit":
        this.note(0.14, 0.3, 659, 659, "triangle")
        return this.note(0.12, 0.42, 988, 988, "triangle", 0.09)
      case "alert":
        this.note(0.12, 0.13, 990, 990, "square")
        return this.note(0.12, 0.13, 990, 990, "square", 0.2)
      case "wake":
        this.hiss(0.4, 0.09, "highpass", 1500, 900)
        return this.note(0.12, 0.2, 520, 840, "triangle", 0.03)
      case "finish":
        ;[523, 659, 784, 1047].forEach((f, i) => this.note(0.15, 0.55, f, f, "triangle", i * 0.11))
        return
      case "timeout":
        ;[494, 415, 330].forEach((f, i) => this.note(0.13, 0.5, f, f, "triangle", i * 0.17))
    }
  }
}
export { voices }
