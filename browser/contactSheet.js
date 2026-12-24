// All slides in one picture, each under its number and heading, as
// `mdeck snapshot --sheet` draws them.
const LABEL = 30, GAP = 24

export function contactSheet(shots) {
  const columns = shots.length <= 1 ? 1 : shots.length <= 4 ? 2 : shots.length <= 9 ? 3 : 4
  const rows = Math.ceil(shots.length / columns)
  const { width, height } = shots[0].canvas
  const sheet = Object.assign(document.createElement('canvas'), { width: columns * width + (columns + 1) * GAP, height: rows * (height + LABEL) + (rows + 1) * GAP })
  const draw = sheet.getContext('2d', { alpha: false })
  draw.fillStyle = '#1c1c1c'
  draw.fillRect(0, 0, sheet.width, sheet.height)
  draw.textBaseline = 'top'
  shots.forEach(({ number, heading, canvas }, i) => {
    const x = GAP + i % columns * (width + GAP), y = GAP + Math.floor(i / columns) * (height + LABEL + GAP)
    const count = `${String(number).padStart(2, '0')} `
    draw.font = 'bold 15px system-ui, sans-serif'; draw.fillStyle = '#fff'
    draw.fillText(count, x, y)
    const from = draw.measureText(count).width
    draw.font = '15px system-ui, sans-serif'; draw.fillStyle = '#c8c8c8'
    let words = heading
    while (words && draw.measureText(words).width > width - from) words = words.replace(/.…?$/u, '').trimEnd() + (words.length > 2 ? '…' : '')
    draw.fillText(words, x + from, y)
    draw.drawImage(canvas, x, y + LABEL)
    draw.strokeStyle = '#3a3a3a'
    draw.strokeRect(x - 0.5, y + LABEL - 0.5, width + 1, height + 1)
  })
  return sheet
}
