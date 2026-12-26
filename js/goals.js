const { recipes } = require('./parts')

const MAX_TICKETS = 999
const dailyIds = ['line', 'part', 'bonus']
const achievementIds = ['star', 'combo', 'book']

function list(value) {
  return Array.isArray(value) ? value : []
}

function count(n, max) {
  return Number.isSafeInteger(n) && n >= 0 && n <= max ? n : 0
}

// 先读取设备所在时区的年月日，再计算日序。跨夏令时时也按本地午夜换日。
function localDay(time) {
  const date = new Date(time)
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
}

class Goals {
  constructor(saved, game, now = () => Date.now()) {
    const state = saved || {}
    this.now = now
    this.tickets = count(state.tickets, MAX_TICKETS)
    this.day = Number.isInteger(state.day) && Math.abs(state.day) <= 100000000 ? state.day : null
    this.today = {
      line: count(state.line, 4), part: count(state.part, 5), bonus: count(state.bonus, 2)
    }
    // 老存档只有进度数字，保留已有进度。新记录按任务分别去重，达到上限即停止收集。
    this.words = new Set(list(state.words).slice(0, this.today.part).filter(ch => recipes.has(ch)))
    this.bonusWords = new Set(list(state.bonusWords).slice(0, this.today.bonus).filter(ch => recipes.has(ch)))
    this.claimed = new Set(list(state.claimed).filter(id => dailyIds.includes(id) || achievementIds.includes(id)))
    this.star = state.star === true
    this.combo = count(state.combo, 4)
    this.book = new Set()
    for (const ch of list(state.book)) this.collect(ch)
    this.refresh()

    // 旧存档只补有据可查的累计成就，历史关卡不能替今天做任务。
    if (!game) return
    if (list(game.stars).includes(3)) this.star = true
    for (const round of list(game.rounds)) {
      if (!round || !round.stats) continue
      this.streak(round.stats.longest)
      this.streak(round.stats.combo)
    }
    for (const round of list(game.parts && game.parts.rounds)) {
      if (!round) continue
      if (round.best === 3) this.star = true
      for (const ch of list(round.found)) this.collect(ch)
    }
  }

  refresh() {
    const day = localDay(this.now())
    // 时钟回拨时保留现有记录，避免已经领取的任务再次刷新。
    if (!Number.isFinite(day) || (this.day !== null && day <= this.day)) return false
    this.day = day
    this.today = { line: 0, part: 0, bonus: 0 }
    this.words.clear()
    this.bonusWords.clear()
    for (const id of dailyIds) this.claimed.delete(id)
    return true
  }

  collect(ch) {
    if (this.book.size < 12 && recipes.has(ch)) this.book.add(ch)
  }

  streak(n) {
    if (Number.isSafeInteger(n) && n > this.combo) this.combo = Math.min(n, 4)
  }

  record(type, value) {
    this.refresh()
    if (type === 'line') {
      this.today.line = Math.min(4, this.today.line + 1)
      this.streak(value)
    } else if ((type === 'part' || type === 'bonus') && recipes.has(value)) {
      if (this.today.part < 5 && !this.words.has(value)) {
        this.words.add(value)
        this.today.part++
      }
      if (type === 'bonus' && this.today.bonus < 2 && !this.bonusWords.has(value)) {
        this.bonusWords.add(value)
        this.today.bonus++
      }
      this.collect(value)
    } else if (type === 'star') this.star = true
  }

  row(id, title, value, target, reward) {
    const claimed = this.claimed.has(id)
    return {
      id, title, target, reward, claimed,
      value: Math.min(value, target), ready: !claimed && value >= target
    }
  }

  get daily() {
    this.refresh()
    const day = Math.abs(this.day)
    return [
      this.row('line', '连成诗句', this.today.line, 2 + day % 3, 1),
      this.row('part', '拼出不同字', this.today.part, 5 - day % 3, 1),
      this.row('bonus', '不同藏字', this.today.bonus, 1 + day % 2, 1)
    ]
  }

  get achievements() {
    return [
      this.row('star', '首次三星', Number(this.star), 1, 2),
      this.row('combo', '四连击', this.combo, 4, 2),
      this.row('book', '集齐十二字', this.book.size, 12, 2)
    ]
  }

  get ready() {
    return this.daily.concat(this.achievements).filter(row => row.ready).length
  }

  claim(id) {
    const row = this.daily.concat(this.achievements).find(item => item.id === id)
    if (!row || !row.ready || !this.grant(row.reward)) return 0
    this.claimed.add(id)
    return row.reward
  }

  // 加时券整笔入账。余量不足时保留可领状态，避免只发部分奖励。
  grant(n) {
    if (!Number.isSafeInteger(n) || n <= 0 || n > MAX_TICKETS - this.tickets) return 0
    this.tickets += n
    return n
  }

  spend() {
    if (this.tickets < 1) return false
    this.tickets--
    return true
  }

  save() {
    this.refresh()
    return {
      day: this.day, ...this.today, star: this.star, combo: this.combo,
      words: [...this.words], bonusWords: [...this.bonusWords],
      book: [...this.book], claimed: [...this.claimed], tickets: this.tickets
    }
  }
}

module.exports = { Goals, MAX_TICKETS }
