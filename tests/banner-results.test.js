const test = require('node:test')
const assert = require('node:assert/strict')
const start = require('../js/app')
const { View } = require('../js/view')
const { createBanner } = require('../js/banner')

function setup(t) {
  let now = 10000
  t.mock.method(Date, 'now', () => now)
  const ads = []
  let app, game, view
  const banner = createBanner({
    createCustomAd({ style }) {
      const ad = {
        style, shown: 0, destroyed: false,
        onLoad(fn) { this.load = fn }, onResize(fn) { this.resize = fn },
        onError(fn) { this.error = fn },
        show() { this.shown++; return Promise.resolve() },
        destroy() { this.destroyed = true }
      }
      ads.push(ad)
      return ad
    }
  }, { customAdId: 'adunit-testResults' }, () => app.render())
  const paint = View.prototype.paint
  t.mock.method(View.prototype, 'paint', function (...args) {
    game = args[0]
    view = this
    return paint.apply(this, args)
  })
  const gradient = () => ({ addColorStop() {} })
  const ctx = new Proxy({ createLinearGradient: gradient, createRadialGradient: gradient },
    { get: (obj, key) => obj[key] || (() => {}) })
  app = start({
    openClassic: true, banner, load() {}, save() {}, play() {}, fonts: {}, images: {},
    screen: { width: 390, height: 700, top: 70, bottom: 30, ratio: 2 },
    canvas: { getContext: () => ctx }
  })
  t.after(() => { app.visibility(true); banner.destroy() })
  function win(mode, level) {
    if (mode === 'classic') game.enter(level - 1, true)
    else {
      game.enterParts(level - 1, true)
      if (mode === 'sprint') game.startSprint(level - 1)
    }
    app.render()
    for (let step = 0; !game.complete; step++) {
      assert.ok(step < 50, '模拟通关未取得进展')
      if (game.parts) game.pairParts(...game.parts.previewHint().path)
      else {
        for (const i of game.puzzle.routes[game.puzzle.remaining[0]]) game.select(i, true)
        game.submit()
      }
      now += 900
      app.render()
    }
  }
  function tap(id) {
    const b = view.buttons.find(button => button.id === id)
    app.down(b.x, b.y)
    app.up(b.x, b.y)
  }
  return { app, game, view, ads, win, tap }
}

for (const mode of ['classic', 'parts', 'sprint']) {
  test(mode + ' 仅第5、10等关成功结算显示横幅，不遮挡按钮，下一关立即释放', async t => {
    const { app, game, view, ads, win, tap } = setup(t)
    const next = mode === 'sprint' ? 'nextSprint' : 'next'
    for (const level of [4, 5, 6, 10]) {
      const count = ads.length
      win(mode, level)
      assert.equal(ads.length, count + Number(level % 5 === 0))
      if (level % 5) continue
      const ad = ads[count]
      ad.resize({ width: 320, height: 100 })
      ad.load()
      app.render()
      await Promise.resolve()
      assert.equal(ad.shown, 1)
      assert.equal(ad.style.top, 570)
      for (const b of view.buttons) {
        assert.ok(b.y - b.h / 2 >= 70)
        assert.ok(b.y + b.h / 2 <= ad.style.top - 12)
      }
      tap(next)
      assert.ok(ad.destroyed)
      assert.equal(game.dialog, null)
      assert.equal(game.parts ? game.parts.index : game.data.level, level)
    }
  })
}

test('加载中关闭结算、重新查成绩或切后台均不重复展示，失败页无横幅', async t => {
  const { app, game, ads, win, tap } = setup(t)
  win('parts', 5)
  tap('close')
  ads[0].load()
  ads[0].resize({ width: 320, height: 80 })
  tap('partsWin')
  assert.equal(game.dialog, 'partsWin')
  app.visibility(true)
  app.visibility(false)
  await Promise.resolve()
  assert.equal(ads[0].shown, 0)
  game.startSprint(4)
  game.stopSprint('sprintLost')
  app.render()
  assert.equal(ads.length, 1)
})
