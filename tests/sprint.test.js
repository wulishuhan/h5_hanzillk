const test = require('node:test')
const assert = require('node:assert/strict')
const { Game } = require('../js/game')
const { View } = require('../js/view')
const { lessons, recipes } = require('../js/parts')

function run(t, index = 0) {
  let now = 10000
  t.mock.method(Date, 'now', () => now)
  let data
  const platform = { openParts: true, play() {}, load: () => structuredClone(data), save(v) { data = structuredClone(v) } }
  const g = new Game(platform)
  g.action('level:' + index)
  g.action('sprintIntro')
  assert.equal(g.started, null)
  g.action('startSprint')
  function match(word) {
    const [a, b] = recipes.get(word)
    g.pairParts(g.parts.cells.indexOf(a), g.parts.cells.lastIndexOf(b))
  }
  return { g, match, platform, advance(ms) { now += ms; g.tick(now) } }
}

test('限时拼字仅错误组合扣心，重复藏字不叠加时间，重试满心', t => {
  const { g, match } = run(t)
  assert.equal(g.left, 60000)
  g.pairParts(0, 0)
  g.pairParts(0, 0)
  match('晴')
  match('晴')
  assert.equal(g.left, 60000)
  assert.equal(g.sprint.hearts, 3)
  for (let i = 2; i >= 0; i--) {
    g.pairParts(0, 1)
    assert.equal(g.sprint.hearts, i)
  }
  assert.equal(g.dialog, 'sprintLost')
  g.action('revive')
  assert.equal(g.dialog, 'sprintLost')
  g.action('retrySprint')
  assert.equal(g.sprint.hearts, 3)
  assert.equal(g.left, 60000)
  assert.deepEqual(g.parts.found, [])
})

test('切后台和手动暂停冻结倒计时，超时只可用一次券', t => {
  const { g, advance, platform, match } = run(t)
  g.goals.grant(2)
  match('清')
  advance(2000)
  g.setHidden(true)
  advance(120000)
  g.setHidden(false)
  assert.equal(g.dialog, 'sprintPause')
  g.action('continueSprint')
  g.action('pause')
  advance(20000)
  assert.equal(g.left, 58000)
  g.action('continueSprint')
  advance(58000)
  assert.equal(g.dialog, 'sprintLost')
  g.action('revive')
  g.action('revive')
  assert.equal(g.left, 15000)
  assert.equal(platform.load().goals.tickets, 1)
  assert.equal(g.parts.count, 1)
  advance(15000)
  g.action('revive')
  assert.equal(g.dialog, 'sprintLost')
  assert.equal(g.goals.tickets, 1)
})

test('第十关缺藏字时续玩保留进度，额外提示仅一次，找齐才结算', t => {
  const { g, advance, match } = run(t, 9)
  const level = g.parts.poem
  for (const ch of [...level.unlocks, ...level.targets, level.bonus[0]]) match(ch)
  assert.equal(g.parts.bonusLeft, 1)
  g.action('sprintHint')
  assert.ok(!g.hint)
  g.goals.grant(1)
  advance(60000)
  assert.equal(g.dialog, 'sprintLost')
  g.action('revive')
  assert.equal(g.left, 15000)
  assert.equal(g.parts.remaining, 1)
  g.action('sprintHint')
  assert.equal(g.sprint.hintAvailable, false)
  g.pairParts(...g.hint)
  advance(900)
  assert.equal(g.dialog, 'sprintWon')
  g.action('nextSprint')
  assert.equal(g.parts.index, 10)
  assert.ok(!g.sprint.hintAvailable)
})

test('普通局中途进挑战，最后一毫秒通关、连闯、退出保留普通进度和独立纪录', t => {
  const { g, platform, advance, match } = run(t)
  g.action('pause')
  g.action('exitSprint')
  match('明')
  const normal = platform.load().parts.rounds
  g.action('sprintIntro')
  g.action('startSprint')
  assert.equal(g.parts.count, 0)
  advance(59999)
  for (const w of g.parts.poem.targets) match(w)
  advance(2000)
  assert.equal(g.dialog, 'sprintWon')
  g.action('nextSprint')
  assert.equal(g.parts.index, 1)
  assert.equal(g.left, 60000)
  g.action('pause')
  g.action('exitSprint')
  assert.deepEqual(g.parts.found, ['明'])
  assert.deepEqual(platform.load().parts.rounds, normal)
  assert.equal(new Game(platform).data.parts.times[0], 59999)
})

test('限时拼字所有关卡可解，锁定部件不扣心，末关不会越界', t => {
  const { g, advance, match } = run(t)
  for (const [i, level] of lessons.entries()) {
    assert.equal(g.parts.index, i)
    if (level.unlocks.length) g.pairParts(g.parts.cells.indexOf(level.unlocks[0]), 0)
    for (const ch of [...level.unlocks, ...level.targets]) match(ch)
    if (level.quota) {
      assert.equal(g.complete, false)
      for (const word of level.bonus.slice(0, level.quota)) match(word)
    }
    advance(900)
    assert.equal(g.dialog, 'sprintWon')
    assert.equal(g.sprint.hearts, 3)
    g.action('nextSprint')
  }
  assert.equal(g.parts.index, lessons.length - 1)
})

test('小屏挑战入口、暂停、复活与结算按钮可点且不露出常规提示', t => {
  const { g, match, advance } = run(t)
  const ctx = new Proxy({}, { get(_, key) { return key === 'createLinearGradient' || key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {} } })
  const v = new View({ screen: { width: 320, height: 568, top: 62, bottom: 16, ratio: 1 },
    canvas: {getContext: () => ctx}, images: {}, fonts: {} })
  function buttons() {
    v.paint(g, Date.now())
    for (const b of v.buttons) assert.equal(v.buttonAt(b.x, b.y), b.id)
    return v.buttons.map(b => b.id)
  }
  assert.deepEqual(buttons().sort(), ['pause', 'shuffle', 'sound'])
  g.action('pause')
  assert.ok(buttons().includes('continueSprint'))
  g.action('exitSprint')
  assert.ok(buttons().includes('sprintIntro'))
  g.action('sprintIntro')
  assert.ok(buttons().includes('startSprint'))
  g.action('startSprint')
  g.goals.grant(1)
  for (let n = 0; n < 3; n++) g.pairParts(0, 1)
  assert.ok(buttons().includes('revive'))
  g.action('revive')
  assert.equal(g.sprint.hearts, 1)
  for (const w of g.parts.poem.targets) match(w)
  advance(1000)
  assert.ok(buttons().includes('nextSprint'))
})

test('首页限时模式直接进入60秒挑战，连闯进度独立保存，普通拼字可继续', t => {
  const { g, match, platform, advance } = run(t)
  g.action('pause')
  g.action('exitSprint')
  match('明')
  g.action('home')
  g.action('sprintHome')
  assert.equal(g.dialog, null)
  assert.equal(g.left, 60000)
  for (const ch of g.parts.poem.targets) match(ch)
  advance(1000)
  const next = new Game(platform)
  next.goHome()
  next.action('sprintHome')
  assert.equal(next.parts.index, 1)
  assert.equal(next.left, 60000)
  next.action('pause')
  next.action('exitSprint')
  next.action('home')
  next.action('normalHome')
  assert.ok(!next.sprint)
  assert.deepEqual(next.parts.found, ['明'])
  assert.equal(next.parts.index, 0)
})

test('超时续玩仅完整观看后生效，切后台、连点和再用券不会多发奖励', async t => {
  const { g, advance, platform, match } = run(t)
  let calls = 0
  let close
  platform.ads = { canReward: () => true, reward() {
    calls++
    return new Promise(resolve => { close = resolve })
  }}
  g.goals.grant(1)
  match('清')
  advance(60000)
  assert.equal(g.rewardAvailable, true)
  const skipped = g.action('reward')
  g.action('reward')
  g.action('revive')
  assert.equal(calls, 1)
  close('skipped')
  await skipped
  assert.equal(g.dialog, 'sprintLost')
  assert.equal(g.left, 0)
  const earned = g.action('reward')
  g.setHidden(true)
  close('earned')
  await earned
  g.setHidden(false)
  advance(40000)
  assert.equal(g.dialog, 'sprintPause')
  assert.equal(g.left, 15000)
  assert.deepEqual(g.parts.found, ['清'])
  g.action('continueSprint')
  advance(15000)
  assert.equal(g.dialog, 'sprintLost')
  assert.equal(g.rewardAvailable, false)
  g.action('revive')
  g.action('reward')
  assert.equal(g.goals.tickets, 1)
  assert.equal(calls, 2)
  assert.equal(g.metrics.summary().earned_sprintLost, 1)
  assert.equal(g.metrics.summary().skipped_sprintLost, 1)
})

test('真实触摸路径可从首页开局、超时、点击视频并恢复，重复渲染不重复计数', async t => {
  let now = 10000
  t.mock.method(Date, 'now', () => now)
  const start = require('../js/app')
  const { homeLayout, layout } = require('../js/layout')
  const screen = { width: 390, height: 844, top: 88, bottom: 34, ratio: 1 }
  const gradient = () => ({ addColorStop() {} })
  const labels = []
  const ctx = new Proxy({ createLinearGradient: gradient, createRadialGradient: gradient,
    fillText(label) { labels.push(label) } },
    { get: (obj, key) => obj[key] || (() => {}) })
  let saved
  let watches = 0
  const app = start({ screen, fonts: {}, images: {}, play() {}, load() {},
    save(data) { saved = structuredClone(data) }, canvas: { getContext: () => ctx },
    ads: { canReward: () => true, reward() { watches++; return Promise.resolve('earned') } } })
  t.after(() => app.visibility(true))
  const tap = (x, y) => { app.down(x, y); app.up(x, y) }
  const h = homeLayout(screen)
  const d = layout(screen, lessons[0])
  const panel = (x, y) => tap(d.w / 2 + x * d.panelScale, (d.h + d.top - d.bottom) / 2 + (y - 270) * d.panelScale)
  tap(h.w / 2 + 111 * h.scale, h.start + h.play * h.scale)
  tap(d.w - d.margin - 36 * d.nav, d.navY)
  now += 60000
  app.render()
  app.render()
  assert.equal(saved.metrics.days[0].visible_sprintLost, 1)
  assert.ok(labels.includes('保留进度，加 15 秒'))
  assert.ok(labels.includes('看完广告续玩'))
  assert.ok(labels.includes('免费重试'))
  assert.equal(watches, 0)
  panel(0, 388)
  await Promise.resolve()
  assert.equal(watches, 1)
  assert.equal(saved.metrics.days[0].earned_sprintLost, 1)
  panel(88, 474)
  now += 15000
  app.render()
  panel(88, 474)
  assert.equal(saved.metrics.days[0].start_sprint, 2)
})

test('限时关间展示失败仍能进入下一关，后台不偷跑时间', async t => {
  const { g, platform, advance, match } = run(t)
  let calls = 0
  platform.ads = { settlement: async () => { calls++; throw Error('offline') } }
  for (const ch of g.parts.poem.targets) match(ch)
  advance(1000)
  const next = g.action('nextSprint')
  g.action('nextSprint')
  g.setHidden(true)
  await next
  g.setHidden(false)
  assert.equal(calls, 1)
  assert.equal(g.parts.index, 1)
  assert.equal(g.dialog, 'sprintPause')
  assert.equal(g.left, 60000)
})
