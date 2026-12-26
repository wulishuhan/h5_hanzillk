const gameName = require('./brand')
const { box, gradient, jade, red, gold, clouds, ink } = require('./art')

// 微信公众平台 → 游戏圈 → 基础设置 → 游戏内打开，目标为本游戏的游戏圈首页。
const clubHome = '-SSEykJvFV3pORt5kTNpSy9apeZXThVY8CEWlblB3UpWAXv9cWoOpiD2SpzDfvesBOWy0i9IBaK2mLUFiil5IUIflbR-0LmurUR_zOF-5iHIMR9bviQ-_49XXUwUDy6MjntV-5Vn-7Uy6jZih-dXddthFXo8Xw5wAYdlqYzRHDiHaL9k81iHTGA4X_rxcSt1rXVzl1GGV8u75B165lT9ZrwChQCBlTitHW9z6Okm9s_u1lmVTmOkANNajmiiJBCilXztxAAhbQptviZ-2ksUgIGPyzbvWVt2iIKX94pIokq4VU73ICBv6S15ZRQ-cSypkg3XsHKSK88pqfG9TSXwNQ'

function gameClubEntry(wx) {
  if (typeof wx.createPageManager !== 'function') return
  try {
    if (typeof wx.canIUse === 'function' && !wx.canIUse('createPageManager')) return
  } catch (_) { return }

  let manager
  let opening = false
  return async function openGameClub() {
    if (opening) return
    opening = true
    try {
      // 仅在点击时创建，不预加载。show 传入 openlink 时会自动加载。
      if (!manager) manager = wx.createPageManager()
      await manager.show({ openlink: clubHome })
    } catch (_) {
      try { if (manager && manager.destroy) manager.destroy() } catch (_) {}
      manager = null
      try { wx.showToast({ title: '游戏圈暂不可用', icon: 'none' }) } catch (_) {}
    } finally {
      opening = false
    }
  }
}

// 分享卡只画当天第一题，不带答案、玩家资料、广告或奖励承诺。
function drawPoster(canvas, fonts, images, quiz) {
  canvas.width = 750
  canvas.height = 600
  const c = canvas.getContext('2d')
  c.save()
  c.scale(1.5, 1.5)
  c.fillStyle = '#fbefd3'
  c.fillRect(0, 0, 500, 400)
  const image = images.wide || images.mobile
  if (image) c.drawImage(image, 0, 0, image.width, image.height, 0, 0, 500, 400)
  c.translate(250, 0)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  function text(value, x, y, size, color, font = 'brush') {
    c.fillStyle = color
    c.font = size + 'px ' + fonts[font]
    c.fillText(value, x, y)
  }
  box(c, -215, 28, 430, 342, 17, 'rgba(255,249,228,0.90)', jade, 4)
  box(c, -208, 35, 416, 328, 13, null, gold)
  clouds(c, 0, 73, 119, gold)
  text(gameName + ' · 每日三题', 0, 73, 21, red)
  const q = quiz.questions[0]
  const source = q.poem.author + '《' + q.poem.title + '》'
  text(source, 0, 116, Math.min(19, 360 / source.length), '#795431', 'serif')
  q.lines.forEach((line, row) => {
    line.split('').forEach((ch, col) => {
      const x = (col - (line.length - 1) / 2) * 51
      const y = 166 + row * 58
      const missing = row === q.row && col === q.col
      if (missing) box(c, x - 22, y - 24, 44, 48, 6, '#ffebbd', red, 1.5)
      text(missing ? '？' : ch, x, y, 43, missing ? red : ink)
    })
  })
  q.options.forEach((ch, i) => {
    const x = (i - 1.5) * 81
    box(c, x - 33, 269, 66, 70, 9, jade)
    box(c, x - 33, 265, 66, 68, 9, gradient(c, 265, 68, '#fffefa', '#ffe9b0'), gold, 1.8)
    text(ch, x, 301, 46, ink)
  })
  c.restore()
}

function features(wx, config, fonts, images) {
  const platform = {}
  const openGameClub = gameClubEntry(wx)
  if (openGameClub) platform.openGameClub = openGameClub
  const id = typeof config.metricsEventId === 'string' && config.metricsEventId.trim()
  if (id && typeof wx.reportEvent === 'function') {
    platform.report = (action, scene) => wx.reportEvent(id, { action, scene })
  }
  if (typeof wx.shareAppMessage === 'function') {
    let lastDay
    let cover
    platform.shareQuiz = quiz => {
      if (!cover || lastDay !== quiz.day) {
        cover = null
        try {
          const poster = wx.createCanvas()
          drawPoster(poster, fonts, images, quiz)
          cover = poster.toTempFilePathSync({ fileType: 'jpg', quality: 0.92 })
          lastDay = quiz.day
        } catch (e) { /* 旧设备不能导出画布时使用游戏自带背景 */ }
      }
      wx.shareAppMessage({
        title: gameName + ' · 每日三题 · ' + quiz.theme + '，你能补全这句诗吗？',
        imageUrl: cover || 'assets/wide.jpg',
        query: 'from=poetry_quiz'
      })
    }
  }
  return platform
}

function fromQuiz(options) {
  return !!(options && options.query && options.query.from === 'poetry_quiz')
}

module.exports = { features, fromQuiz, drawPoster }
