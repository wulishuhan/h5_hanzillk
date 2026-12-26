const gameName = require('./brand')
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

function flock(c, x, y, color) {
  for (const [dx, dy, s] of [[0,0,1], [19,-9,.68], [-16,7,.52]]) {
    c.save()
    c.translate(x + dx, y + dy)
    c.scale(s,s)
    c.beginPath()
    c.moveTo(-10,-4)
    c.quadraticCurveTo(-3,-4,0,0)
    c.quadraticCurveTo(3,-6,11,-7)
    c.quadraticCurveTo(4,-4,0,3)
    c.quadraticCurveTo(-4,-2,-10,-4)
    c.fillStyle = color
    c.fill()
    c.restore()
  }
}

function title(v) {
  const { title: y } = v.d
  const c = v.c
  v.mist(0, y, 588, 166, 0.81)
  flock(c, 94, y - 55, '#76563b')
  const offsets = [4, -6, 4, -3, 1]
  Array.from(gameName).forEach((ch, i) => {
    const x = (i - 2) * 78 - 16
    const size = [93,97,82,83,94][i]
    c.save()
    c.translate(x, y + offsets[i])
    c.rotate([-.08, .03, -.05, .04, -.04][i])
    v.text(ch, 0, 4, size, '#fff7d6', 'brush')
    v.text(ch, 0, 0, size, v.style.ink, 'brush')
    c.restore()
  })
  c.save()
  c.translate(202, y - 5)
  c.rotate(-0.07)
  box(c, -13, -35, 26, 70, 4, red)
  box(c, -10.5, -32, 21, 64, 2, null, '#ffdfad')
  Array.from('古诗词').forEach((ch, i) => v.text(ch, 0, (i - 1) * 20, 18, '#fff1cc', 'brush'))
  c.restore()
  v.mist(0, y + 68, 310, 63, 0.86)
  clouds(c, 0, y + 68, 71, '#b7823d')
  Array.from('偏旁拼字').forEach((ch,i) => v.text(ch, (i - 1.5) * 32, y + 68, 22, '#874421'))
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
  for (const x of [-74, 66]) {
    v.mist(x, y, 82, 72, 0.94)
    if (x < 0) {
      line(c, [x - 10, y, x + 10, y], jade, 3.5)
      line(c, [x, y - 10, x, y + 10], jade, 3.5)
    } else {
      for (const dy of [-4, 4]) line(c, [x - 10, y + dy, x + 10, y + dy], jade, 3.5)
    }
  }
  text.split('').forEach((ch, i) => {
    const size = i === 2 ? 102 : 87
    const lift = Math.max(0, 1 - Math.abs(pulse - i))
    c.save()
    c.translate([-150, -5, 148][i], y - 6 * lift)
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
    if (i === 2) {
      for (const [dx,dy,r] of [[-56,-35,6],[52,-54,9],[65,-38,4],[48,48,5]]) {
        diamond(c, dx, dy, r, '#fff6cc')
        diamond(c, dx, dy, r * .64, '#dc9232')
      }
    }
    v.text(ch, 0, -3, size * 0.76, i === 2 || lift > 0.5 ? red : v.style.ink, 'brush')
    c.restore()
  })
}

// 两枚题签共用远山轮廓，亭与鹤分别表示静与动。
function landscape(c, timed, base) {
  const light = '#ffe4a3'
  dot(c, timed ? 25 : -29, -54, 22, gradient(c, -76, 44, '#fff3be', '#e9a653'))
  for (const [points, color] of [
    [[-106,-58,-79,-49,-56,-64,-33,-52,-15,-46,12,-63,40,-43,70,-65,104,-45], 'rgba(255,232,169,.28)'],
    [[-106,-51,-79,-60,-51,-41,-32,-45,-12,-39,20,-49,45,-42,75,-56,104,-63], 'rgba(255,219,137,.40)'],
    [[-106,-52,-83,-44,-68,-48,-36,-34,-12,-31,21,-38,44,-35,75,-48,104,-42], base]
  ]) {
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let i=2; i<points.length; i+=2) {
      c.quadraticCurveTo(points[i]-12,points[i+1]+1,points[i],points[i+1])
    }
    c.lineTo(106,0)
    c.lineTo(-106,0)
    c.fillStyle = color
    c.fill()
  }
  if (timed) {
    c.save()
    c.translate(-9,-54)
    c.rotate(-.23)
    line(c, [-40,2,-8,2,-43,6], '#70271c', 1.6)
    line(c, [-11,1,30,0,40,-3,53,-2], '#69251c', 2.2)
    c.fillStyle = '#fffae2'
    c.beginPath()
    c.moveTo(-20,0)
    c.quadraticCurveTo(-12,-5,0,-4)
    c.bezierCurveTo(-19,-14,-11,-32,-35,-39,-2,-36,-9,-19,16,-4)
    c.quadraticCurveTo(31,-1,39,-6)
    c.lineTo(43,-3)
    c.quadraticCurveTo(26,4,10,3)
    c.quadraticCurveTo(0,9,-20,0)
    c.fill()
    c.fillStyle = '#522a22'
    c.beginPath()
    c.moveTo(-9,-9)
    c.quadraticCurveTo(-14,-32,-35,-39)
    c.lineTo(-29,-32)
    c.lineTo(-34,-34)
    c.lineTo(-22,-23)
    c.lineTo(-30,-26)
    c.lineTo(-15,-16)
    c.lineTo(-23,-18)
    c.fill()
    dot(c,40,-6,2.5,'#bd3021')
    c.restore()
    for (const [x,y,w] of [[-83,-65,24],[-73,-60,31],[48,-58,23]]) line(c,[x,y,x+w,y],light,1.3)
  } else {
    flock(c,-44,-58,base)
    c.save()
    c.translate(18,-38)
    for (const x of [-15,-7,7,15]) line(c,[x,-17,x,1],base,3)
    line(c,[-21,1,21,1],base,4)
    line(c,[-18,-5,18,-5],base,1.5)
    line(c,[0,-35,0,-25],base,2)
    c.beginPath()
    c.moveTo(-28,-23)
    c.quadraticCurveTo(-16,-17,0,-31)
    c.quadraticCurveTo(16,-17,28,-23)
    c.quadraticCurveTo(22,-12,0,-16)
    c.quadraticCurveTo(-22,-12,-28,-23)
    c.fillStyle = base
    c.fill()
    line(c,[-20,-20,0,-22,20,-20],light,1)
    c.restore()
  }
}

function playButton(v, timed, level) {
  const c = v.c
  const id = timed ? 'sprintHome' : 'normalHome'
  const y = timed ? v.d.sprintY : v.d.normalY
  const [top, bottom, edge] = timed
    ? ['#f2984b', '#a22919', '#782313']
    : ['#60b9aa', '#104c43', '#0b3934']
  v.region(id, 0, y, 404, 102)
  c.save()
  c.translate(0, y + (v.pressed === id ? 4 : 0))
  box(c, -202, -42, 404, 104, 24, 'rgba(60,35,15,0.2)')
  box(c, -202, -46, 404, 102, 24, edge)
  box(c, -202, -51, 404, 102, 24, gradient(c, -51, 85, top, bottom), '#ffe2a4', 2)
  c.save()
  c.clip()
  c.save()
  c.translate(-119, 49)
  landscape(c, timed, bottom)
  c.restore()
  const fade = c.createLinearGradient(-92, 0, -23, 0)
  fade.addColorStop(0, 'rgba(0,0,0,0)')
  fade.addColorStop(1, bottom)
  c.fillStyle = fade
  c.fillRect(-92, -51, 295, 103)
  c.restore()
  box(c, -196, -45, 392, 90, 19, null, '#ffda97', 1.3)
  v.text(timed ? '限时模式' : '普通模式', 45, -15, 38, '#fff9df', 'brush')
  const rule = timed ? SPRINT.duration / 1000 + ' 秒' : '不限时'
  v.text('第 ' + (level + 1) + ' 关 · ' + rule, 45, 23, 19, '#ffedbd')
  icon(c, 'nextPage', 166, 0, 26, '#ffda97')
  c.restore()
}

function drawHome(v, game, now) {
  const { tools: y, w, start, scale } = v.d
  const c = v.c
  c.save()
  v.space(w / 2, start, scale)
  v.button('tutorial', '新手引导', 'help', -149, 38, 146, 49, false, 19)
  if (typeof v.platform.openGameClub === 'function') {
    // 随包的精简字库缺少“圈”，仅此入口使用系统字体。
    v.button('gameClub', '游戏圈', null, 100, 38, 114, 49, false, 19, 'system')
  }
  v.button('sound', '', game.data.sound ? 'sound' : 'muted', 197, 38, 49, 49)
  title(v)
  partTiles(v, game, v.platform.reducedMotion || game.dialog ? 0 : now - game.homeAt)
  playButton(v, false, game.destination('parts').index)
  playButton(v, true, game.data.parts.sprintLevel ?? 0)
  if (game.needsTutorial) {
    v.mist(0, v.d.sprintY + 92, 460, 80, 0.99)
    v.text('首次先练习三个字，不计时', 0, v.d.sprintY + 92, 19, ink)
  }
  // 一行保留常用入口，其他玩法与个人记录收进菜单。
  box(c, -212, y - 43, 424, 93, 4, 'rgba(81,47,18,0.21)')
  box(c, -212, y - 47, 424, 94, 3, gradient(c, y-47,94,'#fffbec','#f7e6be'), '#b28953', 1.4)
  box(c, -207, y - 42, 414, 84, 2, null, '#dcb679')
  for (const x of [-212,212]) {
    box(c, x-5, y-55, 10, 110, 3, '#60402a')
    box(c, x-8, y-49, 16, 98, 3, jade, ink)
    line(c, [x-3,y-47,x-3,y+47], '#61947a', 2)
    for (const dy of [-43,43]) box(c, x-8, y+dy-3, 16, 6, 1, '#e6b361', '#9c7337')
  }
  const links = [['partsLevels', '拼字选关', 'levels'], ['quiz', '每日三题', 'daily'], ['more', '更多', null]]
  links.forEach(([id, label, symbol], i) => {
    const x = (i - 1) * 140
    if (i) {
      line(c, [x - 70, y - 25, x - 70, y + 25], '#ceae77')
      diamond(c,x-70,y,3.5,gold)
    }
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
