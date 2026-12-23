const test = require('node:test')
const assert = require('node:assert/strict')
const { Game } = require('../js/game')
const { PartsBoard, lessons, recipes } = require('../js/parts')
const { layout, cellAt } = require('../js/layout')

function memory() {
  let data
  return { load: () => data, save(value) { data = structuredClone(value) }, play() {} }
}

function path(board, ch) {
  const [a, b] = recipes.get(ch)
  return [board.cells.indexOf(a), board.cells.lastIndexOf(b)]
}

test('每十关冲刺，挑战关目标高于相邻关，后段每组平均难度逐步提高', () => {
  const goals = lessons.map((level, i) => {
    const b = new PartsBoard(i)
    assert.equal(level.challenge, (i + 1) % 10 === 0)
    assert.ok(level.quota >= 0 && level.quota < level.bonus.length)
    assert.equal(b.remaining, level.targets.length + level.unlocks.length + level.quota)
    return b.remaining
  })
  for (let i = 9; i < goals.length; i += 10) {
    assert.ok(goals[i] > Math.max(...goals.slice(i - 9, i)), '第' + (i + 1) + '关')
    if (i + 1 < goals.length) assert.ok(goals[i + 1] < goals[i])
  }
  let previous = 0
  for (const [a,b] of [[0,5],[5,15],[15,30],[30,60],[60,100],[100,160],[160,240]]) {
    const avg = goals.slice(a,b).reduce((sum,n) => sum + n, 0) / (b-a)
    assert.ok(avg > previous)
    previous = avg
  }
})

test('第十关先补诗再收集，重复字不计数，读取存档能继续提示藏字', () => {
  const store = memory()
  const g = new Game(store)
  g.enterParts(9)
  const b = g.parts
  for (const ch of [...b.poem.unlocks, ...b.poem.targets]) g.pairParts(...path(b,ch))
  assert.ok(b.poemDone && !g.complete)
  assert.equal(b.bonusLeft, 2)
  const pair = path(b, b.poem.bonus[0])
  g.pairParts(...pair)
  g.pairParts(...pair)
  assert.equal(b.bonusLeft, 1)
  const restored = new Game(store)
  assert.equal(restored.partsCompleted(9), false)
  restored.action('hint')
  restored.pairParts(...restored.hint)
  restored.tick(Date.now() + 900)
  assert.equal(restored.dialog, 'partsWin')
  assert.equal(restored.parts.best, 1)
  assert.equal(restored.partsCompleted(9), true)
  const replay = new PartsBoard(9, restored.parts.save(), true)
  assert.equal(replay.archive.length, 2)
  assert.equal(replay.bonusLeft, 2)
  assert.equal(replay.best, 1)
})

test('旧完赛记录不被取消，旧二十格棋盘原序扩为二十五格', () => {
  const level = lessons[109]
  const cells = level.pieces.slice(0,20).reverse()
  const board = new PartsBoard(109, { cells, found: [...level.unlocks,...level.targets], best: 2 })
  assert.deepEqual(board.cells.slice(0,20), cells)
  assert.equal(board.cells.length, 25)
  assert.ok(new PartsBoard(109, board.save()).done)
  assert.ok(new PartsBoard(109, board.save(), true).quota > 0)
})

test('旧盘追加新牌，保留原顺序、收集进度和星数，升级后不会重复补牌', () => {
  const tiles = require('../js/partTiles')
  assert.equal(tiles.length, lessons.length)
  for (const [i, lesson] of lessons.entries()) {
    const cells = lesson.pieces.slice(0, -tiles[i].length).reverse()
    assert.ok([8, 12].includes(cells.length))
    const found = [...lesson.unlocks, ...lesson.targets, lesson.bonus[0]]
    const board = new PartsBoard(i, { cells, found, best: 3 })
    assert.deepEqual(board.cells, cells.concat([...tiles[i]]))
    assert.deepEqual(board.found, found)
    assert.equal(board.best, 3)
    assert.deepEqual(new PartsBoard(i, board.save()).save(), board.save())
  }
})

test('练习保留八块，普通和限时首关能用第三排拼出枝和秋', () => {
  const game = new Game(memory())
  game.goHome()
  game.action('normalHome')
  assert.equal(game.parts.cells.length, 8)
  game.action('skipTutorial')
  for (const timed of [false, true]) {
    if (timed) game.startSprint(0)
    assert.equal(game.parts.cells.length, 12)
    game.pairParts(8, 9)
    game.pairParts(11, 10)
    assert.deepEqual(game.parts.found, ['枝','秋'])
    assert.equal(game.count, 0)
  }
})

test('青能反复拼四字，收集进度随存档恢复，不消耗提示', () => {
  const board = new PartsBoard(0)
  assert.deepEqual(board.family('青').slots, [null,null,null,null])
  board.combine(...path(board, '清'))
  board.combine(...path(board, '清'))
  assert.equal(board.nextFamily().part, '青')
  board.shuffle()
  const restored = new PartsBoard(0, board.save())
  assert.deepEqual(restored.family('青').slots, ['清',null,null,null])
  for (const word of '晴情请') restored.combine(...path(restored, word))
  assert.equal(restored.family('青').missing, 0)
  assert.equal(restored.helped, false)
  assert.equal(restored.count, 1)
})

test('各关只显示可用部件，收集栏不提前展示答案', () => {
  lessons.forEach((lesson, i) => {
    const board = new PartsBoard(i)
    for (const part of board.cells) {
      const group = board.family(part)
      if (board.locked.includes(part)) assert.equal(group, null)
      if (group) {
        assert.ok(group.slots.length > 1 && group.slots.length <= 9)
        assert.ok(group.slots.every(ch => ch === null))
      }
    }
    for (const word of board.words) board.combine(...path(board,word))
    assert.equal(board.nextFamily(), null)
    for (const part of board.cells) assert.equal(board.family(part)?.missing || 0, 0)
  })
})

test('240 关正反顺序均能拼完每个入诗字、解锁部件和藏字，反复重排后仍可集齐', () => {
  assert.equal(lessons.length, 240)
  assert.equal(lessons.slice(0, 120).filter(s => s.unlocks.length).length, 70)
  assert.ok(lessons.slice(120).filter(s => s.unlocks.length).length >= 60)
  assert.equal(new Set(lessons.map(s => s.lines.join('/'))).size, lessons.length)
  for (const [i, level] of lessons.entries()) {
    assert.equal(level.pieces.length, i < 9 ? 12 : i < 50 ? 16 : i < 100 ? 20 : 25)
    assert.equal(level.pieces.length, level.cols * level.rows)
    assert.ok(level.targets.every(ch => level.lines.join('').includes(ch)))
    assert.ok(level.bonus.length)
    for (const reverse of [true, false]) {
      const b = new PartsBoard(i)
      assert.deepEqual(b.cells.slice().sort(), level.pieces.slice().sort())
      for (const part of b.cells) assert.ok(b.words.some(ch => recipes.get(ch).includes(part)), part)
      const order = items => reverse ? items.slice().reverse() : items
      for (const ch of [...order(level.unlocks), ...order(level.targets), ...order(level.bonus)]) {
        b.shuffle()
        const result = b.combine(...order(path(b, ch)))
        assert.ok(result && !result.repeated, '第' + (i + 1) + '关 ' + ch)
      }
      assert.equal(b.done, true)
      assert.deepEqual(new Set(b.found), new Set(b.words))
      assert.equal(b.best, 3)
      assert.equal(b.score, level.targets.length * 100 + (level.bonus.length + level.unlocks.length) * 50)
      assert.equal(b.hint(), null)
    }
  }
})

test('清与晴共用青，叠字纷纷只计一次，重复、错拼不加分也不扣分', () => {
  const game = new Game(memory())
  game.action('mode:parts')
  game.pairParts(0, 6)
  game.pairParts(6, 1)
  assert.equal(game.parts.score, 150)
  game.pairParts(6, 0)
  game.pairParts(6, 2)
  assert.equal(game.parts.score, 150)
  game.pairParts(4, 4)
  game.pairParts(2, 2)
  assert.equal(game.parts.poem.lines[0].split('纷').length - 1, 2)
  assert.equal(game.count, 2)
  assert.equal(game.parts.filled, 3)
  assert.equal(game.parts.poem.blanks.length, 4)
  assert.equal(game.parts.score, 250)
  game.pairParts(5, 1)
  game.tick(Date.now() + 800)
  assert.equal(game.dialog, 'partsWin')
  assert.equal(game.parts.best, 3)
  assert.equal(game.parts.score, 350)
  game.action('close')
  game.pairParts(6, 3)
  assert.equal(game.parts.score, 400)
  game.action('album')
  game.action('hint')
  assert.equal(game.dialog, null)
  assert.equal(game.parts.stars, 3)
  assert.deepEqual(game.hint, [7, 6])
})

test('同一组口、木能拼出杏和呆。林要两块木，任一块都能和目拼相', () => {
  const b = new PartsBoard(2)
  const pair = path(b, '呆')
  assert.equal(b.combine(...pair).more, true)
  assert.equal(b.combine(...pair).ch, '杏')
  assert.equal(b.combine(...pair).points, 0)
  for (const second of [true, false]) {
    const board = new PartsBoard(13)
    const [m, n] = path(board, '林')
    assert.notEqual(m, n)
    assert.equal(board.combine(m, m), null)
    assert.equal(board.combine(m, n).ch, '林')
    assert.equal(board.combine(second ? n : m, board.cells.indexOf('目')).ch, '相')
    assert.equal(board.combine(...path(board, '霜')).ch, '霜')
  }
})

test('第十八关两条解锁路线独立，提示不会指向未解锁的部件，重进可继续', () => {
  const platform = memory()
  const g = new Game(platform)
  g.action('mode:parts')
  g.action('level:17')
  const b = g.parts
  assert.equal(b.combine(...path(b, '霜')), null)
  assert.equal(b.combine(...path(b, '愁')), null)
  g.pairParts(...path(b, '秋'))
  g.pairParts(...path(b, '愁'))
  assert.deepEqual(b.locked, ['相'])
  g.action('shuffle')
  const restored = new Game(platform)
  assert.deepEqual(restored.parts.cells, b.cells)
  assert.equal(restored.mode, 'parts')
  assert.deepEqual(restored.parts.locked, ['相'])
  restored.action('hint')
  assert.deepEqual(restored.hint, path(b, '相'))
  for (const ch of ['相', '江', '霜', '枫', '眠']) restored.pairParts(...path(b, ch))
  assert.equal(restored.complete, true)
  assert.equal(restored.parts.best, 1)
  restored.tick(Date.now() + 800)
  restored.action('close')
  restored.pairParts(...path(b, '沐'))
  assert.equal(restored.parts.best, 2)
  restored.action('restart')
  assert.equal(restored.parts.best, 2)
  assert.deepEqual(restored.parts.found, ['沐'])
  assert.deepEqual(restored.parts.locked, ['相', '秋'])
  assert.equal(restored.parts.helped, false)
})

test('拼字与经典、限时模式互不覆盖，选关、翻字册、提示和退出挑战均可操作', () => {
  const platform = memory()
  const game = new Game(platform)
  for (const cell of [0, 1, 2, 7, 8]) game.select(cell, true)
  game.submit()
  game.action('mode:parts')
  game.pairParts(0, 6)
  game.action('levels')
  game.action('nextPage')
  game.action('level:9')
  game.action('album')
  game.action('nextPage')
  assert.equal(game.page, 1)
  game.action('close')
  game.action('mode:classic')
  assert.equal(game.count, 1)
  assert.equal(game.stats.score, 100)
  game.action('mode:parts')
  assert.equal(game.parts.index, 9)
  game.action('mode:flower')
  game.action('start')
  assert.equal(game.mode, 'flower')
  game.action('mode:parts')
  assert.equal(game.dialog, 'leave')
  game.action('parts')
  game.action('level:0')
  assert.deepEqual(game.parts.found, ['清'])
  assert.equal(game.parts.score, 100)
  assert.equal(game.started, null)
})

test('部件盘在手机与桌面尺寸下都能准确点击，控件避开安全区', () => {
  for (const [width, height, top, bottom] of [[320,568,62,0], [390,844,88,34], [658,838,0,0], [1366,768,0,0]]) {
    for (const lesson of lessons) {
      const d = layout({ width, height, top, bottom }, lesson)
      assert.ok(d.start + (d.actionsY + 31) * d.scale < height - bottom)
      const { x, y, dx, dy } = d.grid
      lesson.pieces.forEach((_, i) => {
        for (const drag of [true, false]) {
          assert.equal(cellAt(d.grid, x + (i % lesson.cols + 0.5) * dx, y + (Math.floor(i / lesson.cols) + 0.5) * dy, drag), i)
        }
      })
    }
  }
})
