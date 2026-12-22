const { styles } = require('./skins')
const { ink, jade, red, gold, box, gradient, line, dot, icon, star } = require('./art')

function seal(v, ch, x, y, size, color = red) {
  const c = v.c
  c.save()
  c.translate(x, y)
  c.rotate(-0.065)
  const half = size / 2
  box(c, -half, -half, size, size, 5, color)
  box(c, 3 - half, 3 - half, size - 6, size - 6, 3, null, '#ffe5ae', 1.1)
  v.text(ch, 0, 0, size * 0.74, '#fff3cb', 'brush')
  c.restore()
}

function quizPanel(v, game) {
  const { quiz } = game
  if (quiz.finished) return results(v, game)
  const q = quiz.current
  const c = v.c
  const marked = quiz.selected >= 0
  const right = quiz.selected === q.correct
  v.text(quiz.replaying ? '今日复习' : quiz.theme, -125, 100, 19, jade)
  v.text('第 ' + (quiz.index + 1) + ' / 3 题', 126, 100, 17, '#704d2b')
  quiz.questions.forEach((item, i) => {
    const answer = quiz.answers[i]
    const color = answer == null ? '#ebdabc' : item.correct === answer ? jade : red
    dot(c, (i - 1) * 24, 100, 6, color, i === quiz.index ? gold : null, 2)
  })
  box(c, -177, 129, 354, 160, 10, '#fffbef', '#d0aa6d', 1.5)
  box(c, -172, 134, 344, 150, 7, null, '#efd8ab')
  const source = q.poem.author + '《' + q.poem.title + '》'
  v.text(source, 0, 156, Math.min(17, 315 / source.length), '#76532d')
  q.lines.forEach((row, i) => {
    const step = row.length === 7 ? 43 : 48
    const y = 201 + i * 50
    row.split('').forEach((ch, j) => {
      const x = (j - (row.length - 1) / 2) * step
      const blank = q.row === i && q.col === j
      if (blank) {
        box(c, x - 20, y - 21, 40, 42, 5, marked ? jade : '#ffeecc', marked ? '#c69b62' : red, 1.5)
        if (!marked) {
          for (let n = -15; n < 17; n += 7) {
            line(c, [x + n, y, x + n + 3, y], '#cc8652')
            line(c, [x, y + n, x, y + n + 3], '#cc8652')
          }
          return
        }
      }
      v.text(ch, x, y, 36, blank ? '#ffefcb' : ink, 'brush')
    })
  })
  const result = right ? '答对了' : '你选了“' + q.options[quiz.selected] + '”，原句是“' + q.answer + '”'
  v.text(marked ? result : '哪个字能补全诗句？', 0, 318, 19, marked ? right ? jade : red : '#745531')
  q.options.forEach((ch, i) => {
    const x = (i - 1.5) * 88
    const id = 'answer:' + i
    if (!marked) v.region(id, x, 386, 82, 90)
    const selected = marked ? i === q.correct : v.pressed === id
    c.save()
    c.translate(x, 386)
    v.tile(ch, 76, 81, selected ? 'on' : i === quiz.selected ? 'wrong' : 'idle', -1)
    c.restore()
  })
  if (marked) v.button('quizNext', quiz.index === 2 ? '查看成绩' : '下一题', null, 0, 479, 208, 50, true)
  else v.text(quiz.replaying ? '复习不改变今天的首次成绩' : '答完三题可得 1 枚印章和 1 张加时券', 0, 474, 17, '#795030')
}

function results(v, game) {
  const { quiz, wardrobe } = game
  const c = v.c
  const stamps = wardrobe.stamps
  const extra = wardrobe.bonusDay === quiz.day
  v.text(quiz.theme + '    ·    连续答题 ' + quiz.streak + ' 天', 0, 99, 18, jade)
  quiz.questions.forEach((q, i) => {
    const x = (i - 1) * 87
    const correct = quiz.answers[i] === q.correct
    seal(v, q.answer, x, 158, 62, correct ? red : '#837866')
    star(c, x + 25, 182, 13, correct)
  })
  const label = quiz.replaying ? '复习答对 ' + quiz.score + ' 题    首次 ' + quiz.firstScore + ' / 3' :
    quiz.score === 3 ? '三题全对' : '答对 ' + quiz.score + ' / 3 题'
  v.text(label, 0, 221, quiz.replaying ? 21 : 31, ink, 'brush')
  const reward = quiz.claimed ? '加时券 +1' : '券满，使用后再来领'
  v.text('今日印章 +' + (extra ? 2 : 1) + '     ·     ' + reward, 0, 260, 17, '#904721')
  box(c, -176, 287, 352, 80, 12, '#fffbed', '#d6b179')
  const unlock = styles.find(s => s.cost === stamps && s !== wardrobe.style)
  v.text(unlock ? '已解锁「' + unlock.name + '」' : '已集 ' + stamps + ' 印', -159, 310, 18, ink, 'serif', 'left')
  if (wardrobe.next) {
    const next = wardrobe.next
    v.text('再集 ' + (next.cost - stamps) + ' 印解锁「' + next.name + '」', -159, 340, 16, '#755431', 'serif', 'left')
  } else v.text('棋盘配色已全部集齐', -159, 340, 16, jade, 'serif', 'left')
  v.button('skins', '换装', 'skins', 104, 326, 106, 46, true, 18)
  if (game.pendingAd) v.text('等待播放结果', 0, 404, 18, jade)
  else if (game.notice) v.text(game.notice.text, 0, 404, 17, red)
  else if (game.rewardAvailable) v.button('reward', '看完广告再得 1 枚印章', 'video', 0, 404, 309, 49, false, 18)
  else v.text('明日更新三道新题', 0, 404, 17, '#765532')
  v.button('quizReplay', '再练一次', null, -90, 479, 157, 49, false, 18)
  const share = !!game.platform.shareQuiz
  v.button(share ? 'shareQuiz' : 'close', share ? '分享给好友' : '回到首页', null, 90, 479, 164, 49, true, 18)
}

function skinsPanel(v, game) {
  const { wardrobe } = game
  const c = v.c
  v.text('累计 ' + wardrobe.stamps + ' 枚印章   ·   换装不消耗印章', 0, 98, 17, '#71502e')
  styles.forEach((style, i) => {
    const y = 151 + i * 66
    const chosen = i === wardrobe.index
    const unlocked = wardrobe.stamps >= style.cost
    box(c, -177, y - 29, 354, 58, 10, chosen ? '#ffefce' : '#fffbed', chosen ? gold : '#e0c598', chosen ? 2 : 1)
    box(c, -166, y - 22, 86, 44, 7, gradient(c, y - 22, 44, style.edge, style.frame))
    for (let k = 0; k < 2; k++) {
      const x = -142 + k * 38
      box(c, x - 17, y - 17, 34, 34, 4, gradient(c, y - 17, 34, style.paper, style.shade), '#dbb975')
      v.text(style.name[k], x, y, 27, style.ink, 'brush')
    }
    v.text(style.name, -61, y, 22, style.ink, 'serif', 'left')
    if (unlocked && !chosen) {
      v.region('skin:' + i, -59, y, 232, 60)
      v.button('skin:' + i, '使用', null, 114, y, 94, 40, true, 17)
    } else v.text(chosen ? '使用中' : style.cost + ' 印解锁', 111, y, 17, chosen ? jade : '#836439')
  })
  v.button('quiz', game.quiz.done ? '今日三题' : '答题集印', null, 0, 481, 210, 48, true, 19)
}

module.exports = { quizPanel, skinsPanel }
