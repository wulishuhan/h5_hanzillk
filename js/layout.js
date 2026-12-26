// 字盘以 480 为设计宽度，较高的手机把多出来的空间分给题头和操作区。
function layout(screen, poem) {
  const { width: w, height: h, top = 0, bottom = 0 } = screen
  const narrow = w < h * 1.34
  const nav = Math.min(w / 392, h / 590, narrow ? 1.05 : 1.25)
  const margin = Math.min(w * 0.038, 48)
  const navY = top + (narrow ? 51 : 46) * nav
  const cap = narrow ? navY + 32 * nav : top + h * 0.024
  const free = h - cap - bottom - h * 0.035
  const stepX = (poem.parts ? 432 : 450) / poem.cols
  const stepY = poem.parts ? Math.min(102, stepX) : poem.rows > 4 ? Math.min(77, stepX * 1.1) : Math.max(79, stepX)
  const boardH = stepY * poem.rows + 30
  const baseH = boardH + (poem.parts ? 432 : 337)
  const scale = Math.min(w * 0.92 / 480, free / baseH, 1.48)
  const extra = Math.min(narrow ? 205 : 46, Math.max(0, free / scale - baseH))
  const start = cap + (free - (baseH + extra) * scale) / 2
  const boardY = (poem.parts ? 286 : 208) + extra * 0.46
  const boardBottom = boardY + boardH
  const grid = {
    x: w / 2 - stepX * poem.cols * 0.5 * scale, y: start + (boardY + 15) * scale,
    dx: stepX * scale, dy: stepY * scale, cols: poem.cols, rows: poem.rows
  }
  const panelScale = Math.min(w * 0.94 / 440, (h - top - bottom - 16) / 550, 1.22)
  return {
    w, h, top, bottom, margin, nav, navY, narrow, scale, start,
    boardY, boardH, boardBottom, stepX, stepY, grid, extra, panelScale,
    messageY: boardBottom + (poem.parts ? 46 : 38) + extra * 0.13,
    actionsY: boardBottom + (poem.parts ? 114 : 98) + extra * 0.32
  }
}

function cellAt(grid, x, y, drag) {
  const fx = (x - grid.x) / grid.dx
  const fy = (y - grid.y) / grid.dy
  const col = Math.floor(fx)
  const row = Math.floor(fy)
  if (col < 0 || col >= grid.cols || row < 0 || row >= grid.rows) return -1
  // 拖动时略缩小感应区，让斜线划过格角不会误选。
  if (drag && Math.hypot(fx - col - 0.5, fy - row - 0.5) > 0.425) return -1
  return row * grid.cols + col
}

// 首页的标题、题签与按钮围绕同一条中线排版，为微信胶囊和手势区留白。
function homeLayout(screen, reserved = 0) {
  const { width: w, height: h, top = 0 } = screen
  const bottom = (screen.bottom || 0) + reserved
  const available = h - top - bottom
  const scale = Math.min(w * 0.94 / 480, available / 844, 1.48)
  const extra = Math.min(222, available / scale - 844)
  const start = top + (available - scale * (844 + extra)) / 2
  return {
    w, h, top, bottom, scale, start, extra,
    title: 142 + extra * 0.14, tiles: 298 + extra * 0.31,
    normalY: 435 + extra * 0.52, sprintY: 555 + extra * 0.61,
    tools: 735 + extra * 0.88, actionsY: 785 + extra * 0.86, messageY: 721 + extra * 0.74,
    panelScale: Math.min(w * 0.94 / 440, (available - 16) / 550, 1.22)
  }
}

module.exports = { layout, cellAt, homeLayout }
