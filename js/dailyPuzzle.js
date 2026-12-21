const poems = require('./poems')
const { shuffled } = require('./puzzle')

// 每卷分三组，由熟悉的名句到较难的题，每组四首。每首诗有两处可考。
// 每项为经典关号、前联选项、后联选项；默认取第 1、3 句起的两句。
// 选项首字定位原文中唯一的缺字，另外三字为按句意或字形选出的干扰项。
const volumes = [
  ['初识诗韵',
    [1, '鸟雁燕蝉', '落开谢飞'], [2, '霜雪冰光', '乡园人家'],
    [3, '海江湖山', '层重座间'], [4, '踪声影迹', '钓渡坐行'],
    [5, '药花茶果', '云林山水'], [7, '红青黄绿', '思知逢见'],
    [8, '客人我君', '近照送随'], [10, '莲荷花梅', '浮青绿红'],
    [6, '语声言歌', '苔山松林'], [9, '琴筝歌曲', '照见伴送'],
    [11, '炉盆壶杯', '饮醉品尝'], [12, '鬼英豪大', '江河山海']
  ],
  ['山水诗情',
    [13, '紫红青白', '九三半一'], [15, '鸣啼歌飞', '雪雨云霜'],
    [16, '云雾雪烟', '红艳浓深'], [18, '雨雪风花', '杏桃梨梅'],
    [17, '霜雪云星', '钟歌笛雨'], [19, '细长清水', '早先又已'],
    [20, '岭峰山石', '身人我心'], [21, '芳春花香', '紫青黄绿'],
    [14, '彩白青红', '轻孤飞小'], [22, '火霞花云', '蓝天青山', 2, 2],
    [23, '暮落夜晚', '误又忽独'], [24, '杯壶盏樽', '燕鸟雁鹤', 0, 3]
  ],
  ['春日芳菲',
    [26, '碧青白美', '剪刻弯小'], [27, '莺鸟燕雁', '纸风彩飞'],
    [29, '时春佳雨', '声言音形'], [31, '扣推拍敲', '杏梅桃花'],
    [25, '桂梅桃梨', '涧水林谷'], [28, '绿青碧翠', '寺塔院庙'],
    [30, '间边前中', '还归来行'], [33, '暖冷清深', '豚鱼虾鲜'],
    [32, '丽春美秀', '暖软细深'], [34, '涧谷山林', '横停归去'],
    [35, '酥丝烟雾', '都城州京'], [36, '酒梦醉愁', '海秋春红']
  ],
  ['田园夏趣',
    [37, '牛羊马驴', '闭张开掩'], [38, '坐卧立倚', '惊游走逃'],
    [43, '六七八五', '碧青绿翠'], [46, '蛙虫花鱼', '棋石玉竹'],
    [39, '浸照映入', '吹歌吟唱'], [40, '麻桑丝花', '瓜豆田花'],
    [42, '烟丝雾云', '田秧花苗'], [44, '珠玉丸水', '天镜云海'],
    [41, '肥黄甜红', '蝶蜂虫鸟'], [45, '溪舟桥河', '鹂莺雀鸟'],
    [47, '扇衣巾帆', '松江山秋'], [48, '苔尘泥草', '青春风花']
  ],
  ['秋月冬雪',
    [49, '萤虫蛾蝶', '星河天云'], [50, '胜似比如', '鹤雁鸟鹰'],
    [56, '远晚暗小', '归来行过'], [57, '梅花松竹', '香风影雪'],
    [51, '镜玉月水', '螺山珠石'], [52, '鸦鸟鹊燕', '思心愁梦'],
    [53, '书信音声', '封门卷书'], [58, '阁提停投', '香春白光'],
    [54, '寒风秋雨', '灯星点窗'], [55, '稀飞疏低', '湿染入照'],
    [59, '明开白光', '竹梅枝松'], [60, '岭山峰云', '寒凉雪风']
  ],
  ['江山胜迹',
    [61, '回归来开', '帆舟船云'], [62, '奇美好明', '宜佳美新'],
    [65, '鸡鸟钟鼓', '层峰山楼'], [70, '车马舟云', '夕斜朝残'],
    [64, '秋月春冬', '峡山江川'], [66, '休终归停', '醉迷醒倒'],
    [68, '斜低迟红', '燕鸟雁鹊'], [72, '鲈鲤鳜鲫', '波云沙雨'],
    [63, '金红白青', '松山中深'], [67, '壑峰山谷', '江河风潮'],
    [69, '涯边地外', '织仙天神'], [71, '摘揽取捧', '惊扰醒动']
  ],
  ['故人乡梦',
    [73, '歌琴笛鼓', '情心恩谊'], [74, '楼台亭桥', '江河风云'],
    [80, '客子人友', '处峰山楼'], [81, '音声言情', '笑借试请'],
    [75, '柳花山草', '杯壶碗盏'], [76, '吴楚越秦', '冰丹清真'],
    [77, '雪雨花叶', '路程途方'], [79, '池江河湖', '烛灯花月'],
    [78, '啼鸣飞归', '月日星灯'], [82, '断绝迟稀', '怯切急伤'],
    [83, '事人情音', '梅松花枝'], [84, '扉门窗篱', '绿青新红']
  ],
  ['边塞风云',
    [85, '关山城营', '城山门宫'], [86, '杯壶盏盘', '场洲河山'],
    [87, '孤空危高', '关城山前'], [88, '暗照映隐', '还归回休'],
    [89, '雁鹰鸟燕', '弓战军长'], [90, '钩刀弓镰', '秋风霜晨'],
    [91, '泪雨水汗', '安宁康生'], [92, '霜冰雪银', '芦竹笛玉'],
    [93, '暗深密静', '羽雪云衣'], [94, '刀剑弓兵', '马牛羊群'],
    [95, '酒玉人味', '柳桥城水'], [96, '汉秦边玉', '匹骑人车']
  ],
  ['咏物寄情',
    [97, '浮沉游逐', '红白青黄', 2, 2], [98, '叶花雨果', '浪波水雪'],
    [99, '松开手心', '风雨云天'], [102, '尖顶头巅', '甜香忙欢'],
    [100, '山林谷岩', '白名风香'], [101, '墨香雨水', '气香风名'],
    [104, '冠衣巾花', '叫鸣唱声'], [108, '鹭鸟鸥鹤', '肥游鲜飞', 0, 0],
    [103, '露泉水风', '远高亮清'], [105, '东流深长', '浅深淡轻'],
    [106, '扫吹拂推', '月灯星光'], [107, '陶农田山', '菊梅兰莲']
  ],
  ['人间百味',
    [109, '秋春夏冬', '闲良荒空'], [110, '午中空头', '苦勤劳难'],
    [112, '线衣针丝', '晖光辉阳', 0, 4], [120, '岁年日夜', '桃梅春花'],
    [113, '云天山河', '闻听逢见'], [114, '枝花叶根', '绿红黄青'],
    [117, '同通齐平', '翁父君人'], [119, '鸡鸟钟更', '迟晚难苦'],
    [111, '泪眼水行', '秋春中间'], [115, '影霞烟雨', '源泉江春'],
    [116, '始方才已', '躬亲力身'], [118, '愁情恨心', '护爱惜养']
  ]
]

function draw(day) {
  const cycle = (day % 80 + 80) % 80
  const [theme, ...bank] = volumes[cycle % 10]
  const turn = Math.floor(cycle / 10)
  const half = Math.floor(turn / 4)
  let seed = Math.imul(day, 2654435761)
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  // 每 40 天覆盖 120 首，后 40 天考另一处，三个难度各取一题。
  const questions = [0, 1, 2].map(tier => {
    const slot = (turn + tier + cycle % 10) % 4
    const [level, first, last, a = 0, b = 2] = bank[tier * 4 + slot]
    const back = (slot + tier + half) % 2
    const start = back ? b : a
    const choices = back ? last : first
    const poem = poems[level - 1]
    const lines = poem.lines.slice(start, start + 2)
    const answer = choices[0]
    const row = lines.findIndex(line => line.includes(answer))
    const col = lines[row].indexOf(answer)
    const options = shuffled([...choices], random)
    return { poem, start, lines, row, col, answer, options, correct: options.indexOf(answer) }
  })
  return { theme, questions }
}

function localDay(time) {
  const date = new Date(time)
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
}

function isOption(value) {
  return Number.isInteger(value) && value >= 0 && value < 4
}

function restoreAnswers(values) {
  if (!Array.isArray(values) || values.length > 3 || ![...values].every(isOption)) return []
  return values.slice()
}

class DailyPuzzle {
  constructor(saved, now = () => Date.now()) {
    this.now = now
    const valid = saved && Number.isInteger(saved.day) && Math.abs(saved.day) <= 100000000
    const data = valid ? saved : {}
    const today = localDay(now())
    this.day = valid ? data.day : Number.isFinite(today) ? today : 0
    this.first = restoreAnswers(data.first)
    this.practice = this.done && Array.isArray(data.practice) ? restoreAnswers(data.practice) : null
    this.claimed = this.done && data.claimed === true
    this.streak = Number.isSafeInteger(data.streak) && data.streak > 0 ? data.streak : Number(this.done)
    // 下标等于已答数时停在下一题，小一表示仍在看上题反馈。
    const count = this.answers.length
    this.index = count > 0 && data.index === count - 1 ? count - 1 : count
    if (!this.refresh()) Object.assign(this, draw(this.day))
  }

  refresh() {
    const day = localDay(this.now())
    if (!Number.isFinite(day) || day <= this.day) return false
    if (!this.done || day !== this.day + 1) this.streak = 0
    this.day = day
    this.first = []
    this.practice = null
    this.index = 0
    this.claimed = false
    Object.assign(this, draw(day))
    return true
  }

  get answers() { return this.practice || this.first }
  get current() { return this.questions[this.index] || null }
  get selected() { return this.index < this.answers.length ? this.answers[this.index] : -1 }
  get finished() { return this.index === this.questions.length }
  get replaying() { return this.practice !== null }
  get done() { return this.first.length === 3 }
  get ready() { return this.done && !this.claimed }
  get firstScore() { return this.first.filter((v, i) => v === this.questions[i].correct).length }
  get score() { return this.answers.filter((v, i) => v === this.questions[i].correct).length }

  answer(option) {
    if (this.refresh() || this.finished || this.selected !== -1 || !isOption(option)) return null
    this.answers.push(option)
    if (!this.replaying && this.done) this.streak++
    return option === this.current.correct
  }

  next() {
    if (this.refresh() || this.selected === -1) return false
    this.index++
    return true
  }

  replay() {
    if (this.refresh() || !this.done) return false
    this.practice = []
    this.index = 0
    return true
  }

  claim(goals) {
    if (this.refresh() || !this.ready || !goals.grant(1)) return 0
    this.claimed = true
    return 1
  }

  save() {
    this.refresh()
    return {
      day: this.day, first: this.first.slice(), practice: this.practice && this.practice.slice(),
      index: this.index, claimed: this.claimed, streak: this.streak
    }
  }
}

module.exports = { DailyPuzzle }
