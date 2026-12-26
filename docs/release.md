# 微信小游戏发布前检查

从项目根目录运行以下命令。预检只读本地文件，不联网、不上传，也不需要安装 npm 依赖。

| 目标 | 命令 | 结果 |
| --- | --- | --- |
| 本地开发 | `node tools/preflight.js` | 检查工程、资源、JS 依赖和单主包体积。允许 AppID 和广告位留空 |
| 不接广告发布 | `node tools/preflight.js --release` | 增加小游戏 AppID 检查。所有广告位可留空 |
| 仅接激励视频 | `node tools/preflight.js --release --rewarded` | 另检查 `rewardedVideoId` |
| 仅接插屏 | `node tools/preflight.js --release --interstitial` | 另检查 `interstitialId` |
| 激励视频和首页横幅 | `node tools/preflight.js --release --rewarded --custom` | 分别检查激励视频与原生模板 ID |
| 激励视频和插屏 | `node tools/preflight.js --release --rewarded --interstitial` | 两项分别检查，且 ID 应当不同 |

预检通过时退出码为 0，发现错误时为 1。AppID 和广告 ID 检查仅识别空值和常见格式错误，无法验证归属、开通状态、审核结果或实际填充情况。

## 导入和打包

1. 本地运行 `node --test tests/*.test.js`。要同步离线试玩页时再运行 `node tools/build.js`。
2. 将账号已有权限的小游戏 AppID 填入 [project.config.json](../project.config.json) 的 `appid`。在微信开发者工具中导入解压后的项目根目录，确认项目类型、实际 AppID 和开发者权限。小游戏从 [game.js](../game.js) 启动。不要把 `index.html` 或整个源码压缩包当成微信发布包。
3. 仅在打算启用广告时按 [广告接入说明](ads.md) 填写 [js/adConfig.js](../js/adConfig.js) 里对应的 ID。发布前按上表选择一次检查。
4. 重新编译后查看开发者工具的代码包详情，确认 `assets` 中的图片、TTF 字体和 WAV 音频都在包中，且没有 `tools`、`tests`、`docs`、`dist` 和离线试玩页。项目使用 `packOptions.include` 显式保留动态路径加载的素材。修改打包规则后，如结果未更新，重新打开项目。详见微信 [项目配置文件](https://developers.weixin.qq.com/minigame/dev/devtools/projectconfig.html) 和 [官方小游戏示例配置](https://github.com/wechat-miniprogram/minigame-demo/blob/master/project.config.json)。
5. 当前工程使用单主包。微信 [代码包说明](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/code-package.html) 规定主包不超过 4M，全部代码包不超过 30M。脚本以 4 MiB 为本项目原始文件预算，按当前目录结构和文件、文件夹、前缀、后缀规则估算，未模拟编译、压缩和复杂匹配。最终以开发者工具的编译结果为准。如果未来拆分资源，参考 [分包加载](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/subPackage/useSubPackage.html) 并相应更新预检。

## 真机验收

- 在小屏和带安全区的手机上检查微信菜单、首页按钮、卷轴、字盘和下方操作区，确认没有遮挡或误触。
- 试一次《静夜思》的跨格同字替换，完成一次拖动拼字和一次连环解锁。关闭再启动后核对两个模式各自的存档。检查声音开关和切后台后的表现。
- 两种限时模式都要试一次正常结束和一次暂停恢复。核对本地任务领取、加时券扣减与结算。重复点击同一奖励不应重复发券。
- 无广告配置时，确认四种玩法均能完成。启用广告后，验证主动观看、提前关闭、加载失败和网络中断，确认只有完整观看才会发券，插屏关闭或失败后可继续游戏。
- 完成真机检查后，再由有权限的账号在开发者工具中上传，按管理后台显示的要求体验、提审并发布。运行预检本身不会执行这些远程操作。
