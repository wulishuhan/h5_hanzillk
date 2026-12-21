const test = require('node:test')
const assert = require('node:assert/strict')
const { createAds } = require('../js/ads')
const { Game } = require('../js/game')

// 这些标识仅供本地模拟，不触达微信。
const video = { rewardedVideoId: 'mock-video' }
const popup = { interstitialId: 'mock-popup' }

function setup(t, config = { ...video, ...popup }, overrides = {}) {
  const videos = []
  const popups = []
  const storage = new Map()
  let now = new Date(2026, 2, 5, 12).getTime()
  t.mock.method(Date, 'now', () => now)
  const advance = ms => { now += ms }
  function factory(list) {
    return options => {
      const ad = {
        options, shown: 0, destroyed: false,
        show() { this.shown++; return Promise.resolve() },
        destroy() { this.destroyed = true }
      }
      for (const key of ['Load', 'Error', 'Close']) {
        ad['on' + key] = fn => { ad[key] = fn }
        ad['off' + key] = fn => { if (ad[key] === fn) delete ad[key] }
      }
      list.push(ad)
      return ad
    }
  }
  const wx = {
    getAppBaseInfo: () => ({ SDKVersion: '3.7.7' }),
    getStorageSync: key => storage.get(key),
    setStorageSync: (key, value) => storage.set(key, value),
    createRewardedVideoAd: factory(videos),
    createInterstitialAd: factory(popups),
    ...overrides
  }
  function open() {
    const ads = createAds(wx, config)
    t.after(() => ads.destroy())
    return ads
  }
  return { wx, videos, popups, advance, ads: open(), open }
}

async function settle(ads, count) {
  for (let i = 0; i < count; i++) assert.equal(await ads.settlement(), 'skipped')
}

function timedVideo(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const scope = setup(t, video)
  const create = scope.wx.createRewardedVideoAd
  scope.wx.createRewardedVideoAd = options => {
    const ad = create(options)
    ad.load = t.mock.fn(() => Promise.resolve())
    return ad
  }
  scope.tick = ms => {
    scope.advance(ms)
    t.mock.timers.tick(ms)
  }
  return scope
}

test('首次自动加载未回调时只补载一次，两个入口共用已准备的视频，不自动展示', async t => {
  const { ads, videos, tick } = timedVideo(t)
  ads.prepare()
  const ad = videos[0]
  tick(4999)
  assert.equal(ad.load.mock.callCount(), 0)
  assert.equal(await ads.reward(), 'unavailable')
  tick(1)
  await Promise.resolve()
  ads.prepare()
  tick(30000)
  assert.equal(videos.length, 1)
  assert.equal(ad.load.mock.callCount(), 1)
  assert.equal(ads.canReward(), true)
  assert.equal(ad.shown, 0)
  const result = ads.reward()
  ads.prepare()
  ad.Close({ isEnded: true })
  assert.equal(await result, 'earned')
  tick(120000)
  assert.equal(videos.length, 1)
  ads.prepare()
  videos[1].Load()
  tick(15000)
  assert.equal(videos[1].load.mock.callCount(), 0)
  assert.equal(videos[1].shown, 0)
})

test('补载回调晚于原生就绪、超时或清理时，不改变新请求的状态', async t => {
  const { ads, videos, tick } = timedVideo(t)
  ads.prepare()
  const ad = videos[0]
  let fail, succeed
  ad.load = () => new Promise((resolve, reject) => { fail = reject })
  tick(5000)
  ad.Load()
  const result = ads.reward()
  fail(Error())
  await Promise.resolve()
  ad.Close({ isEnded: true })
  assert.equal(await result, 'earned')
  ads.prepare()
  videos[1].load = () => new Promise(resolve => { succeed = resolve })
  tick(5000)
  tick(10000)
  assert.equal(videos[1].destroyed, true)
  tick(60000)
  ads.prepare()
  succeed()
  await Promise.resolve()
  assert.equal(ads.canReward(), false)
  videos[2].Load()
  assert.equal(ads.canReward(), true)
})

test('冷却期内的预加载合并成一次，失败后不循环，后台和内存回收取消待办', async t => {
  const { ads, videos, tick } = timedVideo(t)
  ads.prepare()
  videos[0].load = () => Promise.reject(Error())
  tick(5000)
  await Promise.resolve()
  assert.equal(videos[0].destroyed, true)
  ads.prepare()
  ads.prepare()
  tick(59999)
  assert.equal(videos.length, 1)
  tick(1)
  assert.equal(videos.length, 2)
  videos[1].Error()
  tick(60000)
  assert.equal(videos.length, 2)
  for (const action of [() => ads.trim(), () => ads.visibility(true), () => ads.destroy()]) {
    ads.visibility(false)
    const length = videos.length
    videos.at(-1).Error()
    ads.prepare()
    action()
    tick(60000)
    assert.equal(videos.length, length)
  }
  assert.ok(videos.every(ad => ad.shown === 0))
})

test('展示失败优先于提前关闭，重复关闭只认第一次，分享兜底不能发券', async t => {
  const { ads, videos, advance } = setup(t, video)
  for (const show of [() => Promise.reject(Error()), () => Promise.resolve(false),
    () => Promise.resolve({ useFallbackSharePage: true })]) {
    ads.prepare()
    const ad = videos.at(-1)
    ad.Load()
    ad.show = show
    const result = ads.reward()
    ad.Close({ isEnded: true })
    assert.equal(await result, 'unavailable')
    advance(60000)
  }
  ads.prepare()
  const ad = videos.at(-1)
  ad.Load()
  const result = ads.reward()
  ad.Close({ isEnded: false })
  ad.Close({ isEnded: true })
  assert.equal(await result, 'skipped')
})

test('创建异常、残缺实例和补载返回失败时一直隐藏激励入口，恢复后正常可用', async t => {
  const { ads, videos, wx, tick } = timedVideo(t)
  const create = wx.createRewardedVideoAd
  wx.createRewardedVideoAd = () => { throw Error() }
  ads.prepare()
  assert.equal(ads.canReward(), false)
  tick(60000)
  wx.createRewardedVideoAd = options => {
    const ad = create(options)
    delete ad.show
    return ad
  }
  ads.prepare()
  assert.equal(videos[0].destroyed, true)
  assert.equal(ads.canReward(), false)
  tick(60000)
  wx.createRewardedVideoAd = create
  ads.prepare()
  videos[1].load = () => Promise.resolve(false)
  tick(5000)
  await Promise.resolve()
  assert.equal(ads.canReward(), false)
  ads.prepare()
  tick(60000)
  videos[2].Load()
  assert.equal(ads.canReward(), true)
  assert.equal(videos[2].shown, 0)
})

test('展示超时撤销等待，迟到的成功和关闭回调不补发奖励', async t => {
  const { ads, videos, tick } = timedVideo(t)
  ads.prepare()
  const ad = videos[0]
  ad.Load()
  let succeed
  ad.show = () => new Promise(resolve => { succeed = resolve })
  const close = ad.Close
  const result = ads.reward()
  ads.visibility(true)
  tick(190000)
  assert.equal(ads.busy, true)
  ads.visibility(false)
  tick(10000)
  assert.equal(await result, 'unavailable')
  tick(60000)
  ads.prepare()
  videos[1].Load()
  const next = ads.reward()
  succeed()
  close({ isEnded: true })
  await Promise.resolve()
  assert.equal(ads.busy, true)
  tick(180000)
  assert.equal(await next, 'unavailable')
  assert.equal(ads.busy, false)
})

test('频控记录写入无效和 show 拒绝时不把插屏计为成功关闭', async t => {
  const { ads, popups, advance, wx } = setup(t, popup)
  advance(180000)
  await settle(ads, 3)
  const ad = popups[0]
  ad.Load()
  const write = wx.setStorageSync
  wx.setStorageSync = () => {}
  await settle(ads, 1)
  assert.equal(ad.shown, 0)
  wx.setStorageSync = write
  ad.show = () => Promise.reject(Error())
  const result = ads.settlement()
  ad.Close()
  assert.equal(await result, 'skipped')
  assert.equal(ads.busy, false)
})

test('广告位留空、基础库过旧或微信接口缺失时保持无广告体验', async t => {
  for (const [conf, overrides] of [
    [{}, {}], [{ rewardedVideoId: '   ' }, {}],
    [undefined, { getAppBaseInfo: () => ({ SDKVersion: '2.7.9' }) }],
    [undefined, { getAppBaseInfo: () => { throw Error() } }],
    [undefined, { createInterstitialAd: undefined, createRewardedVideoAd: undefined }]
  ]) {
    const { ads, videos, popups, advance } = setup(t, conf, overrides)
    ads.prepare()
    advance(200000)
    await settle(ads, 6)
    assert.equal(ads.canReward(), false)
    assert.equal(await ads.reward(), 'unavailable')
    assert.equal(videos.length + popups.length, 0)
  }
})

test('仅加载后可请求，完整看完才成功，连点、重复关闭和旧回调不会重复发奖', async t => {
  const { ads, videos, popups } = setup(t, video)
  ads.prepare()
  ads.prepare()
  assert.equal(videos.length, 1)
  const ad = videos[0]
  assert.deepEqual(ad.options, { adUnitId: 'mock-video', multiton: true, disableFallbackSharePage: true })
  assert.equal(await ads.reward(), 'unavailable')
  const stale = ad.Close
  ad.Load()
  assert.equal(ads.canReward(), true)
  const result = ads.reward()
  assert.equal(await ads.reward(), 'busy')
  assert.equal(ads.busy, true)
  assert.equal(ads.canReward(), false)
  assert.equal(ad.shown, 1)
  ad.Close({ isEnded: true })
  assert.equal(await result, 'earned')
  assert.equal(ad.destroyed, true)
  assert.equal(ad.Close, undefined)
  ads.prepare()
  videos[1].Load()
  const again = ads.reward()
  stale({ isEnded: true })
  assert.equal(ads.busy, true)
  videos[1].Close({ isEnded: false })
  assert.equal(await again, 'skipped')
  await settle(ads, 6)
  assert.equal(popups.length, 0)
})

test('激励视频兜底分享页、关闭信息缺失、拉取失败或展示失败都不能领奖', async t => {
  const { ads, videos, advance } = setup(t, video)
  ads.prepare()
  videos[0].Load({ useFallbackSharePage: true })
  assert.equal(ads.canReward(), false)
  assert.equal(videos[0].destroyed, true)
  ads.prepare()
  assert.equal(videos.length, 1)
  advance(60000)
  ads.prepare()
  videos[1].Error({ errCode: 1004 })
  assert.equal(await ads.reward(), 'unavailable')
  advance(60000)
  ads.prepare()
  videos[2].Load()
  videos[2].show = () => Promise.reject(Error())
  assert.equal(await ads.reward(), 'unavailable')
  advance(60000)
  for (const status of [undefined, {}, { isEnded: 'true' }]) {
    ads.prepare()
    const ad = videos.at(-1)
    ad.Load()
    const result = ads.reward()
    ad.Close(status)
    assert.equal(await result, 'skipped')
  }
})

test('切后台和内存回收只清理非活跃实例，销毁时结束等待并忽略迟到回调', async t => {
  const { ads, videos } = setup(t)
  ads.prepare()
  ads.visibility(true)
  assert.equal(videos[0].destroyed, true)
  ads.visibility(false)
  videos[1].Load()
  const result = ads.reward()
  ads.visibility(true)
  ads.trim()
  assert.equal(videos[1].destroyed, false)
  ads.visibility(false)
  videos[1].Close({ isEnded: true })
  assert.equal(await result, 'earned')
  ads.prepare()
  videos[2].Load()
  const stop = ads.reward()
  const stale = videos[2].Close
  ads.destroy()
  stale({ isEnded: true })
  assert.equal(await stop, 'unavailable')
  assert.equal(ads.busy, false)
  assert.equal(videos[2].destroyed, true)
})

test('插屏仅在结算点调用，冷启动和上一次激励结束后各等待三分钟', async t => {
  const { ads, videos, popups, advance } = setup(t)
  await settle(ads, 4)
  popups[0].Load()
  assert.equal(popups[0].shown, 0)
  advance(179999)
  await settle(ads, 1)
  ads.prepare()
  videos[0].Load()
  const reward = ads.reward()
  advance(10000)
  await settle(ads, 1)
  videos[0].Close({ isEnded: true })
  assert.equal(await reward, 'earned')
  advance(179999)
  await settle(ads, 1)
  assert.equal(popups[0].shown, 0)
  advance(1)
  const show = ads.settlement()
  assert.equal(popups[0].shown, 1)
  assert.equal(await ads.reward(), 'busy')
  popups[0].Close()
  assert.equal(await show, 'closed')
})

test('每四次结算至多展示一次，每日三次上限在重开后仍生效，次日可再次展示', async t => {
  const { ads, open, popups, advance, videos } = setup(t, popup)
  for (let i = 0; i < 3; i++) {
    advance(180000)
    await settle(ads, 3)
    assert.equal(popups[i].shown, 0)
    popups[i].Load()
    const result = ads.settlement()
    popups[i].Close()
    assert.equal(await result, 'closed')
  }
  const next = open()
  advance(180000)
  await settle(next, 3)
  popups[3].Load()
  await settle(next, 2)
  assert.equal(popups[3].shown, 0)
  advance(86400000)
  const result = next.settlement()
  popups[3].Close()
  assert.equal(await result, 'closed')
  assert.equal(videos.length, 0)
})

test('存储不可用、展示失败或被微信限频时跳过插屏，不阻塞下一关', async t => {
  const { ads, popups, advance, wx } = setup(t, popup)
  advance(180000)
  await settle(ads, 3)
  const ad = popups[0]
  ad.Load()
  const write = wx.setStorageSync
  wx.setStorageSync = () => { throw Error() }
  await settle(ads, 1)
  assert.equal(ad.shown, 0)
  wx.setStorageSync = write
  ad.show = () => Promise.reject({ errCode: 2002 })
  assert.equal(await ads.settlement(), 'skipped')
  assert.equal(ads.busy, false)
  assert.equal(ad.destroyed, true)
})

test('激励入口在任务面板内发券，重启后可自愿用于一局 75 秒挑战', async t => {
  const { ads, videos } = setup(t, video)
  let data
  const platform = { ads, load: () => data, save: raw => { data = structuredClone(raw) }, play() {} }
  const game = new Game(platform)
  game.action('home')
  game.action('daily')
  videos[0].Load()
  const attempt = game.action('reward')
  game.action('close')
  assert.equal(game.dialog, 'daily')
  videos[0].Close({ isEnded: false })
  await attempt
  assert.equal(game.goals.tickets, 0)
  game.action('close')
  game.action('daily')
  videos[1].Load()
  const watched = game.action('reward')
  game.action('reward')
  assert.equal(videos[1].shown, 1)
  ads.visibility(true)
  game.setHidden(true)
  videos[1].Close({ isEnded: true })
  await watched
  ads.visibility(false)
  game.setHidden(false)
  const restored = new Game(platform)
  assert.equal(restored.goals.tickets, 1)
  restored.action('mode:flower')
  restored.action('toggleTicket')
  restored.action('start')
  assert.equal(restored.left, 75000)
  assert.equal(data.goals.tickets, 0)
  restored.action('pause')
  restored.action('end')
  restored.action('again')
  assert.equal(restored.left, 60000)
})
