const poems = require('./poems')
const { shuffled } = require('./puzzle')

// 每组三个字依次是成字、部件一、部件二。只选字形能直接看出两个部件的例子。
// 原诗、起始行、要补的字、额外部件、需要先拼出的部件。
const stages = [
  [17, 0, '清氵青 明日月 纷纟分', '忄讠'],
  [1, 2, '明日月 思田心 故古攵', '木十'],
  [14, 0, '鹂丽鸟 鸣口鸟 鹭路鸟', '门牙又木'],
  [6, 0, '红纟工 国囗玉 枝木支', '氵女'],
  [7, 2, '旷日广 江氵工 清氵青 近辶斤', '木'],
  [5, 0, '但亻旦 闻门耳 语讠吾 响口向', ''],
  [14, 2, '岭山令 秋禾火 泊氵白 吴口天', ''],
  [2, 0, '依亻衣 河氵可 海氵每', '木白日'],
  [3, 2, '独犭虫 钓钅勺 江氵工 雪雨彐', ''],
  [4, 0, '松木公 问门口 童立里 药艹约', '纟勺氵亻', '约'],
  [10, 0, '蚁虫义 酒氵酉 红纟工 泥氵尼 炉火户', '日木口'],
  [12, 0, '香禾日 炉火户 紫此糸 烟火因 挂扌圭', '氵土土', '圭'],
  [13, 0, '辞舌辛 彩采彡 间门日 江氵工 还辶不', '口木'],
  [15, 2, '枫木风 林木木 晚日免 霜雨相 叶口十 红纟工', '目', '相'],
  [17, 2, '问门口 酒氵酉 何亻可 指扌旨 村木寸', '日匕', '旨'],
  [18, 0, '泉白水 眼目艮 惜忄昔 细纟田 阴阝月 晴日青', ''],
  [21, 2, '江氵工 花艹化 红纟工 胜月生 绿纟录 如女口', '亻匕', '化'],
  [16, 0, '霜雨相 江氵工 枫木风 愁秋心 眠目民', '禾火', '相秋']
]

// 藏字和诗中缺字共用字表。只按部件配对，不检查点选的先后或格子编号。
const extras = [
  '情忄青 请讠青 汾氵分 睛目青 胡古月 枯木古 早日十 枚木攵',
  '鸦牙鸟 鸡又鸟 闲门木 汝氵女 杠木工 沐氵木 沂氵斤 析木斤 床广木',
  '灿火山 和禾口 柯木可 休亻木 杯木不 杏木口 呆口木 虹虫工',
  '位亻立 们亻门 俚亻里 哩口里 音立日 沪氵户 护扌户 桂木圭 洼氵圭',
  '时日寸 相木目 古十口 叹口又 柏木白 怕忄白 伯亻白 腊月昔 姓女生',
  '约纟勺 圭土土 旨匕日 化亻匕 灶火土 扣扌口'
]

const recipes = new Map()
function addRecipes(rows, extraWords) {
  for (const group of rows.map(row => row[2]).concat(extraWords)) {
    for (const [ch, a, b] of group.split(' ')) recipes.set(ch, a + b)
  }
}

function makeLesson([index, start, words, extra, needs = ''], i) {
  const source = poems[index]
  const lines = source.lines.slice(start, start + 2)
  const targets = words.split(' ').map(word => word[0])
  const blanks = [...lines.join('')].filter(ch => targets.includes(ch))
  const unlocks = [...needs]
  const pieces = []
  for (const ch of targets) {
    const [a, b] = recipes.get(ch)
    if (!pieces.includes(a)) pieces.push(a)
    if (!pieces.includes(b) || a === b) pieces.push(b)
  }
  pieces.push(...extra)
  const bonus = []
  for (const [ch, pair] of recipes) {
    if (targets.includes(ch) || unlocks.includes(ch)) continue
    const [a, b] = pair
    if (pieces.includes(a) && pieces.includes(b) &&
        (a !== b || pieces.indexOf(a) !== pieces.lastIndexOf(a))) bonus.push(ch)
  }
  // 首关用固定排法示范跨格拖动。后续关卡重玩会换位置。
  const opening = i === 0 ? [...'氵日分忄纟月青讠'] : null
  return { source, lines, targets, blanks, pieces, unlocks, bonus, opening, parts: true, cols: 4, rows: pieces.length / 4 }
}

// 先定下旧关的藏字，扩充字典时不会改动玩家已集齐的字册。
addRecipes(stages, extras)
const baseLessons = stages.map(makeLesson)
for (const expansion of [require('./partStages'), require('./extraParts')]) {
  addRecipes(expansion.stages, expansion.extras)
  for (const row of expansion.stages) baseLessons.push(makeLesson(row, baseLessons.length))
}

const extraTiles = require('./partTiles')

// 一次有效拼字指补诗、解锁或首次找出一个藏字。十关一组，尾关冲刺，下一组先回落。
function difficulty(number) {
  const step = number % 10
  if (!step) return number === 10 ? 7 : number <= 60 ? 8 : number <= 100 ? 9 : 10
  const base = number <= 5 ? 3 : number <= 15 ? 4 : number <= 30 ? 5 :
    number <= 60 ? 6 : number <= 100 ? 7 : number <= 160 ? 8 : 9
  if (step <= 2 && number > 10) return base - 1
  return Math.min(9, base + Number(step >= 7))
}

function expandLesson(base, i) {
  const added = [...extraTiles[i]]
  const pieces = base.pieces.concat(added)
  const cols = pieces.length <= 16 ? 4 : 5
  // 保持原字册顺序与提示优先级，只在末尾加入涉及新牌的藏字。
  const bonus = base.bonus.slice()
  for (const [ch, pair] of recipes) {
    if ((added.includes(pair[0]) || added.includes(pair[1])) && pair[0] !== pair[1] &&
        pieces.includes(pair[0]) && pieces.includes(pair[1])) bonus.push(ch)
  }
  const opening = base.opening && base.opening.concat(added)
  const challenge = (i + 1) % 10 === 0
  const quota = Math.max(0, difficulty(i + 1) - base.targets.length - base.unlocks.length)
  return { ...base, pieces, bonus, opening, cols, rows: pieces.length / cols, challenge, quota }
}

const tutorialLesson = baseLessons[0]
const lessons = baseLessons.map(expandLesson)

function validPieces(saved, pieces) {
  return Array.isArray(saved) && saved.length === pieces.length &&
    saved.every(p => typeof p === 'string' && p.length === 1) &&
    saved.slice().sort().join('') === pieces.slice().sort().join('')
}

class PartsBoard {
  constructor(index, saved = {}, replay = false, lesson = lessons[index]) {
    this.index = index
    this.poem = lesson
    const { targets, bonus, opening, pieces, unlocks } = this.poem
    this.words = unlocks.concat(targets, bonus)
    const old = baseLessons[index].pieces
    if (!replay && validPieces(saved.cells, pieces)) this.cells = saved.cells.slice()
    else if (!replay && index >= 100 && index < 120 && validPieces(saved.cells, pieces.slice(0, 20))) {
      this.cells = saved.cells.concat(pieces.slice(20))
    }
    else if (!replay && validPieces(saved.cells, old)) this.cells = saved.cells.concat(pieces.slice(old.length))
    else this.cells = opening && !replay ? opening.slice() : shuffled(pieces, Math.random)
    this.best = Number.isInteger(saved.best) && saved.best >= 1 && saved.best <= 3 ? saved.best : 0
    // 旧版本已过关的盘面保留通关状态，主动重玩才启用新目标。
    const cleared = this.best && Array.isArray(saved.found) && targets.every(ch => saved.found.includes(ch))
    this.quota = !replay && cleared && (saved.quota == null || saved.quota === 0) ? 0 : lesson.quota || 0
    this.found = this.words.filter(ch => Array.isArray(saved.found) && saved.found.includes(ch) &&
      (!replay || (!this.quota && bonus.includes(ch))))
    // 藏字任务需在本局完成，字册里的历史记录仍可查看。
    this.archive = bonus.filter(ch => (Array.isArray(saved.archive) && saved.archive.includes(ch)) ||
      (replay && this.quota && Array.isArray(saved.found) && saved.found.includes(ch)))
    this.helped = !replay && saved.helped === true
    // 普通拼字独立保存体力。仅新关卡和没有生命记录的旧存档从满心开始。
    this.hearts = Number.isInteger(saved.hearts) &&
      saved.hearts >= 0 && saved.hearts <= 3 ? saved.hearts : 3
    this.mistake = !this.done && this.hearts > 0 && saved.mistake === true
  }

  get count() { return this.poem.targets.filter(ch => this.found.includes(ch)).length }
  get filled() { return this.poem.blanks.filter(ch => this.found.includes(ch)).length }
  get poemDone() { return this.count === this.poem.targets.length }
  get bonusLeft() { return Math.max(0, this.quota - this.hiddenCount) }
  get done() { return this.poemDone && !this.bonusLeft }
  get remaining() { return this.poem.targets.length - this.count + this.locked.length + this.bonusLeft }
  get hiddenCount() { return this.poem.bonus.filter(ch => this.found.includes(ch)).length }
  // 每个收集到的字值 50 分，诗中缺字另加 50 分，重复空格只算一次。
  get score() { return (this.count + this.found.length) * 50 }
  get extraStar() { return this.hiddenCount > this.quota }
  get stars() { return this.done ? 1 + Number(!this.helped) + Number(this.extraStar) : 0 }
  get locked() { return this.poem.unlocks.filter(ch => !this.found.includes(ch)) }

  save() {
    return { cells: this.cells.slice(), found: this.found.slice(), helped: this.helped, best: this.best,
      quota: this.quota, archive: this.archive.slice(), hearts: this.hearts, mistake: this.mistake }
  }

  shuffle() { this.cells = shuffled(this.cells, Math.random) }

  // 只统计当前能用的组合。解锁后再计入新字，不提前透露答案。
  family(part) {
    const locked = this.locked
    const words = this.words.filter(ch => {
      const pair = recipes.get(ch)
      return pair.includes(part) && !locked.some(piece => pair.includes(piece))
    })
    if (words.length < 2) return null
    const slots = words.map(ch => this.found.includes(ch) ? ch : null)
    return { part, slots, missing: slots.filter(ch => !ch).length }
  }

  // 沿用刚拼出的字，优先展示还可以继续组合的部件。
  nextFamily() {
    if (!this.found.length) return null
    const pair = recipes.get(this.found[this.found.length - 1])
    return Array.from(pair, ch => this.family(ch))
      .filter(group => group && group.missing)
      .sort((a,b) => b.missing - a.missing)[0] || null
  }

  previewHint(selected) {
    const pool = this.locked.length ? this.locked : this.poemDone ? this.poem.bonus : this.poem.targets
    const missing = pool.filter(ch => !this.found.includes(ch))
    if (!missing.length) return null
    const ch = missing.find(word => recipes.get(word).includes(this.cells[selected])) || missing[0]
    const [a, b] = recipes.get(ch)
    return { ch, path: [this.cells.indexOf(a), this.cells.lastIndexOf(b)] }
  }

  hint(selected) {
    const result = this.previewHint(selected)
    if (result && !this.done) this.helped = true
    return result
  }

  combine(i, j) {
    const a = this.cells[i]
    const b = this.cells[j]
    if (!a || !b || i === j || this.locked.includes(a) || this.locked.includes(b)) return null
    const matches = this.words.filter(ch => recipes.get(ch) === a + b || recipes.get(ch) === b + a)
    if (!matches.length) return null
    // 例如口、十能拼成叶或古，先补诗，再尝试同组部件的新组合。
    const missing = matches.filter(word => !this.found.includes(word))
    const ch = missing.find(word => this.poem.unlocks.includes(word)) ||
      missing.find(word => this.poem.targets.includes(word)) ||
      missing.find(word => recipes.get(word) === a + b) || missing[0] || matches[0]
    const repeated = this.found.includes(ch)
    const bonus = this.poem.bonus.includes(ch)
    const unlock = this.poem.unlocks.includes(ch)
    if (!repeated) this.found.push(ch)
    this.best = Math.max(this.best, this.stars)
    return { ch, bonus, unlock, repeated, more: missing.length > 1, points: repeated ? 0 : bonus || unlock ? 50 : 100 }
  }
}

module.exports = { PartsBoard, lessons, recipes, tutorialLesson }
