const test = require('node:test')
const assert = require('node:assert/strict')
const { Game } = require('../js/game')
const { homeLayout } = require('../js/layout')
const { View } = require('../js/view')
const { lessons } = require('../js/parts')
const start = require('../js/app')

function platform(ads) {
  let saved
  return { ads, play() {}, load: () => saved, save(value) { saved = structuredClone(value) } }
}

function solve(game) {
  const line = game.trial ? game.trial.target : game.puzzle.remaining[0]
  for (const cell of game.puzzle.routes[line]) game.select(cell, true)
  game.submit()
  game.tick(Date.now() + 800)
}

test('经典闯关副入口暂停计时，续玩保留原盘，完成后推荐下一首', t => {
  let now = 2000
  t.mock.method(Date, 'now', () => now)
  const g = new Game(platform())
  g.goHome()
  assert.equal(g.destination('classic').resumed, false)
  g.select(0, false)
  assert.deepEqual(g.picked, [])
  g.action('mode:classic')
  solve(g)
  now += 12500
  g.action('home')
  const routes = g.puzzle.routes
  now += 50000
  g.setHidden(true)
  g.setHidden(false)
  assert.equal(g.elapsed, 12500)
  g.action('mode:classic')
  assert.equal(g.count, 1)
  assert.deepEqual(g.puzzle.routes, routes)
  while (!g.complete) solve(g)
  g.action('home')
  assert.equal(g.destination('classic').index, 1)
  assert.equal(g.destination('classic').resumed, true)
  g.action('mode:classic')
  assert.equal(g.poem.title, '静夜思')
})

test('首页主按钮和部件牌始终进入拼字，经典存档不干扰续玩和选关', () => {
  const store = platform()
  const g = new Game(store)
  g.goHome()
  g.action('resume')
  assert.equal(g.mode, 'parts')
  g.pairParts(0, 6)
  g.action('home')
  g.action('mode:classic')
  solve(g)
  g.action('home')
  const restored = new Game(store)
  restored.goHome()
  restored.action('resume')
  assert.deepEqual(restored.parts.found, ['清'])
  restored.action('home')
  restored.action('partsLevels')
  assert.equal(restored.dialog, 'levels')
  assert.equal(restored.mode, 'parts')
  restored.action('level:7')
  restored.action('home')
  restored.action('partsLevels')
  assert.equal(restored.page, 1)
  restored.action('close')
  restored.action('home')
  restored.action('mode:classic')
  assert.equal(restored.count, 1)
})

test('首页任务可免费领取，跨模式持久化，拼字进度单独恢复', () => {
  const store = platform()
  const g = new Game(store)
  g.goHome()
  g.action('daily')
  assert.equal(g.rewardAvailable, false)
  g.action('mode:parts')
  for (const pair of [[0,6],[1,6],[6,7],[6,3],[0,2]]) g.pairParts(...pair)
  g.action('home')
  g.action('daily')
  assert.equal(g.goals.ready, 2)
  g.action('claim:bonus')
  g.action('claim:part')
  g.action('claim:part')
  assert.equal(g.goals.tickets, 2)
  assert.equal(g.goals.ready, 0)
  const restored = new Game(store)
  restored.goHome()
  restored.action('resume')
  assert.equal(restored.goals.tickets, 2)
  assert.equal(restored.mode, 'parts')
  assert.equal(restored.parts.hiddenCount, 4)
  restored.pairParts(5, 1)
  restored.pairParts(4, 2)
  restored.tick(Date.now() + 800)
  restored.action('home')
  assert.equal(restored.destination().index, 1)
  restored.action('medals')
  restored.action('claim:star')
  assert.equal(restored.goals.tickets, 4)
})

test('用券局与普通局分别计时、记分，取消使用后再次挑战不扣券', t => {
  let now = 20000
  t.mock.method(Date, 'now', () => now)
  const store = platform()
  const g = new Game(store)
  g.goals.grant(2)
  g.goHome()
  g.action('mode:pair')
  g.action('toggleTicket')
  g.action('start')
  assert.equal(g.limit, 75000)
  now += 60001
  solve(g)
  assert.equal(g.complete, false)
  now += 14999
  g.tick(now)
  assert.equal(g.data.extended.pair, 100)
  assert.equal(g.data.high.pair, 0)
  g.action('again')
  assert.equal(g.limit, 60000)
  g.action('mode:flower')
  g.action('toggleTicket')
  g.action('close')
  solve(g)
  solve(g)
  g.action('pause')
  g.action('end')
  g.action('again')
  assert.equal(g.limit, 60000)
  assert.equal(g.goals.tickets, 1)
  g.action('home')
  assert.equal(g.dialog, 'leave')
  g.action('confirmHome')
  const restored = new Game(store)
  assert.equal(restored.data.extended.pair, 100)
  assert.equal(restored.data.high.pair, 225)
  assert.equal(restored.goals.tickets, 1)
})

test('只有通关后的下一关才触发插屏机会，双击和广告失败不会连跳', async () => {
  let calls = 0
  let fail
  const g = new Game(platform({
    settlement() {
      calls++
      return new Promise((resolve, reject) => { fail = reject })
    }
  }))
  g.goHome()
  g.action('mode:classic')
  while (!g.complete) solve(g)
  assert.equal(calls, 0)
  const pending = g.action('next')
  g.action('next')
  g.action('home')
  assert.equal(calls, 1)
  assert.equal(g.data.level, 0)
  fail(Error('no fill'))
  await pending
  assert.equal(g.data.level, 1)
  assert.equal(g.pendingAd, false)
  g.action('mode:parts')
  for (const pair of [[0,6],[1,5],[4,2]]) g.pairParts(...pair)
  g.tick(Date.now() + 800)
  const other = g.action('next')
  fail(Error('unavailable'))
  await other
  assert.equal(g.parts.index, 1)
  assert.equal(calls, 2)
})

test('首页在小屏、微信胶囊、平板和横屏下保留操作安全区', () => {
  const g = new Game(platform())
  g.goHome()
  for (const [width, height, top, bottom] of [[320,568,62,0],[390,844,88,34],[430,932,96,34],[658,838,0,0],[1366,768,0,0]]) {
    const d = homeLayout({ width,height,top,bottom })
    assert.ok(d.start >= top - 0.01)
    assert.ok(d.start + (d.tools + 50) * d.scale <= height - bottom)
    assert.ok(d.scale * 464 < width)
    assert.ok(d.quiz - 38 > d.play + 80)
    assert.ok(d.modes - 55 > d.quiz + 38)
    const labels = []
    const ctx = new Proxy({
      createLinearGradient: () => ({addColorStop() {}}),
      createRadialGradient: () => ({addColorStop() {}}),
      fillText(label) { labels.push(label) }
    }, {get: (obj, key) => obj[key] || (() => {})})
    const view = new View({
      screen: {width, height, top, bottom, ratio: 1}, canvas: {getContext: () => ctx},
      images: {}, fonts: {}, reducedMotion: true
    })
    view.paint(g, Date.now())
    for (const label of ['氵', '青', '清', '60秒拼字', '拼字选关', '第 1 / ' + lessons.length + ' 关  《清明》']) {
      assert.ok(labels.includes(label), label)
    }
    const at = (x, y) => view.buttonAt(width / 2 + x * d.scale, d.start + y * d.scale)
    assert.equal(at(0, d.play), 'sprintHome')
    assert.equal(at(-143, d.tiles), 'sprintHome')
    assert.equal(at(-119, d.modes), 'partsLevels')
    assert.equal(at(119, d.modes), 'mode:classic')
    assert.equal(at(-119, d.modes + 119), 'mode:pair')
    assert.equal(at(119, d.modes + 119), 'mode:flower')
    view.buttons.forEach((b, i) => {
      assert.equal(view.buttonAt(b.x, b.y), b.id)
      for (const a of view.buttons.slice(0, i)) {
        assert.ok(Math.abs(a.x - b.x) > (a.w + b.w) / 2 || Math.abs(a.y - b.y) > (a.h + b.h) / 2,
          a.id + ' 和 ' + b.id + ' 不应重叠')
      }
    })
  }
})

test('任务弹窗不覆盖普通按钮，双击任务入口不会播放广告，回到前台仍能读到结果', async t => {
  let now = 5000
  t.mock.method(Date, 'now', () => now)
  let ready = false
  let close
  let watched = 0
  const api = platform({
    canReward: () => ready,
    reward() {
      watched++
      return new Promise(resolve => { close = resolve })
    }
  })
  const labels = []
  const context = new Proxy({
    createLinearGradient: () => ({addColorStop() {}}),
    createRadialGradient: () => ({addColorStop() {}}),
    fillText(str) { labels.push(str) }
  }, { get(obj, key) { return obj[key] || (() => {}) } })
  const app = start({
    ...api, screen: {width: 1366, height: 768, ratio: 1}, canvas: {getContext: () => context},
    images: {}, fonts: {}, reducedMotion: true
  })
  t.after(() => app.visibility(true))
  function tap() { app.down(551, 668); app.up(551, 668) }
  tap()
  assert.ok(labels.includes('每日任务'))
  assert.ok(labels.includes('已领取  0 / 3'))
  ready = true
  app.render()
  assert.ok(labels.includes('看完广告领 1 张加时券'))
  now += 100
  tap()
  assert.equal(watched, 0)
  now += 500
  tap()
  assert.equal(watched, 1)
  app.visibility(true)
  close('earned')
  await Promise.resolve()
  now += 10000
  app.visibility(false)
  assert.equal(api.load().goals.tickets, 1)
  assert.ok(labels.includes('已获得 1 张加时券'))
})
