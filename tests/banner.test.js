const test = require('node:test')
const assert = require('node:assert/strict')
const { createBanner } = require('../js/banner')

// 始终注入本地桩，不读取微信全局对象，不发起网络请求。
const id = 'adunit-mockHorizontal'
const screen = { width: 390, height: 844, left: 20, right: 10, top: 88, bottom: 34, ratio: 3 }
const size = { width: 320, height: 80 }
const flush = () => new Promise(resolve => setImmediate(resolve))

function setup(t, config = {}, overrides = {}) {
  const ads = []
  let renders = 0
  const wx = {
    getAppBaseInfo: () => ({ SDKVersion: '3.7.7' }),
    createCustomAd(options) {
      const ad = {
        options, style: { ...options.style }, events: {}, shows: 0, disposed: 0,
        show() { this.shows++; return Promise.resolve() },
        destroy() { this.disposed++ }
      }
      for (const name of ['Load', 'Error', 'Resize', 'Hide', 'Close']) {
        ad['on' + name] = fn => { ad.events[name] = fn }
        ad['off' + name] = fn => { if (ad.events[name] === fn) delete ad.events[name] }
      }
      ads.push(ad)
      return ad
    },
    ...overrides
  }
  const banner = createBanner(wx, { customAdId: id, ...config }, () => renders++)
  t.after(() => banner.destroy())
  const frame = (eligible = true, viewport = screen) => banner.update(eligible, viewport)
  return { ads, banner, frame, renders: () => renders }
}

test('未配置、复用其他广告位、接口缺失或创建失败时首页不留空', t => {
  for (const config of [{ customAdId: ' ' }, { rewardedVideoId: id }, { interstitialId: id }]) {
    const { frame, ads } = setup(t, config)
    assert.equal(frame(), 0)
    assert.equal(ads.length, 0)
  }
  let calls = 0
  for (const createCustomAd of [undefined, () => { calls++; throw Error('unsupported') }]) {
    const { frame } = setup(t, {}, { createCustomAd })
    for (let i = 0; i < 10; i++) assert.equal(frame(), 0)
  }
  assert.equal(calls, 1)
})

test('首页等待加载和实测尺寸，先预留再展示，托管尺寸变化时按逻辑像素重新居中', async t => {
  const { ads, frame, renders } = setup(t)
  assert.equal(frame(false), 0)
  assert.equal(ads.length, 0)
  assert.equal(frame(), 0)
  const [ad] = ads
  assert.equal(ad.options.adUnitId, id)
  assert.equal(ad.options.style.width, 360)
  ad.events.Load()
  assert.equal(frame(), 0)
  await flush()
  assert.equal(ad.shows, 0)
  ad.events.Resize(size)
  assert.ok(renders() > 0)
  assert.equal(frame(), 92)
  assert.equal(ad.shows, 0)
  await flush()
  assert.equal(ad.style.left, 40)
  assert.equal(ad.style.top, 730)
  ad.events.Resize({ width: 360, height: 90.5 })
  for (let i = 0; i < 10; i++) assert.equal(frame(), 103)
  await flush()
  assert.equal(ad.style.left, 20)
  assert.ok(ad.style.top + 90.5 <= screen.height - screen.bottom)
  assert.equal(ads.length, 1)
  assert.equal(ad.shows, 1)
})

test('窄屏、竖向空间不足或横幅超宽时不遮挡首页', async t => {
  const narrow = setup(t)
  assert.equal(narrow.frame(true, { ...screen, width: 329 }), 0)
  assert.equal(narrow.ads.length, 0)
  for (const measured of [{ width: 361, height: 50 }, { width: 320, height: 231 }]) {
    const { frame, ads } = setup(t)
    frame()
    const [ad] = ads
    ad.events.Load()
    ad.events.Resize(measured)
    assert.equal(frame(), 0)
    await flush()
    assert.equal(ad.shows, 0)
    assert.equal(ad.disposed, 1)
  }
})

test('离开首页取消排队展示，重进后忽略旧事件，窗口变化及内存回收清理组件', async t => {
  const { frame, ads, banner } = setup(t)
  frame()
  const [old] = ads
  const { Resize, Load, Error: fail } = old.events
  Resize(size)
  assert.equal(frame(), 0)
  Load()
  assert.equal(frame(), 92)
  assert.equal(frame(false), 0)
  assert.deepEqual(old.events, {})
  assert.equal(old.disposed, 1)
  frame()
  const current = ads[1]
  Resize(size)
  Load()
  fail({ errCode: 1004 })
  current.events.Load()
  current.events.Resize(size)
  assert.equal(frame(), 92)
  await flush()
  assert.equal(old.shows, 0)
  assert.equal(current.shows, 1)
  const changed = { ...screen, bottom: 50 }
  assert.equal(frame(true, changed), 0)
  assert.equal(current.disposed, 1)
  banner.trim()
  assert.equal(frame(true, changed), 0)
  assert.equal(ads.length, 3)
  assert.equal(ads[2].disposed, 1)
  banner.destroy()
  assert.equal(frame(), 0)
  assert.equal(ads.length, 3)
})

test('加载时无填充不占位，缺少尺寸事件接口也能安全退出', t => {
  const { ads, frame } = setup(t)
  frame()
  ads[0].events.Error({ errCode: 1004 })
  assert.equal(ads[0].disposed, 1)
  for (let i = 0; i < 10; i++) assert.equal(frame(), 0)
  assert.equal(ads.length, 1)
  let disposed = false
  const unsupported = setup(t, {}, {
    createCustomAd: () => ({ style: {}, onError() {}, show() {}, destroy() { disposed = true } })
  })
  assert.equal(unsupported.frame(), 0)
  assert.equal(disposed, true)
})

test('旧实例的展示承诺延迟拒绝不会释放新横幅', async t => {
  const { ads, frame, banner } = setup(t)
  frame()
  let rejectOld
  ads[0].show = () => new Promise((resolve, reject) => { rejectOld = reject })
  ads[0].events.Load()
  ads[0].events.Resize(size)
  frame()
  await flush()
  frame(false)
  frame()
  ads[1].events.Load()
  ads[1].events.Resize(size)
  frame()
  rejectOld(Error('already gone'))
  await flush()
  assert.equal(frame(), 92)
  assert.equal(ads[1].shows, 1)
  banner.destroy()
  assert.equal(ads[1].disposed, 1)
  assert.equal(frame(), 0)
  assert.equal(ads.length, 2)
})

test('托管刷新无填充、频控、用户关闭与展示拒绝均释放预留空间且重绘不重试', async t => {
  for (const reason of [1004, 2005, 'Close', 'Hide', 'reject']) {
    const { frame, ads } = setup(t)
    frame()
    const [ad] = ads
    if (reason === 'reject') ad.show = () => Promise.reject(Error('show failed'))
    ad.events.Load()
    ad.events.Resize(size)
    assert.equal(frame(), 92)
    await flush()
    if (typeof reason === 'number') ad.events.Error({ errCode: reason })
    else if (reason !== 'reject') ad.events[reason]()
    for (let i = 0; i < 10; i++) assert.equal(frame(), 0)
    assert.equal(ad.disposed, 1)
    assert.equal(ads.length, 1)
  }
})

test('托管模板不返回尺寸时超时清理，冷却后才允许下次请求', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 100000 })
  const { frame, ads } = setup(t)
  frame()
  ads[0].events.Load()
  t.mock.timers.tick(15000)
  assert.equal(ads[0].disposed, 1)
  assert.equal(ads[0].shows, 0)
  assert.equal(frame(), 0)
  assert.equal(ads.length, 1)
  t.mock.timers.tick(60000)
  frame()
  assert.equal(ads.length, 2)
})
