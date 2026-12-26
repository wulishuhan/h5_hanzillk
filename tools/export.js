// 浏览器和自动化测试共用同一套校验。只接受公开的项目配置字段。
function validate(config) {
  const errors = {}
  const { appid, rewardedVideoId, interstitialId, customAdId, metricsEventId } = config
  if (!/^wx[a-z0-9]{16}$/.test(appid) || /^wx(.)\1{15}$/.test(appid)) {
    errors.appid = '请输入以 wx 开头、共 18 位的小游戏 AppID'
  }
  for (const field of ['rewardedVideoId', 'interstitialId', 'customAdId']) {
    const id = config[field]
    if (id && (!/^adunit-[A-Za-z0-9]+$/.test(id) || /^adunit-(.)\1*$/.test(id))) {
      errors[field] = '请核对广告单元 ID，应以 adunit- 开头'
    }
  }
  if (rewardedVideoId && rewardedVideoId === interstitialId) errors.interstitialId = '两种广告请使用各自的广告单元 ID'
  if (customAdId && [rewardedVideoId, interstitialId].includes(customAdId)) errors.customAdId = '原生模板广告需使用独立广告单元 ID'
  if (metricsEventId && !/^[A-Za-z][A-Za-z0-9_]*$/.test(metricsEventId)) {
    errors.metricsEventId = '请使用英文开头的字母、数字、下划线组合'
  }
  return errors
}

const encoder = new TextEncoder()
function entry(name, text) {
  const bytes = encoder.encode(text)
  let crc = -1
  for (const byte of bytes) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return { name, crc: ~crc >>> 0, size: bytes.length, bytes, method: 0 }
}

// 资源在构建时一次压缩，客户端只替换两份小配置并写入 ZIP 目录。
function projectZip(bundle, config) {
  if (config && Object.keys(validate(config)).length) throw Error('配置未通过检查')
  const { appid = '', rewardedVideoId = '', interstitialId = '', customAdId = '', metricsEventId = '' } = config || {}
  const ads = { rewardedVideoId, interstitialId, customAdId, metricsEventId }
  const files = bundle.files.concat([
    entry('project.config.json', JSON.stringify({ ...bundle.project, appid }, null, 2) + '\n'),
    entry('js/adConfig.js', 'module.exports = ' + JSON.stringify(ads, null, 2) + '\n')
  ])
  const local = []
  const directory = []
  let offset = 0
  let centralSize = 0
  for (const file of files) {
    const name = encoder.encode(file.name)
    const bytes = file.bytes || Uint8Array.from(atob(file.data), ch => ch.charCodeAt(0))
    const header = new DataView(new ArrayBuffer(30))
    header.setUint32(0, 0x04034b50, true)
    header.setUint16(4, 20, true)
    header.setUint16(6, 0x0800, true)
    header.setUint16(8, file.method, true)
    header.setUint16(12, 0x21, true)
    header.setUint32(14, file.crc, true)
    header.setUint32(18, bytes.length, true)
    header.setUint32(22, file.size, true)
    header.setUint16(26, name.length, true)
    local.push(header, name, bytes)
    const record = new DataView(new ArrayBuffer(46))
    record.setUint32(0, 0x02014b50, true)
    record.setUint16(4, 20, true)
    new Uint8Array(record.buffer, 6, 26).set(new Uint8Array(header.buffer, 4))
    record.setUint32(42, offset, true)
    directory.push(record, name)
    centralSize += 46 + name.length
    offset += 30 + name.length + bytes.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, centralSize, true)
  end.setUint32(16, offset, true)
  return new Blob([...local, ...directory, end], { type: 'application/zip' })
}

if (typeof module !== 'undefined') module.exports = { validate, projectZip }
