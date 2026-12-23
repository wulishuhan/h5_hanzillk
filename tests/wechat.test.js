const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { layout, homeLayout } = require('../js/layout')
const { lessons } = require('../js/parts')
const poems = require('../js/poems')
const { features } = require('../js/wechat')
const { Game } = require('../js/game')

test('没有开放页面能力或能力检查失败时不提供游戏圈入口', () => {
  const createPageManager = () => assert.fail('不应创建页面')
  for (const api of [{}, { createPageManager, canIUse: () => false },
    { createPageManager, canIUse() { throw Error('unsupported') } }]) {
    assert.equal(features(api, {}, {}, {}).openGameClub, undefined)
  }
})

test('游戏圈只响应可见首页的操作，使用首页 openlink，打开中防止重入', async () => {
  let created = 0
  let finish
  const calls = []
  const api = {
    canIUse: name => name === 'createPageManager',
    createPageManager() {
      created++
      return { show(options) {
        calls.push(options)
        return new Promise(resolve => { finish = resolve })
      } }
    }
  }
  const g = new Game({ ...features(api, {}, {}, {}), load() {}, save() {}, play() {} })
  g.action('gameClub')
  g.goHome()
  g.action('more')
  g.action('gameClub')
  g.action('close')
  g.setHidden(true)
  g.action('gameClub')
  g.setHidden(false)
  assert.equal(created, 0)
  const before = structuredClone(g.data)
  const pending = g.action('gameClub')
  await g.action('gameClub')
  assert.equal(calls.length, 1)
  assert.match(calls[0].openlink, /^-SSEykJv[A-Za-z0-9_-]+Q-_49XX[A-Za-z0-9_-]+TSXwNQ$/)
  assert.equal(calls[0].openlink.length, 342)
  finish()
  await pending
  const again = g.action('gameClub')
  finish()
  await again
  assert.equal(created, 1)
  assert.equal(calls.length, 2)
  assert.deepEqual(g.data, before)
})

test('游戏圈创建异常、显示失败后仍可重试，不依赖提示接口', async () => {
  let tries = 0, destroyed = 0, messages = 0
  const api = {
    showToast({ icon }) { assert.equal(icon, 'none'); messages++ },
    createPageManager() {
      tries++
      if (tries === 1) throw Error('unsupported')
      if (tries === 2) return { show: () => Promise.reject(Error('offline')), destroy() { destroyed++ } }
      if (tries === 3) return null
      return { show() { return Promise.resolve() } }
    }
  }
  const { openGameClub } = features(api, {}, {}, {})
  await openGameClub()
  await openGameClub()
  assert.equal(messages, 2)
  assert.equal(destroyed, 1)
  delete api.showToast
  await openGameClub()
  await openGameClub()
  assert.equal(tries, 4)
})

test('模拟微信的触摸、切后台、屏幕变化和资源加载', t => {
  const root = path.resolve(__dirname, '..')
  const events = {}
  const notes = []
  const labels = []
  const night = [[6,11,16,17,18], [15,10,5,0,1], [9,8,13,14,19], [4,3,2,7,12]]
  let saved = { level: 0, best: [], rounds: [null, { routes: night, ms: 29000 }] }
  const info = { windowWidth: 390, windowHeight: 844, pixelRatio: 3, safeArea: { top: 47, bottom: 810 } }
  const context = {
    fillText(value) { labels.push(value) },
    createLinearGradient() { return { addColorStop() {} } }
  }
  for (const method of ['save', 'restore', 'translate', 'scale', 'rotate', 'fillRect', 'beginPath',
    'lineTo', 'moveTo', 'bezierCurveTo', 'quadraticCurveTo', 'closePath', 'arc', 'fill', 'stroke',
    'clip', 'drawImage']) context[method] = () => {}
  const canvas = { getContext: () => context }
  const checkAsset = name => assert.ok(fs.existsSync(path.resolve(root, name)), name)
  global.wx = {
    getWindowInfo: () => info,
    getMenuButtonBoundingClientRect: () => ({ bottom: 86 }),
    getStorageSync: () => saved,
    setStorageSync(key, value) { saved = JSON.parse(JSON.stringify(value)) },
    createCanvas: () => canvas,
    createImage() {
      return {
        width: 860, height: 1828,
        set src(value) {
          checkAsset(value)
          this.onload()
        }
      }
    },
    loadFont(name) { checkAsset(name); return 'TestFont' },
    createInnerAudioContext() {
      return {
        paused: true, stop() {},
        play() { checkAsset(this.src); notes.push(this.src) }
      }
    }
  }
  for (const name of ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel', 'Hide', 'Show', 'WindowResize']) {
    wx['on' + name] = listener => { events[name] = listener }
  }
  t.after(() => { if (events.Hide) events.Hide(); delete global.wx })
  require('../game')
  assert.equal(canvas.width, 1170)
  assert.ok(labels.includes('普通模式') && labels.includes('限时模式'))
  const tap = (clientX, clientY) => {
    const event = { changedTouches: [{ clientX, clientY, identifier: 7 }] }
    events.TouchStart(event)
    events.TouchEnd(event)
  }
  const home = homeLayout({ width: 390, height: 844, top: 88, bottom: 34 })
  tap(home.w / 2 - 111 * home.scale, home.start + home.play * home.scale)
  assert.ok(labels.includes('新手练习'))
  const entry = layout({ width: 390, height: 844, top: 88, bottom: 34 }, lessons[0])
  tap(entry.w - entry.margin - 36 * entry.nav, entry.navY)
  assert.equal(saved.tutorialDone, true)
  assert.ok(labels.includes('限时挑战'))
  assert.equal(saved.active, 'parts')
  tap(entry.margin + 44 * entry.nav, entry.navY)
  tap(home.w / 2 + 140 * home.scale, home.start + home.tools * home.scale)
  tap(home.w / 2 - 90 * home.panelScale, (home.h + home.top - home.bottom) / 2 - 132 * home.panelScale)
  assert.equal(saved.active, 'classic')
  assert.ok(labels.includes('春晓'))
  const d = layout({ width: 390, height: 844, top: 88, bottom: 34 }, poems[0])
  const { grid } = d
  const send = (event, cell, identifier = 7) => {
    const clientX = grid.x + (cell % 5 + 0.5) * grid.dx
    const clientY = grid.y + (Math.floor(cell / 5) + 0.5) * grid.dy
    events[event]({ changedTouches: [{ clientX, clientY, identifier }] })
  }
  send('TouchStart', 0)
  events.TouchCancel()
  send('TouchStart', 0)
  send('TouchStart', 5, 8)
  send('TouchEnd', 5, 8)
  send('TouchMove', 2)
  send('TouchMove', 7)
  send('TouchEnd', 8)
  assert.equal(saved.rounds[0].routes[0], null)
  assert.ok(notes.includes('assets/note5.wav'))
  assert.ok(notes.includes('assets/line.wav'))
  events.Hide()
  const time = saved.rounds[0].ms
  events.Show()
  info.windowWidth = 412
  events.WindowResize()
  assert.equal(canvas.width, 1236)
  events.Hide()
  assert.ok(saved.rounds[0].ms >= time)
  assert.equal(saved.rounds[0].routes.filter(Boolean).length, 3)

  // 打开第二关，快速从“前”划向右侧“明”。中间两个格子由手势层补采样。
  events.Show()
  info.windowWidth = 390
  events.WindowResize()
  tap(d.w - d.margin - 142 * d.nav, d.navY)
  tap(d.w / 2, (d.h + d.top - d.bottom) / 2 + (199 - 270) * d.panelScale)
  assert.equal(saved.level, 1)
  tap(d.w / 2, d.start + d.actionsY * d.scale)
  send('TouchStart', 6)
  send('TouchMove', 11)
  send('TouchMove', 14)
  send('TouchMove', 19)
  send('TouchEnd', 18)
  assert.equal(saved.rounds[1].routes[0], null)
  assert.equal(saved.rounds[1].routes.filter(Boolean).length, 3)

  // 从第二关进入接下句，切后台后应该停在暂停界面，退出时恢复原字盘。
  const original = structuredClone(saved.rounds[1].routes)
  const panel = (x, y) => tap(d.w / 2 + x * d.panelScale,
    (d.h + d.top - d.bottom) / 2 + (y - 270) * d.panelScale)
  tap(d.w / 2 + 71 * d.scale, d.start + 24 * d.scale)
  panel(0, 482)
  assert.ok(labels.includes('暂停'))
  events.Hide()
  events.Show()
  assert.ok(labels.includes('已暂停'))
  panel(-88, 483)
  assert.ok(labels.includes('本局回顾'))
  labels.length = 0
  panel(-88, 483)
  assert.ok(labels.includes('静夜思'))
  assert.deepEqual(saved.rounds[1].routes, original)
  assert.equal(saved.rounds[1].stats.score, 100)

  // 拼字只取起点与落点，取消手势不会扣分或合字。
  tap(d.w / 2 - 168 * d.scale, d.start + 24 * d.scale)
  assert.equal(saved.active, 'parts')
  const pieces = layout({ width: 390, height: 844, top: 88, bottom: 34 }, lessons[0]).grid
  const pieceEvent = (type, cell) => {
    const clientX = pieces.x + (cell % 4 + 0.5) * pieces.dx
    const clientY = pieces.y + (Math.floor(cell / 4) + 0.5) * pieces.dy
    events[type]({ changedTouches: [{ clientX, clientY, identifier: 7 }] })
  }
  pieceEvent('TouchStart', 0)
  pieceEvent('TouchMove', 6)
  events.TouchCancel()
  assert.deepEqual(saved.parts.rounds[0].found, [])
  pieceEvent('TouchStart', 6)
  pieceEvent('TouchMove', 1)
  pieceEvent('TouchEnd', 0)
  assert.deepEqual(saved.parts.rounds[0].found, ['清'])
  for (const i of [1, 6]) {
    pieceEvent('TouchStart', i)
    pieceEvent('TouchEnd', i)
  }
  events.Hide()
  events.Show()
  assert.deepEqual(saved.parts.rounds[0].found, ['清', '晴'])
  assert.deepEqual(saved.rounds[1].routes, original)
})
