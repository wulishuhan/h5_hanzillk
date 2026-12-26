const test = require('node:test')
const assert = require('node:assert/strict')
const { Game } = require('../js/game')
const { DailyPuzzle } = require('../js/dailyPuzzle')
const { features, fromQuiz } = require('../js/wechat')
const start = require('../js/app')
const { homeLayout } = require('../js/layout')

function store(extra = {}) {
  let state
  return { load: () => state, save(data) { state = JSON.parse(JSON.stringify(data)) }, play() {}, ...extra }
}

function solve(game, wrong = false) {
  game.action('quiz')
  for (let i = 0; i < 3; i++) {
    game.action('answer:' + ((game.quiz.current.correct + Number(wrong)) % 4))
    game.action('quizNext')
  }
  assert.equal(game.quiz.finished, true)
}

test('首答自动集印，十二天可免费解锁所有配色，复习不改变首答成绩或重复发奖', t => {
  let now = new Date(2026, 11, 20, 10).getTime()
  t.mock.method(Date, 'now', () => now)
  const local = store({ads: { canReward: () => true }})
  const g = new Game(local)
  g.goHome()
  g.action('skins')
  g.action('skin:4')
  assert.equal(g.wardrobe.index, 0)
  for (let day = 1; day <= 12; day++) {
    solve(g, true)
    assert.equal(g.quiz.streak, day)
    assert.equal(g.wardrobe.stamps, day)
    assert.equal(g.rewardAvailable, day < 12)
    g.action('quizReplay')
    solve(g)
    assert.equal(g.quiz.firstScore, 0)
    assert.equal(g.quiz.score, 3)
    assert.equal(g.goals.tickets, day)
    assert.equal(g.wardrobe.stamps, day)
    g.action('close')
    now += 86400000
  }
  g.action('skins')
  g.action('skin:4')
  const restored = new Game(local)
  assert.equal(restored.wardrobe.style.name, '鎏金')
  assert.equal(restored.wardrobe.stamps, 12)
  assert.equal(restored.goals.tickets, 12)
})

test('三题结算只允许当日一次额外集印，跨午夜关闭归原日，早退与异常都不发奖', async t => {
  let now = new Date(2026, 11, 20, 23, 59, 55).getTime()
  t.mock.method(Date, 'now', () => now)
  let finish
  let shows = 0
  const local = store({ads: {canReward: () => true, reward() {
    shows++
    return new Promise(resolve => { finish = resolve })
  }}})
  const game = new Game(local)
  game.goHome()
  game.action('quiz')
  await game.action('reward')
  assert.equal(shows, 0)
  solve(game)
  const today = game.quiz.day
  for (const status of ['skipped', 'unavailable']) {
    const attempt = game.action('reward')
    finish(status)
    await attempt
    assert.equal(game.wardrobe.stamps, 1)
    now += 1800
    game.tick(now)
  }
  const attempt = game.action('reward')
  game.action('close')
  game.action('reward')
  assert.equal(game.dialog, 'quiz')
  assert.equal(shows, 3)
  game.setHidden(true)
  now += 12000
  game.setHidden(false)
  finish('earned')
  await attempt
  assert.equal(game.wardrobe.bonusDay, today)
  assert.equal(game.wardrobe.stamps, 2)
  game.tick(now)
  assert.equal(game.quiz.day, today + 1)
  assert.equal(game.quiz.done, false)
  solve(game)
  const again = game.action('reward')
  finish('earned')
  await again
  const restored = new Game(local)
  restored.goHome()
  restored.action('quiz')
  await restored.action('reward')
  assert.equal(shows, 4)
  assert.equal(restored.goals.tickets, 2)
  assert.equal(restored.wardrobe.stamps, 4)
  const totals = restored.metrics.summary()
  assert.equal(totals.finish_daily, 2)
  assert.equal(totals.click_quiz, 4)
  assert.equal(totals.skipped_quiz, 1)
  assert.equal(totals.unavailable_quiz, 1)
  assert.equal(totals.earned_quiz, 2)
})

test('微信分享入口仅主动点击拉起，题卡与邀请不含玩家数据，无 SDK 和统计未启用时可正常运行', () => {
  const events = []
  const shared = []
  const wx = {
    shareAppMessage(value) { shared.push(value) },
    reportEvent(...args) { events.push(args) }
  }
  assert.deepEqual(features({}, {}, {}, {}), {})
  assert.equal(features(wx, {}, {}, {}).report, undefined)
  const api = store(features(wx, {metricsEventId: 'poetry_event'}, {}, {}))
  const game = new Game(api)
  game.goHome()
  solve(game)
  assert.equal(shared.length, 0)
  assert.deepEqual(events, [
    ['poetry_event', {action: 'launch', scene: 'game'}],
    ['poetry_event', {action: 'start', scene: 'daily'}],
    ['poetry_event', {action: 'finish', scene: 'daily'}]
  ])
  game.action('shareQuiz')
  assert.match(shared[0].title, /^诗词连连字 · 每日三题/)
  assert.equal(shared[0].query, 'from=poetry_quiz')
  assert.equal(shared[0].imageUrl, 'assets/wide.jpg')
  assert.equal(game.wardrobe.stamps, 1)
  assert.equal(fromQuiz({query: {from: 'poetry_quiz'}}), true)
  assert.equal(fromQuiz({query: {from: 'other'}}), false)
  assert.equal(fromQuiz(undefined), false)
})

test('收到邀请只在首页进入每日三题，视频按钮可见时才计一次，重复重绘不计数', async t => {
  let ready = false
  let shows = 0
  const screen = {width: 375, height: 720, top: 60, bottom: 24, ratio: 2}
  const gradient = () => ({addColorStop() {}})
  const ctx = new Proxy({createLinearGradient: gradient, createRadialGradient: gradient}, {
    get: (obj, key) => obj[key] || (() => {})
  })
  const api = store({canvas: {getContext: () => ctx}, images: {}, fonts: {}, screen,
    report() { throw Error('offline') },
    ads: {canReward: () => ready, reward() { shows++; return Promise.resolve('earned') }}
  })
  const app = start(api)
  t.after(() => app.visibility(true))
  const d = homeLayout(screen)
  const tap = (x, y) => {
    const left = d.w / 2 + x * d.panelScale
    const top = (d.h + d.top - d.bottom) / 2 + (y - 270) * d.panelScale
    app.down(left, top)
    app.up(left, top)
  }
  app.openQuiz()
  app.openQuiz()
  const quiz = new DailyPuzzle(api.load().dailyPuzzle)
  for (const q of quiz.questions) {
    tap((q.correct - 1.5) * 88, 386)
    tap(0, 479)
  }
  const today = () => api.load().metrics.days[0]
  assert.equal(today().visible_quiz, undefined)
  ready = true
  app.render()
  app.render()
  assert.equal(today().visible_quiz, 1)
  assert.equal(shows, 0)
  tap(0, 404)
  tap(0, 404)
  await Promise.resolve()
  app.render()
  assert.equal(shows, 1)
  assert.equal(today().click_quiz, 1)
  assert.equal(today().earned_quiz, 1)
  assert.equal(today().start_daily, 1)
  assert.equal(api.load().wardrobe.stamps, 2)
})
