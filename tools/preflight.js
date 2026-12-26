// 只读预检。按本项目单主包、相对路径 require 和动态资源命名约定检查。
const fs = require('node:fs')
const path = require('node:path')
const { Script } = require('node:vm')

const root = path.resolve(__dirname, '..')
const args = new Set(process.argv.slice(2))
const usage = 'node tools/preflight.js [--release] [--rewarded] [--interstitial] [--custom]'
const errors = []
const warnings = []
const MiB = 1024 * 1024
const size = bytes => (bytes / MiB).toFixed(2) + ' MiB'
const read = file => fs.readFileSync(path.join(root, file))

function config(file) {
  try {
    const data = JSON.parse(read(file).toString('utf8').replace(/^\uFEFF/, ''))
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('应为 JSON 对象')
    return data
  } catch (e) {
    errors.push(file + ' 读取失败，' + e.message)
    return {}
  }
}

function checkIds(project) {
  const app = project.appid
  if (typeof app !== 'string' || !/^wx[a-z0-9]{16}$/i.test(app) || /^wx(.)\1{15}$/i.test(app)) {
    const message = '请在 project.config.json 填写有效的小游戏 AppID，再在开发者工具中检查账号权限'
    if (args.has('--release')) errors.push(message)
    else warnings.push('本地预检允许留空。发布前' + message)
  }
  let ads
  try {
    ads = require('../js/adConfig')
    if (!ads || typeof ads !== 'object') throw new Error('应导出广告配置对象')
  } catch (e) {
    errors.push('无法读取 js/adConfig.js，' + e.message)
    return
  }
  const slots = [['rewardedVideoId', '--rewarded', '激励视频'], ['interstitialId', '--interstitial', '插屏'], ['customAdId', '--custom', '原生横幅']]
  for (const [key, flag, label] of slots) {
    const id = ads[key]
    if (!id && !args.has(flag)) console.log(label + '已关闭')
    else if (typeof id !== 'string' || !/^adunit-[a-zA-Z0-9]+$/.test(id) || /^adunit-(.)\1*$/.test(id)) {
      const message = label + ' ID 缺失或格式异常，请核对 js/adConfig.js 的 ' + key
      if (args.has(flag)) errors.push(message)
      else warnings.push(message)
    } else console.log(label + '已配置，仍需真机验证')
  }
  const ids = slots.map(([key]) => ads[key]).filter(Boolean)
  if (new Set(ids).size !== ids.length) {
    const report = slots.some(([, flag]) => args.has(flag)) ? errors : warnings
    report.push('两个广告位使用了相同 ID，请核对广告类型')
  }
}

function rules(list = []) {
  const checks = []
  if (!Array.isArray(list)) {
    errors.push('packOptions 的 include 和 ignore 必须为数组')
    return () => false
  }
  for (const rule of list) {
    if (!rule || typeof rule.value !== 'string' || !rule.value) {
      errors.push('packOptions 中有无效规则')
      continue
    }
    const value = rule.value.toLowerCase().replace(/\\/g, '/').replace(/^\.?\/|\/$/g, '')
    if (rule.type === 'folder') checks.push(file => file.startsWith(value + '/'))
    else if (rule.type === 'file') checks.push(file => file === value)
    else if (rule.type === 'prefix') checks.push(file => file.startsWith(value))
    else if (rule.type === 'suffix') checks.push(file => file.endsWith(value))
    else warnings.push('预检未模拟 ' + rule.type + ' 规则，请在开发者工具核对结果')
  }
  return file => checks.some(check => check(file.toLowerCase()))
}

function checkFiles(pack) {
  const include = rules(pack.include)
  const ignore = rules(pack.ignore)
  const packed = file => include(file) || !ignore(file)
  const files = new Map()
  const devDirs = new Set()
  // 统计项目单主包的原始文件字节。开发者工具编译、压缩后的数值可能不同。
  function visit(dir) {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = path.posix.join(dir, entry.name)
      if (entry.name.startsWith('.') || ['project.config.json', 'project.private.config.json'].includes(file)) continue
      if (entry.isDirectory()) {
        // 被忽略的目录下仍可能有单独 include 的文件。
        visit(file)
      } else if (entry.isFile() && packed(file)) {
        const first = file.split('/')[0]
        if (['tools', 'tests', 'docs', 'dist'].includes(first)) devDirs.add(first)
        files.set(file, fs.statSync(path.join(root, file)).size)
      }
    }
  }
  visit('')
  for (const dir of devDirs) errors.push('请排除开发目录 ' + dir)
  for (const file of ['index.html', 'package.json', 'README.md']) {
    if (files.has(file)) warnings.push('建议在 packOptions.ignore 排除 ' + file)
  }
  const required = ['game.js', 'game.json', 'js/app.js', 'js/adConfig.js', 'js/ads.js', 'js/banner.js']
  const resources = [
    'wide.jpg', 'mobile.jpg', 'modes.png', 'brush.ttf', 'serif.ttf', 'brush-OFL.txt', 'serif-OFL.txt',
    'combo.wav', 'line.wav', 'miss.wav', 'tap.wav', 'win.wav',
    ...Array.from({ length: 7 }, (_, i) => 'note' + (i + 1) + '.wav')
  ]
  for (const name of resources) required.push('assets/' + name)
  const signatures = { '.png': '89504e470d0a1a0a', '.jpg': 'ffd8ff', '.wav': '52494646', '.ttf': '00010000' }
  for (const file of required) {
    if (!files.get(file)) {
      errors.push(file + ' 缺失、为空或被打包规则排除')
      continue
    }
    const magic = signatures[path.extname(file)]
    if (magic && !read(file).subarray(0, 8).toString('hex').startsWith(magic)) errors.push(file + ' 文件头异常')
  }
  for (const file of files.keys()) {
    if (!file.endsWith('.js')) continue
    const code = read(file).toString('utf8')
    try { new Script(code, { filename: file }) } catch (e) { errors.push(file + ' 语法错误，' + e.message) }
    for (const [, name] of code.matchAll(/\brequire\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
      const dep = path.posix.join(path.posix.dirname(file), name)
      if (!files.get(dep.endsWith('.js') ? dep : dep + '.js')) errors.push(file + ' 缺少依赖 ' + dep)
    }
  }
  const bytes = [...files.values()].reduce((sum, n) => sum + n, 0)
  console.log('主包原始文件估算 ' + size(bytes) + ' / 4 MiB，共 ' + files.size + ' 个文件')
  if (bytes > 4 * MiB) errors.push('原始文件超过项目的 4 MiB 主包预算，请核对实际编译包体')
}

if (args.has('--help')) {
  console.log(usage)
} else {
  for (const arg of args) {
    if (!['--release', '--rewarded', '--interstitial', '--custom'].includes(arg)) errors.push('未知参数 ' + arg + '。' + usage)
  }
  const project = config('project.config.json')
  const game = config('game.json')
  if (!['game', 'minigame'].includes(project.compileType)) errors.push('请配置为微信小游戏项目')
  if (project.miniprogramRoot && (typeof project.miniprogramRoot !== 'string' ||
    path.resolve(root, project.miniprogramRoot) !== root)) {
    errors.push('预检仅支持 game.js 位于项目根目录的工程，请核对 miniprogramRoot')
  }
  if (game.deviceOrientation !== 'portrait') errors.push('本游戏采用竖屏布局，检查 game.json 的 deviceOrientation')
  if (game.subpackages || game.subPackages) warnings.push('本脚本按单主包估算，无法分别统计各分包')
  checkIds(project)
  checkFiles(project.packOptions || {})
  for (const warning of warnings) console.warn('提示  ' + warning)
  for (const error of errors) console.error('错误  ' + error)
  if (errors.length) process.exitCode = 1
  else console.log('本地预检通过。最终代码包、账号与广告可用性请在微信开发者工具和真机确认。')
}
