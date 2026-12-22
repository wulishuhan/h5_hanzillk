const { SPRINT } = require('./game')
const poems = require('./poems')
const { lessons, recipes } = require('./parts')
const { quizPanel, skinsPanel } = require('./quizView')
const { ink, jade, red, gold, box, gradient, line, dot, diamond, clouds, icon } = require('./art')

const cards = [
  ['classic', '经典闯关', 'scroll'],
  ['parts', '偏旁拼字', 'parts'],
  ['pair', '接下句', 'book'],
  ['flower', '飞花令', 'flower']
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

function playButton(v, target, beginner) {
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
  const action = beginner ? '开始拼字' : SPRINT.duration / 1000 + '秒拼字'
  v.text(action, 0, 0, 42, '#892715', 'brush')
  v.text(action, 0, -3, 42, '#fff8d7', 'brush')
  c.restore()
  const label = beginner ? '先试拼三个字，练习不计时' : '第 ' + (target.index + 1) + ' / ' + lessons.length + ' 关  《' + target.poem.title + '》'
  v.mist(0, y + 69, 460, 68, 0.93)
  v.text(label, 0, y + 69, Math.min(19, 424 / label.length), '#694220')
}

function drawHome(v, game, now) {
  const target = lessons[game.data.parts.sprintLevel] ?
    { index: game.data.parts.sprintLevel, poem: lessons[game.data.parts.sprintLevel].source } : game.destination('parts')
  const { tools: y, w, start, scale } = v.d
  const c = v.c
  c.save()
  v.space(w / 2, start, scale)
  v.mist(-160, 38, 258, 100, 0.86)
  v.region('tutorial', -157, 38, 145, 58)
  icon(c, 'help', -208, 38, 24, jade)
  v.text('新手引导', -146, 38, 19, jade)
  v.button('sound', '', game.data.sound ? 'sound' : 'muted', 204, 38, 48, 48)
  title(v)
  partTiles(v, game, v.platform.reducedMotion || game.dialog ? 0 : now - game.homeAt)
  playButton(v, target, game.needsTutorial)
  // 一行保留常用入口，其他玩法与个人记录收进菜单。
  box(c, -210, y - 48, 420, 96, 24, 'rgba(255,250,231,0.94)', '#cda974', 1.4)
  const links = [['partsLevels', '拼字选关', 'levels'], ['quiz', '每日三题', 'daily'], ['more', '更多', null]]
  links.forEach(([id, label, symbol], i) => {
    const x = (i - 1) * 140
    if (i) line(c, [x - 70, y - 25, x - 70, y + 25], '#dbcaab')
    v.region(id, x, y, 138, 96)
    if (symbol) icon(c, symbol, x, y - 14, 29, jade)
    else for (const k of [-1, 0, 1]) dot(c, x + k * 12, y - 14, 3.5, jade)
    v.text(label, x, y + 20, 20, v.pressed === id ? red : ink)
    if (id === 'more' && game.goals.ready) dot(c, x + 26, y - 27, 6, red)
  })
  c.restore()
}

function morePanel(v, game) {
  const entries = [
    ['mode:classic', '经典闯关', 'scroll'], ['mode:pair', '接下句', 'book'],
    ['mode:flower', '飞花令', 'flower'], ['daily', '每日任务', 'daily'],
    ['skins', '换装', 'skins'], ['medals', '成就', 'medals'],
    ['profile', '战绩', 'profile'], ['guide', '玩法说明', 'help']
  ]
  entries.forEach(([id, label, symbol], i) => {
    const x = i % 2 ? 90 : -90
    const y = 138 + Math.floor(i / 2) * 88
    v.button(id, label, symbol, x, y, 162, 65, false, 20)
    const rows = id === 'daily' ? game.goals.daily : id === 'medals' ? game.goals.achievements : []
    if (rows.some(row => row.ready)) dot(v.c, x + 65, y - 24, 7, red)
  })
  const stat = scores(game.data)
  v.text('星数 ' + stat.stars + ' / ' + stat.max + '     加时券 ' + game.goals.tickets, 0, 478, 18, jade)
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
  if (game.dialog === 'more') return morePanel(v, game)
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
