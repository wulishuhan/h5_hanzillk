// 广告的展示时机由游戏决定，适配层只管理微信原生组件、完整播放校验和频控。
const FREQUENCY_KEY = 'hanzi-poetry-interstitial-v1'
const LEVEL_INTERVAL = 4
const MIN_INTERVAL = 180000
const DAILY_LIMIT = 3
const RETRY_DELAY = 60000
const MANUAL_LOAD_DELAY = 5000
const LOAD_TIMEOUT = 15000

function supported(wx) {
  try {
    const info = wx.getAppBaseInfo ? wx.getAppBaseInfo() : wx.getSystemInfoSync()
    const [major, minor] = info.SDKVersion.split('.').map(Number)
    // 2.8.0 提供独立实例和 destroy，旧版本保留纯游戏体验。
    return major > 2 || (major === 2 && minor >= 8)
  } catch (e) { return false }
}

// 先记一次机会，再尝试展示。关闭游戏或存储失败都不会绕过本地频控。
function reserveInterstitial(wx) {
  try {
    const date = new Date(Date.now()).toDateString()
    const previous = wx.getStorageSync(FREQUENCY_KEY)
    if (previous && typeof previous.date !== 'string') return false
    const used = previous && previous.date === date ? previous.used : 0
    if (!Number.isInteger(used) || used < 0 || used >= DAILY_LIMIT) return false
    wx.setStorageSync(FREQUENCY_KEY, { date, used: used + 1 })
    const saved = wx.getStorageSync(FREQUENCY_KEY)
    return !!saved && saved.date === date && saved.used === used + 1
  } catch (e) { return false }
}

function createAds(wx, config = {}, render = () => {}) {
  const id = value => typeof value === 'string' ? value.trim() : ''
  const reward = { id: id(config.rewardedVideoId), create: 'createRewardedVideoAd' }
  const popup = { id: id(config.interstitialId), create: 'createInterstitialAd' }
  const enabled = !!(reward.id || popup.id) && supported(wx)
  let active = null
  let hidden = false
  let disposed = false
  let count = 0
  let nextPopup = Date.now() + MIN_INTERVAL
  let retryTimer = null
  let rewardRequested = false

  function release(item) {
    if (!item || item.slot.current !== item) return
    item.slot.current = null
    clearTimeout(item.timer)
    clearTimeout(item.manualLoad)
    if (!item.ad) return
    for (const event of ['Load', 'Error', 'Close']) {
      try { item.ad['off' + event](item[event]) } catch (e) { /* 部分环境不提供 off 方法 */ }
    }
    try { item.ad.destroy() } catch (e) { /* 已被客户端回收 */ }
  }

  // 每次展示绑定独立实例，迟到的事件与重复关闭回调不能污染下一次请求。
  function finish(item, status) {
    if (item.slot.current !== item) return
    release(item)
    if (active === item) {
      active = null
      nextPopup = Date.now() + MIN_INTERVAL
      item.resolve(status)
    }
    if (!hidden && !disposed && item.slot === reward) render()
  }

  function loading(item) {
    return item.slot.current === item && !item.ready && active !== item
  }

  // 首次自动加载迟迟没有回调时，只补一次显式加载。原生回调和 Promise 可能先后返回。
  function loadOnce(item) {
    if (active || !loading(item)) return
    const fail = () => { if (loading(item)) item.Error() }
    try {
      const request = item.ad.load()
      if (request && typeof request.then === 'function') {
        Promise.resolve(request).then(result => {
          if (loading(item)) item.Load(result)
        }, fail)
      }
    } catch (e) { fail() }
  }

  function cancelRetry() {
    clearTimeout(retryTimer)
    retryTimer = null
  }

  function prepareSlot(slot, defer = true) {
    if (!enabled || hidden || disposed || active || !slot.id || slot.current ||
        typeof wx[slot.create] !== 'function') return
    const video = slot === reward
    const wait = (slot.retryAt || 0) - Date.now()
    if (wait > 0) {
      // 仅合并冷却期间新收到的激励预加载请求。到期失败后等下一次主动准备。
      if (video && defer && retryTimer === null) {
        const timer = setTimeout(() => {
          if (retryTimer !== timer) return
          retryTimer = null
          prepareSlot(reward, false)
        }, wait)
        retryTimer = timer
      }
      return
    }
    if (video) cancelRetry()
    const item = { slot, ready: false }
    slot.current = item
    item.Error = () => {
      if (slot.current !== item) return
      slot.retryAt = Date.now() + RETRY_DELAY
      finish(item, video ? 'unavailable' : 'skipped')
    }
    item.Load = result => {
      if (slot.current !== item) return
      if (result === false || (result && result.useFallbackSharePage)) return item.Error()
      if (!loading(item)) return
      clearTimeout(item.timer)
      clearTimeout(item.manualLoad)
      item.ready = true
      if (!hidden && video) render()
    }
    item.Close = result => {
      if (active !== item || item.closeStatus) return
      if (result && result.useFallbackSharePage) return item.Error()
      const earned = result && result.isEnded === true
      // 关闭先于 show 的 Promise 落定时，保留第一次结果，待展示成功后再结算。
      item.closeStatus = video ? (earned ? 'earned' : 'skipped') : 'closed'
      if (item.opened) finish(item, item.closeStatus)
    }
    try {
      const options = { adUnitId: slot.id }
      if (video) {
        options.multiton = true
        options.disableFallbackSharePage = true
      }
      item.ad = wx[slot.create](options)
      if (!item.ad || typeof item.ad.show !== 'function') return item.Error()
      // 创建后微信会自动拉取。未就绪时不占展示位，也不排队等待自动弹出。
      item.timer = setTimeout(() => { if (loading(item)) item.Error() }, LOAD_TIMEOUT)
      if (typeof item.ad.load === 'function') {
        item.manualLoad = setTimeout(() => loadOnce(item), MANUAL_LOAD_DELAY)
      }
      item.ad.onClose(item.Close)
      item.ad.onError(item.Error)
      if (slot.current === item) item.ad.onLoad(item.Load)
    } catch (e) { item.Error() }
  }

  function available(slot) {
    return !disposed && !hidden && !active && !!(slot.current && slot.current.ready)
  }

  // 防止客户端丢失回调后永久卡住，切后台的时间不算入等待时间。
  function watch(item) {
    clearTimeout(item.timer)
    if (hidden) return
    const timer = setTimeout(() => {
      if (active === item && !hidden && item.timer === timer) item.Error()
    }, item.opened ? 180000 : 10000)
    item.timer = timer
  }

  function show(item) {
    active = item
    item.ready = false
    return new Promise(resolve => {
      item.resolve = resolve
      try {
        watch(item)
        const opening = item.ad.show()
        if (!opening || typeof opening.then !== 'function') return item.Error()
        Promise.resolve(opening).then(result => {
          if (active !== item) return
          if (result === false || (result && result.useFallbackSharePage)) return item.Error()
          item.opened = true
          if (item.closeStatus) finish(item, item.closeStatus)
          else watch(item)
        }, item.Error)
      } catch (e) { item.Error() }
    })
  }

  function trim() {
    cancelRetry()
    for (const slot of [reward, popup]) {
      if (slot.current !== active) release(slot.current)
    }
  }

  return {
    get busy() { return !!active },
    get rewardEnabled() {
      return enabled && !disposed && !!reward.id && typeof wx[reward.create] === 'function'
    },
    get rewardLoading() { return !!reward.current && loading(reward.current) },
    get rewardRetryIn() {
      if (!this.rewardEnabled || hidden || active || reward.current || retryTimer !== null) return Infinity
      return Math.max(0, (reward.retryAt || 0) - Date.now())
    },
    leaveRewardScene() {
      rewardRequested = false
      cancelRetry()
      // 取消 5 秒后的手动补载，保留已经就绪的实例供其他入口使用。
      if (reward.current && loading(reward.current)) release(reward.current)
    },
    canReward: () => available(reward),
    prepare() {
      rewardRequested = true
      prepareSlot(reward)
    },
    reward() {
      if (active) return Promise.resolve('busy')
      if (!available(reward)) return Promise.resolve('unavailable')
      return show(reward.current)
    },
    settlement() {
      if (enabled && popup.id && !disposed && !hidden && !active) {
        count++
        if (count >= LEVEL_INTERVAL - 1) prepareSlot(popup)
        if (count >= LEVEL_INTERVAL && Date.now() >= nextPopup && available(popup) && reserveInterstitial(wx)) {
          count = 0
          return show(popup.current)
        }
      }
      return Promise.resolve('skipped')
    },
    visibility(value) {
      hidden = value
      if (active) watch(active)
      if (hidden) trim()
      else if (rewardRequested) prepareSlot(reward)
    },
    trim,
    destroy() {
      disposed = true
      trim()
      if (active) finish(active, active.slot === reward ? 'unavailable' : 'skipped')
    }
  }
}

module.exports = { createAds }
