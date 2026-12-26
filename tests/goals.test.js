const test = require('node:test')
const assert = require('node:assert/strict')
const { Goals, MAX_TICKETS } = require('../js/goals')

// 固定设备本地时间，让测试在不同日期和时区下有相同预期。
const noon = () => new Date(2026, 2, 8, 12).getTime()
const copy = goals => JSON.parse(JSON.stringify(goals.save()))
const row = (goals, id) => goals.daily.concat(goals.achievements).find(item => item.id === id)

test('每日目标按本地日轮换，午夜只清空日常，成就和券保留', () => {
  let now = new Date(2026, 2, 7, 23, 59, 59, 999).getTime()
  const g = new Goals(null, null, () => now)
  const initial = g.save().day
  const cycles = new Set()
  for (let i = 0; i < 6; i++) {
    assert.equal(g.save().day, initial + i)
    const targets = g.daily.map(r => r.target)
    assert.ok(targets[0] >= 2 && targets[0] <= 4)
    assert.ok(targets[1] >= 3 && targets[1] <= 5)
    assert.ok(targets[2] >= 1 && targets[2] <= 2)
    cycles.add(targets.join(','))
    for (let j = 1; j <= 4; j++) g.record('line', j)
    assert.equal(g.claim('line'), 1)
    assert.equal(g.claim('combo'), i ? 0 : 2)
    now = new Date(2026, 2, 8 + i, 0, 0).getTime()
    assert.equal(g.refresh(), true)
    assert.equal(g.refresh(), false)
    assert.ok(g.daily.every(r => r.value === 0 && !r.ready && !r.claimed))
    assert.equal(row(g, 'combo').claimed, true)
    assert.equal(g.tickets, i + 3)
  }
  assert.equal(cycles.size, 6)
})

test('旧存档仅迁移已记录的三星、连击和不同汉字，不倒填当天任务', () => {
  const game = {
    stars: [null, 3],
    rounds: [null, { stats: { longest: 3, combo: 1 } }],
    parts: { rounds: [{ found: ['清', '明', '纷', '晴'] }, { found: ['明', '思', '故'] }] }
  }
  const g = new Goals(undefined, game, noon)
  assert.equal(row(g, 'star').ready, true)
  assert.equal(row(g, 'combo').value, 3)
  assert.equal(row(g, 'book').value, 6)
  assert.equal(g.ready, 1)
  assert.ok(g.daily.every(r => !r.value))
  assert.equal(g.claim('star'), 2)
  game.rounds.push({ stats: { combo: 5 } })
  const restored = new Goals(copy(g), game, noon)
  assert.equal(restored.claim('star'), 0)
  assert.equal(restored.claim('combo'), 2)
  assert.equal(row(restored, 'book').value, 6)
  const partsOnly = new Goals(null, { parts: { rounds: [null, { best: 3 }] } }, noon)
  assert.equal(partsOnly.claim('star'), 2)
  assert.equal(row(partsOnly, 'combo').value, 0)
})

test('拼字和藏字按当天不同汉字分别累计，重复拼字不多发任务奖励', () => {
  const g = new Goals(null, null, noon)
  g.record('bonus', '晴')
  assert.deepEqual(g.daily.map(r => r.value), [0, 1, 1])
  for (let i = 0; i < 12; i++) g.record('bonus', '晴')
  assert.equal(row(g, 'book').value, 1)
  assert.deepEqual(g.daily.map(r => r.value), [0, 1, 1])
  assert.equal(g.claim('part'), 0)
  for (const ch of '清明纷情请汾思故胡枯早') g.record('part', ch)
  assert.equal(row(g, 'book').value, 12)
  assert.equal(g.claim('book'), 2)
  const restored = new Goals(copy(g), null, noon)
  restored.record('part', '问')
  assert.equal(restored.save().book.length, 12)
  assert.equal(restored.claim('book'), 0)
  assert.equal(restored.tickets, 2)
})

test('跨关和重启不重复计字，换日可重新累计，旧存档保留进度', () => {
  let now = noon()
  const clock = () => now
  const g = new Goals(null, null, clock)
  g.record('part', '晴')
  g.record('bonus', '晴')
  const h = new Goals(copy(g), null, clock)
  h.record('bonus', '晴')
  h.record('part', '晴')
  assert.deepEqual(h.today, { line: 0, part: 1, bonus: 1 })
  h.record('bonus', '情')
  assert.deepEqual(h.today, { line: 0, part: 2, bonus: 2 })
  const legacy = new Goals({day: h.day, part: 2, bonus: 1}, null, clock)
  legacy.record('part', '清')
  legacy.record('part', '清')
  assert.equal(legacy.today.part, 3)
  now += 86400000
  h.record('bonus', '晴')
  assert.deepEqual(h.today, { line: 0, part: 1, bonus: 1 })
  assert.deepEqual(h.save().words, ['晴'])
})

test('未达标、无效任务和二次领取不发券，达标后重开只能领取一次', () => {
  const g = new Goals(null, null, noon)
  assert.equal(g.claim('line'), 0)
  assert.equal(g.claim('missing'), 0)
  for (let i = 1; i <= 6; i++) g.record('line', i)
  g.record('star')
  assert.equal(g.ready, 3)
  const h = new Goals(copy(g), null, noon)
  for (const id of ['line', 'star', 'combo']) {
    assert.equal(h.claim(id), id === 'line' ? 1 : 2)
    assert.equal(h.claim(id), 0)
    assert.equal(row(h, id).claimed, true)
    assert.equal(row(h, id).ready, false)
  }
  assert.equal(h.ready, 0)
  assert.equal(h.tickets, 5)
  const restored = new Goals(copy(h), null, noon)
  restored.record('line', 7)
  assert.equal(restored.claim('line'), 0)
  assert.equal(restored.claim('combo'), 0)
  assert.equal(restored.tickets, 5)
})

test('跨日后点击旧领取按钮不发券，回拨时钟或短暂无效时间不会重置领取记录', () => {
  let now = noon()
  const clock = () => now
  const g = new Goals(null, null, clock)
  for (let i = 0; i < 4; i++) g.record('line', 1)
  assert.equal(row(g, 'line').ready, true)
  now = new Date(2026, 2, 9, 0, 0).getTime()
  assert.equal(g.claim('line'), 0)
  for (let i = 0; i < 4; i++) g.record('line', 1)
  assert.equal(g.claim('line'), 1)
  const state = copy(g)
  for (const time of [noon(), NaN, now]) {
    now = time
    const restored = new Goals(state, null, clock)
    assert.equal(restored.refresh(), false)
    assert.equal(restored.claim('line'), 0)
    assert.deepEqual(restored.save(), state)
  }
})

test('加时券只能整笔入账，容量不足的奖励可在使用后再领', () => {
  const g = new Goals(null, null, noon)
  assert.equal(g.spend(), false)
  for (const n of [0, -1, NaN, Infinity, '1', 1.5, MAX_TICKETS + 1]) assert.equal(g.grant(n), 0)
  assert.equal(g.grant(MAX_TICKETS - 1), MAX_TICKETS - 1)
  g.record('star')
  assert.equal(g.claim('star'), 0)
  assert.equal(g.ready, 1)
  assert.equal(g.tickets, MAX_TICKETS - 1)
  assert.equal(g.spend(), true)
  assert.equal(g.claim('star'), 2)
  assert.equal(g.grant(1), 0)
  assert.equal(g.tickets, MAX_TICKETS)
  const restored = new Goals(copy(g), null, noon)
  assert.equal(restored.tickets, MAX_TICKETS)
  assert.equal(restored.spend(), true)
  assert.equal(restored.tickets, MAX_TICKETS - 1)
})

test('损坏字段不会凭空增加积分、成就或加时券，外部修改存档快照不污染内存', () => {
  const broken = {
    day: Infinity, line: '4', bonus: -1, part: {}, combo: 2.5, star: 1, tickets: MAX_TICKETS + 1,
    book: [undefined, '未收录', '清', '清'], claimed: ['bad', null]
  }
  const g = new Goals(broken, { stars: null, rounds: [undefined, { stats: {} }], parts: {} }, noon)
  g.record('bonus', '未收录')
  g.record('part', undefined)
  assert.ok(g.daily.every(r => !r.value))
  assert.equal(g.tickets, 0)
  assert.equal(g.ready, 0)
  const state = g.save()
  state.book.push('明')
  state.claimed.push('combo')
  assert.deepEqual(g.save().book, ['清'])
  assert.deepEqual(g.save().claimed, [])
})
