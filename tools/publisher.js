// Node 22+。发布助手不读取实际广告位和 AppID，导出时只在浏览器里临时合成。
const fs = require('node:fs')
const path = require('node:path')
const { crc32, deflateRawSync } = require('node:zlib')
const { execFileSync } = require('node:child_process')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file))

function bundleGame() {
  const project = JSON.parse(read('project.config.json'))
  project.appid = ''
  const names = ['game.js', 'game.json']
  for (const dir of ['js', 'assets']) {
    for (const name of fs.readdirSync(path.join(root, dir))) {
      if (dir === 'js' ? !name.endsWith('.js') || name === 'adConfig.js' :
        !/\.(ttf|jpg|wav|png)$|-OFL\.txt$/.test(name)) continue
      names.push(dir + '/' + name)
    }
  }
  const files = names.map(name => {
    const bytes = read(name)
    const method = name.endsWith('.jpg') || name.endsWith('.png') ? 0 : 8
    const data = method ? deflateRawSync(bytes, {level: 9}) : bytes
    return { name, size: bytes.length, crc: crc32(bytes), method, data: data.toString('base64') }
  })
  return { files, project }
}

if (require.main === module) {
  execFileSync(process.execPath, ['tools/preflight.js'], {cwd: root, stdio: 'inherit'})
  const bundle = bundleGame()
  const html = read('tools/publish.html').toString()
    .replace('/*EXPORT*/', () => read('tools/export.js').toString())
    .replace('/*GAME*/', () => JSON.stringify(bundle).replace(/</g, '\\u003c'))
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true })
  fs.writeFileSync(path.join(root, 'dist/hanzichengyu-publish.html'), html)
  console.log('已生成 dist/hanzichengyu-publish.html')
}

module.exports = { bundleGame }
