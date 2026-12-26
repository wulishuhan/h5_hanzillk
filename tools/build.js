const gameName = require('../js/brand')
// 生成单文件试玩版，不需要安装打包器或启动本地服务器。
const fs = require('node:fs')
const path = require('node:path')
process.chdir(path.join(__dirname, '..'))

const mime = { '.ttf': 'font/ttf', '.wav': 'audio/wav', '.jpg': 'image/jpeg', '.png': 'image/png' }
const files = {}
const licenses = []
for (const file of fs.readdirSync('assets')) {
  const type = mime[path.extname(file)]
  const data = fs.readFileSync('assets/' + file)
  if (type) files[file] = 'data:' + type + ';base64,' + data.toString('base64')
  else if (file.endsWith('OFL.txt')) licenses.push(file + '\n' + data.toString())
}
const sources = fs.readdirSync('js').filter(name => name.endsWith('.js') && !['ads.js', 'banner.js', 'adConfig.js', 'wechat.js'].includes(name)).map(name => {
  const key = './' + path.basename(name, '.js')
  return JSON.stringify(key) + ': function(module, require) {\n' + fs.readFileSync('js/' + name, 'utf8') + '\n}'
})
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${gameName}</title>
<style>
html,body{margin:0;background:#f8ecd3;overflow:hidden;overscroll-behavior:none}
body{--safe-top:env(safe-area-inset-top,0px);--safe-bottom:env(safe-area-inset-bottom,0px)}
canvas{display:block;width:100vw;height:100vh;touch-action:none;user-select:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
</style></head>
<body><canvas aria-label="${gameName}，拖动或点选偏旁拼字补全古诗，也能连诗句、接下句、玩飞花令"></canvas>
<script type="text/plain" id="licenses">${licenses.join('\n')}</script>
<script>
(() => {
  const files = ${JSON.stringify(files)}
  const modules = { ${sources.join(',\n')} }
  const cache = {}
  function require(id) {
    if (!cache[id]) {
      const mod = cache[id] = { exports: {} }
      modules[id](mod, require)
    }
    return cache[id].exports
  }
  ${fs.readFileSync('tools/browser.js', 'utf8')}
})()
</script></body></html>`
fs.writeFileSync('index.html', html)
console.log('index.html  ' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MB')
