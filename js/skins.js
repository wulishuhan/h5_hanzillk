// 只改变字牌的配色，不改答题规则。按累计印章永久解锁，换装不消耗印章。
const styles = [
  ['青山', 0, '#317160', '#123f38', '#409a7d', '#197662', '#fffef3', '#f9e9cb', '#203c35'],
  ['烟雨', 1, '#456990', '#193957', '#548bc2', '#25547e', '#fcfeff', '#cae5f4', '#183c60'],
  ['海棠', 3, '#af5561', '#67283e', '#d16b7a', '#92294b', '#fffaf4', '#ffded8', '#6d213b'],
  ['紫藤', 7, '#786098', '#382456', '#936bb9', '#573882', '#fffaff', '#e6d9f7', '#45245d'],
  ['鎏金', 12, '#5b4942', '#251b1a', '#a76530', '#834419', '#fff8d7', '#f7ce75', '#572e11']
].map(([name, cost, edge, frame, light, active, paper, shade, ink]) =>
  ({ name, cost, edge, frame, light, active, paper, shade, ink }))

class Wardrobe {
  constructor(saved) {
    const raw = saved || {}
    this.stamps = Number.isSafeInteger(raw.stamps) && raw.stamps > 0 ? raw.stamps : 0
    this.earnedDay = Number.isSafeInteger(raw.earnedDay) ? raw.earnedDay : -1
    this.bonusDay = Number.isSafeInteger(raw.bonusDay) ? raw.bonusDay : -1
    this.index = 0
    this.select(raw.index)
  }

  get style() { return styles[this.index] }
  get next() { return styles.find(s => s.cost > this.stamps) }

  select(i) {
    if (!Number.isInteger(i) || !styles[i] || styles[i].cost > this.stamps) return false
    this.index = i
    return true
  }

  collect(quiz) {
    if (!quiz.done || this.earnedDay >= quiz.day) return false
    this.earnedDay = quiz.day
    this.stamps++
    return true
  }

  // 视频跨午夜关闭时，额外奖励归属点击时的那一天。
  canBonus(day) {
    return this.earnedDay === day && this.bonusDay < day && !!this.next
  }

  bonus(day) {
    if (!this.canBonus(day)) return false
    this.bonusDay = day
    this.stamps++
    return true
  }

  save() {
    const { index, stamps, earnedDay, bonusDay } = this
    return { index, stamps, earnedDay, bonusDay }
  }
}

module.exports = { styles, Wardrobe }
