# 微信小游戏广告接入与验收

两个广告位默认关闭。浏览器试玩版不请求微信广告。未接广告时，玩家仍可通过首页“更多”里的每日任务和成就领取加时券，免费提示和所有关卡照常可用。

查看[限时拼字续玩入口](sprint-lost.jpg)、[每日任务入口](ad-entry.jpg)、[每日三题结算入口](quiz-ad.jpg)与[使用加时券的界面](ticket.jpg)。三处广告入口均在本地测试页模拟就绪状态，用于核对按钮位置。

## 配置

1. 在微信公众平台中使用正式小游戏账号，确认流量主权限，分别创建需要的激励视频和插屏广告位。
2. 在[离线发布助手](../dist/hanzichengyu-publish.html)中填写小游戏 AppID 和广告单元 ID，按配置导出并解压。直接使用源码时也可填写 [js/adConfig.js](../js/adConfig.js) 和 [project.config.json](../project.config.json)。暂时不用的广告单元 ID 留空即可。
3. 使用同一小游戏的 AppID 在微信开发者工具重新编译，生成预览后用真机验收。模拟测试无法验证账号权限、广告填充或真实收益。

| 配置项 | 玩家入口 | 触发与奖励 |
| --- | --- | --- |
| `rewardedVideoId` | 限时拼字失败 | 完整观看后保留已拼的字，增加 15 秒并补 1 颗心，上限 3 颗。玩家点击继续后恢复计时，与用券续玩共用每局一次的额度。 |
| `rewardedVideoId` | 首页“更多”里的每日任务面板 | 仅当视频就绪、加时券余额未满时提供领取入口。玩家主动点开并完整看完，关闭后获得 1 张加时券。 |
| `rewardedVideoId` | 每日三题结算页 | 免费印章先到账。若还有配色待解锁且当天未领取额外印章，完整观看再得 1 枚。跨午夜的观看计入点开时的日期。 |
| `interstitialId` | 经典闯关、普通拼字和限时拼字的关间切换 | 通关后点“下一关”时按频次尝试展示。关闭或展示失败后继续，不发放奖励。 |

加时券可在“接下句”和“飞花令”开始前选用，时长从 60 秒增加到 75 秒。限时拼字失败后也可用券增加 15 秒并补一颗心，最多三颗。每局最多用一张券，失败后始终可以免费重试。三个激励场景共用原生广告单元，可通过[统计事件](metrics.md)区分观看意愿和发奖次数。平台按广告位汇总的收入不能直接拆分到这三个入口。

## 展示与降级

- 游戏在前台预加载激励视频。微信返回无合适广告、加载失败或广告位不可用时隐藏入口。下次打开任务面板或回到前台时可以重新准备，失败后至少等待 60 秒再试。详见[微信激励视频接入指南](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/ad/rewarded-video-ad.html)。
- 本项目对两个广告位都选用支持独立实例和销毁的基础库版本，低于 2.8.0 或缺少对应接口时跳过。微信基础库 3.7.7 起支持禁用激励视频的分享兜底。本项目传入 `disableFallbackSharePage`，遇到分享兜底回调也不展示。参见[激励视频创建参数](https://developers.weixin.qq.com/minigame/dev/api/ad/wx.createRewardedVideoAd.html)、[激励视频加载回调](https://developers.weixin.qq.com/minigame/dev/api/ad/RewardedVideoAd.onLoad.html)和[插屏销毁方法](https://developers.weixin.qq.com/minigame/dev/api/ad/InterstitialAd.destroy.html)。
- 只在当前实例展示成功且[关闭回调](https://developers.weixin.qq.com/minigame/dev/api/ad/RewardedVideoAd.onClose.html)确认 `isEnded === true` 后发奖。提前退出、数据缺失、重复回调、过期回调、创建或展示失败都不会多发。单机版使用本地存档和客户端校验，未接入服务端发奖验证。完整播放回调可参阅[腾讯广告操作指引](https://training.tencentads.com/uploads/202406/EPLBpxYt_5dDA71.pdf#page=27)。
- 本项目的插屏策略为本次启动后至少 3 分钟、距离上次广告关闭或展示失败至少 3 分钟，且至少经过 4 次通关后进入下一关的操作。按设备本地日期每天至多尝试展示 3 次。调用展示前先占用一次机会，存储异常时直接跳过。另受[微信插屏展示频次限制](https://developers.weixin.qq.com/minigame/dev/api/ad/InterstitialAd.show.html)约束。
- 字盘操作、答题中、开局和返回前台都不会自动弹出插屏。只有在允许的关间切换时已加载成功才尝试展示，不排队补弹。详见[微信插屏接入指南](https://developers.weixin.qq.com/minigame/dev/guide/open-ability/ad/interstitialAd-ad.html)。

## 验收

可在项目根目录运行 `node --test tests/ads.test.js tests/business.test.js` 验证模拟的原生组件行为。真实广告位配置后，还应在真机上检查以下场景。

| 操作 | 预期 |
| --- | --- |
| 两项留空，或只填一项 | 未配置的广告位不出现。每日任务可正常领取。 |
| 连点视频入口，观看完成后关闭 | 同时只展示一个广告，余额只增加 1。重启后余额保留。 |
| 三题结算后看完视频，再复习和重启 | 首次集印和额外集印各记一次。当天不再出现额外集印入口。 |
| 视频未看完即关闭，或拉取失败 | 余额不变，任务面板仍可用。 |
| 播放时切换前后台并返回 | 不额外弹窗，不因切回前台直接发券。 |
| 在限时模式开局前选用一张券 | 倒计时从 75 秒开始，余额减 1。取消开局不扣券。 |
| 通关后快速连续切关，网络不稳定或平台限频 | 插屏机会受限，广告未就绪或展示失败时仍可继续。 |

原生生命周期接线见 [game.js](../game.js)，广告实例与频次策略见 [js/ads.js](../js/ads.js)，奖励和关卡切换见 [js/game.js](../js/game.js)。
