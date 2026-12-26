const test = require('node:test')
const assert = require('node:assert/strict')
const { createAds } = require('../js/ads')
const { Game } = require('../js/game')
const { View } = require('../js/view')
const start = require('../js/app')
const { homeLayout } = require('../js/layout')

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

function hintGame(t, config = video) {
  const scope = setup(t, config)
  let saved
  const platform = { ads: scope.ads, play() {}, load: () => structuredClone(saved),
    save: data => { saved = structuredClone(data) } }
  return { ...scope, game: new Game(platform), restore: () => new Game(platform) }
}

test('无广告时拼字与经典从第一关起各关独立免费一次，重排、重玩和重启不重置', t => {
  const { game, videos, restore } = hintGame(t, {})
  for (const enter of ['enterParts', 'enter']) {
    for (let i = 0; i < 6; i++) {
      game[enter](i)
      game.action('shuffle')
      assert.equal(game.hintsLeft, 1)
      game.action('hint')
      assert.ok(game.hint)
      assert.equal(game.hintsLeft, 0)
      assert.equal(restore().hintsLeft, 0)
      game.action('restart')
      assert.equal(game.hintsLeft, 0)
      game.action('hint')
      assert.equal(game.hint, null)
      assert.equal(game.dialog, null)
      assert.equal(game.notice.text, '本关免费提示已用完')
    }
    game[enter](0)
    assert.equal(game.hintsLeft, 0)
  }
  assert.equal(videos.length, 0)
})

test('经典首关同一句展开不重复扣次，用完后只有主动点击才播放视频', t => {
  const { game, videos } = hintGame(t)
  game.enter(0)
  assert.equal(game.hintsLeft, 1)
  game.action('hint')
  game.action('hint')
  assert.equal(game.fullHint, true)
  assert.equal(game.hintsLeft, 0)
  assert.equal(videos.length, 0)
  game.action('shuffle')
  assert.equal(game.dialog, null)
  game.action('hint')
  assert.equal(game.dialog, 'hintBonus')
  assert.equal(game.started, null)
  assert.equal(videos[0].shown, 0)
  game.action('close')
  assert.notEqual(game.started, null)
  delete game.platform.ads
  game.action('hint')
  assert.equal(game.hint, null)
  assert.equal(game.hintsLeft, 0)
  assert.equal(game.dialog, null)
})

test('每次完整观看只领一次提示，早退和重复关闭不多发，跨模式先用免费次数，用完可再领', async t => {
  const { game, videos, restore, advance } = hintGame(t)
  game.enterParts(0)
  game.action('hint')
  game.action('hint')
  assert.equal(game.dialog, null)
  assert.equal(game.hintsLeft, 0)
  game.pairParts(...game.hint)
  game.action('hint')
  assert.equal(game.dialog, 'hintBonus')
  assert.equal(game.hint, null)
  videos[0].Load()
  const skip = game.action('reward')
  videos[0].Close({ isEnded: false })
  await skip
  assert.equal(game.hintsLeft, 0)
  advance(2000)
  game.tick(Date.now())
  videos[1].Load()
  const attempt = game.action('reward')
  game.action('reward')
  assert.equal(videos[1].shown, 1)
  const close = videos[1].Close
  close({ isEnded: true })
  close({ isEnded: true })
  await attempt
  assert.equal(game.hintsLeft, 1)
  const { view, labels } = hintView()
  view.paint(game, Date.now())
  assert.ok(labels.includes('已获得 1 次提示'))
  assert.ok(!view.buttons.some(b => b.id === 'reward'))
  assert.equal(game.rewardAvailable, false)
  assert.equal(game.goals.tickets, 0)
  assert.equal(game.metrics.summary().earned_hintBonus, 1)
  const next = restore()
  assert.equal(next.hintsLeft, 1)
  next.enter(0)
  assert.equal(next.hintsLeft, 2)
  next.action('hint')
  assert.equal(next.data.hints.bonus, 1)
  next.action('shuffle')
  next.action('hint')
  assert.equal(next.data.hints.bonus, 0)
  next.enterParts(0, true)
  assert.equal(next.hintsLeft, 0)
  next.action('hint')
  assert.equal(next.dialog, 'hintBonus')
  videos[2].Load()
  const again = next.action('reward')
  close({ isEnded: true })
  assert.equal(next.hintsLeft, 0)
  videos[2].Close({ isEnded: true })
  await again
  assert.equal(restore().hintsLeft, 1)
})

test('旧版已领的提示余额最多保留三次，使用后重启不补发', t => {
  const { game, restore } = hintGame(t)
  game.enter(0)
  game.action('hint')
  for (const balance of [2, 3, 99]) {
    game.data.hints.bonus = balance
    game.save()
    const next = restore()
    assert.equal(next.hintsLeft, Math.min(balance, 3))
    next.action('hint')
    assert.equal(restore().hintsLeft, Math.min(balance, 3) - 1)
  }
})

function hintView() {
  const labels = []
  const gradient = () => ({ addColorStop() {} })
  const ctx = new Proxy({ createLinearGradient: gradient, createRadialGradient: gradient,
    fillText: text => labels.push(text) }, { get: (o, key) => o[key] || (() => {}) })
  const view = new View({ screen: { width: 320, height: 568, top: 62, bottom: 0, ratio: 1 },
    canvas: { getContext: () => ctx }, fonts: {}, images: {} })
  return { view, labels }
}

// 首关“氵”和“日”不能拼字。按部件查位置，重排后仍测试同一个错误组合。
function missParts(game, count = 1) {
  const cells = game.parts.cells
  for (let i = 0; i < count; i++) game.pairParts(cells.indexOf('氵'), cells.indexOf('日'))
}

test('普通拼字仅本局新字清除连错，重排、重进和重拼旧字都不能清除', t => {
  const { game, restore, videos } = hintGame(t)
  game.enterParts(0)
  missParts(game)
  game.action('shuffle')
  const next = restore()
  const b = next.parts
  assert.equal(b.hearts, 3)
  assert.equal(b.mistake, true)
  missParts(next)
  assert.equal(b.hearts, 2)
  assert.equal(b.mistake, false)
  assert.equal(restore().parts.hearts, 2)
  const clear = () => next.pairParts(b.cells.indexOf('氵'), b.cells.indexOf('青'))
  missParts(next)
  clear()
  assert.equal(b.mistake, false)
  missParts(next)
  clear()
  assert.equal(b.mistake, true)
  assert.equal(restore().parts.mistake, true)
  assert.equal(next.goals.today.part, 1)
  assert.equal(b.hearts, 2)
  missParts(next)
  assert.equal(b.hearts, 1)
  for (let i = 0; i < b.words.length && !b.done; i++) next.pairParts(...b.previewHint().path)
  assert.equal(b.done, true)
  next.action('close')
  missParts(next, 6)
  assert.equal(b.hearts, 1)
  assert.equal(next.dialog, null)
  assert.equal(videos.length, 0)
})

test('普通拼字剩余 1、2、3 心重开不增不减，通关后重玩和重启也不会补心', t => {
  const { game, restore } = hintGame(t, {})
  game.enterParts(0)
  for (const hearts of [3, 2, 1]) {
    missParts(game)
    game.action('restart')
    assert.equal(game.parts.hearts, hearts)
    assert.equal(game.parts.mistake, true)
    assert.equal(restore().parts.hearts, hearts)
    if (hearts > 1) missParts(game)
  }
  const b = game.parts
  for (let i = 0; i < b.words.length && !b.done; i++) game.pairParts(...b.previewHint().path)
  assert.ok(b.done)
  const next = restore()
  assert.equal(next.parts.hearts, 1)
  next.action('restart')
  assert.equal(next.parts.hearts, 1)
  assert.equal(next.parts.count, 0)
})

test('普通拼字零心不能重开补命，可回首页或选其他关，返回后保留失败进度', t => {
  const { game, restore, videos } = hintGame(t, {})
  game.enterParts(0)
  game.action('hint')
  game.pairParts(...game.hint)
  missParts(game, 6)
  assert.equal(game.dialog, 'partsLost')
  game.action('home')
  assert.ok(game.home)
  const next = restore()
  next.tick(Date.now())
  for (const name of ['close', 'hint', 'shuffle', 'reward']) next.action(name)
  assert.equal(next.dialog, 'partsLost')
  assert.equal(next.parts.hearts, 0)
  assert.equal(next.rewardAvailable, false)
  const { view } = hintView()
  view.paint(next, Date.now())
  assert.deepEqual(view.buttons.map(b => b.id).sort(), ['home', 'levels'])
  next.action('restart')
  assert.equal(next.dialog, 'partsLost')
  assert.equal(next.parts.hearts, 0)
  next.action('levels')
  next.action('level:1')
  assert.equal(next.parts.hearts, 3)
  next.action('levels')
  next.action('level:0')
  assert.equal(next.dialog, 'partsLost')
  assert.equal(next.parts.count, 1)
  assert.equal(next.hintsLeft, 0)
  assert.equal(restore().parts.hearts, 0)
  assert.equal(videos.length, 0)
})

test('普通拼字每次耗尽后看一次视频只恢复一心，早退、重复和过期回调不复活', async t => {
  const { game, videos, restore, advance } = hintGame(t)
  game.enterParts(0)
  game.pairParts(...game.parts.previewHint().path)
  const cells = game.parts.cells.slice()
  const found = game.parts.found.slice()
  missParts(game, 6)
  assert.equal(game.dialog, 'partsLost')
  const { view } = hintView()
  view.paint(game, Date.now())
  assert.ok(!view.buttons.some(b => b.id === 'reward'))
  videos[0].Load()
  assert.equal(videos[0].shown, 0)
  view.paint(game, Date.now())
  assert.deepEqual(view.buttons.map(b => b.id).sort(), ['home', 'levels', 'reward'])
  for (const [i, b] of view.buttons.entries()) {
    assert.ok(b.y - b.h / 2 >= 62 && b.y + b.h / 2 <= 568)
    for (const other of view.buttons.slice(0, i)) {
      assert.ok(Math.abs(other.x - b.x) >= (other.w + b.w) / 2 ||
        Math.abs(other.y - b.y) >= (other.h + b.h) / 2)
    }
  }
  const early = game.action('reward')
  let previous = videos[0].Close
  previous({ isEnded: false })
  await early
  assert.equal(game.dialog, 'partsLost')
  assert.equal(game.parts.hearts, 0)
  for (let round = 1; round <= 3; round++) {
    advance(3000)
    game.tick(Date.now())
    const ad = videos[round]
    assert.ok(ad, '第 ' + round + ' 次复活应重新准备激励视频')
    ad.Load()
    assert.equal(ad.shown, 0)
    const watching = game.action('reward')
    game.action('reward')
    game.action('restart')
    assert.equal(ad.shown, 1)
    view.paint(game, Date.now())
    assert.deepEqual(view.buttons, [])
    previous({ isEnded: true })
    assert.equal(game.parts.hearts, 0)
    previous = ad.Close
    previous({ isEnded: true })
    previous({ isEnded: true })
    await watching
    assert.equal(game.parts.hearts, 1)
    assert.equal(game.parts.mistake, false)
    assert.deepEqual(game.parts.cells, cells)
    assert.deepEqual(game.parts.found, found)
    assert.equal(game.dialog, null)
    assert.equal(game.goals.tickets, 0)
    assert.equal(game.metrics.summary().earned_partsLost, round)
    assert.equal(restore().parts.hearts, 1)
    missParts(game)
    assert.equal(game.parts.hearts, 1)
    missParts(game)
    assert.equal(game.dialog, 'partsLost')
    assert.equal(game.parts.hearts, 0)
  }
  videos[4].Error({ errCode: 1004 })
  assert.equal(game.rewardAvailable, false)
  view.paint(game, Date.now())
  assert.deepEqual(view.buttons.map(b => b.id).sort(), ['home', 'levels'])
  game.action('restart')
  assert.equal(game.parts.hearts, 0)
})

test('普通复活无填充时冷却后可主动补载，补载本身不播放也不送心', async t => {
  const { game, advance, videos, ads } = hintGame(t)
  const { view } = hintView()
  game.enterParts(0)
  missParts(game, 6)
  videos[0].Error({ errCode: 1004 })
  advance(59999)
  game.action('retryVideo')
  assert.equal(videos.length, 1)
  assert.equal(game.reviveRetryIn, 1)
  advance(1)
  view.paint(game, Date.now())
  assert.ok(view.buttons.some(b => b.id === 'retryVideo'))
  game.action('retryVideo')
  game.action('retryVideo')
  assert.equal(videos.length, 2)
  videos[1].Load()
  assert.equal(videos[1].shown, 0)
  assert.equal(game.parts.hearts, 0)
  ads.trim()
  assert.equal(game.reviveRetryIn, 0)
  game.action('retryVideo')
  videos[2].Load()
  const watching = game.action('reward')
  videos[2].Close({ isEnded: true })
  await watching
  assert.equal(game.parts.hearts, 1)
})

test('提示面板在无填充时可退出，广告确认和取消在小屏上分开，失败不消耗星级', async t => {
  const { game, videos, advance } = hintGame(t)
  const { view, labels } = hintView()
  game.enterParts(5)
  game.action('hint')
  game.action('restart')
  game.action('hint')
  view.paint(game, Date.now())
  assert.ok(labels.includes('正在获取广告'))
  videos[0].Error({ errCode: 1004 })
  view.paint(game, Date.now())
  assert.ok(labels.includes('广告暂不可用，请稍后再试'))
  assert.ok(!view.buttons.some(b => b.id === 'reward'))
  game.action('close')
  assert.equal(game.parts.helped, false)
  advance(61000)
  game.action('hint')
  videos[1].Load()
  view.paint(game, Date.now())
  assert.ok(labels.includes('看完广告领 1 次提示'))
  const ad = view.buttons.find(b => b.id === 'reward')
  const back = view.buttons.find(b => b.id === 'close' && b.y > ad.y)
  assert.ok(ad.y + ad.h / 2 < back.y - back.h / 2)
  assert.ok(back.y + back.h / 2 < 568)
  videos[1].show = () => Promise.reject(Error('offline'))
  await game.action('reward')
  assert.equal(game.pendingAd, false)
  assert.equal(game.hintsLeft, 0)
  game.action('close')
  assert.equal(game.parts.helped, false)
})

test('项目配置仅接激励视频，首页不请求，三个场景共用同一广告位且仅点击后播放', async t => {
  const config = require('../js/adConfig')
  const { ads, videos, popups, advance } = setup(t, config)
  const game = new Game({ ads, load() {}, save() {}, play() {} })
  game.goHome()
  ads.visibility(false)
  assert.equal(videos.length, 0)
  if (!config.rewardedVideoId) {
    ads.prepare()
    assert.equal(videos.length, 0)
    return
  }
  async function watch() {
    const ad = videos.at(-1)
    assert.equal(ad.options.adUnitId, config.rewardedVideoId)
    assert.equal(game.rewardAvailable, false)
    ad.Load()
    assert.equal(game.rewardAvailable, true)
    assert.equal(ad.shown, 0)
    const attempt = game.action('reward')
    game.action('reward')
    assert.equal(ad.shown, 1)
    await Promise.resolve()
    const close = ad.Close
    close({ isEnded: true })
    close({ isEnded: true })
    await attempt
    assert.equal(game.pendingAd, false)
    assert.ok(ad.destroyed)
  }
  game.action('daily')
  await watch()
  assert.equal(game.goals.tickets, 1)
  game.action('close')
  game.action('quiz')
  for (let i = 0; i < 3; i++) {
    game.action('answer:' + game.quiz.current.correct)
    game.action('quizNext')
  }
  assert.equal(game.wardrobe.stamps, 1)
  await watch()
  assert.equal(game.wardrobe.stamps, 2)
  assert.equal(game.rewardAvailable, false)
  game.action('close')
  game.action('sprintHome')
  if (game.tutorial) game.action('skipTutorial')
  advance(60000)
  game.tick(Date.now())
  assert.equal(game.dialog, 'sprintLost')
  await watch()
  assert.equal(game.dialog, 'sprintPause')
  assert.equal(game.left, 15000)
  assert.equal(game.goals.tickets, 2)
  assert.equal(videos.length, 3)
  if (!config.interstitialId) {
    await settle(ads, 5)
    assert.equal(popups.length, 0)
  }
})

test('同一任务面板内早退可重试，展示异常冷却后只加载，超时和迟到回调不发券', async t => {
  const { ads, videos, tick } = timedVideo(t)
  const game = new Game({ ads, load() {}, save() {}, play() {} })
  game.goHome()
  game.action('daily')
  videos[0].Load()
  const first = game.action('reward')
  const stale = videos[0].Close
  stale({ isEnded: false })
  await first
  assert.equal(game.goals.tickets, 0)
  assert.equal(game.dialog, 'daily')
  videos[1].Load()
  assert.equal(videos[1].shown, 0)
  videos[1].show = () => Promise.reject(Error('offline'))
  await game.action('reward')
  assert.equal(game.pendingAd, false)
  assert.equal(game.rewardAvailable, false)
  tick(60000)
  videos[2].Load()
  assert.equal(videos[2].shown, 0)
  const attempt = game.action('reward')
  await Promise.resolve()
  tick(180000)
  await attempt
  stale({ isEnded: true })
  assert.equal(game.goals.tickets, 0)
  assert.equal(game.pendingAd, false)
  game.action('close')
  assert.equal(game.dialog, null)
})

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

test('离开任务页取消延后补载，回前台不在首页请求视频，再进任务页正常准备', t => {
  const { ads, videos, tick } = timedVideo(t)
  const { platform } = hintView().view
  const app = start({ ...platform, ads, load() {}, save() {}, play() {}, reducedMotion: true })
  t.after(() => app.visibility(true))
  const d = homeLayout(platform.screen)
  const tap = (x, y) => { app.down(x, y); app.up(x, y) }
  const panel = (x, y) => tap(d.w / 2 + x * d.panelScale,
    (d.h + d.top - d.bottom) / 2 + (y - 270) * d.panelScale)
  const daily = () => {
    tap(d.w / 2 + 140 * d.scale, d.start + d.tools * d.scale)
    panel(90, 226)
  }
  daily()
  videos[0].Error({ errCode: 1004 })
  panel(174, 40)
  daily()
  panel(174, 40)
  tick(61000)
  assert.equal(videos.length, 1)
  ads.visibility(true)
  app.visibility(true)
  ads.visibility(false)
  app.visibility(false)
  assert.equal(videos.length, 1)
  daily()
  assert.equal(videos.length, 2)
  assert.equal(videos[1].shown, 0)
  panel(174, 40)
  tick(5000)
  assert.equal(videos[1].load.mock.callCount(), 0)
  assert.ok(videos[1].destroyed)
})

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
