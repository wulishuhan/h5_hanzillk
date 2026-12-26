const test = require('node:test')
const assert = require('node:assert/strict')
const { homeLayout } = require('../js/layout')
const config = require('../js/adConfig')

// 运行真实入口和触摸分发，所有微信对象（含广告和画布）均为进程内模拟。
function boot(t, invite = false) {
  const events = {}, ads = [], labels = []
  const info = { windowWidth: 390, windowHeight: 844, pixelRatio: 3,
    safeArea: { top: 47, bottom: 810, left: 20, right: 380 } }
  const ctx = new Proxy({
    fillText(label) { labels.push(label) },
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} })
  }, { get: (target, key) => target[key] || (() => {}) })
  const wx = global.wx = {
    getWindowInfo: () => info,
    getLaunchOptionsSync: () => invite ? { query: { from: 'poetry_quiz' } } : {},
    getMenuButtonBoundingClientRect: () => ({ bottom: 86 }),
    createCanvas: () => ({ getContext: () => ctx }),
    createImage: () => ({}),
    createCustomAd(options) {
      const ad = {
        options, style: { ...options.style }, shown: 0, destroyed: false,
        onLoad(fn) { this.load = fn }, onResize(fn) { this.resize = fn },
        onError(fn) { this.error = fn },
        show() { this.shown++; return Promise.resolve() },
        destroy() { this.destroyed = true }
      }
      ads.push(ad)
      return ad
    }
  }
  for (const key of ['TouchStart','TouchEnd','TouchCancel','TouchMove','Show','Hide','WindowResize','MemoryWarning']) {
    wx['on' + key] = fn => { events[key] = fn }
  }
  t.after(() => {
    if (events.Hide) events.Hide()
    delete global.wx
    delete require.cache[require.resolve('../game')]
  })
  require('../game')
  return { events, ads, labels, info }
}

const screen = { width: 390, height: 844, top: 88, bottom: 34 }
const size = { width: 320, height: 80 }
const touch = (d, x, y) => ({ changedTouches: [{
  identifier: 1, clientX: d.w / 2 + x * d.scale, clientY: d.start + y * d.scale
}] })

test('微信入口使用独立原生位，横幅避开安全区和首页按钮，点更多立即销毁', async t => {
  const { events, ads, labels } = boot(t)
  assert.equal(ads.length, 1)
  const ad = ads[0]
  assert.equal(ad.options.adUnitId, config.customAdId)
  assert.notEqual(ad.options.adUnitId, config.rewardedVideoId)
  ad.load()
  ad.resize(size)
  await Promise.resolve()
  assert.equal(ad.shown, 1)
  assert.equal(ad.style.left, 40)
  assert.equal(ad.style.top, 730)
  const d = homeLayout(screen, size.height + 12)
  assert.ok(d.start + (d.tools + 55) * d.scale <= ad.style.top - 12)
  const point = touch(d, 140, d.tools)
  events.TouchStart(point)
  events.TouchEnd(point)
  assert.ok(labels.includes('经典闯关'))
  assert.ok(ad.destroyed)
  assert.equal(ads.length, 1)
})

test('按住普通模式时横幅就绪不移动按钮，松手正常开局', async t => {
  const { events, ads, labels } = boot(t)
  const d = homeLayout(screen)
  const point = touch(d, 0, d.normalY)
  events.TouchStart(point)
  ads[0].resize(size)
  ads[0].load()
  await Promise.resolve()
  assert.equal(ads[0].shown, 0)
  events.TouchEnd(point)
  assert.ok(labels.includes('新手练习'))
  assert.ok(ads[0].destroyed)
})

test('窗口改变、切后台、低内存均释放实例', t => {
  const { events, ads, info } = boot(t)
  info.windowWidth = 412
  info.safeArea.right = 412
  events.WindowResize()
  assert.ok(ads[0].destroyed)
  events.Hide()
  assert.ok(ads[1].destroyed)
  events.Show()
  events.MemoryWarning()
  assert.ok(ads[2].destroyed)
  assert.equal(ads.length, 3)
})

test('从答题邀请冷启动不创建横幅', t => {
  const { ads } = boot(t, true)
  assert.equal(ads.length, 0)
})

test('后台收到答题邀请直接打开答题，不重建首页横幅', t => {
  const { events, ads } = boot(t)
  events.Hide()
  events.Show({ query: { from: 'poetry_quiz' } })
  assert.equal(ads.length, 1)
  assert.ok(ads[0].destroyed)
})
