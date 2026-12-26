const start = require('./js/app')
const { createAds } = require('./js/ads')
const { createBanner } = require('./js/banner')
const adConfig = require('./js/adConfig')
const { features, fromQuiz } = require('./js/wechat')

const key = 'hanzi-poetry-v1'
const canvas = wx.createCanvas()
const images = {}
const screen = {}
const sounds = {}

function resize() {
  const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
  screen.width = info.windowWidth
  screen.height = info.windowHeight
  screen.ratio = Math.min(3, info.pixelRatio || 1)
  const safe = info.safeArea || {}
  screen.top = safe.top || 0
  screen.left = Math.max(0, safe.left || 0)
  screen.right = Math.max(0, screen.width - (safe.right || screen.width))
  screen.bottom = Math.max(0, screen.height - (safe.bottom || screen.height))
  if (wx.getMenuButtonBoundingClientRect) {
    const rect = wx.getMenuButtonBoundingClientRect()
    if (rect && rect.bottom > 0 && rect.bottom < screen.height / 3) {
      screen.top = Math.max(screen.top, rect.bottom + 2)
    }
  }
  canvas.width = Math.round(screen.width * screen.ratio)
  canvas.height = Math.round(screen.height * screen.ratio)
}

function loadFont(name) {
  try { return wx.loadFont('assets/' + name + '.ttf') || 'sans-serif' }
  catch (e) { return 'sans-serif' }
}

function play(name) {
  try {
    if (!sounds[name]) {
      const audio = wx.createInnerAudioContext()
      audio.src = 'assets/' + name + '.wav'
      audio.volume = 0.6
      sounds[name] = audio
    }
    const audio = sounds[name]
    if (!audio.paused) audio.stop()
    audio.play()
  } catch (e) { /* 静音或无音频设备时仍可继续游戏。 */ }
}

resize()
// 首页横幅与按需准备的激励视频独立管理。
let app
const redraw = () => { if (app) app.render() }
const ads = createAds(wx, adConfig, redraw)
const banner = createBanner(wx, adConfig, redraw)
const fonts = { brush: loadFont('brush'), serif: loadFont('serif') }
let launchQuiz = false
try {
  if (wx.getLaunchOptionsSync) launchQuiz = fromQuiz(wx.getLaunchOptionsSync())
} catch (e) { /* 没有启动参数时进入首页 */ }
app = start({
  screen, canvas, images, play, ads, banner, fonts, launchQuiz,
  ...features(wx, adConfig, fonts, images),
  load() {
    try { return wx.getStorageSync(key) } catch (e) { return null }
  },
  save(value) {
    try { wx.setStorageSync(key, value) } catch (e) { /* 本次会话内保留进度。 */ }
  }
})

function loadImage(name, extension) {
  if (images[name]) return
  const image = wx.createImage()
  image.onload = () => {
    images[name] = image
    app.render()
  }
  image.src = 'assets/' + name + extension
}
function background() {
  loadImage(screen.width / screen.height < 0.85 ? 'mobile' : 'wide', '.jpg')
}
background()
loadImage('modes', '.png')

let finger = null
function listen(type, fn, end = false) {
  wx[type](event => {
    const touches = event.changedTouches && event.changedTouches.length ? event.changedTouches : event.touches
    if (!touches || !touches.length) {
      if (end) { finger = null; app.cancel() }
      return
    }
    for (let i = 0; i < touches.length; i++) {
      const point = touches[i]
      if (fn === app.down && finger === null) finger = point.identifier
      if (point.identifier !== finger) continue
      const x = Number.isFinite(point.clientX) ? point.clientX : point.pageX
      const y = Number.isFinite(point.clientY) ? point.clientY : point.pageY
      fn(x, y)
      if (end) finger = null
      break
    }
  })
}
listen('onTouchStart', app.down)
listen('onTouchMove', app.move)
listen('onTouchEnd', app.up, true)
wx.onTouchCancel(() => { finger = null; app.cancel() })
wx.onHide(() => {
  finger = null
  ads.visibility(true)
  app.visibility(true)
  Object.keys(sounds).forEach(k => sounds[k].stop())
})
wx.onShow(options => {
  ads.visibility(false)
  app.visibility(false, fromQuiz(options))
})
if (wx.onMemoryWarning) wx.onMemoryWarning(() => {
  banner.trim()
  ads.trim()
  app.render()
})
if (wx.onWindowResize) wx.onWindowResize(() => {
  resize()
  background()
  finger = null
  app.cancel()
})
