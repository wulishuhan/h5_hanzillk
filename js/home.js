const { SPRINT } = require('./game')
const poems = require('./poems')
const { lessons, recipes } = require('./parts')
const { quizBanner, quizPanel, skinsPanel } = require('./quizView')
const { ink, jade, red, gold, box, gradient, line, dot, diamond, star, clouds, icon } = require('./art')

const cards = [
  ['classic', '经典闯关', 'scroll', '#f4ddab'],
  ['parts', '偏旁拼字', 'parts', '#d5e6ce'],
  ['pair', '接下句', 'book', '#e0e2ce'],
  ['flower', '飞花令', 'flower', '#f7d7b5']
]

function scores(data) {
  const classic = data.stars.reduce((n, s) => n + (s || 0), 0)
  const parts = data.parts.rounds.reduce((n, row) => n + (row ? row.best : 0), 0)
  return {
    classic, parts, stars: classic + parts,
    max: (poems.length + lessons.length) * 3,
    played: data.stars.filter(Boolean).length, assembled: data.parts.rounds.filter(r => r && r.best).length
  }
}

function sprite(v, i, x, y, size) {
  const atlas = v.platform.images.modes
  if (!atlas) return icon(v.c, cards[i][2], x, y, size * 0.58, jade)
  const half = atlas.width / 2
  v.c.drawImage(atlas, i % 2 * half, Math.floor(i / 2) * half, half, half, x - size / 2, y - size / 2, size, size)
}

function modeCard(v, i, record) {
  const c = v.c
  const [id, label, , tint] = cards[i]
  const name = id === 'parts' ? '拼字选关' : label
  const x = i === 1 || i === 2 ? -119 : 119
  const y = v.d.modes + (i > 1 ? 119 : 0)
  const button = id === 'parts' ? 'partsLevels' : 'mode:' + id
  v.region(button, x, y, 224, 110)
  c.save()
  c.translate(x, y + (v.pressed === button ? 3 : 0))
  box(c, -111, -49, 222, 106, 17, 'rgba(57,35,18,0.20)')
  box(c, -111, -51, 222, 105, 16, '#b98847', '#966b39')
  box(c, -111, -53, 222, 104, 16, gradient(c, -53, 104, '#fffdf1', tint), '#98652d', 1.3)
  box(c, -106, -48, 212, 94, 12, null, '#fffdfa', 2)
  box(c, -103, -45, 206, 88, 10, null, '#d1af77', 0.8)
  sprite(v, i, -58, -2, 98)
  v.text(name, 44, -13, name.length === 4 ? 26 : 29, ink, 'brush')
  v.text(record, 44, 20, 16, '#724424')
  c.restore()
}

function title(v) {
  const { title: y } = v.d
  const c = v.c
  v.mist(0, y, 588, 166, 0.81)
  const offsets = [0, -5, 1, -3, 2]
  Array.from('汉字连连看').forEach((ch, i) => {
    const x = (i - 2) * 73 - 17
    c.save()
    c.translate(x, y + offsets[i])
    c.rotate([-.08, .03, -.05, .04, -.04][i])
    v.text(ch, 0, 4, 81, '#fff7d6', 'brush')
    v.text(ch, 0, 0, 81, v.style.ink, 'brush')
    c.restore()
  })
  c.save()
  c.translate(186, y - 5)
  c.rotate(-0.07)
  box(c, -13, -35, 26, 70, 4, red)
  box(c, -10.5, -32, 21, 64, 2, null, '#ffdfad')
  Array.from('古诗词').forEach((ch, i) => v.text(ch, 0, (i - 1) * 20, 18, '#fff1cc', 'brush'))
  c.restore()
}

function partTiles(v, game, time) {
  const c = v.c
  const { tiles: y } = v.d
  // 回到首页时复习刚学会的字，不直接揭开下一关的谜底。
  const { rounds, level } = game.data.parts
  const round = rounds[level]
  const word = round && round.found.length ? round.found[round.found.length - 1] : '清'
  const text = recipes.get(word) + word
  const pulse = time / 390 - 1.5
  v.region('sprintHome', 0, y, 408, 110)
  for (const x of [-74, 66]) {
    dot(c, x, y, 17, jade, '#e4bc75', 1.5)
    if (x < 0) {
      line(c, [x - 8, y, x + 8, y], '#fff2cd', 3)
      line(c, [x, y - 8, x, y + 8], '#fff2cd', 3)
    } else {
      for (const dy of [-3, 3]) line(c, [x - 8, y + dy, x + 8, y + dy], '#fff2cd', 3)
    }
  }
  text.split('').forEach((ch, i) => {
    const size = i === 2 ? 88 : 78
    const lift = Math.max(0, 1 - Math.abs(pulse - i))
    c.save()
    c.translate([-143, -5, 142][i], y - 6 * lift)
    c.rotate([-.07, .04, .06][i])
    c.shadowBlur = 7 * v.platform.screen.ratio
    c.shadowOffsetY = 5 * v.platform.screen.ratio
    c.shadowColor = 'rgba(73,40,18,0.22)'
    box(c, -size / 2, -size * 0.56, size, size * 1.13, 10, '#956133')
    c.shadowColor = 'transparent'
    box(c, -size / 2, -size * 0.58, size, size * 1.12, 10, '#dcae64', '#965921')
    box(c, -size / 2, -size * 0.59, size, size * 1.06, 10,
      gradient(c, -size / 2, size, v.style.paper, i === 2 || lift > 0.25 ? '#ffda7d' : v.style.shade), '#c0914d')
    box(c, -size / 2 + 4, -size * 0.59 + 4, size - 8, size * 1.06 - 8, 7, null, '#d4af6f')
    v.text(ch, 0, -3, size * 0.76, i === 2 || lift > 0.5 ? red : v.style.ink, 'brush')
    c.restore()
  })
}

function playButton(v, target) {
  const c = v.c
  const { play: y } = v.d
  v.region('sprintHome', 0, y, 336, 87)
  c.save()
  c.translate(0, y + (v.pressed === 'sprintHome' ? 4 : 0))
  box(c, -170, -33, 340, 82, 41, 'rgba(57,24,6,0.22)')
  box(c, -169, -39, 338, 83, 41, '#803018', '#6c2811', 1.5)
  box(c, -169, -43, 338, 83, 41, gradient(c, -40, 79, '#e9733e', '#a62a15'), '#f6c66b', 3)
  box(c, -163, -37, 326, 71, 35, null, '#ffd495', 1.3)
  for (const side of [-1, 1]) {
    diamond(c, 127 * side, -2, 4, '#ffe3a0')
    line(c, [side * 98, -2, side * 116, -2], '#ffce87', 1.5)
  }
  const action = SPRINT.duration / 1000 + '秒拼字'
  v.text(action, 0, 0, 42, '#892715', 'brush')
  v.text(action, 0, -3, 42, '#fff8d7', 'brush')
  c.restore()
  const label = '第 ' + (target.index + 1) + ' / ' + lessons.length + ' 关  《' + target.poem.title + '》'
  v.mist(0, y + 69, 460, 68, 0.93)
  v.text(label, 0, y + 69, Math.min(19, 424 / label.length), '#694220')
}

function counters(v, game, stats) {
  const c = v.c
  for (const [id, x, str] of [['profile', -166, stats.stars + '/' + stats.max], ['daily', -28, String(game.goals.tickets)]]) {
    v.region(id, x, 32, 126, 50)
    box(c, x - 62, 14, 124, 40, 20, '#d5ad6c')
    box(c, x - 62, 12, 124, 40, 20, '#fff8de', '#b58849', 1.2)
    if (id === 'profile') star(c, x - 40, 31, 15, true)
    else {
      icon(c, 'ticket', x - 40, 32, 25, red)
      dot(c, x + 43, 32, 14, jade)
      line(c, [x + 36, 32, x + 50, 32], '#fff1c6', 2)
      line(c, [x + 43, 25, x + 43, 39], '#fff1c6', 2)
    }
    v.text(str, x + (id === 'profile' ? 13 : 0), 31, str.length > 7 ? 16 : 19)
  }
  v.button('skins', '', 'skins', 73, 30, 47, 47)
  v.button('sound', '', game.data.sound ? 'sound' : 'muted', 137, 30, 47, 47)
  v.button('guide', '', 'help', 203, 30, 47, 47)
}

function drawHome(v, game, now) {
  const stats = scores(game.data)
  const target = lessons[game.data.parts.sprintLevel] ?
    { index: game.data.parts.sprintLevel, poem: lessons[game.data.parts.sprintLevel].source } : game.destination('parts')
  const { tools: y, w, start, scale } = v.d
  const c = v.c
  c.save()
  v.space(w / 2, start, scale)
  counters(v, game, stats)
  title(v)
  partTiles(v, game, v.platform.reducedMotion || game.dialog ? 0 : now - game.homeAt)
  playButton(v, target)
  quizBanner(v, game)
  modeCard(v, 0, stats.played + ' / ' + poems.length + ' 关')
  modeCard(v, 1, stats.assembled + ' / ' + lessons.length + ' 关')
  modeCard(v, 2, game.data.high.pair ? '最佳 ' + game.data.high.pair + ' 分' : '限时接诗')
  modeCard(v, 3, game.data.high.flower ? '最佳 ' + game.data.high.flower + ' 分' : '按字寻诗')
  const tools = [['daily', '每日任务', game.goals.daily], ['medals', '成就', game.goals.achievements], ['profile', '战绩', []]]
  tools.forEach(([id, label, entries], i) => {
    const x = (i - 1) * 136
    v.mist(x, y + 24, 202, 87, 0.96)
    v.region(id, x, y - 1, 115, 102)
    dot(c, x, y - 12, 30, '#ac7d42')
    dot(c, x, y - 14, 30, '#fff1c8', '#af7636', 1.3)
    dot(c, x, y - 14, 26, v.pressed === id ? '#0f3a31' : jade, '#ba9353', 1.2)
    icon(c, id, x, y - 14, 31, '#fff3c2')
    v.text(label, x, y + 34, 19)
    if (entries.some(row => row.ready)) dot(c, x + 22, y - 35, 7.5, '#c53b20', '#ffedbe', 2)
  })
  c.restore()
}

function goalsPanel(v, game) {
  const { goals } = game
  const daily = game.dialog === 'daily'
  const rows = daily ? goals.daily : goals.achievements
  const c = v.c
  icon(c, 'ticket', -64, 99, 25, red)
  v.text('加时券  ' + goals.tickets + ' 张', 15, 99, 18, jade)
  rows.forEach((row, i) => {
    const y = 161 + 87 * i
    box(c, -177, y - 37, 354, 76, 12, '#fffbed', '#d9b683')
    v.text(row.title, -158, y - 13, 19, ink, 'serif', 'left')
    v.text('券 +' + row.reward, 44, y - 12, 16, red, 'serif', 'right')
    box(c, -157, y + 11, 142, 8, 4, '#e6d8bc')
    if (row.value) box(c, -157, y + 11, 142 * row.value / row.target, 8, 4, jade)
    v.text(row.value + '/' + row.target, 18, y + 14, 15, '#785936')
    if (row.claimed) v.text('已领取', 113, y, 17, '#76694c')
    else if (row.ready) v.button('claim:' + row.id, '领取', null, 112, y, 95, 42, true, 17)
    else {
      const parts = ['part', 'bonus', 'book'].includes(row.id)
      v.button(parts ? 'mode:parts' : 'mode:classic', parts ? '去拼字' : '去连诗', null, 112, y, 95, 42, false, 17)
    }
  })
  const message = game.notice ? game.notice.text : daily ? '每日零点更新，限时开局可用券加 15 秒' : '成就奖励可领取一次，加时券长期有效'
  v.text(message, 0, 409, 16, game.notice ? red : '#71502e')
  if (game.pendingAd) v.text('等待播放结果', 0, 475, 18, jade)
  else if (daily && game.rewardAvailable) {
    v.button('reward', '看完广告领 1 张加时券', 'video', 0, 475, 312, 54, false, 18)
  } else if (daily) {
    // 广告异步就绪时不覆盖任何其他可点击按钮。
    clouds(c, 0, 476, 74, gold)
    const progress = rows.filter(row => row.claimed).length
    v.text(progress === 3 ? '今日已集齐' : '已领取  ' + progress + ' / 3', 0, 475, 20, jade)
  } else v.button('close', '返回首页', null, 0, 476, 204, 53, true, 19)
}

function homePanel(v, game) {
  if (game.dialog === 'quiz') return quizPanel(v, game)
  if (game.dialog === 'skins') return skinsPanel(v, game)
  if (game.dialog === 'daily' || game.dialog === 'medals') return goalsPanel(v, game)
  const guide = game.dialog === 'guide'
  const data = game.data
  const stat = scores(data)
  const descriptions = [
    '滑动或点选相邻汉字，连出整句诗。',
    '拖动两个部件拼字，补全卷轴上的诗句。',
    '读上句，在混排的字里找出下句。',
    '连出含令字的任意一句候选诗。'
  ]
  const results = [
    '通关 ' + stat.played + ' / ' + poems.length + '    星数 ' + stat.classic + ' / ' + poems.length * 3,
    '通关 ' + stat.assembled + ' / ' + lessons.length + '    星数 ' + stat.parts + ' / ' + lessons.length * 3,
    ...['pair', 'flower'].map(key => '60 秒 ' + data.high[key] + ' 分    75 秒 ' + data.extended[key] + ' 分')
  ]
  // 图集顺序固定，玩法说明与战绩都把拼字放在首位。
  const order = [1, 0, 2, 3]
  order.forEach((i, row) => {
    const [key, label] = cards[i]
    const y = 126 + 83 * row
    v.region('mode:' + key, 0, y, 369, 78)
    if (row > 0) line(v.c, [-177, y - 40, 177, y - 40], '#dac096')
    sprite(v, i, -151, y, 62)
    v.text(label, -114, y - 14, 24, jade, 'brush', 'left')
    v.text(guide ? descriptions[i] : results[i], -114, y + 14, guide ? 15.5 : 16.5, '#755233', 'serif', 'left')
    icon(v.c, 'nextPage', 173, y - 14, 17, gold)
  })
  v.text(guide ? '点选玩法即可进入，局内问号可查看详细规则' : '成绩和进度保存在本机', 0, 430, 15.5, '#82613b')
  v.button('close', '知道了', null, 0, 482, 196, 50, true)
}

module.exports = { drawHome, homePanel }
