const poems = require('./poems')
const { Puzzle, shuffled } = require('./puzzle')

const modes = { classic: '经典闯关', pair: '接下句', flower: '飞花令' }
const duration = 60000
const keywords = '春夏秋冬风花雪月山水江河海日夜天云烟雨霞星霜露竹柳松梅鸟人舟船梦酒心乡客家叶林树火灯一千万红白青黄绿紫'

// 直接从题库取上下句，飞花令则只选带有可用令字的诗句。
const pool = { pair: [], flower: [] }
poems.forEach(poem => {
  poem.lines.forEach((text, index) => {
    if (text.length !== 5 && text.length !== 7) return
    const entry = { poem, index, text }
    if (index % 2 && poem.lines[index - 1].length === text.length) pool.pair.push(entry)
    const words = [...new Set(text.split('').filter(ch => keywords.includes(ch)))]
    if (words.length) pool.flower.push({ ...entry, words })
  })
})

class Challenge {
  constructor(mode, random = Math.random) {
    this.mode = mode
    this.random = random
    this.solved = 0
    this.skipped = 0
    this.ended = false
    this.history = []
    this.board = 0
    this.used = new Set()
    this.deal()
  }

  deal() {
    this.board++
    const cols = this.board === 1 ? 5 : 7
    const candidates = shuffled(pool[this.mode].filter(row => row.text.length === cols), this.random)
    const items = []
    // 同一盘取四首不同的作品，优先本局还未出现的句子。
    for (const row of candidates.filter(item => !this.used.has(item)).concat(candidates)) {
      if (items.some(item => item.poem === row.poem || item.text === row.text)) continue
      items.push(row)
      this.used.add(row)
      if (items.length === 4) break
    }
    if (candidates.every(item => this.used.has(item))) this.used.clear()
    this.items = items
    const lines = items.map(item => item.text)
    const punctuation = items.map(item => item.poem.punctuation[item.index])
    this.puzzle = new Puzzle({ lines, punctuation, cols, rows: items.length }, null, this.random)
    this.prompt()
  }

  prompt() {
    const remaining = this.puzzle.remaining
    if (!remaining.length) return
    this.target = remaining[0]
    const item = this.items[this.target]
    if (this.mode === 'pair') {
      this.clue = item.poem.lines[item.index - 1]
      this.caption = item.poem.author + '《' + item.poem.title + '》'
    } else {
      const choices = shuffled(item.words, this.random)
      this.clue = choices.find(word => word !== this.clue) || choices[0]
      this.caption = '连出含“' + this.clue + '”的诗句'
    }
  }

  accepts(i) {
    if (!this.puzzle.routes[i]) return false
    return this.mode === 'pair' ? i === this.target : this.items[i].text.includes(this.clue)
  }

  record(i, status) {
    const { poem, index, text } = this.items[i]
    this.history.push({
      status, source: poem.author + '《' + poem.title + '》',
      prompt: this.mode === 'pair' ? this.clue + poem.punctuation[index - 1] : '令字  ·  ' + this.clue,
      answer: text + poem.punctuation[index]
    })
  }
}

module.exports = { Challenge, modes, duration }
