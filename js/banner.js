// 原生模板位于 Canvas 上层。只有横幅模板回传真实宽高并且界面已经让出空间，才允许展示。
const GAP = 12
const MIN_CONTENT_HEIGHT = 480
const RETRY_DELAY = 60000
const LOAD_TIMEOUT = 15000

function createBanner(wx, config = {}, notify = () => {}) {
  const id = value => typeof value === 'string' ? value.trim() : ''
  const unit = id(config.customAdId)
  const enabled = /^adunit-[A-Za-z0-9]+$/.test(unit) && !/^adunit-(.)\1*$/.test(unit) && unit !== id(config.rewardedVideoId) &&
    unit !== id(config.interstitialId) && wx && typeof wx.createCustomAd === 'function'
  let current = null
  let retryAt = 0
  let disposed = false

  function release() {
    const item = current
    if (!item) return
    current = null
    clearTimeout(item.timer)
    if (!item.ad) return
    for (const event of item.events) {
      try { item.ad['off' + event](item[event]) } catch (e) { /* 旧客户端可能没有 off */ }
    }
    // 部分模板不支持 hide，直接销毁以免跨页面遮挡。
    try { item.ad.destroy() } catch (e) { /* 客户端已回收 */ }
  }

  function trim() {
    retryAt = Date.now() + RETRY_DELAY
    release()
  }

  function create(key, left, top, width, bottom) {
    const item = { key, events: [], space: 0, loaded: false, requested: false }
    current = item
    const fail = () => {
      if (current !== item) return
      trim()
      if (item.space) notify()
    }
    item.Error = item.Close = item.Hide = fail
    item.Load = () => {
      if (current !== item || item.loaded) return
      item.loaded = true
      if (item.space) notify()
    }
    item.Resize = size => {
      if (current !== item) return
      if (!size || !Number.isFinite(size.width) || !Number.isFinite(size.height) ||
        size.width <= 0 || size.width > width || size.height <= 0) return fail()
      const space = Math.ceil(size.height) + GAP
      if (bottom - space - top < MIN_CONTENT_HEIGHT) return fail()
      const x = left + Math.floor((width - size.width) / 2)
      if (item.space === space && item.x === x) return
      item.space = space
      item.x = x
      try {
        item.ad.style.left = x
        item.ad.style.top = bottom - Math.ceil(size.height)
      } catch (e) { return fail() }
      if (item.loaded) notify()
    }
    try {
      item.ad = wx.createCustomAd({
        adUnitId: unit,
        adIntervals: 60,
        // 创建时默认隐藏，先留足测量空间，回传尺寸后再贴底。
        style: { left, top: top + MIN_CONTENT_HEIGHT + GAP, width, fixed: true }
      })
      if (!item.ad || !item.ad.style || typeof item.ad.destroy !== 'function' ||
        typeof item.ad.show !== 'function') return fail()
      item.timer = setTimeout(fail, LOAD_TIMEOUT)
      for (const event of ['Error', 'Resize', 'Load', 'Close', 'Hide']) {
        if (current !== item) break
        if ((event === 'Close' || event === 'Hide') && !item.ad['on' + event]) continue
        item.events.push(event)
        item.ad['on' + event](item[event])
      }
    } catch (e) { fail() }
  }

  function update(eligible, screen) {
    if (!enabled || disposed || !eligible || !screen || Date.now() < retryAt) {
      release()
      return 0
    }
    const { width, height, left = 0, right = 0, top = 0, bottom = 0 } = screen
    const safeWidth = Math.floor(width - left - right)
    const edge = Math.floor(height - bottom)
    if (![width, height, left, right, top, bottom].every(n => Number.isFinite(n) && n >= 0) ||
      safeWidth < 300 || edge - top <= MIN_CONTENT_HEIGHT + GAP) {
      release()
      return 0
    }
    const key = [width, height, left, right, top, bottom].join('/')
    if (current && current.key !== key) release()
    if (!current) create(key, left, top, safeWidth, edge)
    const item = current
    if (!item || !item.loaded || !item.space) return 0
    if (!item.requested) {
      item.requested = true
      // 先让本帧按新空间完成绘制，页面已经切换时丢弃排队的展示。
      Promise.resolve().then(() => {
        if (current === item) return item.ad.show()
      }).then(() => {
        if (current === item) clearTimeout(item.timer)
      }, item.Error)
    }
    return item.space
  }

  function destroy() {
    disposed = true
    release()
  }

  return { update, trim, destroy }
}

module.exports = { createBanner }
