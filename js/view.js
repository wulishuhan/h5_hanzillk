const gameName = require('./brand')
const poems = require('./poems')
const { PAGE, VOLUME_SIZE, VOLUMES_PER_PAGE, HINT_BONUS } = require('./game')
const { lessons } = require('./parts')
const { layout, homeLayout } = require('./layout')
const { drawHome, homePanel } = require('./home')
const { adjacent } = require('./puzzle')
const { modes } = require('./challenge')
const { drawParts, partsPanel, sprintBar } = require('./partsView')
const { ink, jade, red, gold, box, gradient, line, dot, diamond, star, clouds, icon } = require('./art')

const volumeNames = ['初识诗韵', '山水诗情', '春日芳菲', '田园夏趣', '秋月冬雪',
  '江山胜迹', '故人乡梦', '边塞风云', '咏物寄情', '人间百味',
  '字里寻诗', '点画成章', '诗中拾玉', '墨香入梦', '巧手拼字',
  '拆字入诗', '笔下山河', '偏旁妙趣', '妙笔生花', '字海寻珍']

function ordinal(n) {
  const digits = '零一二三四五六七八九'
  if (n < 10) return digits[n]
  if (n >= 100) {
    const rest = n % 100
    const prefix = rest < 10 ? '零' : rest < 20 ? '一' : ''
    return digits[Math.floor(n / 100)] + '百' + (rest ? prefix + ordinal(rest) : '')
  }
  return (n < 20 ? '' : digits[Math.floor(n / 10)]) + '十' + (n % 10 ? digits[n % 10] : '')
}

function clock(ms) {
  const t = Math.floor(ms / 1000)
  const pad = n => (n < 10 ? '0' : '') + n
  return pad(Math.floor(t / 60)) + ':' + pad(t % 60)
}

class View {
  constructor(platform) {
    this.platform = platform
    this.c = platform.canvas.getContext('2d')
    this.buttons = []
  }

  text(str, x, y, size, color = ink, font = 'serif', align = 'center') {
    const c = this.c
    c.textAlign = align
    c.textBaseline = 'middle'
    c.font = size + 'px ' + (font === 'system' ? 'sans-serif' : this.platform.fonts[font])
    c.fillStyle = color
    c.fillText(str, x, y + (font === 'brush' ? 0.04 : 0.018) * size)
  }

  // 局部淡化背景，避免不同屏幕比例下山石、松枝与前景文字重合。
  mist(x, y, width, height, opacity) {
    const c = this.c
    if (!c.createRadialGradient) {
      box(c, x - width * 0.4, y - height * 0.35, width * 0.8, height * 0.7, 18, 'rgba(255,245,222,0.8)')
      return
    }
    c.save()
    c.translate(x, y)
    c.scale(width / 2, height / 2)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, 'rgba(255,244,220,' + opacity + ')')
    g.addColorStop(0.58, 'rgba(255,244,220,' + opacity * 0.93 + ')')
    g.addColorStop(1, 'rgba(255,244,220,0)')
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }

  // 所有按钮记录屏幕坐标，适配主画面和弹窗的不同缩放比例。
  space(x, y, u) {
    this.origin = { x, y, u }
    this.c.translate(x, y)
    this.c.scale(u, u)
  }

  region(id, x, y, w, h) {
    const a = this.origin
    this.buttons.push({ id, x: a.x + x * a.u, y: a.y + y * a.u, w: w * a.u, h: h * a.u })
  }

  buttonAt(x, y) {
    const item = this.buttons.find(b => Math.abs(b.x - x) <= b.w / 2 && Math.abs(b.y - y) <= b.h / 2)
    return item ? item.id : null
  }

  button(id, label, symbol, x, y, w, h, primary = false, fs = 21, font = 'serif') {
    const c = this.c
    this.region(id, x, y, w + 4, h + 7)
    c.save()
    c.translate(x, y + (this.pressed === id ? 2 : 0))
    const l = -w / 2
    const t = -h / 2
    const r = h * 0.5
    const fg = primary ? '#fff5d9' : ink
    const bg = primary ? gradient(c, t, h, '#317966', '#134c43') : gradient(c, t, h, '#fffdf1', '#f9e7c4')
    box(c, l - 1, t + 3, w + 2, h + 1, r, 'rgba(70,47,12,0.13)')
    box(c, l, t + 2, w, h, r, primary ? '#103e36' : '#c8a971')
    box(c, l, t, w, h, r, bg, primary ? '#143f37' : '#ad8550', 1.3)
    box(c, l + 3, t + 3, w - 6, h - 6, r - 3, null, primary ? '#d7ba78' : '#e1c99d', 0.95)
    const iconSize = label ? fs * 1.16 : h * 0.59
    const gap = label && symbol ? 8 : 0
    if (symbol) icon(c, symbol, -(label.length * fs + gap) / 2, 0, iconSize, primary ? '#ffe7a1' : jade)
    if (label) this.text(label, symbol ? (iconSize + gap) / 2 : 0, 0, fs, fg, font)
    c.restore()
  }

  paint(game, now, pressed, drag, reserved = 0) {
    this.style = game.wardrobe.style
    this.buttons = []
    this.pressed = pressed
    const c = this.c
    const screen = this.platform.screen
    const d = this.d = game.home ? homeLayout(screen, reserved) : layout(screen, game.poem)
    const { w, h } = d
    c.save()
    c.scale(screen.ratio, screen.ratio)
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.fillStyle = '#f8ecd3'
    c.fillRect(0, 0, w, h)
    const portrait = w / h < 0.85
    const image = this.platform.images[portrait ? 'mobile' : 'wide']
    if (image) {
      if (portrait) {
        // 上方纸面延长至微信菜单下方，日轮所在的一段保持原比例。
        const band = Math.floor(image.height * 0.12)
        const y1 = Math.round(h * 0.115 + d.top * 0.8)
        const y2 = y1 + Math.min(Math.round(band * w / image.width), Math.round(h * 0.155))
        // 让船身落在按钮下方，矮屏则放在说明和按钮之间。
        const buttonsBottom = d.start + (d.actionsY + 30) * d.scale
        const boat = buttonsBottom > h * 0.905
          ? d.start + (d.messageY + d.actionsY) / 2 * d.scale
          : Math.max(buttonsBottom + h * 0.05, h * 0.934)
        const riverHeight = (boat - y2) / 0.82
        c.drawImage(image, 0, 0, image.width, band, 0, 0, w, y1)
        c.drawImage(image, 0, band, image.width, band, 0, y1, w, y2 - y1)
        c.drawImage(image, 0, band * 2, image.width, image.height - band * 2, 0, y2, w, Math.max(h - y2, riverHeight))
      } else {
        const pictureH = Math.min(h * 1.1, Math.max(h, w * image.height / image.width))
        const pictureW = Math.min(w * 1.22, Math.max(w, h * image.width / image.height))
        c.drawImage(image, (w - pictureW) / 2, 0, pictureW, pictureH)
      }
    }
    if (game.home) {
      drawHome(this, game, now)
      if (game.dialog) this.panel(game)
      c.restore()
      return
    }
    this.header(game)
    c.save()
    this.space(w / 2, d.start, d.scale)
    if (game.sprint) sprintBar(this, game)
    else if (!game.parts) this.modeBar(game)
    if (game.parts) drawParts(this, game, now, drag, ordinal(game.parts.index + 1))
    else {
      this.heading(game)
      this.board(game, now)
      this.footer(game)
    }
    c.restore()
    if (game.dialog) this.panel(game, reserved)
    if (game.transitionAt && now >= game.transitionAt) {
      c.save()
      c.fillStyle = 'rgba(8,40,35,0.50)'
      c.fillRect(0, 0, w, h)
      c.translate(w / 2, (h + d.top - d.bottom) / 2)
      c.scale(d.panelScale, d.panelScale)
      box(c, -135, -32, 270, 64, 21, ink, '#ffdd93', 2)
      this.text('正在进入下一关', 0, 0, 21, '#fff3cc')
      c.restore()
    }
    c.restore()
  }

  header(game) {
    const c = this.c
    const { margin, w, nav, navY, narrow } = this.d
    c.save()
    this.space(margin, navY, nav)
    if (!game.dialog) this.text(gameName, narrow ? (w / 2 - margin) / nav : 44, -34, 19, jade, 'brush')
    if (game.tutorial) {
      this.button('home', '首页', 'home', 44, 0, 88, 39, false, 16)
      this.text('新手练习', (w - margin * 2) / nav / 2, 0, 24, jade, 'brush')
      if (!game.complete) this.button('skipTutorial', '跳过', null, (w - margin * 2) / nav - 36, 0, 72, 39, false, 16)
      c.restore()
      return
    }
    if (game.sprint) {
      this.button('pause', '暂停', 'pause', 44, 0, 88, 39, false, 16)
      this.text('限时拼字', (w - margin * 2) / nav / 2, 0, 25, jade, 'brush')
      this.button('sound', '', game.data.sound ? 'sound' : 'muted', (w - margin * 2) / nav - 20, 0, 39, 39)
      c.restore()
      return
    }
    this.button('home', '首页', 'home', 44, 0, 88, 39, false, 16)
    if (game.goals.ready) dot(c, 83, -15, 6, red, '#fff3c8', 1.5)
    const right = (w - margin * 2) / nav
    if (game.parts) {
      this.button('sprintIntro', '限时挑战', null, right / 2 - 26, 0, 104, 39, true, 16)
      this.button('levels', '选关', 'levels', right - 98, 0, 88, 39, false, 16)
      this.button('help', '', 'help', right - 20, 0, 39, 39)
      c.restore()
      return
    }
    if (game.trial) this.button('pause', '暂停', 'pause', right - 142, 0, 88, 39, false, 16)
    else this.button('levels', '选关', 'levels', right - 142, 0, 88, 39, false, 16)
    this.button('sound', '', game.data.sound ? 'sound' : 'muted', right - 69, 0, 39, 39)
    this.button('help', '', 'help', right - 19.5, 0, 39, 39)
    c.restore()
  }

  modeBar(game) {
    const c = this.c
    box(c, -232, 1, 464, 50, 25, '#c19861')
    box(c, -232, -1, 464, 50, 25, gradient(c, 0, 48, '#fff9e7', '#f5e2be'), '#b28c51', 1.25)
    const tabs = [
      ['parts', '偏旁拼字', 'parts', -168, 124], ['classic', modes.classic, 'scroll', -44, 124],
      ['pair', modes.pair, 'book', 71, 106], ['flower', modes.flower, 'flower', 177, 106]
    ]
    for (const [key, label, symbol, x, width] of tabs) {
      const active = key === game.mode
      const color = active ? '#fff6d9' : ink
      if (active || this.pressed === 'mode:' + key) {
        box(c, x - width / 2, 2, width, 44, 22, active ? gradient(c, 2, 44, '#317767', '#124639') : '#f4ce91')
        box(c, x - width / 2 + 3, 5, width - 6, 38, 19, null, active ? '#c8b072' : gold)
      }
      if (!active) this.region('mode:' + key, x, 24, width + 0.5, 53)
      icon(c, symbol, x - label.length * 9 - 3, 24, 19, active ? '#f8d989' : key === 'parts' ? red : jade)
      this.text(label, x + 12, 24, 18, color)
      if (key === 'parts' && !active && !game.data.parts.rounds.length) {
        const badgeX = x + width / 2 - 10
        dot(c, badgeX, 3, 13, red, '#fff2cc', 1)
        this.text('新', badgeX, 3, 15, '#fff5d2', 'brush')
      }
    }
  }

  heading(game) {
    const c = this.c
    const { extra, boardY } = this.d
    const poem = game.poem
    const { trial, stats } = game
    const titleY = 92 + extra * 0.12
    const title = trial ? trial.clue : poem.title
    if (title.length >= 4) this.mist(0, titleY, 460, 134, 0.88)
    if (game.mode === 'flower') {
      clouds(c, 0, titleY, 45, gold)
      this.text(title, 0, titleY, 62, red, 'brush')
    } else {
      this.text(title, 0, titleY, Math.min(56, (trial ? 314 : 390) / title.length), ink, 'brush')
    }
    const authorY = 141 + extra * 0.21
    const caption = trial ? trial.caption : '第' + ordinal(game.data.level + 1) + '关  ·  ' + poem.dynasty + '  ' + poem.author
    const captionSize = Math.min(19, 336 / caption.length)
    this.text(caption, 0, authorY, captionSize, '#694e32')
    const span = trial ? captionSize * caption.length / 2 + 10 : 100 + (caption.length - 14) * 8
    for (const s of [-1, 1]) {
      diamond(c, span * s, authorY, 2.2, gold)
      line(c, [(span + 8) * s, authorY, (span + 48) * s, authorY], '#ba9155')
    }
    const y = boardY - 24
    this.mist(-175, y, 230, 73, 0.94)
    this.mist(185, y, 214, 73, 0.94)
    icon(c, 'book', -221, y, 23, jade)
    this.text(trial ? '答对 ' + game.count + ' 句' : '已连 ' + game.count + '/' + poem.lines.length + ' 句', -201, y, 18, ink, 'serif', 'left')
    const streak = stats.combo >= 2
    const sx = streak ? -35 : 9
    star(c, sx - 20 - String(stats.score).length * 6, y, 12, true)
    this.text(stats.score + ' 分', sx + 7, y, 19, '#83451f')
    if (streak) {
      box(c, 24, y - 14, 82, 28, 14, red)
      this.text(stats.combo + ' 连击', 65, y, 16, '#fff6d6')
    }
    const timer = trial ? Math.ceil(game.left / 1000) * 1000 : game.elapsed
    const color = trial && timer <= 10000 ? red : jade
    icon(c, 'clock', 162, y, 21, color)
    this.text(clock(timer), 232, y, 19, color, 'serif', 'right')
    if (trial) {
      box(c, -226, boardY - 7, 452, 4, 2, '#dac297')
      box(c, -226, boardY - 7, 452 * game.left / game.limit, 4, 2, color)
    }
  }

  boardFrame() {
    const c = this.c
    const { boardH } = this.d
    c.save()
    c.shadowColor = 'rgba(41,31,11,0.27)'
    c.shadowBlur = 15 * this.platform.screen.ratio
    c.shadowOffsetY = 6 * this.platform.screen.ratio
    box(c, 0, 5, 480, boardH, 19, this.style.frame)
    c.restore()
    box(c, 0, 0, 480, boardH + 3, 19, this.style.frame, this.style.ink, 1.4)
    box(c, 0, 0, 480, boardH, 19, gradient(c, 0, boardH, this.style.edge, this.style.frame), this.style.ink, 1.3)
    box(c, 5, 5, 470, boardH - 10, 14, null, '#e1c189', 1.6)
    box(c, 10, 10, 460, boardH - 20, 11, null, '#aa935b', 0.8)
    for (let i = 0; i < 4; i++) {
      c.save()
      c.translate(i % 2 ? 480 : 0, i < 2 ? 0 : boardH)
      c.scale(i % 2 ? -1 : 1, i < 2 ? 1 : -1)
      line(c, [5, 31, 10, 31, 10, 19, 19, 19, 19, 10, 31, 10, 31, 5], '#f3d793', 1.4)
      diamond(c, 13, 13, 2.2, '#f9d184')
      c.restore()
    }
  }

  board(game, now) {
    const c = this.c
    const { boardY, stepX: dx, stepY: dy } = this.d
    c.save()
    c.translate(-240, boardY)
    this.boardFrame()
    const center = i => [15 + (i % game.poem.cols + 0.5) * dx, 15 + (Math.floor(i / game.poem.cols) + 0.5) * dy]
    const fx = game.fx
    const t = fx ? Math.min(1, (now - fx.start) / fx.duration) : 0
    const pad = dx > 80 ? 4.3 : 3.5
    const tileW = dx - 2 * pad
    const tileH = dy - 2 * pad
    const hint = game.shownHint
    const picked = game.picked
    const jump = i => i > 0 && !adjacent(picked[i - 1], picked[i], game.poem.cols)
    const numbered = picked.some((_, i) => jump(i))
    game.puzzle.cells.forEach((ch, i) => {
      const [x, y] = center(i)
      const step = picked.indexOf(i)
      const selected = step !== -1
      const suggested = hint ? hint.indexOf(i) : -1
      const order = selected ? (numbered ? step : -1) :
        (game.fullHint || suggested === game.hintIndex ? suggested : -1)
      const wrong = fx && fx.type === 'wrong' && fx.path.includes(i)
      const clearing = fx && fx.type === 'clear' ? fx.path.indexOf(i) : -1
      box(c, x - tileW / 2, y - tileH / 2, tileW, tileH, 10, 'rgba(4,37,32,0.36)', '#366453')
      if (!ch && clearing < 0) {
        diamond(c, x, y, 3, '#477564')
        return
      }
      c.save()
      c.translate(x, y)
      if (fx && fx.type === 'shuffle') c.scale(0.78 + t * 0.22, 0.78 + t * 0.22)
      if (wrong) c.translate(4 * Math.sin(t * Math.PI * 5), 0)
      if (clearing >= 0) {
        const p = Math.max(0, Math.min(1, (t - clearing * 0.033) / 0.72))
        c.globalAlpha = 1 - p
        c.scale(1 - p * 0.55, 1 - p * 0.55)
      }
      if (clearing < 0 || t < 0.91) {
        const state = wrong ? 'wrong' : selected || clearing >= 0 ? 'on' : order >= 0 ? 'hint' : 'idle'
        this.tile(clearing >= 0 ? fx.text[clearing] : ch, tileW, tileH, state, order)
      }
      c.restore()
      if (clearing >= 0) {
        c.save()
        c.globalAlpha = 1 - t
        for (let j = 0; j < 6; j++) {
          const angle = j * 1.047 + i
          const r = (0.18 + t * 0.53) * dx
          diamond(c, x + Math.cos(angle) * r, y + Math.sin(angle) * r - t * 14, 3, '#ffe992')
        }
        c.restore()
      }
    })
    // 连线只穿过字间留白，让笔画保持清晰。
    for (let i = 1; i < game.picked.length; i++) {
      if (jump(i)) continue
      const [x1, y1] = center(game.picked[i - 1])
      const [x2, y2] = center(game.picked[i])
      const vx = (x2 - x1) * 0.19
      const vy = (y2 - y1) * 0.19
      const x = (x1 + x2) / 2
      const y = (y1 + y2) / 2
      line(c, [x - vx, y - vy, x + vx, y + vy], '#f7cf81', 5)
      dot(c, x, y, 4.4, '#fffad5', '#c58d48')
    }
    if (fx && fx.points) {
      const [x, y] = center(fx.path[Math.floor(fx.path.length / 2)])
      c.save()
      c.translate(x, y - t * 32)
      c.globalAlpha = Math.min(1, (1 - t) * 4)
      box(c, -40, -17, 80, 34, 17, '#a53c26', '#ffe5a3', 1.6)
      this.text('+' + fx.points, 0, -1, 21, '#fff4c2')
      c.restore()
    }
    c.restore()
  }

  tile(ch, w, h, state, order) {
    const c = this.c
    const x = -w / 2
    const y = -h / 2
    const on = state === 'on'
    const hint = state === 'hint'
    const wrong = state === 'wrong'
    if (on) c.translate(0, 2)
    const theme = this.style
    const face = on ? gradient(c, y, h, theme.light, theme.active) :
      gradient(c, y, h, wrong ? '#ffd0bd' : hint ? '#fff1bb' : theme.paper, wrong ? '#ee9c87' : hint ? '#ffce72' : theme.shade)
    const edge = on ? '#eec27c' : hint ? '#df802e' : '#b89763'
    box(c, x, y + 1, w, h + 1, 10, theme.frame)
    box(c, x, y, w, h, 10, on ? theme.active : '#c7a776', edge, 1)
    box(c, x, y - 1, w, h - 3, 10, face, on ? '#ffdb80' : '#fff7dd', 1.4)
    box(c, x + 3.6, y + 2.6, w - 7.2, h - 10, 7, null, on ? '#efd491' : hint ? '#c8872c' : '#dfc597', 1)
    this.text(ch, 0, -2, w * 0.636, on ? '#fff7cf' : wrong ? '#9b341c' : theme.ink, 'brush')
    if (order >= 0) {
      dot(c, x + 8, y + 7, 10, on ? '#ffdf8a' : red, '#ffe3a1', 1.5)
      this.text(String(order + 1), x + 8, y + 6.6, 13, on ? ink : '#fff9d7')
    }
  }

  footer(game) {
    const c = this.c
    const { messageY, actionsY } = this.d
    const picking = game.picked.length
    const hint = game.shownHint
    const wrong = game.fx && game.fx.type === 'wrong'
    const defaultLabel = game.mode === 'pair' ? '连出上面这句诗的下一句' :
      game.mode === 'flower' ? '找出含令字的完整诗句' : '滑动连成诗句，连击可加分'
    const label = picking ? game.puzzle.read(game.picked) :
      game.notice ? game.notice.text : hint ? (game.fullHint ? game.puzzle.read(hint) : '已点亮下一个字') : defaultLabel
    const large = picking || (!wrong && game.notice && label.length <= 8) || (!game.notice && hint && game.fullHint)
    const chars = large ? label.split('').join(' ') : label
    const fs = large ? 27 : 19
    const color = wrong ? red : large ? jade : '#5f4b30'
    const span = large ? label.length * 19 + 14 : label.length * 9.5 + 16
    if (this.d.narrow) this.mist(0, messageY, 528, 82, 0.98)
    for (const s of [-1, 1]) {
      diamond(c, span * s, messageY, 2.5, gold)
      line(c, [(span + 6) * s, messageY, (span + 31) * s, messageY], gold)
    }
    this.text(chars, 0, messageY, fs, color, large ? 'brush' : 'serif')
    if (picking) {
      this.region('cancelPick', 210, messageY, 52, 50)
      dot(c, 210, messageY, 16, '#fff5db', gold, 1.2)
      icon(c, 'close', 210, messageY, 18, red)
    }
    this.button('shuffle', '重排', 'shuffle', -162, actionsY, 136, 54)
    const expand = !game.trial && hint && !game.fullHint
    this.hintButton(game, actionsY, expand ? '整句' : null)
    if (game.trial) this.button('skip', '跳过', 'skip', 162, actionsY, 136, 54)
    else this.button('book', '诗卷', 'book', 162, actionsY, 136, 54)
  }

  hintButton(game, y, label) {
    const left = game.hintsLeft
    const exhausted = left === 0 && !game.hint
    const offer = exhausted && game.canEarnHints
    const text = label || (exhausted ? (offer ? '领取提示' : '提示已用完') :
      left === Infinity || game.hint ? '提示' : '提示 ' + left)
    this.button('hint', text, offer ? 'video' : 'hint', 0, y, 146, 56, true, 20)
  }

  hintOffer(game) {
    const received = game.data.hints.bonus > 0
    const c = this.c
    box(c, -171, 104, 342, 150, 16, '#fffbed', gold)
    icon(c, 'hint', 0, 146, 46, jade)
    this.text(received ? '已获得 ' + HINT_BONUS + ' 次提示' : '本关提示已用完', 0, 210, 30, jade, 'brush')
    this.text('普通拼字和经典闯关共用', 0, 293, 20, ink)
    this.text('剩余次数可留到下一关', 0, 326, 18, '#755431')
    if (game.pendingAd) {
      this.text('等待播放结果', 0, 414, 21, jade)
      return
    }
    if (!received) {
      if (game.notice) this.text(game.notice.text, 0, 390, 19, red)
      else if (game.rewardAvailable) {
        this.button('reward', '看完广告领 ' + HINT_BONUS + ' 次提示', 'video', 0, 390, 308, 54, true, 19)
      } else {
        this.text(game.platform.ads.rewardLoading ? '正在获取广告' : '广告暂不可用，请稍后再试', 0, 390, 18, jade)
      }
    }
    this.button('close', game.hintReturn === 'album' ? '返回字册' : '继续游戏', null, 0, 470, 204, 52, received, 20)
  }

  panel(game, reserved = 0) {
    const c = this.c
    const { w, h, top } = this.d
    const bottom = this.d.bottom + reserved
    const panelScale = Math.min(this.d.panelScale, (h - top - bottom - 16) / 550)
    const kind = game.dialog
    const win = kind === 'win'
    this.buttons = []
    c.fillStyle = 'rgba(9,35,30,0.53)'
    c.fillRect(0, 0, w, h)
    c.save()
    this.space(w / 2, (h + top - bottom) / 2 - 270 * panelScale, panelScale)
    box(c, -212, 5, 424, 540, 24, '#103f38')
    box(c, -212, 0, 424, 540, 24, gradient(c, 0, 540, '#fff8e6', '#f8ebcf'), '#1a5548', 5)
    box(c, -202, 10, 404, 520, 18, null, '#bf9451', 1.25)
    this.text(gameName, 0, 24, 17, jade, 'brush')
    const allDone = poems.every((_, i) => game.data.best[i] != null)
    const titles = {
      win: allDone ? '全卷通关' : '恭喜过关', help: '玩法说明', volumes: '分卷目录', book: '诗卷',
      intro: modes[game.preview], pause: '已暂停', results: game.record ? '刷新纪录' : '挑战结束',
      review: '本局回顾', leave: game.preview === 'home' ? '回到首页' : game.preview === 'parts' ? '切换到拼字' : '返回闯关',
      daily: '每日任务', quiz: '每日三题', skins: '棋盘换装', medals: '我的成就', profile: '我的战绩', guide: '玩法说明',
      album: '本关字册', partsWin: '诗句补全', partsLost: '爱心用完', more: '更多', hintBonus: '领取提示',
      sprintIntro: '限时拼字', sprintPause: '已暂停', sprintWon: '挑战成功',
      sprintLost: game.sprint && !game.sprint.hearts ? '爱心用完' : '时间到'
    }
    if (kind === 'levels') {
      const index = Math.floor(game.page * PAGE / VOLUME_SIZE)
      const title = '第' + ordinal(index + 1) + '卷 · ' + volumeNames[index]
      this.text(title, 0, 54, index >= 10 ? 26 : 28, red, 'brush')
      for (const side of [-1, 1]) diamond(c, side * 137, 54, 3, gold)
    } else {
      clouds(c, 0, 54, titles[kind].length * 16 + 9, gold)
      this.text(titles[kind], 0, 54, 32, red, 'brush')
    }
    if (win || kind === 'results' || kind === 'partsWin') {
      this.region('home', -174, 40, 47, 48)
      icon(c, 'home', -174, 40, 23, ink)
    }
    if (!win && kind !== 'results' && kind !== 'partsLost' && !game.sprint && !game.pendingAd) {
      this.region('close', 174, 40, 47, 48)
      icon(c, 'close', 174, 40, 23, ink)
    }
    if (kind === 'hintBonus') this.hintOffer(game)
    else if (kind === 'volumes') this.volumes(game)
    else if (game.home && kind !== 'intro') homePanel(this, game)
    else if (game.parts && kind !== 'intro') partsPanel(this, game)
    else if (kind === 'help') this.help(game)
    else if (kind === 'intro') this.intro(game)
    else if (kind === 'review') this.review(game)
    else if (kind === 'pause' || kind === 'leave' || kind === 'results') this.challengeResult(game)
    else if (kind === 'levels') this.levels(game)
    else this.verse(game, win)
    c.restore()
  }

  intro(game) {
    const c = this.c
    const pair = game.preview === 'pair'
    const best = game.useTicket ? game.data.extended : game.data.high
    this.text((game.useTicket ? '75' : '60') + ' 秒挑战   ·   最佳 ' + best[game.preview] + ' 分', 0, 103, 18, jade)
    box(c, -171, 134, 342, 143, 12, '#f6e6c6', '#c39958')
    this.text(pair ? '床前明月光' : '令字  ·  月', 0, 173, 30, ink, 'brush')
    const example = pair ? '疑是地上霜' : '举头望明月'
    example.split('').forEach((ch, i) => {
      c.save()
      c.translate((i - 2) * 54, 231)
      this.tile(ch, 47, 49, ch === '月' ? 'hint' : 'on', -1)
      c.restore()
    })
    this.text(pair ? '根据上句，在字盘里连出下句。' : '连出任意一句含令字的诗。', 0, 311, 19)
    this.text('每盘四句，先五言，再七言。', 0, 344, 18)
    this.text(game.trial ? '开始新挑战将结束本局' : '连续答对有加分，每句最多 200 分', 0, 375, 16, red)
    if (game.goals.tickets) {
      this.region('toggleTicket', 0, 423, 324, 48)
      box(c, -155, 402, 310, 42, 12, game.useTicket ? '#deecd4' : '#fff8e7', game.useTicket ? jade : gold)
      box(c, -135, 413, 20, 20, 4, game.useTicket ? jade : '#fff9ed', jade)
      if (game.useTicket) icon(c, 'tick', -125, 423, 19, '#fff')
      this.text('用 1 张券加 15 秒    现有 ' + game.goals.tickets + ' 张', 13, 423, 17, jade)
    } else this.text('完成首页任务可得加时券', 0, 424, 17, '#725431')
    this.button('start', game.useTicket ? '用券开始' : '开始挑战', null, 0, 482, 212, 52, true)
  }

  challengeResult(game) {
    const c = this.c
    const leaving = game.dialog === 'leave'
    const paused = game.dialog !== 'results'
    this.text(modes[game.mode] + '  ·  ' + (paused ? '剩余 ' + clock(Math.ceil(game.left / 1000) * 1000) : game.limit / 1000 + ' 秒挑战'), 0, 106, 19, jade)
    star(c, 0, 150, 26, true)
    this.text(game.stats.score + ' 分', 0, 205, 45, ink, 'brush')
    this.text('最高纪录  ' + game.personalBest + ' 分', 0, 250, 18, red)
    line(c, [-157, 279, 157, 279], '#c9ae75')
    const row = [['答对', game.count], ['最高连击', game.stats.longest], ['跳过', game.trial.skipped]]
    row.forEach(([label, value], i) => {
      const x = (i - 1) * 115
      this.text(String(value), x, 312, 28)
      this.text(label, x, 349, 17, '#765432')
    })
    if (paused) {
      this.text(leaving ? '返回后本局结束，保留最高分' : '倒计时已暂停', 0, 411, 17, '#775733')
    } else {
      this.button('review', '本局回顾', 'book', 0, 410, 185, 44, false, 17)
    }
    const parts = leaving && game.preview === 'parts'
    const home = leaving && game.preview === 'home'
    this.button(paused && !leaving ? 'end' : home ? 'confirmHome' : parts ? 'parts' : 'classic',
      paused && !leaving ? '结束挑战' : home ? '回到首页' : parts ? '去拼字' : '返回闯关', null, -88, 483, 154, 50, false, 19)
    this.button(paused ? 'close' : 'again', paused ? '继续挑战' : '再玩 60 秒', null, 88, 483, 154, 50, true, 19)
  }

  review(game) {
    const start = game.page * 3
    const list = game.trial.history
    list.slice(start, start + 3).forEach((item, i) => {
      const y = 91 + i * 119
      box(this.c, -176, y, 352, 109, 10, '#fff9eb', '#dbbf89')
      this.text(item.source, -158, y + 22, Math.min(16, 265 / item.source.length), '#795831', 'serif', 'left')
      this.text(item.status, 157, y + 22, 16, item.status === '答对' ? jade : red, 'serif', 'right')
      this.text(item.prompt, 0, y + 54, 19, '#755530')
      this.text(item.answer, 0, y + 85, 22)
    })
    this.pager(game.page, Math.ceil(list.length / 3))
  }

  help(game) {
    const c = this.c
    const words = ['春', '眠', '不', '觉', '晓']
    words.forEach((v, j) => {
      c.save()
      c.translate((j - 2) * 59, 133)
      this.tile(v, 52, 54, j < 3 ? 'on' : 'idle', -1)
      c.restore()
    })
    const instructions = [
      ['一', '横、竖、斜向滑动或逐字点选。', '同字可跨格选，往回滑可撤销。'],
      ['二', '答对得 100 分，连击每次多加', '25 分，单句最多得 200 分。'],
      game.trial ? ['三', game.mode === 'pair' ? '读上句，找出对应的下一句。' : '连出任意一句含令字的诗。', '答错、提示或跳过会断连。'] :
        ['三', '过关得一星，零失误加一星。', '不用提示、不看原文再加一星。']
    ]
    instructions.forEach(([n, a, b], i) => {
      const y = 213 + 83 * i
      dot(c, -157, y, 15, jade)
      this.text(n, -157, y, 17, '#fff0d3')
      this.text(a, -127, y, 18, ink, 'serif', 'left')
      this.text(b, -127, y + 29, 18, ink, 'serif', 'left')
    })
    this.button('close', '知道了', null, 0, 478, 196, 52, true)
  }

  volumes(game) {
    const parts = game.parts
    const total = parts ? lessons.length : poems.length
    const best = parts ? game.data.parts.rounds.map(r => r && r.best) : game.data.stars
    this.text((parts ? '偏旁拼字' : '经典闯关') + '    ·    共 ' + total + ' 关', 0, 96, 18, jade)
    const count = Math.ceil(total / VOLUME_SIZE)
    const pages = Math.ceil(count / VOLUMES_PER_PAGE)
    const first = game.volumePage * VOLUMES_PER_PAGE
    const endVolume = Math.min(count, first + VOLUMES_PER_PAGE)
    for (let i = first; i < endVolume; i++) {
      const start = i * VOLUME_SIZE
      const end = Math.min(total, start + VOLUME_SIZE)
      const active = i === Math.floor(game.page * PAGE / VOLUME_SIZE)
      const stars = best.slice(start, end).reduce((sum, n) => sum + (n || 0), 0)
      const x = i % 2 ? 92 : -92
      const row = Math.floor((i - first) / 2)
      const y = pages > 1 ? 151 + row * 67 : 158 + row * 78
      const height = pages > 1 ? 61 : 68
      this.region('volume:' + i, x, y, 174, height + 4)
      box(this.c, x - 87, y - height / 2, 174, height, 10, active ? jade : '#fffaec', active ? jade : '#d9b87e')
      this.text(volumeNames[i], x, y - 12, 24, active ? '#fff6da' : ink, 'brush')
      const fg = active ? '#fff0c8' : '#755635'
      this.text((start + 1) + '–' + end, x - 39, y + 15, 15, fg)
      star(this.c, x + 9, y + 15, 8, true)
      this.text(stars + '/' + (end - start) * 3, x + 44, y + 15, 15, fg)
    }
    if (pages > 1) {
      if (first > 0) this.button('prevVolumes', '上页', 'prevPage', -116, 486, 110, 44, false, 18)
      this.text((game.volumePage + 1) + ' / ' + pages, 0, 486, 18)
      if (endVolume < count) this.button('nextVolumes', '下页', 'nextPage', 116, 486, 110, 44, true, 18)
    }
  }

  levelTitle(title, y, color) {
    if (title.length <= 7) {
      this.text(title, -119, y, Math.min(21, 122 / title.length), color, 'serif', 'left')
      return
    }
    const split = title.indexOf('·')
    const phrase = /^(六月二十七日|早春呈水部|黄鹤楼送|九月九日|逢雪宿)/.exec(title)
    const at = split >= 3 && split <= 7 ? split : phrase ? phrase[0].length : Math.ceil(title.length / 2)
    const upper = title.slice(0, at)
    const lower = title.slice(upper.length).replace(/^·/, '')
    this.text(upper, -119, y - 10, 16, color, 'serif', 'left')
    this.text(lower, -119, y + 10, Math.min(16, 122 / lower.length), color, 'serif', 'left')
  }

  levelPager(page, total) {
    if (page > 0) this.button('prevPage', '', 'prevPage', -152, 482, 46, 46)
    this.button('volumes', '分卷目录', 'levels', -48, 482, 136, 46, true, 18)
    this.text((page + 1) + ' / ' + total, 73, 482, 18)
    if (page + 1 < total) this.button('nextPage', '', 'nextPage', 152, 482, 46, 46)
  }

  levels(game) {
    const c = this.c
    const start = game.page * PAGE
    const total = Math.ceil(poems.length / PAGE)
    const done = game.data.best.filter(v => v != null).length
    const stars = game.data.stars.reduce((sum, n) => sum + (n || 0), 0)
    this.text('已通关 ' + done + ' / ' + poems.length, -75, 96, 16, '#755e3d')
    star(c, 37, 96, 10, true)
    this.text(stars + ' / ' + poems.length * 3, 96, 96, 16, '#755e3d')
    poems.slice(start, start + PAGE).forEach((poem, k) => {
      const y = 145 + k * 54
      const i = start + k
      const current = i === game.data.level
      const best = game.data.best[i]
      const fg = current ? '#fff5d5' : ink
      this.region('level:' + i, 0, y, 356, 52)
      box(c, -178, y - 23, 356, 46, 10, current ? jade : '#fff9e8', current ? jade : '#dbbf89')
      this.text(String(i + 1).padStart(2, '0'), -149, y, 17, current ? '#f6d486' : gold)
      this.levelTitle(poem.title, y, fg)
      if (best != null) {
        for (let k = 0; k < 3; k++) star(c, 16 + k * 21, y, 10, k < game.data.stars[i])
        this.text(clock(best), 156, y, 16, fg, 'serif', 'right')
      } else {
        this.text(current ? '当前' : game.data.rounds[i] ? '继续' : poem.author, 154, y, 16,
          current ? fg : '#745c3e', 'serif', 'right')
      }
    })
    this.levelPager(game.page, total)
  }

  pager(page, total, y = 482) {
    this.text((page + 1) + ' / ' + total, 0, y, 18)
    if (page > 0) this.button('prevPage', '', 'prevPage', -95, y, 42, 42)
    if (page + 1 < total) this.button('nextPage', '', 'nextPage', 95, y, 42, 42)
  }

  sourceLabel(poem, y) {
    const source = '《' + poem.title + '》  ' + poem.dynasty + ' · ' + poem.author
    this.text(source, 0, y, Math.min(19, 370 / source.length), '#745434')
  }

  verse(game, win) {
    const poem = game.poem
    if (win) {
      for (let k = 0; k < 3; k++) star(this.c, (k - 1) * 60, k === 1 ? 101 : 110, k === 1 ? 28 : 22, k < game.stars)
      this.sourceLabel(poem, 156)
    } else {
      this.text(poem.title, 0, 115, Math.min(38, 348 / poem.title.length), ink, 'brush')
      this.text(poem.dynasty + ' · ' + poem.author, 0, 157, 18, '#745434')
    }
    const spacing = win ? Math.min(40, 175 / poem.lines.length) : Math.min(48, 222 / poem.lines.length)
    const fs = Math.min(29, spacing * 0.78)
    poem.lines.forEach((str, i) => {
      const y = (win ? 262 : 285) + (i - (poem.lines.length - 1) / 2) * spacing
      const found = !game.puzzle.routes[i]
      if (found || game.reveal) {
        this.text(str + poem.punctuation[i], fs * 0.38, y, fs, found ? ink : '#82613d', 'serif')
      } else {
        for (let j = 0; j < str.length; j++) {
          const x = (j - (str.length - 1) / 2) * fs
          box(this.c, x - fs * 0.37, y - fs * 0.37, fs * 0.74, fs * 0.74, 3, '#f4e5c6', '#c8a569')
        }
      }
    })
    if (win) {
      const last = game.data.level + 1 === poems.length
      this.text(game.stats.score + ' 分   ·   最高 ' + game.stats.longest + ' 连击   ·   ' + clock(game.elapsed), 0, 365, 18, jade)
      this.text('最佳 ' + game.data.scores[game.data.level] + ' 分    最快 ' + clock(game.data.best[game.data.level]), 0, 392, 15, '#795831')
      const goals = [['通关', true], ['零失误', !game.stats.misses], ['独立完成', !game.stats.helped]]
      goals.forEach(([label, lit], i) => {
        const x = (i - 1) * 113
        star(this.c, x - 12 - label.length * 8, 427, 10, lit)
        this.text(label, x + 10, 427, 16, lit ? '#86491f' : '#887b68')
      })
      this.button('restart', '再来一次', null, -88, 483, 154, 50, false, 19)
      this.button('next', last ? '返回选关' : '下一关', null, 88, 483, 154, 50, true, 19)
    } else {
      this.text(game.stats.helped ? '已连 ' + game.count + ' / ' + poem.lines.length + ' 句' : '查看原文将失去独立完成星', 0, 422, 16, '#845434')
      this.button('reveal', game.reveal ? '隐藏原文' : '查看原文', null, -88, 483, 154, 50, false, 19)
      this.button('close', '继续游戏', null, 88, 483, 154, 50, true, 19)
    }
  }
}

module.exports = { View }
