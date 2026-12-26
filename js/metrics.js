// 只保存本机最近七个自然日的计数。字段固定，不写入题目、广告 ID 或用户信息。
const DAYS = 7
const MAX_COUNT = Math.floor(Number.MAX_SAFE_INTEGER / DAYS)
const modes = ['classic', 'parts', 'pair', 'flower', 'daily', 'sprint']
const scenes = ['daily', 'quiz', 'sprintLost', 'hintBonus', 'partsLost']
const events = new Map([
  ['launch', [undefined]], ['interstitial', [undefined]],
  ['start', modes], ['finish', modes],
  ['visible', scenes], ['click', scenes], ['earned', scenes],
  ['skipped', scenes], ['unavailable', scenes]
])

const key = (event, scene) => scene === undefined ? event : event + '_' + scene
const fields = []
for (const [event, values] of events) {
  for (const value of values) fields.push(key(event, value))
}

function localDay(time) {
  const date = new Date(time)
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
}

function label(day) {
  return new Date(day * 86400000).toISOString().slice(0, 10)
}

class Metrics {
  constructor(saved, now = () => Date.now()) {
    this.now = now
    this.days = []
    this.scene = null
    if (!this.refresh() || !saved || !Array.isArray(saved.days)) return
    // 只接受窗口内的真实日期。同一天最多读取一行，忽略旧字段和异常值。
    for (let day = this.day - DAYS + 1; day <= this.day; day++) {
      const date = label(day)
      const row = saved.days.find(item => item && item.date === date)
      if (!row) continue
      const clean = { date }
      for (const field of fields) {
        const n = row[field]
        if (Number.isSafeInteger(n) && n > 0 && n <= MAX_COUNT) clean[field] = n
      }
      if (Object.keys(clean).length > 1) this.days.push(clean)
    }
  }

  refresh() {
    const day = localDay(this.now())
    if (!Number.isFinite(day)) return false
    if (this.day !== day) {
      this.day = day
      this.date = label(day)
      const start = label(day - DAYS + 1)
      this.days = this.days.filter(row => row.date >= start && row.date <= this.date)
    }
    return true
  }

  // 按钮真正出现在画面时计一次，重绘时不重复计数。入口消失时传 null。
  visible(scene) {
    if (!scenes.includes(scene)) {
      this.scene = null
      return false
    }
    if (this.scene === scene || !this.record('visible', scene)) return false
    this.scene = scene
    return true
  }

  record(event, value) {
    const allowed = events.get(event)
    if (!allowed || !allowed.includes(value) || !this.refresh()) return false
    let row = this.days[this.days.length - 1]
    if (!row || row.date !== this.date) {
      row = { date: this.date }
      this.days.push(row)
    }
    const field = key(event, value)
    if (row[field] === MAX_COUNT) return false
    row[field] = (row[field] || 0) + 1
    return true
  }

  summary() {
    this.refresh()
    const totals = {}
    for (const field of fields) {
      totals[field] = this.days.reduce((n, row) => n + (row[field] || 0), 0)
    }
    return totals
  }

  save() {
    this.refresh()
    return { days: this.days.map(row => ({ ...row })) }
  }
}

module.exports = { Metrics }
