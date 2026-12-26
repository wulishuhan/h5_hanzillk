const test = require('node:test')
const assert = require('node:assert/strict')
const { crc32, inflateRawSync } = require('node:zlib')
const fs = require('node:fs')
const path = require('node:path')
const { projectZip, validate } = require('../tools/export')
const { bundleGame } = require('../tools/publisher')

const config = {
  appid: 'wx0123456789abcdef', rewardedVideoId: 'adunit-exampleVideo',
  customAdId: 'adunit-exampleBanner', interstitialId: 'adunit-examplePopup', metricsEventId: 'example_event'
}

test('发布助手拒绝无效 AppID、混用广告单元、错误字段和事件名注入', () => {
  assert.deepEqual(validate(config), {})
  assert.deepEqual(validate({ appid: config.appid }), {})
  assert.ok(validate({ ...config, appid: 'bad' }).appid)
  assert.ok(validate({ ...config, interstitialId: config.rewardedVideoId }).interstitialId)
  assert.ok(validate({ ...config, rewardedVideoId: 'wrong' }).rewardedVideoId)
  assert.ok(validate({ ...config, metricsEventId: "';throw Error()" }).metricsEventId)
  for (const customAdId of [config.rewardedVideoId, config.interstitialId, 'wrong']) {
    assert.ok(validate({ ...config, customAdId }).customAdId)
  }
  assert.throws(() => projectZip({}, {}))
})

async function unpack(blob) {
  const z = Buffer.from(await blob.arrayBuffer())
  const end = z.length - 22
  const files = new Map()
  assert.equal(z.readUInt32LE(end), 0x06054b50)
  let at = z.readUInt32LE(end + 16)
  for (let i = 0; i < z.readUInt16LE(end + 10); i++) {
    assert.equal(z.readUInt32LE(at), 0x02014b50)
    const local = z.readUInt32LE(at + 42)
    assert.equal(z.readUInt32LE(local), 0x04034b50)
    const length = z.readUInt16LE(at + 28)
    const name = z.toString('utf8', at + 46, at + 46 + length)
    const start = local + 30 + length
    const data = z.subarray(start, start + z.readUInt32LE(at + 20))
    const bytes = z.readUInt16LE(at + 10) === 8 ? inflateRawSync(data) : data
    assert.equal(bytes.length, z.readUInt32LE(at + 24))
    assert.equal(crc32(bytes), z.readUInt32LE(at + 16))
    assert.ok(!files.has(name))
    files.set(name, bytes)
    at += 46 + length
  }
  assert.equal(at, end)
  return files
}

test('发布助手可生成独立项目，再导出体验包时清空所有 ID，两个 ZIP 中的游戏资源字节均与源文件相同', async () => {
  const bundle = bundleGame()
  assert.equal(bundle.project.appid, '')
  const root = path.resolve(__dirname, '..')
  for (const settings of [config, null]) {
    const files = await unpack(projectZip(bundle, settings))
    const project = JSON.parse(files.get('project.config.json'))
    const ads = JSON.parse(files.get('js/adConfig.js').toString().replace(/^module.exports = /, ''))
    assert.equal(project.appid, settings ? config.appid : '')
    for (const key of ['rewardedVideoId', 'interstitialId', 'customAdId', 'metricsEventId']) {
      assert.equal(ads[key], settings ? config[key] : '')
    }
    for (const name of ['game.js', 'game.json', 'js/banner.js', 'js/quizView.js', 'js/wechat.js', 'assets/brush.ttf']) {
      assert.ok(files.has(name))
    }
    for (const [key, bytes] of files) {
      assert.match(key, /^(?:game\.js(?:on)?|project\.config\.json|(?:assets|js)\/[\w.-]+)$/)
      if (key === 'project.config.json' || key === 'js/adConfig.js') continue
      assert.ok(fs.readFileSync(path.join(root, key)).equals(bytes), key)
    }
  }
})
