// 用带泛音的衰减正弦波合成短促的拨弦声。运行 node tools/sounds.js 可重新生成。
const fs = require('node:fs')
const path = require('node:path')
const rate = 22050
const pentatonic = [392, 440, 523.25, 587.33, 659.25, 784, 880]

function sound(name, notes, gap, length, volume) {
  const frames = Math.ceil((gap * (notes.length - 1) + length) * rate)
  const out = Buffer.alloc(44 + frames * 2)
  out.write('RIFF')
  out.writeUInt32LE(out.length - 8, 4)
  out.write('WAVEfmt ', 8)
  out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20)
  out.writeUInt16LE(1, 22)
  out.writeUInt32LE(rate, 24)
  out.writeUInt32LE(rate * 2, 28)
  out.writeUInt16LE(2, 32)
  out.writeUInt16LE(16, 34)
  out.write('data', 36)
  out.writeUInt32LE(frames * 2, 40)
  for (let i = 0; i < frames; i++) {
    let sample = 0
    notes.forEach((freq, j) => {
      const t = i / rate - j * gap
      if (t < 0 || t > length) return
      const a = t * freq * Math.PI * 2
      const wave = Math.sin(a) + 0.33 * Math.sin(2.001 * a) + 0.1 * Math.sin(3.01 * a)
      sample += wave * Math.min(1, t * 180) * Math.exp(-6.5 * t / length)
    })
    out.writeInt16LE(Math.round(sample * volume), 44 + i * 2)
  }
  fs.writeFileSync(path.join(__dirname, '..', 'assets', name + '.wav'), out)
}

pentatonic.forEach((freq, i) => sound('note' + (i + 1), [freq], 0, 0.38, 11900))
sound('tap', [660], 0, 0.16, 7500)
sound('miss', [294, 220], 0.08, 0.28, 8800)
sound('line', [784, 1046.5], 0.09, 0.52, 10000)
sound('combo', [659.25, 784, 1046.5, 1318.5], 0.065, 0.50, 8600)
sound('win', [523.25, 659.25, 784, 1046.5, 1318.5], 0.12, 0.9, 9000)
