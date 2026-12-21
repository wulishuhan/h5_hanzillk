const test = require('node:test')
const assert = require('node:assert/strict')
const { Metrics } = require('../js/metrics')

const local = (day, hour = 12) => new Date(2026, 2, day, hour).getTime()
const noon = () => local(8)

test('旧存档和无广告配置都能单独统计五种玩法，读档不自动增加次数', () => {
  const stats = new Metrics(undefined, noon)
  assert.deepEqual(stats.save(), { days: [] })
  stats.record('launch')
  for (const mode of ['classic', 'parts', 'pair', 'flower', 'daily']) {
    assert.equal(stats.record('start', mode), true)
    assert.equal(stats.record('finish', mode), true)
  }
  stats.record('start', 'parts')
  const saved = stats.save()
  assert.deepEqual(saved.days, [{
    date: '2026-03-08', launch: 1,
    start_classic: 1, finish_classic: 1, start_parts: 2, finish_parts: 1,
    start_pair: 1, finish_pair: 1, start_flower: 1, finish_flower: 1,
    start_daily: 1, finish_daily: 1
  }])
  const restored = new Metrics(JSON.parse(JSON.stringify(saved)), noon)
  assert.deepEqual(restored.save(), saved)
  assert.equal(restored.summary().visible_daily, 0)
  assert.equal(restored.summary().interstitial, 0)
})

test('激励入口按可见区间去重，两个场景单独统计点击、领奖、提前退出和失败', () => {
  const stats = new Metrics(null, noon)
  assert.equal(stats.visible(null), false)
  assert.equal(stats.visible('daily'), true)
  for (let i = 0; i < 100; i++) assert.equal(stats.visible('daily'), false)
  stats.record('click', 'daily')
  stats.visible(null)
  stats.record('skipped', 'daily')
  assert.equal(stats.visible('daily'), true)
  assert.equal(stats.visible('quiz'), true)
  stats.record('click', 'quiz')
  stats.visible(null)
  stats.record('earned', 'quiz')
  stats.visible('quiz')
  stats.record('click', 'quiz')
  stats.record('unavailable', 'quiz')
  stats.record('interstitial')
  assert.deepEqual(stats.save().days[0], {
    date: '2026-03-08', visible_daily: 2, click_daily: 1, skipped_daily: 1,
    visible_quiz: 2, click_quiz: 2, earned_quiz: 1, unavailable_quiz: 1, interstitial: 1
  })
  const restored = new Metrics(stats.save(), noon)
  assert.equal(restored.visible('quiz'), true)
  assert.equal(restored.summary().visible_quiz, 3)
})

test('按本地午夜跨日，跨夏令时和连续缺席时只保留含当天的最近七天', () => {
  let now = local(8, 0) - 1
  const stats = new Metrics(null, () => now)
  stats.record('launch')
  stats.record('click', 'quiz')
  now++
  stats.record('earned', 'quiz')
  assert.deepEqual(stats.save().days, [
    { date: '2026-03-07', launch: 1, click_quiz: 1 },
    { date: '2026-03-08', earned_quiz: 1 }
  ])
  for (let day = 8; day <= 14; day++) {
    now = local(day, 0)
    stats.record('launch')
  }
  assert.equal(stats.summary().launch, 7)
  assert.equal(stats.summary().earned_quiz, 1)
  assert.equal(stats.summary().click_quiz, 0)
  const snapshot = stats.save()
  assert.equal(snapshot.days.length, 7)
  now = local(20)
  assert.deepEqual(new Metrics(snapshot, () => now).save().days, [{ date: '2026-03-14', launch: 1 }])
  assert.equal(stats.summary().launch, 1)
  now = local(21)
  assert.deepEqual(stats.save().days, [])
})

test('损坏存档、重复日期、非白名单事件和无效时钟不会写入错误数据', () => {
  let now = noon()
  const input = { days: [
    null, {}, { date: '2026-02-31', launch: 1 }, { date: '2026-03-09', launch: 1 },
    { date: '2026-03-08', launch: 1, click_quiz: -1, extra: 'text', earned_quiz: '2',
      start_parts: Infinity, finish_pair: 1.5, visible_quiz: Number.MAX_SAFE_INTEGER },
    { date: '2026-03-08', launch: 7 }
  ] }
  const stats = new Metrics(input, () => now)
  for (const pair of [['click'], ['start', 'other'], ['finish_daily'], ['unknown'], ['click', {}],
    ['constructor', 'daily'], ['launch', 'quiz'], ['earned', '__proto__']]) {
    assert.equal(stats.record(...pair), false)
  }
  now = NaN
  assert.equal(stats.record('launch'), false)
  assert.equal(stats.visible('daily'), false)
  now = noon()
  input.days[4].launch = 99
  stats.save().days[0].launch = 99
  stats.summary().launch = 99
  assert.deepEqual(stats.save(), { days: [{ date: '2026-03-08', launch: 1 }] })
})
