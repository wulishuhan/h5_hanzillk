const ink = '#173d37'
const jade = '#1b594c'
const gold = '#af8143'
const red = '#ac3b21'

function box(c, x, y, w, h, r, fill, stroke, width = 1) {
  r = Math.min(r, w / 2, h / 2)
  c.beginPath()
  c.moveTo(x + r, y)
  c.lineTo(x + w - r, y)
  c.quadraticCurveTo(x + w, y, x + w, y + r)
  c.lineTo(x + w, y + h - r)
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  c.lineTo(x + r, y + h)
  c.quadraticCurveTo(x, y + h, x, y + h - r)
  c.lineTo(x, y + r)
  c.quadraticCurveTo(x, y, x + r, y)
  c.closePath()
  if (fill) { c.fillStyle = fill; c.fill() }
  if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke() }
}

function gradient(c, y, h, a, b) {
  const g = c.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  return g
}

function line(c, points, color, width = 1) {
  c.beginPath()
  c.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

function dot(c, x, y, r, fill, stroke, width = 1) {
  c.beginPath()
  c.arc(x, y, r, 0, 2 * Math.PI)
  if (fill) { c.fillStyle = fill; c.fill() }
  if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke() }
}

function diamond(c, x, y, r, color) {
  c.save()
  c.translate(x, y)
  c.rotate(Math.PI / 4)
  c.fillStyle = color
  c.fillRect(-r, -r, r * 2, r * 2)
  c.restore()
}

function star(c, x, y, r, lit) {
  c.save()
  c.translate(x, y)
  c.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * (i / 5 - 0.5)
    const radius = i % 2 ? r * 0.5 : r
    const dx = Math.cos(a) * radius
    const dy = Math.sin(a) * radius
    if (i === 0) c.moveTo(dx, dy)
    else c.lineTo(dx, dy)
  }
  c.closePath()
  c.fillStyle = lit ? gradient(c, -r, 2 * r, '#ffe89a', '#eda230') : '#e5d9c2'
  c.strokeStyle = lit ? '#ab6424' : '#bba788'
  c.lineWidth = Math.max(1, r * 0.07)
  c.fill()
  c.stroke()
  c.restore()
}

// 两侧相对的如意云头。
function clouds(c, x, y, gap, color) {
  for (const dir of [-1, 1]) {
    c.save()
    c.translate(x + dir * gap, y)
    c.scale(dir, 1)
    c.strokeStyle = color
    c.lineWidth = 1.4
    c.beginPath()
    c.moveTo(5, 0)
    c.bezierCurveTo(2, -4, -2, 2, 4, 3)
    c.bezierCurveTo(15, 5, 11, -10, 23, -9)
    c.bezierCurveTo(30, -9, 30, -2, 34, -2)
    c.lineTo(76, -2)
    c.moveTo(20, -1)
    c.bezierCurveTo(25, -6, 27, 2, 21, 4)
    c.lineTo(11, 7)
    c.lineTo(49, 7)
    c.moveTo(28, 2)
    c.lineTo(62, 2)
    c.stroke()
    diamond(c, 83, -2, 2.25, color)
    c.restore()
  }
}

function icon(c, type, x, y, size, color) {
  c.save()
  c.translate(x - size / 2, y - size / 2)
  c.scale(size / 24, size / 24)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const pen = points => line(c, points, color, 1.85)
  const ring = (x, y, r) => dot(c, x, y, r, null, color, 1.8)
  c.lineWidth = 1.85
  c.strokeStyle = color
  switch (type) {
    case 'skins':
      c.beginPath()
      c.moveTo(14, 21)
      c.bezierCurveTo(1, 24, -3, 5, 10, 2.6)
      c.bezierCurveTo(21, 0.5, 27, 15, 17, 14)
      c.bezierCurveTo(10, 13, 20, 20, 14, 21)
      c.stroke()
      dot(c, 7, 12, 2, '#9f4e2c')
      dot(c, 11, 7.5, 2, '#367462')
      dot(c, 16.5, 8.5, 2, '#6078ad')
      break
    case 'home':
      pen([2, 11, 12, 2.5, 22, 11])
      pen([5, 9, 5, 21, 10, 21, 10, 14, 14, 14, 14, 21, 19, 21, 19, 9])
      break
    case 'ticket':
      pen([2,5,22,5,22,10,20,11,20,13,22,14,22,19,2,19,2,14,4,13,4,11,2,10,2,5])
      pen([15,8,15,10]); pen([15,14,15,16])
      pen([8,12,12,12]); pen([10,10,10,14])
      break
    case 'daily':
      box(c, 3, 5, 18, 16, 3, null, color, 1.8)
      pen([7, 2.5, 7, 7]); pen([17,2.5,17,7]); pen([3,10,21,10])
      pen([8.5,15,11,17.5,15.5,13])
      break
    case 'medals':
      pen([6,12,3.8,22,10,19,12,15,16,19,20,22,18,12])
      ring(12,9,7.6)
      star(c, 12, 9, 5, true)
      break
    case 'profile':
      pen([2,21,22,21])
      for (let i = 0; i < 3; i++) {
        const height = [9,16,12][i]
        box(c, 3 + 7 * i, 18 - height, 4, height, 1, color)
      }
      break
    case 'video':
      box(c, 1, 4, 22, 16, 4, null, color, 1.8)
      pen([10,9,15,12,10,15,10,9])
      break
    case 'parts':
      box(c, 2.5, 3, 7, 18, 1.5, null, color, 1.8)
      box(c, 13, 3, 8.5, 7, 1.5, null, color, 1.8)
      box(c, 13, 14, 8.5, 7, 1.5, null, color, 1.8)
      break
    case 'sound':
    case 'muted':
      pen([3, 9, 7, 9, 12, 5, 12, 19, 7, 15, 3, 15, 3, 9])
      if (type === 'sound') {
        c.beginPath()
        c.moveTo(15.5, 8.5)
        c.quadraticCurveTo(19, 12, 15.5, 15.5)
        c.moveTo(18, 5.5)
        c.quadraticCurveTo(24.5, 12, 18, 18.5)
        c.stroke()
      } else {
        pen([16, 9.5, 21, 14.5])
        pen([16, 14.5, 21, 9.5])
      }
      break
    case 'help':
      c.beginPath()
      c.moveTo(7.7, 8)
      c.bezierCurveTo(7.7, 2, 17, 2.5, 16.6, 8)
      c.bezierCurveTo(16.5, 11.6, 12, 11, 12, 15)
      c.lineWidth = 2.2
      c.stroke()
      dot(c, 12, 19, 1.35, color)
      break
    case 'levels':
      for (const a of [3, 13.8]) for (const b of [3, 13.8]) {
        box(c, a, b, 7.2, 7.2, 1.4, null, color, 1.8)
      }
      break
    case 'clock':
      ring(12, 12, 9.5)
      pen([12, 6, 12, 12, 16, 14])
      break
    case 'pause':
      box(c, 5, 4, 4.6, 16, 1.5, color)
      box(c, 14.4, 4, 4.6, 16, 1.5, color)
      break
    case 'skip':
      pen([4, 4, 15, 12, 4, 20, 4, 4])
      pen([19, 4, 19, 20])
      break
    case 'flower':
      for (let i = 0; i < 5; i++) {
        const a = Math.PI * (i * 0.4 - 0.5)
        dot(c, 12 + Math.cos(a) * 6.2, 12 + Math.sin(a) * 6.2, 4.3, color)
      }
      dot(c, 12, 12, 2.1, color)
      break
    case 'book':
      for (const dir of [-1, 1]) {
        c.beginPath()
        c.moveTo(12, 6)
        c.quadraticCurveTo(12 + 5 * dir, 3, 12 + 10 * dir, 4.5)
        c.lineTo(12 + 10 * dir, 18.5)
        c.quadraticCurveTo(12 + 5 * dir, 17, 12, 20)
        c.lineTo(12, 6)
        c.stroke()
      }
      break
    case 'scroll':
      pen([6, 5, 18.5, 5, 18.5, 17])
      c.beginPath()
      c.moveTo(9, 8)
      c.lineTo(9, 6)
      c.arc(6, 6, 3, 0, Math.PI, true)
      c.lineTo(3, 8)
      c.closePath()
      c.moveTo(9, 6)
      c.lineTo(9, 17)
      c.arc(12, 17, 3, Math.PI, 0, true)
      c.lineTo(22, 17)
      c.quadraticCurveTo(22, 20, 19, 20)
      c.lineTo(12, 20)
      c.stroke()
      pen([12, 9, 15.5, 9])
      pen([12, 12.5, 15.5, 12.5])
      break
    case 'hint':
      c.beginPath()
      c.moveTo(8.5, 16)
      c.bezierCurveTo(8.3, 13, 5.4, 13, 5.4, 8.7)
      c.arc(12, 8.7, 6.6, Math.PI, 0)
      c.bezierCurveTo(18.6, 13, 15.7, 13, 15.5, 16)
      c.closePath()
      c.stroke()
      pen([9.5, 19, 14.5, 19])
      pen([11, 21.8, 13, 21.8])
      pen([10, 9, 12, 11, 14, 9])
      pen([12, 11, 12, 15])
      break
    case 'shuffle':
      pen([2.5, 6, 6.5, 6, 15, 18, 21.5, 18])
      pen([2.5, 18, 6.5, 18, 9.1, 14.4])
      pen([12.6, 9.5, 15, 6, 21.5, 6])
      for (const a of [6, 18]) pen([18.5, a - 3, 21.5, a, 18.5, a + 3])
      break
    case 'close':
      pen([5, 5, 19, 19])
      pen([19, 5, 5, 19])
      break
    case 'tick':
      pen([3.5, 12, 9.5, 18, 20.5, 6])
      break
    case 'prevPage': pen([15, 5, 8, 12, 15, 19]); break
    case 'nextPage': pen([9, 5, 16, 12, 9, 19]); break
  }
  c.restore()
}

module.exports = { ink, jade, red, gold, box, gradient, line, dot, diamond, star, clouds, icon }
