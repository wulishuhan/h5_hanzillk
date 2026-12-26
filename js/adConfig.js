// 仅填入本小游戏在微信流量主后台创建的对应广告单元 ID。留空时独立关闭该广告位。
module.exports = {
  // 游戏激励视频，后台最大激励时长 15 秒。发奖只依据微信完整观看回调。
  rewardedVideoId: 'adunit-119546fa0d26aa16',
  // “首页底部横幅”原生模板，首页和每 5 关成功结算时共用。
  customAdId: 'adunit-460e915de0f62693',
  interstitialId: '',
  // 可选。与微信后台创建的自定义事件名一致，包含 action 和 scene 两个字符串字段。
  metricsEventId: ''
}
