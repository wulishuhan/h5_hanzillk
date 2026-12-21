// 预览页与微信端只有平台接口不同。files 在构建时内嵌，双击即可离线运行。
const start = require('./app')
const canvas = document.querySelector('canvas')
const key = 'hanzi-poetry-v1'
const images = {}
const sounds = {}
const screen = {}
const fonts = { brush: 'KaiTi, serif', serif: 'serif' }

function resize() {
  const css = getComputedStyle(document.body)
  screen.top = parseFloat(css.getPropertyValue('--safe-top')) || 0
  screen.bottom = parseFloat(css.getPropertyValue('--safe-bottom')) || 0
  screen.width = window.innerWidth
  screen.height = window.innerHeight
  screen.ratio = Math.min(3, window.devicePixelRatio || 1)
  canvas.width = Math.round(screen.width * screen.ratio)
  canvas.height = Math.round(screen.height * screen.ratio)
}
resize()

const app = start({
  screen, canvas, fonts, images,
  openParts: location.hash === '#parts',
  openClassic: location.hash === '#classic',
  reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  play(name) {
    const audio = sounds[name] || (sounds[name] = new Audio(files[name + '.wav']))
    audio.volume = 0.6
    audio.currentTime = 0
    audio.play().catch(() => {})
  },
  load() {
    try { return JSON.parse(localStorage.getItem(key)) } catch (e) { return null }
  },
  save(value) {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch (e) { /* 隐私模式 */ }
    if ((value.active === 'classic' && location.hash === '#parts') ||
        (value.active === 'parts' && location.hash === '#classic')) {
      try { history.replaceState(null, '', location.href.split('#')[0]) } catch (e) { /* 本地文件限制 */ }
    }
  }
})

window.addEventListener('hashchange', () => {
  if (location.hash === '#parts') app.openParts()
})

for (const name of ['brush', 'serif']) {
  const face = new FontFace('Poetry' + name, 'url(' + files[name + '.ttf'] + ')')
  face.load().then(font => {
    document.fonts.add(font)
    fonts[name] = font.family
    app.render()
  }).catch(() => {})
}
for (const name of ['mobile', 'wide', 'modes']) {
  const image = new Image()
  image.onload = () => { images[name] = image; app.render() }
  image.src = files[name + (name === 'modes' ? '.png' : '.jpg')]
}

let pointer = null
canvas.addEventListener('pointerdown', e => {
  if (pointer !== null || e.button !== 0) return
  pointer = e.pointerId
  canvas.setPointerCapture(pointer)
  app.down(e.clientX, e.clientY)
})
canvas.addEventListener('pointermove', e => {
  if (pointer === e.pointerId) app.move(e.clientX, e.clientY)
})
canvas.addEventListener('pointerup', e => {
  if (pointer !== e.pointerId) return
  pointer = null
  app.up(e.clientX, e.clientY)
})
canvas.addEventListener('pointercancel', () => { pointer = null; app.cancel() })
window.addEventListener('resize', () => { resize(); pointer = null; app.cancel() })
window.addEventListener('pagehide', () => app.visibility(true))
window.addEventListener('pageshow', () => app.visibility(document.hidden))
document.addEventListener('visibilitychange', () => {
  pointer = null
  app.visibility(document.hidden)
})
