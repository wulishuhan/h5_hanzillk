const test = require('node:test')
const assert = require('node:assert/strict')
const { Game } = require('../js/game')
const { duration } = require('../js/challenge')
const { validRoutes, opening } = require('../js/puzzle')

function makeGame(initial) {
  let saved = initial
  return new Game({
    load: () => saved, save(value) { saved = structuredClone(value) }, play() {}
  })
}

function trace(game, path) {
  for (const cell of path) game.select(cell, true)
  game.submit()
}

function solve(game) {
  const i = game.trial ? game.trial.target : game.puzzle.remaining[0]
  trace(game, game.puzzle.routes[i])
  game.tick(Date.now() + 550)
}

function start(game, mode) {
  game.action('mode:' + mode)
  assert.equal(game.dialog, 'intro')
  game.action('start')
  assert.equal(game.mode, mode)
}

test('经典闯关连击、三星、提示和较差的重玩成绩', () => {
  const game = makeGame()
  for (const total of [100, 225, 375, 550]) {
    solve(game)
    assert.equal(game.stats.score, total)
  }
  assert.equal(game.data.stars[0], 3)
  assert.equal(game.stats.longest, 4)
  game.action('restart')
  solve(game)
  game.action('hint')
  assert.equal(game.stats.combo, 0)
  assert.equal(game.fullHint, false)
  game.action('hint')
  assert.equal(game.fullHint, true)
  game.action('hint')
  assert.equal(game.fullHint, false)
  while (!game.complete) solve(game)
  assert.equal(game.stars, 2)
  assert.equal(game.data.scores[0], 550)
  assert.equal(game.data.stars[0], 3)
})

test('保留连对的前缀，提示只指下一字，查看原文计入帮助', () => {
  const game = makeGame()
  trace(game, [0, 1, 2, 7, 12])
  assert.deepEqual(game.picked, [0, 1, 2, 7])
  assert.equal(game.stats.misses, 1)
  game.action('hint')
  assert.equal(game.hintIndex, 4)
  assert.equal(game.shownHint[game.hintIndex], 8)
  trace(game, [8])
  assert.equal(game.count, 1)
  assert.equal(game.stars, 1)
  game.enter(1)
  game.action('book')
  assert.equal(game.stats.helped, false)
  game.action('reveal')
  game.action('close')
  assert.equal(game.stars, 2)
})

test('旧存档保留用时，切换和刷新后恢复原字盘、分数和连击', () => {
  const game = makeGame({ level: 0, rounds: [{ ms: 29000, routes: [null, ...opening.slice(1)] }], best: [null, 32500] })
  assert.equal(game.count, 1)
  assert.equal(game.data.stars[1], 1)
  assert.equal(game.elapsed, 29000)
  solve(game)
  const previous = structuredClone(game.puzzle.routes)
  const stats = { ...game.stats }
  start(game, 'flower')
  solve(game)
  game.action('mode:classic')
  assert.equal(game.dialog, 'leave')
  game.action('classic')
  assert.deepEqual(game.puzzle.routes, previous)
  assert.deepEqual(game.stats, stats)
  const reloaded = new Game(game.platform)
  assert.deepEqual(reloaded.puzzle.routes, previous)
  assert.deepEqual(reloaded.stats, stats)
  assert.equal(reloaded.data.best[1], 32500)
  assert.equal(reloaded.data.high.flower, 100)
})

test('接下句只认匹配的下句，答错不消除，跳过可回顾', () => {
  const game = makeGame()
  start(game, 'pair')
  const { items, clue } = game.trial
  assert.equal(clue, items[0].poem.lines[items[0].index - 1])
  assert.equal(new Set(items.map(item => item.poem)).size, 4)
  trace(game, game.puzzle.routes[1])
  assert.equal(game.count, 0)
  assert.equal(game.stats.misses, 1)
  assert.equal(game.puzzle.remaining.length, 4)
  solve(game)
  assert.equal(game.count, 1)
  assert.equal(game.notice.text, '上题答对  ' + items[0].text)
  game.action('skip')
  assert.equal(game.notice.text, '上题答案  ' + items[1].text)
  assert.equal(game.stats.combo, 0)
  assert.equal(game.trial.skipped, 1)
  assert.equal(game.stats.score, 100)
  assert.equal(game.trial.history[1].status, '跳过')
  assert.ok(game.trial.history[1].answer.startsWith(items[1].text))
  solve(game)
  solve(game)
  assert.equal(game.trial.board, 2)
  assert.equal(game.poem.cols, 7)
  game.action('pause')
  game.action('end')
  assert.equal(game.dialog, 'results')
  game.action('review')
  game.action('nextPage')
  assert.equal(game.page, 1)
  game.action('close')
  assert.equal(game.dialog, 'results')
  game.action('again')
  assert.equal(game.stats.score, 0)
  assert.equal(game.trial.board, 1)
  assert.equal(game.data.high.pair, 325)
})

test('两种限时挑战只能提示下一字，跳过后重新累积连击', () => {
  for (const mode of ['pair', 'flower']) {
    const game = makeGame()
    start(game, mode)
    solve(game)
    solve(game)
    const path = game.puzzle.routes[game.trial.target]
    trace(game, path.slice(0, 2))
    game.action('hint')
    game.action('hint')
    assert.equal(game.fullHint, false)
    assert.equal(game.hintIndex, 2)
    assert.equal(game.stats.combo, 0)
    game.action('skip')
    assert.deepEqual(game.picked, [])
    assert.equal(game.hint, null)
    solve(game)
    assert.equal(game.stats.score, 325)
    assert.equal(game.stats.combo, 1)
  }
})

test('飞花令接受所有含有令字的候选句，排除其他句子', () => {
  const game = makeGame()
  start(game, 'flower')
  const alt = game.trial.items[1]
  const word = alt.words[0]
  game.trial.clue = word
  const bad = game.trial.items.findIndex(item => !item.text.includes(word))
  if (bad !== -1) {
    trace(game, game.puzzle.routes[bad])
    assert.equal(game.count, 0)
  }
  trace(game, game.puzzle.routes[1])
  assert.equal(game.count, 1)
  assert.equal(game.puzzle.routes[1], null)
  assert.equal(game.trial.history[0].prompt, '令字  ·  ' + word)
  assert.ok(game.trial.history[0].answer.startsWith(alt.text))
})

test('两种挑战连续换盘，题目有解，连击加分封顶', () => {
  for (const mode of ['pair', 'flower']) {
    const game = makeGame()
    start(game, mode)
    for (let i = 0; i < 40; i++) {
      const { trial, puzzle } = game
      assert.equal(trial.board, 1 + Math.floor(i / 4))
      assert.equal(puzzle.poem.cols, i < 4 ? 5 : 7)
      assert.ok(validRoutes(puzzle.poem, puzzle.routes))
      assert.ok(trial.accepts(trial.target))
      const before = game.stats.score
      solve(game)
      assert.equal(game.stats.score - before, Math.min(100 + i * 25, 200))
    }
    assert.equal(game.count, 40)
  }
})

test('60 秒到点结算，暂停和后台不耗时，超时松手不计分', t => {
  let now = 1000
  t.mock.method(Date, 'now', () => now)
  const game = makeGame()
  start(game, 'pair')
  solve(game)
  now += 3000
  game.action('pause')
  now += 10000
  assert.equal(game.left, duration - 3000)
  game.action('close')
  game.setHidden(true)
  now += 20000
  game.setHidden(false)
  assert.equal(game.dialog, 'pause')
  assert.equal(game.left, duration - 3000)
  game.action('close')
  now += duration - 3001
  for (const cell of game.puzzle.routes[game.trial.target]) game.select(cell, true)
  now++
  game.submit()
  assert.equal(game.dialog, 'results')
  assert.equal(game.left, 0)
  assert.equal(game.count, 1)
  assert.equal(game.data.high.pair, 100)
  assert.equal(game.trial.history[1].status, '未答')
  game.tick(now)
  assert.equal(game.trial.history.length, 2)
})
