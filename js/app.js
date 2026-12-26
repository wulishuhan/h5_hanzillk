const { Game } = require('./game')
const { View } = require('./view')
const { cellAt } = require('./layout')
const BANNER_INTERVAL = 5

// 微信触摸和浏览器指针事件共用同一套手势、计时和绘制逻辑。
function start(platform) {
  const game = new Game(platform)
  const view = new View(platform)
  if (!platform.openParts && !platform.openClassic) game.goHome()
  let gesture = null
  let timer = null
  let opened = null
  let reserved = 0
  let resultBanner = false

  function render() {
    clearTimeout(timer)
    if (game.hidden) {
      resultBanner = false
      reserved = 0
      if (platform.banner) platform.banner.update(false, platform.screen)
      return
    }
    const now = Date.now()
    const before = game.dialog
    game.tick(now)
    // 离开入口后取消等待中的重试。限时局和答题结算前仍可预加载。
    if (platform.ads && platform.ads.leaveRewardScene && !game.pendingAd && !game.rewardEligible &&
        !(game.sprint && !game.sprint.revived && !game.complete) &&
        !(game.dialog === 'quiz' && game.quiz.done && game.wardrobe.canBonus(game.quiz.day))) {
      platform.ads.leaveRewardScene()
    }
    if (gesture && !gesture.button && (game.dialog === 'sprintLost' || game.dialog === 'results')) gesture = null
    // 只在通关动画结束、自动打开成绩页时触发。手动查看成绩不再请求。
    const won = ['win', 'partsWin', 'sprintWon'].includes(game.dialog)
    if (!won || game.pendingAd || game.home) resultBanner = false
    else if (!before) {
      const level = (game.parts ? game.parts.index : game.data.level) + 1
      resultBanner = level % BANNER_INTERVAL === 0
    }
    const eligible = ((game.home && !game.dialog) || resultBanner) &&
      !game.pendingAd && !(platform.ads && platform.ads.busy)
    // 按下按钮时推迟首次展示，避免加载完成改变当前点击目标。
    if (platform.banner && (!eligible || !gesture || reserved)) {
      const space = platform.banner.update(eligible, platform.screen)
      reserved = eligible && gesture ? Math.max(space, reserved) : space
    }
    view.paint(game, now, gesture && gesture.button, gesture && gesture.part != null ? gesture : null, reserved)
    game.track('visible', view.buttons.some(b => b.id === 'reward') ? game.dialog : null)
    let delay = game.started === null ? Infinity : 1000 - game.elapsed % 1000 + 10
    const retryIn = game.reviveRetryIn
    if (Number.isFinite(retryIn) && retryIn > 0) delay = Math.min(delay, retryIn + 1)
    if (game.notice) delay = Math.min(delay, game.notice.until - now + 1)
    if ((game.trial || game.sprint) && game.started !== null) delay = Math.min(delay, 200, game.left)
    if (game.fx) delay = 25
    if (game.transitionAt && now < game.transitionAt) delay = Math.min(delay, game.transitionAt - now)
    if (game.home && !game.dialog && !platform.reducedMotion && now - game.homeAt < 3900) delay = 65
    if (game.home && (!game.dialog || ['daily', 'quiz', 'skins'].includes(game.dialog))) {
      const tomorrow = new Date(now)
      tomorrow.setHours(24, 0, 0, 10)
      delay = Math.min(delay, tomorrow.getTime() - now)
    }
    if (Number.isFinite(delay)) timer = setTimeout(render, Math.max(1, delay))
  }

  function down(x, y) {
    if (gesture || game.hidden || game.pendingAd ||
        (!game.home && game.complete && !game.dialog && (!game.parts || (game.fx && game.fx.win)))) return
    const button = view.buttonAt(x, y)
    // 弹窗与下层按钮在个别屏幕上有重叠，同一点的连击不能触发视频或开局。
    if (opened && opened.dialog === game.dialog && Date.now() < opened.until &&
        (game.dialog === 'daily' || game.dialog === 'medals' || game.dialog === 'more' || game.dialog === 'partsLost' ||
          ['reward', 'start', 'startSprint', 'revive', 'toggleTicket', 'shareQuiz', 'quizReplay', 'skins'].includes(button)) &&
        Math.hypot(x - opened.x, y - opened.y) < 24) return
    const cell = button || game.dialog || game.home ? -1 : cellAt(view.d.grid, x, y, false)
    if (!button && !game.puzzle.cells[cell]) return
    const resume = game.picked.length && game.picked[game.picked.length - 1] === cell
    gesture = { x, y, button, resume, moved: false, before: game.picked.slice() }
    if (!button && game.parts) {
      gesture.part = cell
      gesture.target = cell
      gesture.startX = x
      gesture.startY = y
    } else if (!button) game.select(cell, false)
    render()
  }

  function move(x, y) {
    if (!gesture || gesture.button) return
    const grid = view.d.grid
    if (gesture.part != null) {
      gesture.moved = gesture.moved || Math.hypot(x - gesture.startX, y - gesture.startY) > grid.dx * 0.1
      gesture.x = x
      gesture.y = y
      gesture.target = cellAt(grid, x, y, false)
      render()
      return
    }
    const dx = x - gesture.x
    const dy = y - gesture.y
    // 快速滑动时一次触摸事件可能跨过多个汉字，按轨迹补采样。
    const steps = Math.ceil(Math.hypot(dx / grid.dx, dy / grid.dy) * 5)
    const before = game.picked.join(',')
    for (let i = 1; i <= steps; i++) {
      const cell = cellAt(grid, gesture.x + dx * i / steps, gesture.y + dy * i / steps, true)
      if (cell >= 0) game.select(cell, true)
    }
    gesture.x = x
    gesture.y = y
    if (before !== game.picked.join(',')) {
      gesture.moved = true
      render()
    }
  }

  function up(x, y) {
    if (!gesture) return
    const current = gesture
    if (current.button) {
      if (view.buttonAt(x, y) === current.button) {
        const dialog = game.dialog
        const result = game.quiz.finished
        game.action(current.button)
        if (game.dialog !== dialog || result !== game.quiz.finished || current.button === 'retryVideo') {
          opened = { dialog: game.dialog, x, y, until: Date.now() + 400 }
        }
      }
    } else if (current.part != null) {
      const target = cellAt(view.d.grid, x, y, false)
      if (!current.moved || current.part !== target) game.pairParts(current.part, target)
      if (game.dialog === 'partsLost') opened = { dialog: game.dialog, x, y, until: Date.now() + 400 }
    } else {
      move(x, y)
      if (current.resume && !current.moved) game.picked.pop()
      game.submit()
    }
    gesture = null
    render()
  }

  function cancel() {
    if (gesture) game.picked = gesture.before
    gesture = null
    render()
  }

  function visibility(hidden, quiz = false) {
    game.setHidden(hidden)
    if (!hidden && quiz && game.home && !game.dialog && !game.pendingAd) game.openQuiz()
    cancel()
  }

  game.redraw = render
  if (platform.launchQuiz && game.home) game.openQuiz()
  render()
  function openParts() {
    if ((game.home || !game.parts) && !game.dialog) {
      gesture = null
      game.action('mode:parts')
      render()
    }
  }
  function openQuiz() {
    // 只在空闲首页接收好友邀请，不打断正在进行的对局或广告。
    if (!game.home || game.dialog || game.hidden || game.pendingAd || gesture) return
    game.openQuiz()
    render()
  }
  return { down, move, up, cancel, visibility, render, openParts, openQuiz }
}

module.exports = start
