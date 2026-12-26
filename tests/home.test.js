const test = require('node:test')
const assert = require('node:assert/strict')
const { Game } = require('../js/game')
const { homeLayout } = require('../js/layout')
const { View } = require('../js/view')
const { tutorialLesson } = require('../js/parts')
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

test('普通拼字的续玩和选关不受经典存档干扰', () => {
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
    assert.ok(d.normalY - 51 > d.tiles + 64)
    assert.ok(d.sprintY - d.normalY > 110)
    assert.ok(d.tools - 55 > d.sprintY + 110)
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
    assert.equal(labels.slice(0, 10).filter((_, i) => i % 2 === 1).join(''), '诗词连连字')
    for (const label of ['氵', '青', '清', '普通模式', '限时模式', '第 1 关 · 不限时', '第 1 关 · 60 秒', '拼字选关', '每日三题', '新手引导', '更多']) {
      assert.ok(labels.includes(label), label)
    }
    const at = (x, y) => view.buttonAt(width / 2 + x * d.scale, d.start + y * d.scale)
    assert.ok(!at(100, 38))
    view.platform.openGameClub = () => assert.fail('绘制入口不应打开页面')
    view.paint(g, Date.now())
    assert.ok(labels.includes('游戏圈'))
    assert.equal(at(100, 38), 'gameClub')
    assert.equal(at(197, 38), 'sound')
    assert.equal(at(-149, 38), 'tutorial')
    for (const x of [-165, 0, 165]) {
      assert.equal(at(x, d.normalY), 'normalHome')
      assert.equal(at(x, d.sprintY), 'sprintHome')
      assert.ok(!at(x, (d.normalY + d.sprintY) / 2))
    }
    assert.ok(!at(-143, d.tiles))
    assert.equal(at(-140, d.tools), 'partsLevels')
    assert.equal(at(0, d.tools), 'quiz')
    assert.equal(at(140, d.tools), 'more')
    assert.ok(!labels.includes('经典闯关'))
    g.action('more')
    view.paint(g, Date.now())
    assert.ok(labels.includes('诗词连连字'))
    assert.ok(!view.buttons.some(b => b.id === 'gameClub'))
    for (const id of ['mode:classic','mode:pair','mode:flower','skins','medals','daily','profile','guide']) {
      assert.ok(view.buttons.some(b => b.id === id), id)
    }
    g.action('close')
    view.paint(g, Date.now())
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
  function tap(x, y) { app.down(x, y); app.up(x, y) }
  const d = homeLayout({width:1366, height:768})
  tap(d.w / 2 + 140 * d.scale, d.start + d.tools * d.scale)
  tap(d.w / 2 + 90 * d.panelScale, d.h / 2 - 44 * d.panelScale)
  assert.ok(labels.includes('每日任务'))
  assert.ok(labels.includes('已领取  0 / 3'))
  ready = true
  app.render()
  assert.ok(labels.includes('看完广告领 1 张加时券'))
  now += 100
  tap(d.w / 2 + 90 * d.panelScale, d.h / 2 - 44 * d.panelScale)
  assert.equal(watched, 0)
  now += 500
  tap(d.w / 2, d.h / 2 + 205 * d.panelScale)
  assert.equal(watched, 1)
  app.visibility(true)
  close('earned')
  await Promise.resolve()
  now += 10000
  app.visibility(false)
  assert.equal(api.load().goals.tickets, 1)
  assert.ok(labels.includes('已获得 1 张加时券'))
})

test('第一次进入用真实拖动和点选练习，误触和切后台不扣心，补齐三个字才开始计时', t => {
  const { layout } = require('../js/layout')
  let now = 1000
  t.mock.method(Date, 'now', () => now)
  const screen = {width: 390, height: 844, top: 88, bottom: 34, ratio: 1}
  const labels = []
  const gradient = () => ({addColorStop() {}})
  const ctx = new Proxy({createLinearGradient: gradient, createRadialGradient: gradient,
    fillText(label) { labels.push(label) }}, { get: (o,k) => o[k] || (() => {}) })
  const store = platform()
  const app = start({...store, images: {}, fonts: {}, screen, canvas: {getContext: () => ctx}})
  t.after(() => app.visibility(true))
  const tap = (x,y) => { app.down(x,y); app.up(x,y) }
  const h = homeLayout(screen)
  const d = layout(screen, tutorialLesson)
  const pos = i => [d.grid.x + (i % 4 + 0.5) * d.grid.dx, d.grid.y + (Math.floor(i / 4) + 0.5) * d.grid.dy]
  tap(h.w / 2, h.start + h.sprintY * h.scale)
  assert.ok(labels.includes('新手练习'))
  tap(...pos(2))
  assert.ok(labels.includes('试试两块金色的字牌'))
  app.visibility(true)
  now += 90000
  app.visibility(false)
  app.down(...pos(0))
  app.move(...pos(6))
  app.up(...pos(6))
  assert.ok(labels.includes('再点“日”和“月”'))
  for (const cell of [5,1,4,2]) tap(...pos(cell))
  now += 1000
  app.render()
  assert.ok(labels.includes('开始 60 秒挑战'))
  assert.equal(store.load().tutorialDone, true)
  assert.equal(store.load().metrics.days[0].start_sprint, undefined)
  assert.equal(store.load().goals.part, 0)
  tap(d.w / 2, d.start + d.actionsY * d.scale)
  assert.equal(store.load().metrics.days[0].start_sprint, 1)
  assert.ok(labels.includes('60 秒'))
  assert.deepEqual(store.load().parts.rounds, [])
})

test('跳过、重看和退出引导保留普通存档，老玩家不强制练习', () => {
  const store = platform()
  const g = new Game(store)
  g.goHome()
  g.action('normalHome')
  assert.ok(g.tutorial)
  g.action('skipTutorial')
  assert.equal(g.dialog, null)
  assert.ok(!g.sprint)
  g.pairParts(0,6)
  const before = structuredClone(store.load().parts)
  g.action('home')
  g.action('tutorial')
  g.pairParts(6,0)
  g.action('home')
  assert.deepEqual(store.load().parts, before)
  const old = store.load()
  delete old.tutorialDone
  store.save(old)
  const restored = new Game(store)
  restored.goHome()
  restored.action('normalHome')
  assert.equal(restored.dialog, null)
  assert.ok(!restored.tutorial)
  assert.deepEqual(restored.parts.found, ['清'])
})

test('新手练习完成后进入所选模式，单独重看引导后返回首页', () => {
  for (const target of ['normalHome', 'sprintHome', 'tutorial']) {
    const g = new Game(platform())
    g.goHome()
    g.action(target)
    assert.equal(g.tutorial, target)
    for (const [a,b] of [[0,6],[1,5],[4,2]]) g.pairParts(a,b)
    g.action('finishTutorial')
    assert.equal(g.home, target === 'tutorial')
    assert.equal(!!g.sprint, target === 'sprintHome')
    assert.equal(g.started !== null, target === 'sprintHome')
    assert.equal(g.needsTutorial, false)
    if (!g.home) assert.equal(g.parts.count, 0)
  }
})
