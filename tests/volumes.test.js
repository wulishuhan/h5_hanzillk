const test = require('node:test')
const assert = require('node:assert/strict')
const { Game, PAGE, VOLUME_SIZE } = require('../js/game')
const { lessons, recipes, PartsBoard } = require('../js/parts')
const poems = require('../js/poems')
const { View } = require('../js/view')

function storage() {
  let state
  return { play() {}, save(data) { state = JSON.stringify(data) }, load() { return state && JSON.parse(state) } }
}

test('拼字按诗句和缺字去重，第三至十卷与经典逐关对应，所有提示可解', () => {
  assert.equal(poems.length, 120)
  assert.equal(lessons.length, 240)
  assert.equal(new Set(poems.map(p => p.lines.join(''))).size, poems.length)
  assert.equal(new Set(lessons.slice(0, 120).map(l => l.lines.join(''))).size, 120)
  const keys = lessons.map(l => l.lines.join('/') + ':' + l.targets.slice().sort().join(''))
  assert.equal(new Set(keys).size, lessons.length)
  for (const p of poems) assert.ok(p.lines.length <= 8 && p.lines.every(l => l.length >= 2 && l.length <= 7))
  for (const [i, lesson] of lessons.entries()) {
    if (i >= 24 && i < 120) assert.equal(lesson.source, poems[i])
    assert.ok(poems.includes(lesson.source))
    assert.equal(lesson.lines.length, 2)
    assert.ok(lesson.targets.length >= 3)
    assert.ok(!lesson.pieces.includes('口') || !lesson.pieces.includes('囗'))
    assert.ok(lesson.unlocks.every(ch => lesson.targets.some(t => recipes.get(t).includes(ch))))
    assert.equal(new Set(lesson.targets).size, lesson.targets.length)
    const board = new PartsBoard(i)
    for (let j = 0; j < board.words.length; j++) {
      const hint = board.hint()
      const result = board.combine(...hint.path)
      assert.equal(result.ch, hint.ch, '拼字第 ' + (i + 1) + ' 关的提示应拼出对应的字')
    }
    assert.equal(board.hint(), null)
  }
})

test('旧版全部通关的存档保留旧星数、字册和计时，首页接着推荐两种模式的新关', () => {
  const platform = storage()
  const parts = lessons.slice(0, 18).map((lesson, i) => {
    const board = new PartsBoard(i)
    board.found = board.words.slice()
    board.best = 3
    return board.save()
  })
  platform.save({
    level: 23, best: Array(24).fill(45000), rounds: [], stars: Array(24).fill(3),
    parts: { level: 17, rounds: parts }, active: 'parts'
  })
  const game = new Game(platform)
  game.goHome()
  assert.equal(game.destination('parts').index, 18)
  assert.equal(game.destination('classic').index, 24)
  assert.deepEqual(game.data.parts.rounds, parts)
  assert.equal(game.data.best[23], 45000)
  assert.equal(game.data.stars[23], 3)
  game.action('resume')
  assert.equal(game.parts.index, 18)
  game.action('home')
  game.action('mode:classic')
  assert.equal(game.poem.title, '鸟鸣涧')
})

test('旧版拼字 120 关满星后即使最后玩的是经典，主入口也从第 121 关继续并保留字册', () => {
  const platform = storage()
  const rounds = lessons.slice(0, 120).map((_, i) => {
    const board = new PartsBoard(i)
    board.found = board.words.slice()
    board.best = 3
    return board.save()
  })
  platform.save({ active: 'classic', level: 5, rounds: [], best: [], parts: { level: 119, rounds } })
  const game = new Game(platform)
  game.goHome()
  game.action('resume')
  assert.equal(game.parts.index, 120)
  assert.deepEqual(game.data.parts.rounds.slice(0, 120), rounds)
  assert.equal(game.data.level, 5)
  game.action('levels')
  assert.equal(game.page, 20)
  game.action('volumes')
  assert.equal(game.volumePage, 1)
})

test('两种模式都可按卷跳转，关闭目录回原页，三位数关号和所有选关按钮完整显示', () => {
  const game = new Game(storage())
  const labels = []
  const ctx = new Proxy({
    createLinearGradient: () => ({addColorStop() {}}),
    createRadialGradient: () => ({addColorStop() {}}),
    fillText(label) { labels.push(label) }
  }, { get: (obj, key) => obj[key] || (() => {}) })
  const view = new View({
    canvas: {getContext: () => ctx}, fonts: {}, images: {},
    screen: {width: 320, height: 568, top: 62, bottom: 10, ratio: 1}
  })
  const paint = () => {
    labels.length = 0
    view.paint(game, Date.now())
    assert.ok(labels.every(label => label != null && !String(label).includes('undefined')))
    for (const b of view.buttons) assert.equal(view.buttonAt(b.x, b.y), b.id)
    return view.buttons.map(b => b.id)
  }
  for (const mode of ['classic', 'parts']) {
    game.action('mode:' + mode)
    game.action('levels')
    game.action('nextPage')
    game.action('volumes')
    game.action('close')
    assert.equal(game.page, 1)
    assert.equal(game.dialog, 'levels')
    const volumeCount = mode === 'parts' ? 20 : 10
    for (let v = 0; v < volumeCount; v++) {
      assert.ok(paint().includes('volumes'))
      game.action('volumes')
      assert.equal(paint().filter(id => id.startsWith('volume:')).length, 10)
      if (mode === 'classic') assert.ok(!paint().includes('nextVolumes'))
      if (v === 10) {
        assert.ok(paint().includes('nextVolumes'))
        game.action('nextVolumes')
        assert.ok(!paint().includes('volume:0'))
        assert.ok(!paint().includes('nextVolumes'))
        assert.ok(paint().includes('prevVolumes'))
        game.action('prevVolumes')
        assert.ok(paint().includes('volume:0'))
        game.action('nextVolumes')
        game.action('close')
        assert.equal(game.page, 19)
        game.action('volumes')
        assert.ok(paint().includes('volume:0'))
        game.action('nextVolumes')
      }
      assert.ok(paint().includes('volume:' + v))
      game.action('volume:' + v)
      assert.equal(game.page, v * VOLUME_SIZE / PAGE)
      assert.ok(paint().includes('level:' + v * VOLUME_SIZE))
      game.action('nextPage')
      assert.ok(paint().includes('level:' + ((v + 1) * VOLUME_SIZE - 1)))
      assert.equal(paint().includes('nextPage'), v + 1 < volumeCount)
    }
    const numbers = [[99,'一百'],[100,'一百零一'],[109,'一百一十'],[119,'一百二十']]
    if (mode === 'parts') numbers.push([120,'一百二十一'],[199,'二百'],[200,'二百零一'],[239,'二百四十'])
    for (const [i, label] of numbers) {
      game.action('level:' + i)
      paint()
      assert.ok(labels.some(text => String(text).includes('第' + label + '关')))
    }
  }
})

test('从首关连过两种模式的全部 360 关，末关返回选关，重启保留 1080 星', () => {
  const platform = storage()
  const game = new Game(platform)
  for (const mode of ['classic', 'parts']) {
    game.action('mode:' + mode)
    const total = mode === 'classic' ? poems.length : lessons.length
    for (let i = 0; i < total; i++) {
      if (mode === 'classic') {
        assert.equal(game.data.level, i)
        for (const path of game.puzzle.routes.slice()) {
          for (const cell of path) game.select(cell, true)
          game.submit()
        }
      } else {
        assert.equal(game.parts.index, i)
        const { unlocks, targets, bonus } = game.parts.poem
        const { cells } = game.parts
        for (const ch of [...unlocks, ...targets, ...bonus]) {
          const [a, b] = recipes.get(ch)
          if (game.dialog) game.action('close')
          game.pairParts(cells.indexOf(a), cells.lastIndexOf(b))
          game.tick(Date.now() + 850)
        }
        assert.equal(game.parts.hiddenCount, bonus.length)
      }
      game.tick(Date.now() + 850)
      assert.equal(game.complete, true)
      assert.equal(game.stars, 3)
      game.action('next')
    }
    assert.equal(game.dialog, 'levels')
    assert.equal(game.page, Math.ceil(total / PAGE) - 1)
  }
  const restored = new Game(platform)
  assert.equal(restored.data.stars.reduce((n, m) => n + m, 0), 360)
  assert.equal(restored.data.parts.rounds.reduce((n, r) => n + r.best, 0), 720)
})
