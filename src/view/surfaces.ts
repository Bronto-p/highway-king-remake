import * as T from "three"
import { rng } from "../game/road"
import { canvasMap } from "./mesh"

export function tarmac() {
  const texture = canvasMap(768, 1024, (c) => {
    const rand = rng(22),
      image = c.createImageData(768, 1024)
    for (let x = 0; x < 768; x++) {
      const u = x / 768,
        lane = (((u - 0.05) * 3) / 0.9 + 3) % 1
      const grooves = 8 * Math.exp(-(((Math.abs(lane - 0.5) - 0.23) / 0.1) ** 2))
      const verge = 17 * Math.max(0, 1 - 25 * Math.min(u, 1 - u))
      const streak = rand() * 3
      for (let y = 0; y < 1024; y++) {
        const i = (x + y * 768) * 4
        const grain = rand() * 21 - 9 + (rand() > 0.996 ? rand() * 46 : 0) + streak - grooves - verge
        image.data[i] = 75 + grain
        image.data[i + 1] = 83 + grain
        image.data[i + 2] = 93 + grain
        image.data[i + 3] = 255
      }
    }
    c.putImageData(image, 0, 0)
    for (let i = 0; i < 340; i++) {
      c.fillStyle = rand() > 0.5 ? "#13193018" : "#d5eff009"
      c.fillRect(rand() * 768, rand() * 1024, rand() * 3, 10 + rand() * 80)
    }
    for (let x of [9, 756]) {
      c.fillStyle = "#e4b453"
      c.fillRect(x, 0, 3, 1024)
      c.fillStyle = "#f3f0db"
      c.fillRect(x < 100 ? 26 : 735, 0, 7, 1024)
    }
    for (let x of [265, 495]) {
      for (let i = 0; i < 3; i++) {
        const y = (i * 1024) / 3
        c.fillStyle = "#232b3670"
        c.fillRect(x - 1, y, 11, 125)
        c.fillStyle = "#f7f8ee"
        c.fillRect(x, y + 1, 8, 122)
        c.fillStyle = "#fffbe7"
        c.fillRect(x + 2, y + 175, 5, 7)
      }
    }
    c.fillStyle = "#132130a3"
    c.fillRect(0, 836, 768, 2)
    c.fillStyle = "#cbd3cc44"
    c.fillRect(0, 838, 768, 1)
  })
  texture.wrapT = T.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

export function glassBlocks() {
  const tex = canvasMap(256, 256, (c) => {
    const rand = rng(19)
    for (let j = 0; j < 12; j++)
      for (let i = 0; i < 12; i++) {
        const x = (256 * i) / 12,
          y = (256 * j) / 12
        const k = 128 + rand() * 72
        c.fillStyle = "rgb(" + k + "," + (k + 12) + "," + (k + 20) + ")"
        c.fillRect(x, y, 22, 22)
        c.fillStyle = rand() < 0.09 ? "#fff4cf" : "#2a485c60"
        c.fillRect(x + 0.5, y + 2.5, 19.5, 16.5)
        c.fillStyle = "#3c56636e"
        c.fillRect(x, y + 1, 22, 3)
        c.fillStyle = "#e9fffd9e"
        c.fillRect(x, y + 18, 22, 2)
        c.fillStyle = "#fff6"
        c.fillRect(x, y, 1.4, 21.5)
      }
  })
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}
export function roadSign(label: string, mark: string, finish = false) {
  return canvasMap(1024, 256, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, finish ? "#073344" : "#04776c")
    grad.addColorStop(1, finish ? "#09202c" : "#00565d")
    c.fillStyle = grad
    c.fillRect(0, 0, 1024, 256)
    c.strokeStyle = "#e4f6ed"
    c.lineWidth = 8
    c.beginPath()
    c.roundRect(6, 6, 1012, 244, 12)
    c.stroke()
    c.fillStyle = finish ? "#faff60" : "#eefff4"
    c.textAlign = "center"
    c.font = '900 105px "PingFang SC","Microsoft Yahei",sans-serif'
    c.fillText(label, 512, 133)
    c.font = "bold 44px sans-serif"
    c.fillText(mark, 512, 207)
    for (let i = 0; i < 2; i++) {
      c.save()
      c.translate(i ? 903 : 121, 125)
      if (finish) {
        for (let b = 0; b < 6; b++)
          for (let a = 0; a < 5; a++) if ((a + b) % 2 === 1) c.fillRect(-65 + a * 26, -78 + b * 26, 26, 26)
      } else {
        c.beginPath()
        c.moveTo(-52, 0)
        c.lineTo(0, -60)
        c.lineTo(52, 0)
        c.moveTo(0, -58)
        c.lineTo(0, 67)
        c.lineWidth = 20
        c.stroke()
      }
      c.restore()
    }
  })
}
