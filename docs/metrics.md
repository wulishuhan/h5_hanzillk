# 在本机复盘玩法和广告入口

[统计模块](../js/metrics.js) 随游戏进度保存最近 7 个本地自然日的计数，今天也算一天。没有事件的日期会跳过。模块只处理固定的事件名和玩法名，不记录用户标识、题目、广告单元 ID 或精确时间。它没有网络请求，也不负责发券。

这组数据用于验证当前设备上的实际操作。清空存档后会重新计数，模拟器和真机分别保存。多位玩家的留存率、微信认可的广告展示和实际收入，需要单独查看对应的平台数据。

## 查看计数

在微信开发者工具中运行游戏并操作一次，打开调试器的 Console。以下代码只读当前调试环境里的游戏存档，先列出近七天的逐日计数，再按激励视频入口汇总。

```js
(() => {
  const save = wx.getStorageSync('hanzi-poetry-v1') || {}
  const days = (save.metrics && save.metrics.days) || []
  const total = key => days.reduce((sum, row) => sum + (row[key] || 0), 0)
  const rate = (n, d) => d ? (100 * n / d).toFixed(1) + '%' : '暂无样本'
  console.table(days)
  const names = {
    daily: '每日任务', quiz: '每日三题结算', sprintLost: '限时拼字续玩',
    hintBonus: '领取提示', partsLost: '普通拼字续玩'
  }
  console.table(Object.keys(names).map(scene => {
    const count = name => total(name + '_' + scene)
    return {
      入口: names[scene],
      可见: count('visible'), 点击: count('click'), 已发奖: count('earned'),
      提前退出: count('skipped'), 暂不可用: count('unavailable'),
      点击占比: rate(count('click'), count('visible')),
      点击后获奖占比: rate(count('earned'), count('click'))
    }
  }))
})()
```

浏览器离线版可把读取存档的那一行换成 `const save = JSON.parse(localStorage.getItem('hanzi-poetry-v1')) || {}`。离线试玩没有真实广告，能用来检查玩法计数。没有出现过的字段按零次处理。

## 怎么读这些数

| 字段 | 发生了什么 |
| --- | --- |
| `launch` | 游戏启动一次 |
| `start_sprint`、`finish_sprint` | 限时拼字每次开局、通关。续玩不另计开局 |
| `start_classic`、`start_parts` | 进入一盘经典或拼字后首次操作，重新进入后再次操作会另计一次 |
| `finish_classic`、`finish_parts` | 本盘首次通关，补找藏字不再计数 |
| `start_pair`、`start_flower` | 点击开始接下句或飞花令 |
| `finish_pair`、`finish_flower` | 接下句或飞花令自然倒计时结束 |
| `start_daily`、`finish_daily` | 打开尚未完成的每日三题算一次开始，重新进入也算。当天首次答完三题算完成 |
| `visible_入口` | 可点击的激励视频按钮出现在画面上一次。同一入口连续重绘只记一次。入口为 `daily` 每日任务、`quiz` 每日三题结算、`partsLost` 普通拼字续玩、`sprintLost` 限时拼字续玩或 `hintBonus` 领取提示 |
| `click_入口` | 玩家主动选择观看视频 |
| `earned_入口` | 奖励已实际入账。普通拼字每次成功续玩记 1 次 `earned_partsLost`，对应恢复 1 颗心。 |
| `skipped_入口` | 观看中止或没有确认完整看完 |
| `unavailable_入口` | 玩家尝试后广告不可用，或未能正常发奖 |
| `interstitial` | 收到插屏广告关闭结果 |

如果按钮多次可见、很少点击，先检查奖励是否有用、说明是否清楚。若点击后经常暂不可用，按[广告验收步骤](ads.md)排查加载和播放。若玩法完成次数较少，先复现卡关或中断的情况。每次只改一个因素，再在相同的测试路径上比较变化。

这里统计的是事件次数。一次跨午夜的观看会把点击和发奖分在两天，窗口边界可能造成分子和分母来自不同批次。强制退出、存档失败也可能让点击没有对应结果。样本很少时先核对原始次数，避免把单机比值当成全部玩家的转化率。

## 可选的微信端自定义事件

[js/adConfig.js](../js/adConfig.js) 里的 `metricsEventId` 默认留空，游戏只保存本机计数。需要跨设备查看时，在对应小游戏的后台配置自定义事件及两个字符串字段，填入匹配的事件 ID，然后用测试环境核对接收结果。

微信端调用 [wx.reportEvent](https://developers.weixin.qq.com/minigame/dev/api/data-analysis/wx.reportEvent.html)，传入事件名和 `{ action, scene }`。例如打开每日三题结算的可用视频入口时，`action` 为 `visible`，`scene` 为 `quiz`。通关经典模式时两项分别为 `finish` 和 `classic`。没有指定场景的事件统一使用 `game`。统计玩家点击时要同时按两个字段筛选，避免把每日任务的 `click` 和每日三题的 `click` 混在一起。

## 本地验证

在项目根目录执行 `node --test tests/metrics.test.js`。测试覆盖存档兼容、入口重绘去重、跨午夜与过期清理、损坏数据和两处激励的独立统计。调试代码持有 `Metrics` 实例时，也可调用 `summary()` 直接得到七天内每个字段的合计。
