import { clamp } from "./road"
import type { Drive, DriveEvent } from "./drive"

// Original effects only. The motor has two harmonics, a low-passed growl and road noise.
export class Motor {
  private context?: AudioContext
  private gain?: GainNode
  private road?: GainNode
  private filter?: BiquadFilterNode
  private master?: GainNode
  private noise?: AudioBuffer
  private voices: OscillatorNode[] = []
  enabled = true
  unlock() {
    if (!this.enabled || !window.AudioContext) return
    if (!this.context) {
      const c = (this.context = new AudioContext())
      this.master = c.createGain()
      this.master.gain.value = 0.55
      this.master.connect(c.destination)
      this.filter = c.createBiquadFilter()
      this.filter.type = "lowpass"
      this.gain = c.createGain()
      this.gain.gain.value = 0
      this.gain.connect(this.master)
      this.filter.connect(this.gain)
      for (let i = 0; i < 3; i++) {
        const o = c.createOscillator()
        o.type = i === 0 ? "triangle" : "sawtooth"
        o.connect(this.filter)
        o.start()
        this.voices.push(o)
      }
      const buffer = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate))
      const raw = buffer.getChannelData(0)
      for (let i = 0; i < raw.length; i++) raw[i] = Math.random() * 2 - 1
      const src = c.createBufferSource()
      src.buffer = buffer
      src.loop = true
      this.road = c.createGain()
      this.road.gain.value = 0
      const wind = c.createBiquadFilter()
      wind.frequency.value = 750
      src.connect(wind).connect(this.road).connect(this.master)
      src.start()
    }
    if (this.context.state === "suspended") void this.context.resume().catch(() => {})
  }
  stop() {
    if (!this.context) return
    for (const v of [this.gain, this.road]) v?.gain.setTargetAtTime(0, this.context.currentTime, 0.025)
  }
  update(d: Drive, active: boolean) {
    if (!this.context || !this.master) return
    const t = this.context.currentTime
    this.master.gain.setTargetAtTime(this.enabled ? 0.55 : 0, t, 0.015)
    if (!this.enabled || !active) {
      this.stop()
      return
    }
    const v = d.speed,
      gear = Math.min(5, Math.floor(v / 12))
    const rpm = 26 + v * 1.4 + (v - gear * 12) * 4.8 + d.throttle * 15
    this.voices.forEach((o, i) => o.frequency.setTargetAtTime(rpm * [0.5, 1, 2.013][i], t, 0.055))
    this.filter!.frequency.setTargetAtTime(125 + d.throttle * 200 + v * 5.5, t, 0.08)
    this.gain!.gain.setTargetAtTime(0.022 + d.throttle * 0.046 + v * 0.0005, t, 0.07)
    this.road!.gain.setTargetAtTime(0.17 * clamp(v / 65) + (d.config.rain ? 0.105 : 0), t, 0.2)
  }
  fx(type: DriveEvent | "click" | "horn") {
    const c = this.context
    if (!c || !this.enabled) return
    const now = c.currentTime
    const hit = type === "impact" || type === "wreck" || type === "land"
    const whoosh = type === "close" || type === "boost" || type === "pass" || type === "jump"
    const length = hit ? 0.32 : whoosh ? 0.43 : type === "horn" ? 0.3 : 0.077
    const env = c.createGain()
    env.gain.setValueAtTime(0.001, now)
    env.gain.exponentialRampToValueAtTime(hit ? 0.6 : whoosh ? 0.15 : 0.13, now + 0.012)
    env.gain.exponentialRampToValueAtTime(0.001, now + length)
    env.connect(this.master!)
    if (hit || whoosh) {
      const noise = c.createBufferSource()
      noise.buffer = this.noise!
      const filter = c.createBiquadFilter()
      filter.type = hit ? "lowpass" : "bandpass"
      filter.frequency.setValueAtTime(hit ? 680 : 250, now)
      filter.frequency.exponentialRampToValueAtTime(hit ? 70 : 1350, now + length)
      noise.connect(filter).connect(env)
      noise.start()
      noise.stop(now + length)
    } else {
      const o = c.createOscillator()
      o.type = type === "horn" ? "square" : "sine"
      o.frequency.value = type === "horn" ? 310 : type === "finish" ? 850 : 440
      o.connect(env)
      o.start()
      o.stop(now + length)
    }
  }
}
