const poems = require('./poems')
const { Puzzle, adjacent, validRoutes, opening } = require('./puzzle')
const { Challenge, duration } = require('./challenge')
const { PartsBoard, lessons, recipes, tutorialLesson } = require('./parts')
const { Goals, MAX_TICKETS } = require('./goals')
const { Metrics } = require('./metrics')
const { DailyPuzzle } = require('./dailyPuzzle')
const { Wardrobe } = require('./skins')

const PAGE = 6
const VOLUME_SIZE = 12
const VOLUMES_PER_PAGE = 10
const BOOK_PAGE = 8
const SPRINT = { hearts: 3, duration: 60000, revive: 15000 }
const HINT_BONUS = 1
// 旧版本每次发 3 次，保留玩家已获得但尚未用完的余额。
const MAX_SAVED_HINTS = 3

function emptySave() {
  return {
    level: 0, best: [], sound: true, rounds: [], stars: [], scores: [], high: { pair: 0, flower: 0 },
    active: 'classic', parts: { level: 0, rounds: [] }, extended: { pair: 0, flower: 0 },
    hints: { bonus: 0, parts: [], classic: [] }
  }
}

function natural(value, fallback = 0) {
  return Number.isSafeInteger(value) && value >= 0 ? value : fallback
}

function stats(raw = {}, cleared = 0) {
  return {
    score: natural(raw.score, cleared * 100),
    combo: natural(raw.combo), longest: natural(raw.longest),
    misses: natural(raw.misses), helped: raw.helped === true
  }
}

function restore(data) {
  const fresh = emptySave()
  if (!data || !Array.isArray(data.rounds) || !Array.isArray(data.best)) return fresh
  const validTime = t => Number.isFinite(t) && t >= 0
  poems.forEach((poem, i) => {
    if (validTime(data.best[i])) {
      fresh.best[i] = data.best[i]
      fresh.stars[i] = Math.min(3, natural(data.stars && data.stars[i]) || 1)
      fresh.scores[i] = natural(data.scores && data.scores[i])
    }
    const round = data.rounds[i]
    if (round && validTime(round.ms) && validRoutes(poem, round.routes) && round.routes.some(Boolean)) {
      fresh.rounds[i] = round
    }
  })
  for (const key of ['pair', 'flower']) {
    fresh.high[key] = natural(data.high && data.high[key])
    fresh.extended[key] = natural(data.extended && data.extended[key])
  }
  if (Number.isInteger(data.level) && poems[data.level]) fresh.level = data.level
  if (data.parts && Array.isArray(data.parts.rounds)) {
    const { level, rounds } = data.parts
    if (Number.isInteger(data.parts.sprintLevel) && lessons[data.parts.sprintLevel]) fresh.parts.sprintLevel = data.parts.sprintLevel
    if (Array.isArray(data.parts.times)) fresh.parts.times = data.parts.times.slice(0, lessons.length).map(t => natural(t))
    if (Number.isInteger(level) && lessons[level]) fresh.parts.level = level
    lessons.forEach((lesson, i) => {
      if (rounds[i]) fresh.parts.rounds[i] = new PartsBoard(i, rounds[i]).save()
    })
    if (data.active === 'parts') fresh.active = 'parts'
  }
  fresh.sound = data.sound !== false
  if (data.hints) {
    fresh.hints.bonus = Math.min(MAX_SAVED_HINTS, natural(data.hints.bonus))
    for (const mode of ['parts', 'classic']) {
      const used = data.hints[mode]
      const limit = mode === 'parts' ? lessons.length : poems.length
      if (Array.isArray(used)) fresh.hints[mode] = used.slice(0, limit).map(value => value === true)
    }
  }
  fresh.tutorialDone = data.tutorialDone === true
  return fresh
}

class Game {
  constructor(platform) {
    this.platform = platform
    const raw = platform.load()
    this.data = restore(raw)
    this.goals = new Goals(raw && raw.goals, this.data)
    this.quiz = new DailyPuzzle(raw && raw.dailyPuzzle)
    this.wardrobe = new Wardrobe(raw && raw.wardrobe)
    this.metrics = new Metrics(raw && raw.metrics)
    this.track('launch')
    this.hidden = false
    this.home = false
    this.pendingAd = false
    this.useTicket = false
    if (platform.openParts || (this.data.active === 'parts' && !platform.openClassic)) this.enterParts()
    else this.enter(this.data.level)
  }

  get mode() { return this.parts ? 'parts' : this.trial ? this.trial.mode : 'classic' }
  get needsTutorial() {
    return !this.data.tutorialDone && this.data.parts.sprintLevel == null &&
      !this.data.parts.rounds.some(row => row && (row.best || row.found.length))
  }
  get poem() { return this.puzzle.poem }
  get count() {
    if (this.parts) return this.parts.count
    return this.trial ? this.trial.solved : this.poem.lines.length - this.puzzle.remaining.length
  }
  get complete() {
    if (this.parts) return this.parts.done
    return this.trial ? this.trial.ended : this.count === this.poem.lines.length
  }
  get stars() { return this.parts ? this.parts.stars : 1 + Number(!this.stats.helped) + Number(!this.stats.misses) }
  get waiting() { return !!this.trial && !this.complete && !this.puzzle.remaining.length }
  get elapsed() { return this.ms + (this.started === null ? 0 : Math.max(0, Date.now() - this.started)) }
  get limit() { return this.sprint ? this.sprint.limit : duration + (this.trial && this.trial.extended ? 15000 : 0) }
  get left() { return Math.max(0, this.limit - this.elapsed) }
  get personalBest() { return (this.trial.extended ? this.data.extended : this.data.high)[this.mode] }

  // 首页只暂停正在进行的局，选择继续时再恢复相应字盘。
  goHome() {
    if (this.trial) {
      this.finishChallenge(true)
      if (this.data.active === 'parts') this.enterParts()
      else this.enter(this.data.level)
    } else this.pause()
    this.home = true
    this.homeAt = Date.now()
    this.dialog = this.notice = this.fx = null
    this.useTicket = false
    this.goals.refresh()
  }

  destination(mode = 'parts') {
    const parts = mode === 'parts'
    const group = parts ? this.data.parts : this.data
    const choices = parts ? lessons : poems
    const cleared = i => parts ? !!(group.rounds[i] && group.rounds[i].best) : !!group.stars[i]
    const current = group.rounds[group.level]
    const playing = current && (parts ? current.found.length && !this.partsCompleted(group.level) :
      current.ms || current.routes.includes(null))
    let index = group.level
    if (cleared(index) && !playing) {
      for (let step = 1; step < choices.length; step++) {
        const i = (group.level + step) % choices.length
        if (!cleared(i)) { index = i; break }
      }
    }
    const poem = parts ? choices[index].source : choices[index]
    return { index, poem, mode, resumed: !!playing || choices.some((_, i) => cleared(i)) }
  }

  partsCompleted(i) {
    const row = this.data.parts.rounds[i]
    return !!row && lessons[i].targets.every(ch => row.found.includes(ch)) &&
      lessons[i].bonus.filter(ch => row.found.includes(ch)).length >= row.quota
  }

  track(event, scene) {
    const counted = event === 'visible' ? this.metrics.visible(scene) : this.metrics.record(event, scene)
    if (!counted) return
    if (this.platform.report) {
      try { this.platform.report(event, scene || 'game') } catch (e) { /* 不阻塞答题和发奖 */ }
    }
    if (event === 'visible') this.save()
  }

  firstMove() {
    if (this.trial || this.attempted || this.complete) return
    this.attempted = true
    this.track('start', this.mode)
  }

  openQuiz() {
    this.quiz.refresh()
    this.dialog = 'quiz'
    this.notice = null
    if (!this.quiz.done) this.track('start', 'daily')
    else {
      this.wardrobe.collect(this.quiz)
      this.quiz.claim(this.goals)
    }
    this.save()
    if (this.quiz.finished && this.wardrobe.canBonus(this.quiz.day)) this.prepareReward()
  }

  quizAction(name) {
    const quiz = this.quiz
    if (quiz.refresh()) {
      this.openQuiz()
      return
    }
    if (name.startsWith('answer:')) {
      const first = !quiz.done
      const correct = quiz.answer(Number(name.slice(7)))
      if (correct == null) return
      this.sound(correct ? 'line' : 'miss')
      if (first && quiz.done) {
        this.track('finish', 'daily')
        this.wardrobe.collect(quiz)
        quiz.claim(this.goals)
        if (this.wardrobe.canBonus(quiz.day)) this.prepareReward()
      }
    } else if (name === 'quizNext') {
      quiz.next()
    } else if (name === 'quizReplay' && quiz.finished) {
      quiz.replay()
    } else if (name === 'shareQuiz' && quiz.finished && this.platform.shareQuiz) {
      try { this.platform.shareQuiz(quiz) } catch (e) { this.show('暂时无法分享，请稍后再试') }
      return
    } else return
    this.notice = null
    this.save()
  }

  prepareReward() {
    const ads = this.platform.ads
    if (ads && ads.prepare) ads.prepare()
  }

  get hintLevel() { return this.parts ? this.parts.index : this.data.level }

  get canEarnHints() {
    return !!(this.platform.ads && this.platform.ads.rewardEnabled)
  }

  get hintsLeft() {
    if (this.home || this.tutorial || this.sprint || this.trial) return Infinity
    const hints = this.data.hints
    return hints.bonus + (hints[this.mode][this.hintLevel] ? 0 : 1)
  }

  useHint() {
    const left = this.hintsLeft
    if (left === Infinity) return true
    if (!left) {
      if (!this.canEarnHints) {
        this.show('本关免费提示已用完')
        return false
      }
      this.hintReturn = this.dialog
      this.hintRunning = this.started !== null
      if (this.hintRunning) this.pause()
      this.notice = null
      this.dialog = 'hintBonus'
      this.prepareReward()
      return false
    }
    const hints = this.data.hints
    if (hints[this.mode][this.hintLevel]) hints.bonus--
    else hints[this.mode][this.hintLevel] = true
    return true
  }

  closeHintOffer() {
    this.dialog = this.hintReturn
    this.notice = null
    if (this.hintRunning) this.begin()
  }

  get rewardEligible() {
    if (this.dialog === 'partsLost') return !!(this.parts && !this.sprint && !this.parts.hearts)
    if (this.dialog === 'hintBonus') return this.hintsLeft === 0
    if (this.dialog === 'sprintLost') return !!(this.sprint && !this.sprint.revived)
    if (!this.home) return false
    if (this.dialog === 'quiz') return this.quiz.finished && this.quiz.done && this.wardrobe.canBonus(this.quiz.day)
    return this.dialog === 'daily' && this.goals.tickets < MAX_TICKETS
  }

  get rewardAvailable() {
    const ads = this.platform.ads
    return this.rewardEligible && !this.pendingAd && !this.hidden && !!(ads && ads.canReward && ads.canReward())
  }

  get reviveRetryIn() {
    const ads = this.platform.ads
    if (!ads || this.dialog !== 'partsLost' || this.pendingAd || this.hidden) return Infinity
    const delay = ads.rewardRetryIn
    return Number.isFinite(delay) ? delay : Infinity
  }

  async videoReward() {
    if (!this.rewardAvailable || (this.dialog === 'quiz' && this.notice)) return
    const scene = this.dialog
    const round = this.sprint
    const board = this.parts
    const day = this.quiz.day
    if (scene === 'quiz' && this.quiz.refresh()) return this.openQuiz()
    this.pendingAd = true
    this.notice = null
    this.track('click', scene)
    this.save()
    let status
    try { status = await this.platform.ads.reward() } catch (e) { status = 'unavailable' }
    if (scene === 'hintBonus') {
      const earned = status === 'earned'
      if (earned) this.data.hints.bonus = HINT_BONUS
      this.track(earned ? 'earned' : status === 'skipped' ? 'skipped' : 'unavailable', scene)
      this.pendingAd = false
      this.save()
      if (!earned) {
        this.show(status === 'skipped' ? '未看完，提示次数不变' : '广告暂不可用，请稍后再试')
        if (!this.hidden) this.prepareReward()
      }
      if (this.redraw) this.redraw()
      return
    }
    const stamp = scene === 'quiz'
    const revive = scene === 'sprintLost' || scene === 'partsLost'
    let granted = false
    if (status === 'earned') {
      if (scene === 'partsLost') {
        if (this.parts === board && this.dialog === scene && board.hearts === 0) {
          board.hearts = 1
          board.mistake = false
          this.partsRevivePrepared = false
          this.dialog = null
          this.show('已补回 1 颗心，继续拼字')
          granted = true
        }
      } else if (scene === 'sprintLost') granted = this.sprint === round && this.reviveSprint(true)
      else granted = stamp ? this.wardrobe.bonus(day) : this.goals.grant(1)
    }
    if (revive) {
      if (!granted) this.show(status === 'skipped' ? '未看完，未续玩' : '广告暂不可用')
    } else if (granted) {
      this.show(stamp ? '已加盖 1 枚印章' : '已获得 1 张加时券')
      if (!this.hidden) this.sound('combo')
    } else this.show(status === 'skipped' ? (stamp ? '未看完，未加盖印章' : '未完整观看，本次未发券') : '广告暂不可用，请稍后再试')
    this.track(granted ? 'earned' : status === 'skipped' ? 'skipped' : 'unavailable', scene)
    this.save()
    this.pendingAd = false
    // 提前关闭或展示失败后可留在当前面板重试。只准备资源，不代玩家再次播放。
    if (!granted && !this.hidden && this.dialog === scene && this.sprint === round) this.prepareReward()
    if (this.redraw) this.redraw()
  }

  advance() {
    if (this.sprint) this.startSprint(this.parts.index + 1)
    else if (this.parts) this.partsAction('next')
    else if (this.data.level + 1 < poems.length) this.enter(this.data.level + 1)
    else this.action('levels')
  }

  async afterSettlement() {
    this.pendingAd = true
    this.transitionAt = Date.now() + 300
    this.justWon = false
    try {
      if (await this.platform.ads.settlement() === 'closed') this.track('interstitial')
    } catch (e) { /* 失败时直接进入下一关。 */ }
    this.pendingAd = false
    this.transitionAt = null
    this.advance()
    if (this.redraw) this.redraw()
  }

  // 提示编号跟随实际选择，不能把已选过的同字继续标成待选。
  get shownHint() {
    if (!this.hint || !this.picked.length) return this.hint
    const hint = this.hint.slice()
    for (let i = 0; i < this.picked.length; i++) {
      const cell = this.picked[i]
      if (this.puzzle.cells[hint[i]] !== this.puzzle.cells[cell]) return null
      const later = hint.indexOf(cell, i + 1)
      if (later !== -1) hint[later] = hint[i]
      hint[i] = cell
    }
    // 跨到另一组同字后，下一步优先提示身边的同字。
    const next = this.picked.length
    const last = hint[next - 1]
    if (next < hint.length && !adjacent(last, hint[next], this.poem.cols)) {
      const required = this.puzzle.cells[hint[next]]
      const nearby = this.puzzle.cells.findIndex((ch, i) =>
        ch === required && !hint.includes(i) && adjacent(last, i, this.poem.cols))
      if (nearby !== -1) hint[next] = nearby
    }
    return hint
  }

  enter(index, reset = false) {
    this.home = false
    this.parts = null
    this.trial = null
    this.data.active = 'classic'
    this.data.level = index
    const saved = !reset && this.data.rounds[index]
    const routes = saved ? saved.routes : index === 0 && !reset ? opening : null
    this.puzzle = new Puzzle(poems[index], routes)
    this.page = Math.floor(index / PAGE)
    this.resetRound(saved)
    this.save()
  }

  enterParts(index = this.data.parts.level, replay = false) {
    if (!Number.isInteger(index) || !lessons[index]) return
    this.home = false
    this.trial = null
    this.data.active = 'parts'
    const save = this.data.parts
    save.level = index
    const saved = save.rounds[index] || {}
    this.parts = new PartsBoard(index, saved, replay && saved.hearts !== 0)
    this.puzzle = this.parts
    this.page = Math.floor(index / PAGE)
    this.resetRound()
    if (!this.parts.hearts) this.dialog = 'partsLost'
    this.save()
  }

  startTutorial(target) {
    this.home = false
    this.tutorial = target
    this.parts = this.puzzle = new PartsBoard(0, {}, false, tutorialLesson)
    this.resetRound()
  }

  playFromHome(target) {
    if (target === 'normalHome') return this.enterParts(this.destination('parts').index)
    this.home = false
    this.data.active = 'parts'
    this.startSprint(this.data.parts.sprintLevel ?? 0)
  }

  practice(from, to) {
    const b = this.parts
    if (b.done || this.hidden) return
    const pair = recipes.get(b.poem.targets[b.count])
    this.notice = null
    if (from === to && this.picked.length) {
      from = this.picked[0]
      this.picked = []
      if (from === to) return
    }
    if (!pair.includes(b.cells[from]) || !pair.includes(b.cells[to])) {
      this.picked = []
      this.show('试试两块金色的字牌')
      return
    }
    if (from === to) {
      this.picked = [from]
      this.sound('note1')
      return
    }
    this.picked = []
    const match = b.combine(from, to)
    if (!match) return
    this.fx = { type: 'merge', ch: match.ch, start: Date.now(), duration: 650, path: [from, to] }
    this.sound(b.done ? 'win' : 'line')
    if (b.done) {
      this.data.tutorialDone = true
      this.save()
    }
  }

  // 限时局只写独立的最快成绩，不改变普通关卡的进度、星数和字册。
  startSprint(index) {
    this.parts = this.puzzle = new PartsBoard(index)
    this.resetRound()
    this.sprint = { hearts: SPRINT.hearts, limit: SPRINT.duration, revived: false }
    this.data.parts.sprintLevel = index
    this.track('start', 'sprint')
    this.save()
    this.prepareReward()
    if (this.hidden) this.dialog = 'sprintPause'
    else this.begin()
  }

  stopSprint(dialog) {
    this.ms = Math.min(this.elapsed, this.limit)
    this.started = null
    this.picked = []
    this.hint = this.fx = this.notice = null
    this.dialog = dialog
    if (dialog === 'sprintLost' && !this.sprint.revived) this.prepareReward()
  }

  reviveSprint(video) {
    const s = this.sprint
    if (!s || this.dialog !== 'sprintLost' || s.revived || (!video && !this.goals.spend())) return false
    s.revived = true
    s.hintAvailable = this.parts.poem.challenge
    s.hearts = Math.min(SPRINT.hearts, s.hearts + 1)
    s.limit += SPRINT.revive
    this.notice = null
    // 广告关闭与微信回到前台的顺序不固定，等待玩家点继续才重新计时。
    this.dialog = video || this.hidden ? 'sprintPause' : null
    this.save()
    this.begin()
    return true
  }

  sprintAction(name) {
    const i = this.parts.index
    if (name === 'exitSprint' && this.dialog) {
      this.sprint = null
      this.enterParts()
    } else if (this.dialog === 'sprintLost') {
      if (name === 'retrySprint') this.startSprint(i)
      if (name === 'revive') this.reviveSprint(false)
      if (name === 'reward') return this.videoReward()
    } else if (this.dialog === 'sprintWon') {
      if (name === 'retrySprint') this.startSprint(i)
      if (name === 'nextSprint' && lessons[i + 1]) {
        if (this.platform.ads && this.platform.ads.settlement) return this.afterSettlement()
        this.startSprint(i + 1)
      }
    } else if (this.dialog === 'sprintPause') {
      if (name === 'continueSprint') {
        this.dialog = null
        this.begin()
      }
    } else if (!this.dialog && !this.complete) {
      if (name === 'pause') this.stopSprint('sprintPause')
      if (name === 'shuffle') this.partsAction(name)
      if (name === 'sprintHint' && !this.hidden && this.sprint.hintAvailable) {
        this.sprint.hintAvailable = false
        this.partsAction('hint')
      }
    }
  }

  // 只在松手时配对，滑过其他部件不会误拼。逐个点选和直接拖放共用判定。
  pairParts(from, to) {
    const board = this.parts
    if (this.sprint && (this.hidden || this.complete || this.checkTime())) return
    if (!board || this.hidden || this.home || this.dialog || !board.hearts || !board.cells[from] || !board.cells[to]) return
    if (this.tutorial) return this.practice(from, to)
    if (!this.sprint) this.firstMove()
    this.notice = this.fx = null
    const locked = board.locked.find(ch => board.cells[from] === ch || board.cells[to] === ch)
    if (locked) {
      this.picked = []
      this.show('先解锁部件   ' + recipes.get(locked)[0] + ' + ？ = ' + locked)
      this.sound('tap')
      return
    }
    if (from === to) {
      if (!this.picked.length || this.picked[0] === from) {
        this.picked = this.picked.length ? [] : [from]
        this.sound('note1')
        return
      }
      from = this.picked[0]
    }
    this.picked = []
    const done = board.done
    const match = board.combine(from, to)
    const start = Date.now()
    if (!match) {
      if (!this.sprint && !done) {
        board.mistake = !board.mistake
        if (!board.mistake) board.hearts--
        this.save()
        if (!board.hearts) {
          this.dialog = 'partsLost'
          this.hint = null
          this.sound('miss')
          this.preparePartsRevive()
          return
        }
      }
      if (this.sprint && --this.sprint.hearts === 0) {
        this.stopSprint('sprintLost')
        this.sound('miss')
        return
      }
      this.fx = { type: 'wrong', start, duration: 280, path: [from, to] }
      this.show(this.sprint ? '拼错了，扣一颗心' : done ? '这组不在本关字册里，换一块试试' :
        board.mistake ? '再错一次扣 1 颗心，拼出新字可清除' : '连续拼错两次，扣 1 颗心', 1400)
      this.sound('miss')
      return
    }
    const { ch, bonus, unlock, repeated, points, more } = match
    if (!repeated) board.mistake = false
    this.goals.record(bonus ? 'bonus' : 'part', ch)
    if (this.sprint) {
      if (board.done) {
        this.ms = this.elapsed
        this.started = null
        this.track('finish', 'sprint')
        if (lessons[board.index + 1]) this.data.parts.sprintLevel = board.index + 1
        const times = this.data.parts.times || (this.data.parts.times = [])
        const time = Math.max(1, this.ms)
        this.record = !times[board.index] || time < times[board.index]
        if (this.record) times[board.index] = time
      }
    } else if (board.stars === 3) this.goals.record('star')
    if (!this.sprint && !done && board.done) {
      this.justWon = true
      this.track('finish', 'parts')
    }
    const [a, b] = recipes.get(ch)
    const equation = a + ' + ' + b + ' = ' + ch
    if (repeated) {
      this.show(equation + (board.mistake ? '   重复字不清除连错' : '   已收集'))
      this.sound('tap')
      this.save()
      return
    }
    this.hint = null
    this.fx = { type: 'merge', ch, bonus, unlock, start, duration: 760, path: [from, to], win: !done && board.done }
    const multiple = board.poem.blanks.filter(word => word === ch).length > 1
    const label = unlock ? '解锁部件' : bonus ? '藏字' : multiple ? '一字填两格' : '入诗'
    const collected = !this.sprint && !more && !board.locked.length && [a, b].find(part => {
      const family = board.family(part)
      return family && family.slots.length >= 3 && !family.missing
    })
    const reward = (collected ? '“' + collected + '”已集齐' : label) + ' +' + points + (more ? '，还能再拼一字' : '')
    this.show(equation + '   ' + reward, more ? 3200 : 2000)
    this.sound(this.fx.win ? 'win' : bonus || unlock || collected ? 'combo' : 'line')
    this.save()
  }

  // 恢复失败存档时等面板真正出现再加载，避免冷启动回首页时请求视频。
  preparePartsRevive() {
    if (this.partsRevivePrepared || this.hidden) return
    this.partsRevivePrepared = true
    this.prepareReward()
  }

  partsAction(name) {
    const board = this.parts
    if (name === 'levels' || name === 'album' || name === 'help' || name === 'partsWin') {
      this.dialog = name
      this.page = name === 'levels' ? Math.floor(board.index / PAGE) : 0
    } else if (name === 'close') {
      this.dialog = board.hearts ? null : 'partsLost'
    } else if (name.startsWith('level:')) {
      this.enterParts(Number(name.slice(6)))
    } else if (name === 'next') {
      if (lessons[board.index + 1]) this.enterParts(board.index + 1)
      else this.partsAction('levels')
    } else if (name === 'restart') {
      this.enterParts(board.index, true)
    } else if (name === 'hint') {
      const result = board.previewHint(this.picked[0])
      if (!result) return this.show('本关字册已经集齐')
      const same = this.hint && result.path.every((cell, i) => this.hint[i] === cell)
      if (!same && !this.useHint()) return
      if (!board.done) board.helped = true
      this.dialog = null
      this.picked = []
      this.hint = result.path
      this.show('把两块金色部件拼成“' + result.ch + '”')
      this.save()
    } else if (name === 'shuffle') {
      board.shuffle()
      this.picked = []
      this.hint = this.notice = null
      this.fx = { type: 'shuffle', start: Date.now(), duration: 250 }
      this.save()
    } else if (name === 'prevPage' || name === 'nextPage') {
      const total = this.dialog === 'album' ? Math.ceil(board.words.length / BOOK_PAGE) : Math.ceil(lessons.length / PAGE)
      this.page = Math.min(total - 1, Math.max(0, this.page + (name === 'nextPage' ? 1 : -1)))
    }
  }

  resetRound(saved) {
    this.partsRevivePrepared = false
    this.justWon = false
    this.attempted = false
    this.started = null
    this.ms = saved ? saved.ms : 0
    this.stats = stats((saved && saved.stats) || {}, this.count)
    this.record = false
    this.picked = []
    this.hint = null
    this.fullHint = false
    this.dialog = null
    this.fx = null
    this.notice = null
    this.reveal = false
  }

  startChallenge(mode) {
    if (!this.trial) this.pause()
    else if (!this.complete) this.finishChallenge(true)
    this.parts = null
    this.home = false
    this.trial = new Challenge(mode)
    this.trial.extended = this.useTicket && this.goals.spend()
    this.useTicket = false
    this.puzzle = this.trial.puzzle
    this.resetRound()
    this.track('start', mode)
    this.save()
    this.begin()
  }

  finishChallenge(silent = false) {
    if (!this.trial || this.trial.ended) return
    this.ms = Math.min(this.elapsed, this.limit)
    if (this.ms >= this.limit) this.track('finish', this.mode)
    this.started = null
    if (this.puzzle.remaining.length) this.trial.record(this.trial.target, '未答')
    this.trial.ended = true
    this.record = this.stats.score > this.personalBest
    if (this.record) {
      const records = this.trial.extended ? this.data.extended : this.data.high
      records[this.mode] = this.stats.score
    }
    this.picked = []
    this.hint = this.notice = this.fx = null
    this.dialog = 'results'
    this.save()
    if (!silent) this.sound('win')
  }

  checkTime() {
    if (this.sprint && this.started !== null && !this.complete && this.left === 0) {
      this.stopSprint('sprintLost')
      this.sound('miss')
      return true
    }
    if (this.trial && !this.complete && this.left === 0) {
      this.finishChallenge()
      return true
    }
    return false
  }

  save() {
    this.data.goals = this.goals.save()
    this.data.dailyPuzzle = this.quiz.save()
    this.data.wardrobe = this.wardrobe.save()
    this.data.metrics = this.metrics.save()
    if (this.parts) {
      if (!this.sprint && !this.tutorial) this.data.parts.rounds[this.parts.index] = this.parts.save()
    } else if (!this.trial) {
      this.data.rounds[this.data.level] = this.complete ? null :
        { routes: this.puzzle.routes, ms: this.elapsed, stats: { ...this.stats } }
    }
    this.platform.save(this.data)
  }

  pause() {
    this.ms = this.elapsed
    this.started = null
    this.save()
  }

  begin() {
    if (!this.home && (!this.parts || this.sprint) && this.started === null && !this.hidden && !this.dialog && !this.complete) this.started = Date.now()
  }

  setHidden(hidden) {
    this.hidden = hidden
    if (!hidden) {
      this.goals.refresh()
      if (this.home && this.notice) this.show(this.notice.text)
    } else this.metrics.visible(null)
    if (this.checkTime()) return
    if (hidden && this.sprint && !this.dialog && !this.complete) return this.stopSprint('sprintPause')
    if (hidden) {
      this.pause()
      if (this.trial && !this.dialog) this.dialog = 'pause'
    } else if (this.ms || this.count) this.begin()
  }

  sound(note) {
    if (this.data.sound) this.platform.play(note)
  }

  show(text, ms = 1750) {
    this.notice = { text, until: Date.now() + ms }
  }

  action(name) {
    if (this.pendingAd || this.checkTime()) return
    if (this.dialog === 'partsLost') {
      if (name === 'home') return this.goHome()
      if (name === 'levels') {
        this.partsRevivePrepared = false
        return this.partsAction('levels')
      }
      if (name === 'retryVideo' && this.reviveRetryIn === 0) return this.prepareReward()
      if (name === 'reward') return this.videoReward()
      return
    }
    if (this.dialog === 'hintBonus') {
      if (name === 'reward') return this.videoReward()
      if (name === 'close') this.closeHintOffer()
      return
    }
    if (name === 'gameClub') {
      if (this.home && !this.hidden && !this.dialog && typeof this.platform.openGameClub === 'function') {
        return this.platform.openGameClub()
      }
      return
    }
    if (name === 'close' || name === 'again') this.useTicket = false
    if (name === 'sound') {
      this.data.sound = !this.data.sound
      this.save()
    }
    this.sound('tap')
    if (name === 'sound') return
    if (this.sprint) return this.sprintAction(name)
    if (this.tutorial) {
      if (!['skipTutorial', 'finishTutorial', 'home'].includes(name)) return
      if (name === 'finishTutorial' && !this.parts.done) return
      const target = this.tutorial
      this.tutorial = false
      if (name !== 'home') this.data.tutorialDone = true
      if (name === 'home' || target === 'tutorial') {
        if (this.data.active === 'parts') this.enterParts()
        else this.enter(this.data.level)
        return this.goHome()
      }
      return this.playFromHome(target)
    }
    if (this.home && name === 'tutorial') return this.startTutorial(name)
    if (this.home && (name === 'normalHome' || name === 'sprintHome')) {
      return this.needsTutorial ? this.startTutorial(name) : this.playFromHome(name)
    }
    if (!this.home && this.parts && name === 'sprintIntro') {
      this.sprintIndex = this.parts.index
      this.dialog = 'sprintIntro'
      return
    }
    if (name === 'startSprint' && this.dialog === 'sprintIntro') return this.startSprint(this.sprintIndex)
    if (name === 'home' && this.trial && !this.complete) {
      this.pause()
      this.preview = 'home'
      this.dialog = 'leave'
    } else if (name === 'home' || name === 'confirmHome') {
      this.goHome()
    } else if (this.home && name === 'quiz') {
      this.openQuiz()
    } else if (this.home && name === 'skins') {
      this.notice = null
      this.dialog = 'skins'
    } else if (this.home && this.dialog === 'skins' && name.startsWith('skin:')) {
      if (this.wardrobe.select(Number(name.slice(5)))) {
        this.save()
        this.sound('line')
      }
    } else if (this.home && ['daily', 'medals', 'profile', 'guide', 'more'].includes(name)) {
      this.notice = null
      this.dialog = name
      if (name === 'daily' && this.goals.tickets < MAX_TICKETS) this.prepareReward()
    } else if (this.home && name === 'close') {
      this.notice = this.dialog = null
    } else if (this.home && name.startsWith('claim:')) {
      const id = name.slice(6)
      const rows = this.dialog === 'daily' ? this.goals.daily : this.dialog === 'medals' ? this.goals.achievements : []
      if (!rows.some(row => row.id === id && row.ready)) return
      const amount = this.goals.claim(id)
      if (amount) {
        this.save()
        this.sound('combo')
        this.show('已领取 ' + amount + ' 张加时券')
      } else this.show('加时券余额已满')
    } else if (this.home && name === 'reward') {
      return this.videoReward()
    } else if (this.home && this.dialog === 'quiz') {
      this.quizAction(name)
    } else if (this.home && ['resume', 'partsLevels', 'mode:parts', 'mode:classic'].includes(name)) {
      const dest = this.destination(name === 'mode:classic' ? 'classic' : 'parts')
      if (dest.mode === 'parts') this.enterParts(dest.index)
      else this.enter(dest.index)
      if (name === 'partsLevels') this.partsAction('levels')
    } else if (name === 'toggleTicket' && this.dialog === 'intro' && this.goals.tickets) {
      this.useTicket = !this.useTicket
    } else if (name === 'next' && this.complete && !this.trial) {
      const hasNext = this.parts ? this.parts.index + 1 < lessons.length : this.data.level + 1 < poems.length
      if (hasNext && this.justWon && this.platform.ads && this.platform.ads.settlement) return this.afterSettlement()
      this.advance()
    } else if ((name === 'mode:classic' || name === 'mode:parts') && this.trial) {
      this.pause()
      this.preview = name.slice(5)
      this.dialog = 'leave'
    } else if (name === 'mode:parts' || name === 'parts') {
      if (this.trial) this.finishChallenge(true)
      else this.pause()
      this.enterParts()
    } else if (name === 'mode:classic') {
      this.enter(this.data.level)
    } else if (name === 'mode:pair' || name === 'mode:flower') {
      this.pause()
      this.useTicket = false
      this.preview = name.slice(5)
      this.dialog = 'intro'
    } else if (name === 'start' && this.dialog === 'intro') {
      this.startChallenge(this.preview)
    } else if (name === 'volumes' && this.dialog === 'levels') {
      this.volumePage = Math.floor(this.page * PAGE / (VOLUME_SIZE * VOLUMES_PER_PAGE))
      this.dialog = 'volumes'
    } else if (this.dialog === 'volumes') {
      if (name === 'prevVolumes' || name === 'nextVolumes') {
        const count = (this.parts ? lessons : poems).length
        const last = Math.ceil(count / (VOLUME_SIZE * VOLUMES_PER_PAGE)) - 1
        this.volumePage = Math.max(0, Math.min(last, this.volumePage + (name === 'nextVolumes' ? 1 : -1)))
        return
      }
      if (name === 'close') this.dialog = 'levels'
      if (!name.startsWith('volume:')) return
      const first = Number(name.slice(7)) * VOLUME_SIZE
      if (first % VOLUME_SIZE || !(this.parts ? lessons : poems)[first]) return
      this.page = first / PAGE
      this.dialog = 'levels'
    } else if (this.parts) {
      this.partsAction(name)
    } else if (name === 'again') {
      this.startChallenge(this.mode)
    } else if (name === 'end') {
      this.finishChallenge()
    } else if (name === 'classic') {
      if (this.trial && !this.complete) this.finishChallenge(true)
      this.enter(this.data.level)
    } else if (name === 'review') {
      this.page = 0
      this.dialog = 'review'
    } else if (name === 'pause') {
      this.pause()
      this.dialog = 'pause'
    } else if (name === 'close') {
      this.dialog = this.complete ? (this.trial ? 'results' : 'win') : null
      if (this.trial || this.ms || this.count) this.begin()
    } else if (['help', 'book', 'levels'].includes(name)) {
      this.pause()
      this.dialog = name
      this.page = Math.floor(this.data.level / PAGE)
      this.reveal = false
    } else if (name === 'reveal') {
      this.reveal = !this.reveal
      if (this.reveal) this.assist()
    } else if (name === 'prevPage' || name === 'nextPage') {
      const pages = this.dialog === 'review' ? Math.ceil(this.trial.history.length / 3) : Math.ceil(poems.length / PAGE)
      this.page = Math.max(0, Math.min(pages - 1,
        this.page + (name === 'prevPage' ? -1 : 1)))
    } else if (name.startsWith('level:')) {
      const i = Number(name.slice(6))
      if (poems[i]) this.enter(i)
    } else if (name === 'restart') {
      this.enter(this.data.level, true)
    } else if (name === 'cancelPick') {
      this.picked = []
      this.hint = this.notice = null
    } else if (name === 'skip' && this.trial && !this.waiting) {
      const path = this.puzzle.routes[this.trial.target]
      this.resolve(path, true)
    } else if (name === 'shuffle') {
      this.picked = []
      this.hint = null
      this.puzzle.shuffle()
      this.fx = { type: 'shuffle', start: Date.now(), duration: 250 }
      this.show('已重排，保留已连诗句')
      this.save()
    } else if (name === 'hint') {
      this.giveHint()
    }
  }

  assist() {
    this.stats.helped = true
    this.stats.combo = 0
    this.save()
  }

  giveHint() {
    const options = this.puzzle.remaining.filter(i => !this.trial || this.trial.accepts(i))
    if (!options.length) return
    const prefix = this.puzzle.read(this.picked)
    const match = options.find(i => this.poem.lines[i].startsWith(prefix))
    const route = this.puzzle.routes[match === undefined ? options[0] : match]
    if (this.hint !== route && !this.useHint()) return
    this.begin()
    if (match === undefined) this.picked = []
    this.fullHint = this.hint === route && !this.fullHint && !this.trial
    this.hintIndex = this.picked.length
    this.hint = route
    this.notice = null
    this.assist()
  }

  // 拖过上一格可回退，逐格点击可以接着上次的半句继续。
  select(cell, drag) {
    if (this.home || this.checkTime() || !this.puzzle.cells[cell] || this.dialog || this.complete) return
    this.firstMove()
    const path = this.picked
    const last = path[path.length - 1]
    if (last === cell) return
    this.begin()
    this.notice = null
    if (this.fx && this.fx.type === 'wrong') this.fx = null
    const old = path.indexOf(cell)
    if (old >= 0) {
      if (!drag || old === path.length - 2) path.length = old + 1
      return
    }
    // 手指滑过句尾时锁住完整答案，仍允许沿原路撤回。
    if (drag && this.puzzle.match(path) !== -1) return
    if (path.length) {
      const near = v => adjacent(last, v, this.poem.cols)
      const next = this.puzzle.nextCells(path)
      if (!next.includes(cell)) {
        // 滑向远处同字时，补采样可能经过几个无关的字，不把它们计入答案。
        if (drag && (next.some(v => !near(v)) || !near(cell))) return
        if (!near(cell)) path.length = 0
      }
    }
    if (path.length >= Math.max(...this.poem.lines.map(line => line.length))) return
    path.push(cell)
    this.sound('note' + path.length)
  }

  submit() {
    if (this.checkTime() || !this.picked.length || this.dialog || this.complete) return
    const path = this.picked
    const hit = this.puzzle.match(path)
    if (hit < 0 && this.puzzle.isPrefix(path)) return
    if (hit < 0 || (this.trial && !this.trial.accepts(hit))) {
      this.stats.misses++
      this.stats.combo = 0
      // 保留已连对的部分，避免长句只错最后一个字却要全部重来。
      let kept = hit < 0 ? path.length - 1 : 0
      while (kept >= 2 && !this.puzzle.isPrefix(path.slice(0, kept))) kept--
      this.picked = kept >= 2 ? path.slice(0, kept) : []
      const wrong = hit >= 0 ? (this.mode === 'pair' ? '这句接不上，再试试' : '这句没有“' + this.trial.clue + '”') : '再想想，试试其他字'
      this.show(wrong, 1150)
      this.fx = { type: 'wrong', start: Date.now(), duration: 300, path: path.slice(this.picked.length) }
      this.sound('miss')
      this.save()
      return
    }
    this.resolve(path, false)
  }

  resolve(path, skipped) {
    const text = this.puzzle.read(path)
    const result = this.puzzle.clear(path)
    if (!result) return
    this.picked = []
    this.hint = null
    const stats = this.stats
    stats.combo = skipped ? 0 : stats.combo + 1
    stats.longest = Math.max(stats.longest, stats.combo)
    const points = skipped ? 0 : Math.min(200, 100 + 25 * (stats.combo - 1))
    stats.score += points
    if (!skipped) this.goals.record('line', stats.combo)
    this.fx = { type: 'clear', start: Date.now(), duration: 500, path, text, points }
    if (this.trial) {
      this.show((skipped ? '上题答案  ' : '上题答对  ') + text, 1700)
      this.trial.record(result.line, skipped ? '跳过' : '答对')
      if (skipped) this.trial.skipped++
      else this.trial.solved++
      this.trial.prompt()
    } else {
      this.show(result.moved ? '答对了，剩余字牌已重排' : text + this.poem.punctuation[result.line], 1700)
    }
    if (this.complete) {
      this.justWon = true
      this.track('finish', 'classic')
      if (this.stars === 3) this.goals.record('star')
      this.ms = this.elapsed
      this.started = null
      const i = this.data.level
      const best = this.data.best[i]
      this.data.best[i] = best == null ? this.ms : Math.min(this.ms, best)
      this.record = stats.score > (this.data.scores[i] || 0)
      if (this.record) this.data.scores[i] = stats.score
      this.data.stars[i] = Math.max(this.data.stars[i] || 0, this.stars)
      this.sound('win')
    } else if (!skipped) this.sound(stats.combo >= 2 ? 'combo' : 'line')
    this.save()
  }

  tick(now) {
    if (this.checkTime()) return
    if (this.dialog === 'partsLost') this.preparePartsRevive()
    if (this.home && !this.pendingAd && this.quiz.refresh() && this.dialog === 'quiz') this.openQuiz()
    if (this.notice && now >= this.notice.until) this.notice = null
    if (this.fx && now - this.fx.start >= this.fx.duration) {
      const win = this.fx.win
      this.fx = null
      if (this.parts) {
          if (win && !this.dialog) this.dialog = this.sprint ? 'sprintWon' : 'partsWin'
      } else if (this.waiting) {
        this.trial.deal()
        this.puzzle = this.trial.puzzle
      } else if (this.complete && !this.trial) this.dialog = 'win'
    }
  }
}

module.exports = { Game, PAGE, BOOK_PAGE, VOLUME_SIZE, VOLUMES_PER_PAGE, SPRINT, HINT_BONUS }
