import { h } from 'preact'
import { LIGHT, TEAL, GREY, INK, slide } from './choicePictures.jsx'

// The settings of mdeck's own charts (their `properties` in
// assets/extensions/dataviews), each value as a drawing of what it does. A
// setting that is not here, such as one of a deck's own chart, is shown by
// what its manifest says (ObjectPanel.jsx).

const Columns = ({ x = 15, gap = 9, w = 6, base = 31, heights, marked = -1 }) => heights.map((tall, i) => <rect key={i} x={x + i * gap} y={base - tall} width={w} height={tall} fill={marked < 0 || i === marked ? TEAL : GREY} />)
const Rows = ({ x = 14, y = 9, widths }) => widths.map((w, i) => <rect key={i} x={x} y={y + i * 6} width={w} height="4" fill={TEAL} />)
const Number = ({ x, y, size = 6, anchor = 'middle', fill = INK, children }) => <text x={x} y={y} font-size={size} font-weight="700" font-family="system-ui, sans-serif" text-anchor={anchor} fill={fill}>{children}</text>
const Line = ({ dots = [] }) => <><path d="M14 28 24 20 34 23 50 11" fill="none" stroke={TEAL} stroke-width="2" />{dots.map(i => { const [x, y] = [[14, 28], [24, 20], [34, 23], [50, 11]][i]; return <circle key={i} cx={x} cy={y} r="2.6" fill={TEAL} /> })}</>
const Cells = ({ colors }) => <g>{colors.map((fill, i) => <rect key={i} x={12 + i * 8.2} y="14" width="7.2" height="12" fill={fill} />)}</g>

const orders = { asWritten: [12, 20, 7, 16], largest: [20, 16, 12, 7], smallest: [7, 12, 16, 20] }
// The rows of a table, as long as their number is large.
const Table = ({ widths, shown = 4 }) => widths.map((w, i) => <g key={i} opacity={i < shown ? 1 : 0.25}><rect x="14" y={9 + i * 6} width="9" height="3" fill={GREY} /><rect x="27" y={9 + i * 6} width={w * 1.1} height="3" fill={TEAL} /></g>)
const drawn = (view, heights) => slide(view === 'table' ? <Table widths={heights} /> : <Columns heights={heights} />)

/** The orders of the rows, drawn as the chart shows them. */
export const orderPicture = (view, order) => drawn(view, orders[order])

/** How a chart appears while presenting, by its `steps`. */
export const stepsOf = view => [
  { id: '', title: 'All at once', picture: drawn(view.id, orders.asWritten) },
  { id: 'rows', title: 'Row by row', picture: slide(view.id === 'table' ? <Table widths={orders.asWritten} shown={2} /> : <><Columns heights={[12, 20]} /><g opacity="0.25"><Columns x={33} heights={[7, 16]} /></g></>) },
  { id: 'series', title: 'Column by column', picture: slide(<>{[0, 1, 2].map(i => <g key={i}><rect x={14 + i * 13} y={18 - i * 3} width="4.5" height={13 + i * 3} fill={TEAL} /><rect x={19 + i * 13} y={22 - i * 5} width="4.5" height={9 + i * 5} fill={GREY} opacity="0.3" /></g>)}</>) },
].filter(({ id }) => !id || view.steps?.includes(id))

const heights = [7, 14, 10, 17]
const over = list => heights.map((tall, i) => list.includes(i) && <Number key={i} x={18 + i * 9} y={29 - tall}>{[4, 8, 6, 9][i]}</Number>)
const SETTINGS = {
  bar: {
    orientation: { label: 'Direction', options: { auto: ['Automatic', slide(<><Columns x={11} gap={6} w={4} heights={[9, 17, 13]} /><Rows x={33} y={13} widths={[18, 11, 15]} /></>), 'Columns, or bars when the names are long.'], vertical: ['Columns', slide(<Columns heights={[12, 20, 7, 16]} />)], horizontal: ['Bars', slide(<Rows widths={[34, 22, 28, 14]} />)] } },
    stacked: { label: 'Several columns of numbers', options: { false: ['Side by side', slide([0, 1, 2].map(i => <g key={i}><rect x={13 + i * 13} y={17 - i * 2} width="5" height={14 + i * 2} fill={TEAL} /><rect x={18.5 + i * 13} y={22 - i * 4} width="5" height={9 + i * 4} fill={GREY} /></g>))], true: ['Stacked', slide([0, 1, 2].map(i => <g key={i}><rect x={15 + i * 12} y={20 - i * 2} width="8" height={11 + i * 2} fill={TEAL} /><rect x={15 + i * 12} y={13 - i * 3} width="8" height={7 + i} fill={GREY} /></g>))] } },
    values: { label: 'Numbers at the bars', options: { auto: ['Automatic', slide(<><Columns heights={heights} />{over([1, 3])}</>), 'On all bars, or only the highlighted ones when there are many.'], all: ['All', slide(<><Columns heights={heights} />{over([0, 1, 2, 3])}</>)], highlight: ['Highlights', slide(<><Columns heights={heights} marked={1} />{over([1])}</>)], none: ['None', slide(<Columns heights={heights} />)] } },
  },
  dumbbell: { values: { label: 'Show the numbers beside the dots' }, zero: { label: 'Start the axis at 0' } },
  heatmap: {
    values: { label: 'Show the numbers in the cells' },
    scale: { label: 'Colors', options: { auto: ['Automatic', slide(<><Cells colors={['#0d9488', '#7cc4bd', '#d5ebe8', '#f0d3c4', '#c2410c']} /><Number x={32} y={34} size={5}>?</Number></>), 'Two colors when some values are below 0 and some above.'], sequential: ['Light to strong', slide(<Cells colors={['#d5ebe8', '#a5d6d0', '#6dbdb4', '#3aa79b', '#0d9488']} />)], diverging: ['Two, from 0', slide(<Cells colors={['#0d9488', '#7cc4bd', '#f1efe8', '#e0a184', '#c2410c']} />)] } },
  },
  line: {
    points: { label: 'Dots', options: { auto: ['Automatic', slide(<Line dots={[0, 3]} />), 'On every value, or only at the ends when there are many.'], all: ['All', slide(<Line dots={[0, 1, 2, 3]} />)], none: ['None', slide(<Line />)] } },
    fill: { label: 'Below the line', options: { false: ['Nothing', slide(<Line />)], true: ['A light color', slide(<><path d="M14 28 24 20 34 23 50 11V31H14z" fill={LIGHT} opacity="0.55" /><Line /></>)] } },
    zero: { label: 'Start the axis at 0' },
  },
  scatter: { labels: { label: 'Names at the dots' }, zero: { label: 'Start both axes at 0' } },
  stat: { change: { label: 'Change beside the figure' } },
  table: {
    numbers: { label: 'How numbers are written', options: { 'as-written': ['As in your data', slide(<><Number x={50} y={18} size={8} anchor="end">1234.5</Number><Number x={50} y={30} size={8} anchor="end">80</Number></>)], formatted: ['Evenly', slide(<><Number x={52} y={18} size={8} anchor="end">1 234,5</Number><Number x={52} y={30} size={8} anchor="end">80,0</Number></>), "In the way of the talk's language, with the same decimals."] } },
    'max-rows': { label: 'Rows shown at most', hint: 'The rest are counted below the table.' },
  },
}
const AXIS = { min: { label: 'From', placeholder: 'automatic' }, max: { label: 'To', placeholder: 'automatic' } }

/**
 * How a setting of a chart is asked for: { label, hint, placeholder,
 * options }, with `options` as Choices.jsx takes them, the default first and
 * with an empty id. null for a setting mdeck does not know.
 */
export function chartSetting(view, name, schema) {
  if (view.source === 'local') return null
  const known = SETTINGS[view.id]?.[name] ?? AXIS[name]
  if (!known?.options) return known ?? null
  const usual = String(schema.default)
  return { ...known, options: Object.entries(known.options).map(([id, [title, picture, hint]]) => ({ id: id === usual ? '' : id, title, picture, hint })) }
}
