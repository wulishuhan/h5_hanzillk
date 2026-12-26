const test = require('node:test')
const assert = require('node:assert/strict')
const poems = require('../js/poems')
const { Puzzle, validRoutes, opening, adjacent } = require('../js/puzzle')
const { Game } = require('../js/game')
const { layout, cellAt } = require('../js/layout')

function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

test('120 关每关验证 40 种排法，任意顺序消除、反复重排仍可通关', () => {
  assert.equal(poems.length, 120)
  for (const poem of poems) {
    assert.equal(poem.lines.length, poem.punctuation.length)
    for (let seed = 1; seed <= 40; seed++) {
      const random = rng(seed)
      const p = new Puzzle(poem, null, random)
      while (p.remaining.length) {
        assert.ok(validRoutes(poem, p.routes))
        const i = p.remaining[Math.floor(random() * p.remaining.length)]
        const path = p.routes[i]
        assert.equal(p.read(path), poem.lines[i])
        for (let j = 1; j <= path.length; j++) assert.ok(p.isPrefix(path.slice(0, j)))
        assert.deepEqual(p.clear(path), { line: i, moved: false })
        if (seed % 2) p.shuffle()
      }
      assert.ok(p.cells.every(v => !v))
    }
  }
})

test('行末与下一行首不相连，允许对角，禁止错字、重用和重复提交', () => {
  assert.equal(adjacent(4, 5, 5), false)
  assert.equal(adjacent(4, 8, 5), true)
  const p = new Puzzle(poems[0], opening)
  assert.equal(p.clear([3, 3, 9, 14, 19]), null)
  assert.equal(p.clear([0, 1, 2, 8, 7]), null)
  assert.equal(p.clear([0, 1, 7, 8]), null)
  assert.equal(p.clear(opening[0]).line, 0)
  assert.equal(p.clear(opening[0]), null)
})

test('借用另一句的月字也算答对，并保证剩余诗句有解', () => {
  const routes = [[12,17,18,19,14], [16,15,10,5,0], [11,6,7,8,13], [1,2,3,4,9]]
  const p = new Puzzle(poems[1], routes)
  assert.deepEqual(p.clear([12,17,18,13,14]), { line: 0, moved: true })
  assert.ok(validRoutes(poems[1], p.routes))
  for (const i of p.remaining) assert.equal(p.clear(p.routes[i]).line, i)
  assert.equal(p.remaining.length, 0)
})

test('如梦令的两次争渡可以按相反顺序消除', () => {
  const p = new Puzzle(poems[22])
  assert.equal(p.read(p.routes[4]), '争渡')
  assert.equal(p.clear(p.routes[5]).line, 5)
  assert.equal(p.clear(p.routes[4]).line, 4)
})

function memory() {
  let save = null
  return {
    play() {}, load: () => save,
    save(value) { save = JSON.parse(JSON.stringify(value)) }
  }
}

// 第二关反馈中的原始字盘，右侧的“明”与“前”之间隔着“乡、望”。
const night = [[6,11,16,17,18], [15,10,5,0,1], [9,8,13,14,19], [4,3,2,7,12]]

function nightStore() {
  const store = memory()
  store.save({ level: 1, best: [], rounds: [null, { ms: 29000, routes: night }] })
  return store
}

test('静夜思启用或关闭提示时均可任意组合两个明、两个月，存档恢复后仍可通关', () => {
  for (const hint of [false, true]) for (const ming of [14, 16]) for (const yue of [17, 19]) {
    const store = nightStore()
    const game = new Game(store)
    assert.equal(game.puzzle.cells.join(''), '上霜思头低地床故头举是前乡望明疑明月光月')
    if (hint) game.action('hint')
    const path = [6, 11, ming, yue, 18]
    for (const cell of path) {
      game.select(cell, false)
      if (hint) assert.deepEqual(game.shownHint.slice(0, game.picked.length), game.picked)
      game.submit()
    }
    assert.equal(game.count, 1)
    assert.equal(game.puzzle.routes[0], null)
    assert.deepEqual(game.fx.path, path)
    if (ming === 14 && yue === 19) {
      assert.ok(path.every(cell => !game.puzzle.cells[cell]))
      assert.deepEqual(game.puzzle.routes[1], night[1])
      assert.deepEqual(game.puzzle.routes[3], night[3])
    }
    const resumed = new Game(store)
    assert.equal(resumed.count, 1)
    assert.ok(validRoutes(resumed.poem, resumed.puzzle.routes))
    for (const i of resumed.puzzle.remaining) {
      for (const cell of resumed.puzzle.routes[i]) resumed.select(cell, true)
      resumed.submit()
    }
    assert.equal(resumed.complete, true)
  }
})

test('滑向同字时忽略途经的乡和望，可以回退，也能接回左边的月', () => {
  const game = new Game(nightStore())
  game.action('hint')
  for (const cell of [6, 11, 12, 13, 14]) game.select(cell, true)
  assert.deepEqual(game.picked, [6, 11, 14])
  assert.deepEqual(game.shownHint, [6, 11, 14, 19, 18])
  for (const cell of [13, 12, 11]) game.select(cell, true)
  assert.deepEqual(game.picked, [6, 11])
  assert.deepEqual(game.shownHint, night[0])
  for (const cell of [12, 13, 14, 17, 18]) game.select(cell, true)
  game.submit()
  assert.equal(game.count, 1)
})

test('跨格点错字不能拼成诗句，重复字必须使用不同的格子', () => {
  const game = new Game(nightStore())
  for (const cell of [6, 11, 19, 18]) {
    game.select(cell, false)
    game.submit()
  }
  assert.equal(game.count, 0)
  assert.equal(game.puzzle.match([6,11,14,14,18]), -1)
  const first = new Game(memory())
  first.select(4, false)
  first.action('hint')
  assert.deepEqual(first.picked, [4])
  assert.deepEqual(first.shownHint, [4, 3, 9, 14, 19])
  first.select(4, true)
  assert.deepEqual(first.picked, [4])
})

test('滑过句尾保留答案，也能原路回退后再连', () => {
  const game = new Game(memory())
  for (const cell of [...opening[0], 9, 14]) game.select(cell, true)
  assert.deepEqual(game.picked, opening[0])
  game.select(7, true)
  assert.deepEqual(game.picked, [0, 1, 2, 7])
  game.select(8, true)
  game.submit()
  assert.equal(game.count, 1)
})

test('逐字点击、滑动回退、错误复位、提示、跨关存档和结算', () => {
  const store = memory()
  const game = new Game(store)
  game.select(0, false)
  game.select(1, true)
  game.select(0, true)
  assert.deepEqual(game.picked, [0])
  game.select(5, true)
  game.submit()
  assert.deepEqual(game.picked, [])
  assert.equal(game.count, 0)
  game.action('hint')
  assert.deepEqual(game.hint, opening[0])
  for (const cell of opening[0]) {
    game.select(cell, false)
    game.submit()
  }
  assert.equal(game.count, 1)
  assert.equal(game.hint, null)
  game.action('shuffle')
  const routes = game.puzzle.routes
  game.action('levels')
  assert.equal(game.started, null)
  game.action('level:23')
  game.action('sound')
  const next = new Game(store)
  assert.equal(next.data.level, 23)
  assert.equal(next.data.sound, false)
  next.action('level:0')
  assert.deepEqual(next.puzzle.routes, routes)
  assert.equal(next.hintsLeft, 0)
  for (const i of next.puzzle.remaining) {
    next.puzzle.routes[i].forEach(v => next.select(v, true))
    next.submit()
  }
  next.tick(Date.now() + 600)
  assert.equal(next.dialog, 'win')
  assert.ok(Number.isFinite(next.data.best[0]))
  next.action('next')
  assert.equal(next.data.level, 1)
})

test('损坏的存档安全回到可解的第一关', () => {
  const store = memory()
  store.save({ level: poems.length, best: ['oops'], rounds: [{ routes: [0], ms: 20 }] })
  const game = new Game(store)
  assert.equal(game.data.level, 0)
  assert.deepEqual(game.puzzle.routes, opening)
})

test('小屏、刘海屏、平板和桌面布局避开系统区，所有格心可准确点击', () => {
  for (const [width, height, top, bottom] of [
    [320,568,62,0], [375,667,64,0], [390,844,91,34], [430,932,96,34],
    [768,1024,56,20], [1366,768,0,0], [1920,1080,0,0]
  ]) {
    for (const p of poems) {
      const d = layout({ width, height, top, bottom }, p)
      assert.ok(d.navY - 20 * d.nav >= top)
      assert.ok(d.grid.x > 0 && d.grid.y > d.navY)
      assert.ok(d.start + (d.actionsY + 31) * d.scale <= height - bottom)
      const { x, y, dx, dy, rows, cols } = d.grid
      for (let i = 0; i < rows * cols; i++) {
        assert.equal(cellAt(d.grid, x + dx * (i % cols + 0.5), y + dy * (Math.floor(i / cols) + 0.5), true), i)
      }
    }
  }
})
