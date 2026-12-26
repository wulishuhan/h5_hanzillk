const { PAGE, BOOK_PAGE, SPRINT } = require('./game')
const { lessons, recipes } = require('./parts')
const { ink, jade, red, gold, box, gradient, line, diamond, star, clouds, icon } = require('./art')

function gridPaper(v, x, y, size, filled) {
  const c = v.c
  const r = size / 2
  box(c, x - r, y - r, size, size, 5, filled ? '#fff0ca' : '#fffbef', filled ? '#c57b38' : '#bb5940', 1.6)
  if (!filled) {
    for (let k = -r + 3; k < r - 1; k += 7) {
      line(c, [x + k, y, x + k + 3, y], '#da9986')
      line(c, [x, y + k, x, y + k + 3], '#da9986')
    }
  }
}

function scroll(v, board, merging, number, game) {
  const c = v.c
  const { extra, boardY } = v.d
  const { lines, source, targets, blanks, bonus } = board.poem
  const top = 78 + extra * 0.1
  const y = 171 + extra * 0.25
  const title = game.tutorial ? '清明  ·  杜牧' : '第' + number + '关  ·  ' +
    (board.poem.challenge ? '挑战关' : source.author)
  if (!game.sprint) {
    if (game.tutorial) {
      line(c, [-72,26,72,26], '#ba995d', 2)
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 72
        const done = i < board.count
        const color = done ? jade : i === board.count ? red : '#fff6df'
        box(c, x-19, 7, 38, 38, 7, color, '#c69d5c', 1.5)
        box(c, x-16, 10, 32, 32, 5, null, '#ffdf9d')
        v.text(done ? board.poem.targets[i] : String(i+1), x, 26, done ? 27 : 21,
          i <= board.count ? '#fff7de' : '#89663b', done ? 'brush' : 'serif')
      }
    } else v.text(source.title, 0, 26, Math.min(32, 400 / source.title.length), jade, 'brush')
  }
  clouds(c, 0, top, title.length * 10, gold)
  v.text(title, 0, top, 21, red)
  // 横卷上保留原句的字距，同一字出现多次会一并填入。
  box(c, -217, y - 63, 434, 132, 4, 'rgba(104,62,20,0.17)')
  box(c, -217, y - 65, 434, 130, 3, gradient(c, y - 65, 130, '#f7dfaf', '#fff2cd'), '#b08046')
  box(c, -210, y - 60, 420, 120, 1, gradient(c, y - 60, 120, '#fff9e9', '#fdf0d1'), '#cc9a53')
  for (const s of [-1, 1]) {
    const x = 219 * s
    box(c, x - 6, y - 75, 12, 150, 4, '#664328', '#462d21')
    box(c, x - 8, y - 68, 16, 136, 4, '#1b5549', '#0f392e')
    line(c, [x - 3, y - 66, x - 3, y + 66], '#54816a', 2)
    for (const k of [-1, 1]) box(c, x - 8, y + k * 61 - 3, 16, 6, 1, '#e6b361', '#9c7337')
  }
  let destination
  lines.forEach((text, row) => {
    const step = text.length === 7 ? 56 : 64
    const cy = y + (row - 0.5) * 55
    text.split('').forEach((ch, i) => {
      const x = (i - (text.length - 1) / 2) * step
      const blank = targets.includes(ch)
      if (ch === merging && !destination) destination = [x, cy]
      const filled = board.found.includes(ch) && ch !== merging
      if (blank) gridPaper(v, x, cy, 46, filled)
      if (!blank || filled) v.text(ch, x, cy, 41, blank ? red : ink, 'brush')
    })
  })
  const cy = boardY - 26
  v.mist(0, cy, 650, 78, 0.98)
  if (game.tutorial) {
    const prompt = ['把“氵”拖到“青”上', '再点“日”和“月”', '用“纟”和“分”拼出“纷”', '一个“纷”填好两格，诗句补全了'][board.count]
    v.text(prompt, 0, cy, 24, jade)
    return destination
  }
  v.text('填空 ' + board.filled + '/' + blanks.length, -205, cy, 19, jade, 'serif', 'left')
  if (!game.sprint && !board.done) {
    if (board.mistake) box(c, -60, cy - 17, 120, 34, 17, '#fff0dc', red, 1.5)
    hearts(c, 0, cy, board.hearts)
  } else {
    const gap = Math.min(35, 148 / blanks.length)
    for (let i = 0; i < blanks.length; i++) {
      const x = (i - (blanks.length - 1) / 2) * gap
      diamond(c, x, cy, 7, gold)
      diamond(c, x, cy, 5.5, i < board.filled ? jade : '#fffae6')
    }
  }
  const status = board.quota && !board.done
    ? '找藏字 ' + Math.min(board.quota, board.hiddenCount) + '/' + board.quota
    : game.sprint ? board.score + ' 分' : '藏字 ' + board.hiddenCount + '/' + bonus.length
  v.text(status, 205, cy, 19, board.bonusLeft ? red : ink, 'serif', 'right')
  if (!game.sprint) v.region('album', 167, cy, 136, 42)
  return destination || [164, cy]
}

function merge(v, board, fx, t, center, target) {
  const c = v.c
  const y = v.d.boardY + v.d.boardH / 2
  const fly = Math.max(0, (t - 0.56) / 0.44) ** 2
  const fade = Math.min(1, (1 - t) * 5)
  c.save()
  c.globalAlpha = fade
  box(c, -235, v.d.boardY + 5, 470, v.d.boardH - 10, 16, 'rgba(4,35,27,0.33)')
  if (t < 0.25) {
    const f = 1 - (1 - t * 4) ** 2
    fx.path.forEach((index, i) => {
      const [px, py] = center(index)
      c.save()
      c.translate(px * (1 - f) + (i - 0.5) * 58 * f, py + (y - py) * f)
      v.tile(board.cells[index], 80 - 20 * f, 80 - 20 * f, 'hint', -1)
      c.restore()
    })
  } else {
    const burst = Math.min(1, (t - 0.25) * 2)
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8
      const r = (i % 2 ? 62 : 76) + burst * 40
      diamond(c, Math.cos(a) * r, y + Math.sin(a) * r, (1 - burst) * 5, '#fff2a5')
    }
    c.translate(target[0] * fly, y + (target[1] - y) * fly)
    const scale = 1 + 0.12 * Math.sin(Math.min(1, (t - 0.25) * 5) * Math.PI) - fly * 0.6
    c.scale(scale, scale)
    c.rotate(-0.06 * (1 - fly))
    box(c, -55, -55, 110, 110, 15, '#fff1bd', '#ad6825', 2.5)
    box(c, -49, -49, 98, 98, 10, fx.bonus ? '#aa5a18' : red, '#fff7d7', 2)
    v.text(fx.ch, 0, -1, 83, '#fff9df', 'brush')
  }
  c.restore()
}

function collection(v, slots, x, y, span) {
  const step = Math.min(47, span / slots.length)
  const size = step - 5
  slots.forEach((ch, i) => {
    const cx = x + (i - (slots.length - 1) / 2) * step
    box(v.c, cx - size / 2, y - size / 2, size, size, 6,
      ch ? jade : '#fff8e4', ch ? '#d5af62' : '#c69754', 1.3)
    v.text(ch || '？', cx, y, size * 0.77, ch ? '#ffefbe' : '#a16033', 'brush')
  })
}

function familyRow(v, group, y) {
  const { part, slots, missing } = group
  const width = Math.min(290, slots.length * 47)
  v.text(part, -width / 2 - 40, y, 36, jade, 'brush')
  v.text((slots.length - missing) + ' / ' + slots.length, -width / 2 + 10, y, 19, ink)
  collection(v, slots, 61, y, width)
}

function controls(v, game, drag) {
  const { messageY: y, actionsY } = v.d
  const board = game.parts
  const selected = drag ? drag.part : game.picked[0]
  const complete = board.found.length === board.words.length
  v.mist(0, y, 630, 97, 1)
  if (game.tutorial) {
    const target = board.poem.targets[board.count]
    const pair = recipes.get(target)
    const first = board.cells[selected]
    let message = ['也可以依次点两块金色字牌', '拼出的“清”已经填进诗句了', '同一个字，只要拼一次',
      game.tutorial === 'sprintHome' ? '挑战有 3 颗心，拼错扣一颗' :
        game.tutorial === 'normalHome' ? '普通模式有 3 颗心，连错两次扣一颗' : '练习完成，回首页选择模式'][board.count]
    if (game.notice) message = game.notice.text
    else if (pair && pair.includes(first)) {
      const ready = drag && drag.target !== selected && pair.includes(board.cells[drag.target])
      message = ready ? '松手拼出“' + target + '”' : '再选“' + pair.replace(first, '') + '”'
    }
    v.text(message, 0, y, 20, jade)
    if (board.done) {
      const label = game.tutorial === 'sprintHome' ? '开始 ' + SPRINT.duration / 1000 + ' 秒挑战' :
        game.tutorial === 'normalHome' ? '进入普通模式' : '返回首页'
      v.button('finishTutorial', label, null, 0, actionsY, 238, 58, true, 22)
    } else {
      v.mist(0, actionsY, 456, 74, 1)
      v.text('练习不计时，拼错不扣心', 0, actionsY, 18, ink)
    }
    return
  }
  if (selected != null && !board.locked.includes(board.cells[selected])) {
    const other = drag && drag.target !== selected ? board.cells[drag.target] : null
    const group = !other && !game.sprint && board.family(board.cells[selected])
    if (group) familyRow(v, group, y)
    else {
      v.text(board.cells[selected] + '  +  ' + (other || '？'), -87, y, 30, jade, 'brush')
      v.text(other ? '松手拼字' : '再选一块拼字', 71, y, 20, ink)
    }
  } else if (game.notice) {
    v.text(game.notice.text, 0, y, 21, game.fx && game.fx.type === 'wrong' ? red : jade)
  } else if (board.poemDone && board.bonusLeft) {
    v.text('诗句已补全，再找 ' + board.bonusLeft + ' 个不同的藏字', 0, y, 20, red)
  } else if (board.locked.length) {
    v.text('先拼出“' + board.locked.join('”和“') + '”，解锁新部件', 0, y, 21, red)
  } else if (board.bonusLeft && !board.count) {
    v.text('补全诗句，拼出任意 ' + board.quota + ' 个藏字', 0, y, 20, jade)
  } else {
    const message = complete ? '本关字册已集齐' : board.done ? '还能找藏字' :
      board.count ? '部件可以重复使用' : '拖动或点选两块拼字'
    const group = !game.sprint && !game.hint && board.nextFamily()
    if (group) familyRow(v, group, y)
    else v.text(message, 0, y, 20, ink)
  }
  if (game.sprint) {
    if (game.sprint.hintAvailable) {
      v.button('shuffle', '重排', 'shuffle', -102, actionsY, 174, 54)
      v.button('sprintHint', '提示 1 次', 'hint', 102, actionsY, 174, 54, true)
    } else v.button('shuffle', '重排', 'shuffle', 0, actionsY, 196, 54, true)
    return
  }
  v.button(board.done ? 'partsWin' : 'shuffle', board.done ? '成绩' : '重排',
    board.done ? 'scroll' : 'shuffle', -162, actionsY, 136, 54)
  const last = board.index === lessons.length - 1
  if (board.done) v.button('next', last ? '选关' : '下一关', null, 0, actionsY, 146, 56, true)
  else v.hintButton(game, actionsY)
  v.button('album', '字册', 'book', 162, actionsY, 136, 54)
}

function drawParts(v, game, now, drag, number) {
  const board = game.parts
  const { w, scale, start, boardY, stepX, stepY } = v.d
  const { fx, hint } = game
  const t = fx ? Math.max(0, Math.min(1, (now - fx.start) / fx.duration)) : 0
  const merging = fx && fx.type === 'merge'
  const destination = scroll(v, board, merging && fx.ch, number, game)
  const c = v.c
  c.save()
  c.translate(-240, boardY)
  v.boardFrame()
  c.restore()
  const cols = board.poem.cols
  const center = i => [(i % cols + 0.5 - cols / 2) * stepX, boardY + 15 + (Math.floor(i / cols) + 0.5) * stepY]
  const tileScale = Math.min(1, stepX / 104, stepY / 100)
  const guidedPair = game.tutorial && !board.done ? recipes.get(board.poem.targets[board.count]) : null
  board.cells.forEach((ch, i) => {
    const [x, y] = center(i)
    c.save()
    c.translate(x, y)
    c.scale(tileScale, tileScale)
    const selected = drag ? drag.part === i || drag.target === i : game.picked.includes(i)
    const wrong = fx && fx.type === 'wrong' && fx.path.includes(i)
    const light = guidedPair ? guidedPair.includes(ch) : hint && hint.includes(i)
    if (guidedPair && !light) c.globalAlpha = 0.42
    if (wrong) c.translate(Math.sin(t * Math.PI * 5) * 5, 0)
    if (fx && fx.type === 'shuffle') c.scale(0.76 + t * 0.24, 0.76 + t * 0.24)
    if (drag && drag.moved && i === drag.part) c.globalAlpha = 0.45
    if (board.locked.includes(ch) || (merging && fx.unlock && fx.ch === ch)) {
      box(c, -47, -45, 94, 91, 10, v.style.frame, '#d4b272', 1.7)
      box(c, -42, -40, 84, 81, 7, null, '#9d8d53')
      v.text(ch, 0, -9, 48, '#e7c98a', 'brush')
      v.text('待解锁', 0, 24, 16, '#fff0c8')
    } else {
      v.tile(ch, 94, 91, wrong ? 'wrong' : selected ? 'on' : light ? 'hint' : 'idle', -1)
    }
    c.restore()
  })
  if (guidedPair && !drag && !merging && !game.picked.length) {
    const [a,b] = Array.from(guidedPair, ch => center(board.cells.indexOf(ch)))
    const length = Math.hypot(b[0]-a[0], b[1]-a[1])
    c.save()
    c.translate(a[0],a[1])
    c.rotate(Math.atan2(b[1]-a[1], b[0]-a[0]))
    for (let x=38; x<length-52; x+=14) {
      diamond(c, x, 0, 5, '#fff4cc')
      diamond(c, x, 0, 3, red)
    }
    const tip = length - 36
    for (const [color,width] of [['#fff4cc',9],[red,5]]) {
      line(c, [tip-10,-10,tip,0,tip-10,10], color, width)
    }
    c.restore()
  }
  controls(v, game, drag)
  if (merging) merge(v, board, fx, t, center, fx.unlock ? center(board.cells.indexOf(fx.ch)) : destination)
  if (drag && drag.moved && !board.locked.includes(board.cells[drag.part])) {
    c.save()
    c.translate((drag.x - w / 2) / scale, (drag.y - start) / scale - 58)
    c.rotate(-0.07)
    c.shadowBlur = 14
    c.shadowColor = 'rgba(23,45,33,0.3)'
    v.tile(board.cells[drag.part], 82, 81, 'hint', -1)
    c.restore()
  }
}

function album(v, game) {
  const b = game.parts
  const start = game.page * BOOK_PAGE
  const collected = new Set([...b.archive, ...b.found.filter(ch => b.poem.bonus.includes(ch))]).size
  v.text('入诗 ' + b.count + '/' + b.poem.targets.length + '     藏字 ' + collected + '/' + b.poem.bonus.length,
    0, 100, 18, jade)
  b.words.slice(start, start + BOOK_PAGE).forEach((ch, i) => {
    const [a, second] = recipes.get(ch)
    const x = i % 2 ? 89 : -89
    const y = 151 + Math.floor(i / 2) * 71
    const found = b.found.includes(ch) || b.archive.includes(ch)
    const bonus = b.poem.bonus.includes(ch)
    const color = bonus ? '#9d611b' : jade
    box(v.c, x - 84, y - 31, 168, 62, 10, '#fffaed', '#dfbf88')
    box(v.c, x - 75, y - 23, 46, 46, 7, found ? color : '#f6e8ce', '#d2b079')
    v.text(found ? ch : '？', x - 52, y, 32, found ? '#fff8de' : '#936338', 'brush')
    v.text(bonus ? '藏字' : b.poem.unlocks.includes(ch) ? '部件' : '入诗', x + 26, y - 13, 14, color)
    v.text(a + ' + ' + (found ? second : '？'), x + 26, y + 10, 22, ink)
  })
  const total = Math.ceil(b.words.length / BOOK_PAGE)
  if (total > 1) v.pager(game.page, total, 423)
  else v.text('同一块部件能反复使用', 0, 422, 16, '#835d32')
  if (b.done) {
    v.button('restart', '重玩本关', null, -88, 484, 154, 48, false, 19)
    const more = b.hiddenCount < b.poem.bonus.length && (game.hintsLeft > 0 || game.canEarnHints || game.hint)
    v.button(more ? 'hint' : 'close', more ? '提示藏字' : '返回', null, 88, 484, 154, 48, true, 19)
  } else v.button('close', '继续拼字', null, 0, 484, 190, 48, true, 19)
}

function victory(v, board) {
  const { lines, source, bonus } = board.poem
  for (let k = 0; k < 3; k++) {
    star(v.c, (k - 1) * 62, k === 1 ? 104 : 113, k === 1 ? 29 : 22, k < board.stars)
  }
  v.sourceLabel(source, 166)
  lines.forEach((str, i) => v.text(str, 0, 219 + i * 46, 35, ink, 'brush'))
  v.text(board.score + ' 分    ·    藏字 ' + board.hiddenCount + ' / ' + bonus.length, 0, 320, 20, jade)
  const awards = [['完成目标', true], ['不用提示', !board.helped], ['多找一字', board.extraStar]]
  awards.forEach(([label, earned], i) => {
    const x = (i - 1) * 116
    star(v.c, x - 35, 369, 11, earned)
    v.text(label, x + 13, 369, 17, earned ? '#844522' : '#806e59')
  })
  const more = board.hiddenCount < bonus.length
  const note = !board.extraStar ? '再拼出一个藏字，就能多拿一星' :
    more ? '诗句已补全，还能发现更多藏字' : '本关字册已全部集齐'
  v.text(note, 0, 420, 17, red)
  v.button(more ? 'close' : 'album', more ? '继续找字' : '查看字册', null, -88, 483, 154, 50, false, 19)
  v.button('next', board.index + 1 < lessons.length ? '下一关' : '返回选关', null, 88, 483, 154, 50, true, 19)
}

function levels(v, game) {
  const start = game.page * PAGE
  const { rounds, level } = game.data.parts
  const total = rounds.reduce((sum, row) => sum + (row ? row.best : 0), 0)
  v.text('偏旁拼字', -62, 96, 18, jade)
  star(v.c, 19, 96, 11, true)
  v.text(total + ' / ' + lessons.length * 3, 84, 96, 18)
  lessons.slice(start, start + PAGE).forEach((stage, k) => {
    const i = start + k
    const y = 145 + k * 54
    const active = i === level
    const row = rounds[i]
    const color = active ? '#fff5db' : ink
    v.region('level:' + i, 0, y, 356, 52)
    box(v.c, -178, y - 23, 356, 46, 10, active ? jade : '#fff9e8', active ? jade : '#dbbf89')
    v.text(String(i + 1).padStart(2, '0'), -149, y, 17, active ? '#ffda88' : gold)
    v.levelTitle(stage.source.title, y, color)
    if (row && row.best) {
      for (let s = 0; s < 3; s++) star(v.c, 23 + s * 21, y, 10, s < row.best)
    }
    const label = stage.challenge ? '挑战关' : row ? row.found.length + '/' + (stage.targets.length + stage.bonus.length + stage.unlocks.length) + ' 字' :
      stage.quota ? stage.quota + ' 个藏字' : stage.unlocks.length ? '连环拼字' : stage.targets.length + ' 字待拼'
    v.text(label, 159, y, 16, active ? color : stage.challenge ? red : '#745c3e', 'serif', 'right')
  })
  v.levelPager(game.page, Math.ceil(lessons.length / PAGE))
}

function hearts(c, x, y, count) {
  for (let i = 0; i < SPRINT.hearts; i++) {
    c.save()
    c.translate(x + (i - (SPRINT.hearts - 1) / 2) * 36, y)
    c.beginPath()
    c.moveTo(0, 12)
    c.bezierCurveTo(-26, -4, -9, -20, 0, -9)
    c.bezierCurveTo(9, -20, 26, -4, 0, 12)
    c.fillStyle = i < count ? '#c63824' : '#d8ccba'
    c.fill()
    c.restore()
  }
}

function sprintBar(v, game) {
  const left = game.left
  const color = left <= 15000 ? red : jade
  box(v.c, -230, 0, 460, 48, 24, '#fff7df', '#b88c52')
  hearts(v.c, -155, 24, game.sprint.hearts)
  box(v.c, -80, 17, 178, 14, 7, '#e5d7b8')
  const w = 178 * left / game.limit
  if (w > 0) box(v.c, -80, 17, w, 14, Math.min(7, w / 2), color)
  icon(v.c, 'clock', 130, 24, 22, color)
  v.text(Math.ceil(left / 1000) + ' 秒', 180, 24, 20, color)
}

function sprintPanel(v, game) {
  const { dialog, parts, sprint, goals } = game
  const intro = dialog === 'sprintIntro'
  const lost = dialog === 'sprintLost'
  const won = dialog === 'sprintWon'
  const index = intro ? game.sprintIndex : parts.index
  const best = game.data.parts.times && game.data.parts.times[index]
  const time = ms => (ms / 1000).toFixed(1) + ' 秒'
  const canRevive = lost && !sprint.revived && goals.tickets > 0
  const video = lost && game.rewardAvailable
  const spread = lost && !canRevive && !video && !game.pendingAd ? 16 : 0
  v.sourceLabel(lessons[index].source, 110 + spread)
  if (lost) collection(v, parts.poem.targets.map(ch => parts.found.includes(ch) ? ch : null), 0, 164 + spread * 2, 300)
  else hearts(v.c, 0, 164, intro ? SPRINT.hearts : sprint.hearts)
  const heading = intro ? SPRINT.duration / 1000 + ' 秒完成目标' : won ? '用时 ' + time(game.elapsed) :
    parts.poemDone && parts.bonusLeft ? '还差 ' + parts.bonusLeft + ' 个藏字' :
    lost && parts.found.length ? '还差 ' + parts.remaining + ' 个字' :
      '已拼 ' + parts.count + ' / ' + parts.poem.targets.length + ' 字'
  v.text(heading, 0, 220 + spread * 3, 32, jade, 'brush')
  const benefit = lost && (canRevive || video)
    ? (parts.poem.challenge ? '加 ' : '保留进度，加 ') + SPRINT.revive / 1000 + ' 秒' +
      (sprint.hearts < SPRINT.hearts ? '和一颗心' : '') + (parts.poem.challenge ? '，提示 1 次' : '')
    : '可免费重试，或去每日任务领券'
  const quota = intro ? lessons[index].quota : parts.quota
  const task = quota ? '补全诗句，拼出任意 ' + quota + ' 个藏字' : '没有提示，藏字只加分不加时'
  const lines = intro ? ['拼错扣一颗心，重复拼字不扣心', task, '每局最多续玩一次，普通进度保留'] :
    won ? [...parts.poem.lines, game.record ? '刷新本关最快纪录' : '本关最快 ' + time(best)] :
    lost ? ['剩余 ' + Math.ceil(game.left / 1000) + ' 秒    ·    藏字 ' + parts.hiddenCount,
      game.notice ? game.notice.text : sprint.revived ? '本局已续玩，可免费重试' :
      game.pendingAd ? '等待播放结果' : benefit] :
    ['剩余 ' + Math.ceil(game.left / 1000) + ' 秒', quota ? '藏字目标 ' + Math.min(parts.hiddenCount, quota) + '/' + quota : '拼错扣一颗心，藏字只加分', '退出挑战将返回原来的普通关卡']
  lines.forEach((s, i) => v.text(s, 0, 273 + spread * 4 + i * 39, won && i < 2 ? 26 : 18, i === 2 ? red : ink, won && i < 2 ? 'brush' : 'serif'))
  if (game.pendingAd) return
  if (video) v.button('reward', '看完广告续玩', 'video', canRevive ? -78 : 0, 388, canRevive ? 191 : 288, 52, true, 18)
  if (canRevive) v.button('revive', video ? '用券（余 ' + goals.tickets + '）' : '用 1 张券续玩（余 ' + goals.tickets + '）',
    video ? null : 'ticket', video ? 103 : 0, 388, video ? 142 : 288, 52, !video, 17)
  if (intro) v.text('第 ' + (index + 1) + ' 关    ·    ' + (best ? '最快 ' + time(best) : '独立计时'), 0, 405, 18, jade)
  const next = won && parts.index + 1 < lessons.length
  const action = intro ? 'startSprint' : next ? 'nextSprint' : lost || won ? 'retrySprint' : 'continueSprint'
  const label = intro ? '开始挑战' : next ? '挑战下一关' : lost || won ? '免费重试' : '继续挑战'
  v.button(intro ? 'close' : 'exitSprint', '普通拼字', null, -88, 474, 158, 52, false, 18)
  v.button(action, label, null, 88, 474, 158, 52, true, 18)
}

function partsLostPanel(v, game) {
  const { parts, notice, pendingAd, platform } = game
  v.sourceLabel(parts.poem.source, 115)
  hearts(v.c, 0, 171, 0)
  v.text('第 ' + (parts.index + 1) + ' 关 · 已填 ' + parts.filled + '/' + parts.poem.blanks.length + ' 格', 0, 225, 26, jade)
  v.text('连错两次扣一颗心，新字中断连错', 0, 271, 18, ink)
  if (pendingAd) {
    v.text('等待播放结果', 0, 384, 21, jade)
    return
  }
  if (notice) v.text(notice.text, 0, 318, 18, red)
  if (game.rewardAvailable) {
    if (!notice) v.text('复活后保留本关进度', 0, 318, 18, jade)
    v.button('reward', '看完广告补回 1 颗心', 'video', 0, 383, 334, 54, true, 18)
  } else if (game.reviveRetryIn === 0) {
    v.button('retryVideo', '重新获取复活广告', null, 0, 383, 260, 54, false, 18)
  } else {
    const loading = platform.ads && platform.ads.rewardLoading
    v.text(loading ? '正在获取复活广告' : '广告暂不可用，可选择其他关卡', 0, 383, 19, ink)
  }
  v.button('home', '返回首页', null, -88, 474, 158, 52, false, 18)
  v.button('levels', '其他关卡', null, 88, 474, 158, 52, true, 18)
}

function partsPanel(v, game) {
  if (game.dialog.startsWith('sprint')) return sprintPanel(v, game)
  if (game.dialog === 'partsLost') return partsLostPanel(v, game)
  if (game.dialog === 'album') return album(v, game)
  if (game.dialog === 'partsWin') return victory(v, game.parts)
  if (game.dialog === 'levels') return levels(v, game)
  v.text('氵 + 青 = 清', 0, 127, 36, jade, 'brush')
  v.text('日 + 青 = 晴', 0, 177, 36, red, 'brush')
  const notes = [
    '把两块拖到一起，或依次点选。',
    '顺序不限，部件可以反复使用。',
    '初始 3 颗心，重玩不补心。',
    '连错两次扣一颗，新字中断连错。',
    '每补一个字得 100 分，叠字一起填。',
    '解锁部件或拼出藏字得 50 分。',
    '有藏字目标时，拼出不同的藏字。',
    '完成目标、不用提示、多找一藏字，',
    '每达成一个目标就能获得一星。'
  ]
  notes.forEach((text, i) => v.text(text, 0, 218 + i * 26, 18, i === 2 || i === 3 ? red : ink))
  v.button('close', '知道了', null, 0, 481, 190, 50, true)
}

module.exports = { drawParts, partsPanel, sprintBar }
