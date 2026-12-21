// 优先生成横竖相连的路径，实际答题时也允许斜连。
function adjacent(a, b, cols) {
  return a !== b && Math.abs(a % cols - b % cols) <= 1 &&
    Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) <= 1
}

function shuffled(values, random) {
  const items = values.slice()
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const tmp = items[i]
    items[i] = items[j]
    items[j] = tmp
  }
  return items
}

// 从蛇形全覆盖路径出发，把端点接向邻格并反转中间段。
// 每次变换后仍是一条不重叠的完整路径，按句长切分即可保证有解。
function walk(cols, rows, random) {
  const cells = []
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push(y * cols + (y % 2 ? cols - 1 - x : x))
    }
  }
  for (let step = 0; step < cells.length * 3; step++) {
    if (random() < 0.5) cells.reverse()
    const start = cells[0]
    const links = []
    for (let i = 2; i < cells.length; i++) {
      const delta = Math.abs(cells[i] - start)
      if (delta === cols || (delta === 1 && adjacent(start, cells[i], cols))) links.push(i)
    }
    if (links.length) {
      const n = links[Math.floor(random() * links.length)]
      cells.unshift(...cells.splice(0, n).reverse())
    }
  }
  return cells
}

function validRoutes(poem, routes) {
  if (!Array.isArray(routes) || routes.length !== poem.lines.length) return false
  const seen = new Set()
  return routes.every((path, i) => {
    if (path === null) return true
    return Array.isArray(path) && path.length === poem.lines[i].length && path.every((v, j) => {
      if (!Number.isInteger(v) || v < 0 || v >= poem.cols * poem.rows || seen.has(v)) return false
      seen.add(v)
      return j === 0 || adjacent(v, path[j - 1], poem.cols)
    })
  })
}

class Puzzle {
  constructor(poem, routes, random = Math.random) {
    this.poem = poem
    this.random = random
    if (validRoutes(poem, routes)) {
      this.routes = routes.map(path => path && path.slice())
      this.rebuild()
    } else {
      this.routes = poem.lines.map(() => [])
      this.shuffle()
    }
  }

  get remaining() {
    return this.poem.lines.map((_, i) => i).filter(i => this.routes[i])
  }

  rebuild() {
    const { cols, rows, lines } = this.poem
    this.cells = Array(cols * rows).fill('')
    this.remaining.forEach(i => {
      this.routes[i].forEach((cell, j) => { this.cells[cell] = lines[i][j] })
    })
  }

  shuffle() {
    const { cols, rows, lines } = this.poem
    const order = shuffled(this.remaining, this.random)
    const cells = walk(cols, rows, this.random)
    const slack = cells.length - order.reduce((n, i) => n + lines[i].length, 0)
    let offset = Math.floor(this.random() * (slack + 1))
    order.forEach(i => {
      const path = cells.slice(offset, offset + lines[i].length)
      this.routes[i] = this.random() < 0.5 ? path : path.reverse()
      offset += path.length
    })
    this.rebuild()
  }

  read(path) {
    return path.map(cell => this.cells[cell]).join('')
  }

  isPrefix(path) {
    const text = this.read(path)
    return this.remaining.some(i => this.poem.lines[i].startsWith(text))
  }

  // 每句都有一条相邻的底层路径。同一个字可选任意未用的格子，
  // 这也允许从替代格跨回原路径，例如“前 → 另一处的明 → 月”。
  nextCells(path) {
    const prefix = this.read(path)
    const choices = []
    for (const i of this.remaining) {
      const line = this.poem.lines[i]
      if (line.startsWith(prefix) && line.length > prefix.length) choices.push(line[prefix.length])
    }
    const cells = []
    this.cells.forEach((ch, i) => {
      if (choices.includes(ch) && !path.includes(i)) cells.push(i)
    })
    return cells
  }

  // 每条有效诗句都有相邻解。按字序判定，无需替代格也贴着前、后两格。
  // 遇到两句完全相同的诗，优先消除玩家实际用的那一组。
  match(path) {
    if (!path.length || new Set(path).size !== path.length ||
      path.some(v => !Number.isInteger(v) || !this.cells[v])) return -1
    const text = this.read(path)
    const candidates = this.remaining.filter(i => this.poem.lines[i] === text)
    if (!candidates.length) return -1
    const exact = candidates.find(i => this.routes[i].every(v => path.includes(v)))
    return exact === undefined ? candidates[0] : exact
  }

  clear(path) {
    const line = this.match(path)
    if (line === -1) return null
    const spare = this.routes[line].filter(v => !path.includes(v))
    this.routes[line] = null
    // 用留下的同字补齐被借字的诗句。尽量让其余字保持原位。
    let moved = false
    if (spare.length) {
      for (const i of this.remaining) {
        const route = this.routes[i]
        if (!route.some(v => path.includes(v))) continue
        const replacement = route.map(v => {
          if (!path.includes(v)) return v
          const k = spare.findIndex(u => this.cells[u] === this.cells[v])
          return spare.splice(k, 1)[0]
        })
        const fixed = reconnect(replacement, this.poem.cols)
        if (!fixed) {
          this.shuffle()
          return { line, moved: true }
        }
        this.routes[i] = fixed
        if (fixed.some((v, j) => this.cells[v] !== this.poem.lines[i][j])) moved = true
      }
    }
    this.rebuild()
    return { line, moved }
  }
}

// 只在被借字的这一句内找连续排法，每句至多七个字。
// 先试原顺序，再选挪字最少的方案。无法连通时交给整盘重排。
function reconnect(cells, cols) {
  let best = null
  let cost = Infinity
  const path = []
  function visit(changes) {
    if (changes >= cost) return
    if (path.length === cells.length) {
      best = path.slice()
      cost = changes
      return
    }
    for (const v of cells) {
      if (path.includes(v) || (path.length && !adjacent(path[path.length - 1], v, cols))) continue
      const same = v === cells[path.length]
      path.push(v)
      visit(changes + (same ? 0 : 1))
      path.pop()
    }
  }
  visit(0)
  return best
}

const opening = [
  [0, 1, 2, 7, 8],
  [3, 4, 9, 14, 19],
  [5, 6, 11, 10, 15],
  [12, 13, 18, 17, 16]
]

module.exports = { Puzzle, adjacent, opening, validRoutes, shuffled }
