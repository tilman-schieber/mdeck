import { h } from 'preact'

// The small drawings on choices (Choices.jsx) and on what can be put on a
// slide (insertItems.jsx): what a thing looks like or does, on 64 by 40.
export const TEAL = '#0d9488', LIGHT = '#5eead4', INK = '#1b1a17', GREY = '#8a8a86'
const PAPER = '#f4f1e8', DARK = '#22262b', RED = '#c2410c'
const Drawing = ({ children }) => <svg class="choice-picture" viewBox="0 0 64 40" aria-hidden="true">{children}</svg>
const Sheet = ({ x = 8, y = 4, w = 48, h: tall = 32, fill = PAPER, opacity }) => <rect x={x} y={y} width={w} height={tall} rx="3" fill={fill} opacity={opacity} />
const Bar = ({ x, y, w, h: tall = 3, fill = INK, opacity = 0.5 }) => <rect x={x} y={y} width={w} height={tall} rx={tall / 2} fill={fill} opacity={opacity} />
const Title = ({ x = 13, y = 9, w = 24 }) => <Bar x={x} y={y} w={w} h={4} opacity={0.85} />
const Lines = ({ x = 13, y = 18, widths = [34, 28, 31] }) => widths.map((w, i) => <Bar key={i} x={x} y={y + i * 5} w={w} />)
const Words = ({ x = 32, y = 26, size = 15, fill = INK, weight = 700, family = 'system-ui, sans-serif', style, children }) => <text x={x} y={y} text-anchor="middle" font-size={size} font-weight={weight} font-family={family} font-style={style} fill={fill}>{children}</text>
const Phone = ({ x = 23, y = 3, children }) => <g transform={`translate(${x} ${y})`}><rect width="18" height="34" rx="3.5" fill={DARK} stroke={GREY} /><rect x="2" y="3.5" width="14" height="27" rx="1.5" fill={PAPER} />{children}</g>
const Play = ({ x = 32, y = 20, r = 8 }) => <g><circle cx={x} cy={y} r={r} fill={TEAL} /><path d={`M${x - r * 0.3} ${y - r * 0.45}v${r * 0.9}l${r * 0.8}-${r * 0.45}z`} fill="#fff" /></g>
const Code = ({ x = 13, y = 11 }) => [[0, 10, LIGHT], [0, 22, '#cbd5e1'], [5, 16, '#cbd5e1'], [5, 11, LIGHT]].map(([by, w, fill], i) => <Bar key={i} x={x + by} y={y + i * 5.5} w={w} fill={fill} opacity={0.9} />)
const Pen = ({ x, y }) => <g transform={`translate(${x} ${y}) rotate(45)`}><rect x="-2.5" y="-13" width="5" height="12" rx="1" fill={LIGHT} /><path d="M-2.5-1h5L0 4z" fill={PAPER} /></g>
const Qr = ({ x, y, size = 16 }) => { const u = size / 7; return <g fill={INK}>{[[0, 0], [4, 0], [0, 4]].map(([a, b]) => <path key={`${a}${b}`} fill-rule="evenodd" d={`M${x + a * u} ${y + b * u}h${3 * u}v${3 * u}h${-3 * u}zm${u * 0.8} ${u * 0.8}v${u * 1.4}h${u * 1.4}v${-u * 1.4}z`} />)}{[[4, 4], [6, 4], [5, 5], [4, 6], [6, 6]].map(([a, b]) => <rect key={`${a}.${b}`} x={x + a * u} y={y + b * u} width={u} height={u} />)}</g> }
const Hills = ({ x, y, w, h: tall }) => <svg x={x} y={y} width={w} height={tall} viewBox="0 0 40 30" preserveAspectRatio="xMidYMid slice"><rect width="40" height="30" fill="#99d5cf" /><circle cx="30" cy="8" r="3.5" fill="#fff" /><path d="M0 30 13 11l9 12 6-7 12 14z" fill="#0f766e" /></svg>

export const slide = inside => <Drawing><Sheet />{inside}</Drawing>
const dark = inside => <Drawing><Sheet fill={DARK} />{inside}</Drawing>
// Two slides, the title slide before the others; `at` says which carry the mark.
const places = (first, rest) => <Drawing>
  <Sheet x={2} y={9} w={28} h={20} /><Bar x={8} y={15} w={16} h={4} opacity={0.85} />
  <Sheet x={34} y={9} w={28} h={20} opacity={0.75} /><Bar x={38} y={13} w={12} /><Bar x={38} y={18} w={18} opacity={0.3} />
  {first && <Bar x={8} y={23} w={11} fill={TEAL} opacity={1} />}{rest && <Bar x={38} y={24} w={11} fill={TEAL} opacity={1} />}
</Drawing>
const shape = (w, h) => { const scale = Math.min(44 / w, 30 / h); return <Drawing><Sheet x={32 - w * scale / 2} y={20 - h * scale / 2} w={w * scale} h={h * scale} /></Drawing> }
const answers = marks => <Drawing><Phone>{[0, 1, 2].map(i => <g key={i}><rect x="3.5" y={6 + i * 7.6} width="11" height="6" rx="1.5" fill={TEAL} />{marks ? <text x="9" y={10.8 + i * 7.6} text-anchor="middle" font-size="5.4" font-weight="700" font-family="system-ui, sans-serif" fill="#fff">{marks[i]}</text> : <Bar x={5} y={8 + i * 7.6} w={[8, 6, 7][i]} h={2} fill="#fff" opacity={0.95} />}</g>)}</Phone></Drawing>
const boxed = (color, sign) => slide(<><rect x="12" y="10" width="40" height="20" rx="2" fill={color} opacity="0.16" /><rect x="12" y="10" width="2.5" height="20" fill={color} /><text x="20.5" y="20" text-anchor="middle" font-size="9" font-weight="800" font-family="system-ui, sans-serif" fill={color}>{sign}</text><Bar x={26} y={14} w={14} h={3.5} fill={color} opacity={1} /><Bar x={26} y={21} w={21} /></>)

export const pictures = {
  // ─── What can be put on a slide ───
  text: slide(<Lines y={13} widths={[36, 30, 33]} />),
  heading: slide(<><Bar x={13} y={11} w={34} h={7} opacity={0.9} /><Lines y={24} widths={[24]} /></>),
  list: slide([12, 19, 26].map((y, i) => <g key={y}><circle cx="15.5" cy={y + 1.5} r="2" fill={TEAL} /><Bar x={21} y={y} w={[28, 22, 25][i]} /></g>)),
  steps: slide([12, 19, 26].map((y, i) => <g key={y} opacity={[1, 1, 0.28][i]}><circle cx="15.5" cy={y + 1.5} r="2" fill={TEAL} /><Bar x={21} y={y} w={[28, 22, 25][i]} /></g>)),
  columns: slide(<><Lines x={12} y={12} widths={[17, 14, 16]} /><rect x="31.5" y="10" width="1" height="20" fill={TEAL} /><Lines x={36} y={12} widths={[16, 13, 15]} /></>),
  box: boxed(TEAL, 'i'),
  quote: slide(<><Words x={17} y={27} size={26} family="Georgia, serif" fill={TEAL}>“</Words><Lines x={25} y={13} widths={[25, 21]} /><Bar x={25} y={26} w={12} opacity={0.3} /></>),
  chart: slide(<>{[[14, 10], [23, 15], [32, 12], [41, 20]].map(([x, tall], i) => <rect key={x} x={x} y={31 - tall} width="7" height={tall} fill={i === 3 ? TEAL : GREY} />)}</>),
  datafile: slide(<><path d="M15 6h12l6 6v18H15z" fill="none" stroke={INK} stroke-width="1.6" stroke-linejoin="round" /><path d="M19 16h10M19 20h10M19 24h10" stroke={GREY} stroke-width="1.6" />{[[38, 8], [43, 13], [48, 18]].map(([x, tall]) => <rect key={x} x={x} y={30 - tall} width="3.5" height={tall} fill={TEAL} />)}</>),
  linechart: slide(<><path d="M13 28 22 21l9 3 10-9 10-4" fill="none" stroke={TEAL} stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" /><path d="M13 30.5h38" stroke={INK} opacity="0.35" /></>),
  process: slide(<>{[11, 26.5, 42].map((x, i) => <rect key={x} x={x} y="14" width="11" height="12" rx="1.5" fill={i === 1 ? TEAL : GREY} />)}<path d="M23 20h2.5m13 0H41" stroke={INK} stroke-width="1.6" /><path d="M24 17.6v4.8l2-2.4zm15.5 0v4.8l2-2.4z" fill={INK} /></>),
  timeline: slide(<><path d="M12 20h40" stroke={GREY} stroke-width="1.8" />{[17, 32, 47].map((x, i) => <g key={x}><circle cx={x} cy="20" r="3" fill={TEAL} /><Bar x={x - 4} y={12.5} w={8} opacity={0.8} /><Bar x={x - 5} y={26} w={10} h={2} opacity={0.4} /></g>)}</>),
  cycle: slide(<><ellipse cx="32" cy="20" rx="13" ry="9.5" fill="none" stroke={GREY} stroke-width="1.8" />{[[32, 10.5], [45, 20], [32, 29.5], [19, 20]].map(([x, y], i) => <rect key={i} x={x - 5} y={y - 3} width="10" height="6" rx="1.2" fill={i ? GREY : TEAL} />)}</>),
  tree: slide(<><path d="M32 13v6M18 24v-5h28v5M32 19v5" fill="none" stroke={INK} opacity="0.6" stroke-width="1.4" /><rect x="26" y="8" width="12" height="6" rx="1.2" fill={TEAL} />{[12, 26, 40].map(x => <rect key={x} x={x} y="24" width="12" height="6" rx="1.2" fill={GREY} />)}</>),
  boxes: slide(<><path d="M24 14.5 37 12M22 19l14 7" stroke={INK} stroke-width="1.4" /><path d="m36 9.8 4 1.6-3.4 2.7zM35.6 23.4 38.8 27.3l-5 .2z" fill={INK} /><rect x="12" y="11" width="12" height="9" rx="1.5" fill={TEAL} /><ellipse cx="46" cy="12" rx="6" ry="4" fill={GREY} /><rect x="39" y="23" width="12" height="7.5" rx="1.5" fill={GREY} /></>),
  figures: slide(<><Words x={21} y={23} size={14} fill={TEAL}>84</Words><Words x={43} y={23} size={14} fill={TEAL}>3×</Words><Bar x={14} y={27} w={14} /><Bar x={36} y={27} w={14} /></>),
  numbers: slide(<>{[10, 17, 24].map((y, i) => <g key={y}><Bar x={13} y={y} w={14} opacity={i ? 0.45 : 0.85} /><Bar x={34} y={y} w={6} opacity={i ? 0.7 : 0.85} fill={i ? TEAL : INK} /><Bar x={45} y={y} w={6} opacity={i ? 0.7 : 0.85} fill={i ? TEAL : INK} /></g>)}<path d="M12 15.2h40" stroke={INK} opacity="0.4" /></>),
  textTable: slide(<><rect x="12.5" y="9.5" width="39" height="21" fill="none" stroke={INK} opacity="0.5" /><path d="M12.5 16.5h39m-39 7h39M32 9.5v21" stroke={INK} opacity="0.5" /><rect x="13" y="10" width="38" height="6" fill={TEAL} opacity="0.5" /></>),
  code: dark(<Code />),
  codeRun: dark(<><Code y={9} /><Play x={46} y={27} r={6.5} /></>),
  codeEdit: dark(<><Code y={9} /><Play x={47} y={12} r={5} /><Pen x={44} y={31} /></>),
  formula: slide(<Words y={26} size={13} family="Georgia, serif" style="italic" weight={400}>E=mc²</Words>),
  inlineFormula: slide(<><Bar x={12} y={18} w={11} /><Words x={33} y={23} size={12} family="Georgia, serif" style="italic" weight={700} fill={TEAL}>x²</Words><Bar x={42} y={18} w={9} /></>),
  theorem: boxed('#4f46e5', '∴'),
  citation: slide(<><Lines y={11} widths={[34]} /><Bar x={13} y={17} w={12} /><Words x={40} y={21} size={6} fill={TEAL}>(Lee, 24)</Words><Bar x={13} y={28} w={26} h={2} opacity={0.3} /></>),
  footnote: slide(<><Bar x={13} y={13} w={26} /><Words x={43} y={14} size={8} fill={TEAL}>1</Words><path d="M13 24.5h14" stroke={INK} opacity="0.4" /><Words x={14.5} y={32} size={6} fill={TEAL}>1</Words><Bar x={18} y={28} w={24} h={2} opacity={0.4} /></>),
  bibliography: slide([9, 16, 23].map(y => <g key={y}><Bar x={12} y={y} w={38} h={2.4} /><Bar x={17} y={y + 3.6} w={26} h={2.4} opacity={0.3} /></g>)),
  picture: slide(<Hills x={13} y={9} w={38} h={22} />),
  drawing: slide(<><circle cx="21" cy="17" r="6" fill={TEAL} /><path d="M29 19c5-6 9 6 15 0" fill="none" stroke={INK} stroke-width="2" stroke-linecap="round" /><Pen x={41} y={30} /></>),
  video: dark(<Play r={9} />),
  qrcode: slide(<Qr x={22} y={10} size={20} />),
  poll: slide(<>{[[10, 28], [17, 16], [24, 22]].map(([y, w], i) => <g key={y}><rect x="13" y={y} width="38" height="5" rx="1.5" fill={INK} opacity="0.12" /><rect x="13" y={y} width={w} height="5" rx="1.5" fill={i ? GREY : TEAL} /></g>)}</>),
  scale: slide(<><path d="M14 22h36" stroke={INK} opacity="0.4" stroke-width="2" />{[14, 23, 32, 41, 50].map((x, i) => <circle key={x} cx={x} cy="22" r={i === 3 ? 4.5 : 2.6} fill={i === 3 ? TEAL : GREY} />)}</>),
  numeric: slide(<Words y={27} size={19} fill={TEAL}>42</Words>),
  wordcloud: slide(<><Words x={31} y={24} size={13} fill={TEAL}>beans</Words><Words x={22} y={13} size={6}>soil</Words><Words x={43} y={32} size={7}>rain</Words><Words x={45} y={13} size={5} fill={GREY}>sun</Words><Words x={20} y={32} size={5} fill={GREY}>pods</Words></>),
  question: slide(<><path d="M15 10h22a2.5 2.5 0 0 1 2.5 2.5v5A2.5 2.5 0 0 1 37 20H23l-5 4v-4h-3a2.5 2.5 0 0 1-2.5-2.5v-5A2.5 2.5 0 0 1 15 10z" fill={TEAL} /><path d="M33 23h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H33a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z" fill={GREY} /></>),
  pinpoint: slide(<><Hills x={13} y={9} w={38} h={22} /><circle cx="33" cy="19" r="5" fill="none" stroke={RED} stroke-width="2" /><circle cx="33" cy="19" r="1.6" fill={RED} /></>),
  join: <Drawing><Sheet w={30} /><Qr x={15} y={12} size={16} /><Phone x={42} /></Drawing>,
  own: slide(<><path d="M20 12h9a3.5 3.5 0 1 1 6 0h9v7a3.5 3.5 0 1 0 0 6v5H20z" fill={TEAL} /></>),

  // ─── Code to join, or a page ───
  qrPage: <Drawing><Qr x={5} y={11} size={18} /><rect x="30" y="8" width="29" height="24" rx="3" fill={PAPER} /><rect x="30" y="8" width="29" height="6" rx="3" fill={TEAL} /><Bar x={34} y={18} w={20} /><Bar x={34} y={24} w={14} /></Drawing>,
  qrJoin: <Drawing><Qr x={7} y={11} size={18} /><Phone x={36}>{[0, 1, 2].map(i => <rect key={i} x="3.5" y={6 + i * 7.6} width="11" height="6" rx="1.5" fill={TEAL} />)}</Phone></Drawing>,
  qrFollow: <Drawing><Qr x={7} y={11} size={18} /><Phone x={36}><rect x="3" y="7" width="12" height="8" fill={TEAL} /><Bar x={3} y={19} w={11} h={2} /><Bar x={3} y={23} w={8} h={2} /></Phone></Drawing>,

  // ─── Videos and pictures ───
  playPress: dark(<Play r={9} />),
  playAuto: dark(<><path d="M25 12v16l14-8z" fill={LIGHT} /><path d="M13 31h26" stroke={LIGHT} stroke-width="2" /><path d="M39 31h12" stroke="#fff" opacity="0.3" stroke-width="2" /></>),
  fitCover: <Drawing><Sheet /><Hills x={8} y={4} w={48} h={32} /></Drawing>,
  fitContain: <Drawing><Sheet /><Hills x={20} y={8} w={24} h={24} /></Drawing>,

  // ─── Phones ───
  answersFull: answers(null), answersLetters: answers('ABC'), answersNumbers: answers('123'),

  // ─── The slide and the talk ───
  size100: slide(<><Bar x={13} y={9} w={28} h={6} opacity={0.85} /><Bar x={13} y={20} w={36} h={4} /><Bar x={13} y={27} w={29} h={4} /></>),
  size90: slide(<><Bar x={13} y={9} w={25} h={5} opacity={0.85} />{[18, 23.5, 29].map((y, i) => <Bar key={y} x={13} y={y} w={[33, 27, 30][i]} h={3.2} />)}</>),
  size80: slide(<><Bar x={13} y={9} w={21} h={4} opacity={0.85} />{[16, 20.5, 25, 29.5].map((y, i) => <Bar key={y} x={13} y={y} w={[34, 28, 31, 22][i]} h={2.5} />)}</>),
  size70: slide(<><Bar x={13} y={8} w={17} h={3.2} opacity={0.85} />{[14, 17.8, 21.6, 25.4, 29.2].map((y, i) => <Bar key={y} x={13} y={y} w={[36, 29, 33, 31, 24][i]} h={2} />)}</>),
  zoomOn: slide(<><Hills x={13} y={9} w={16} h={12} /><Lines x={13} y={25} widths={[14]} /><circle cx="39" cy="18" r="8.5" fill="#fff" stroke={TEAL} stroke-width="2.4" /><path d="m45 24.5 6 6" stroke={TEAL} stroke-width="3" stroke-linecap="round" /><path d="M39 14.5v7m-3.5-3.5h7" stroke={TEAL} stroke-width="2" /></>),
  zoomMarked: slide(<><Title /><rect x="12" y="17" width="18" height="13" fill="none" stroke={TEAL} stroke-width="1.6" stroke-dasharray="3 2" /><rect x="34" y="17" width="17" height="13" fill={INK} opacity="0.15" /><Words x={21} y={27} size={9} fill={TEAL}>1</Words></>),
  zoomOff: slide(<><Title /><Lines y={18} widths={[34, 28]} /><path d="M46 26l6 6m0-6-6 6" stroke={RED} stroke-width="2" stroke-linecap="round" /></>),
  asTalk: <Drawing><Sheet x={16} y={3} w={42} h={27} opacity={0.3} /><Sheet x={11} y={6} w={42} h={27} opacity={0.55} /><Sheet x={6} y={9} w={42} h={27} /><Title x={11} y={14} w={20} /><Lines x={11} y={23} widths={[28, 22]} /></Drawing>,
  placeTitle: places(true, false), placeSlides: places(false, true), placeAll: places(true, true), placeNone: places(false, false),
  wide: shape(16, 9), classic: shape(4, 3), laptop: shape(16, 10), square: shape(1, 1), upright: shape(9, 16),
  ownShape: <Drawing><rect x="12" y="8" width="40" height="24" rx="3" fill="none" stroke={PAPER} stroke-width="1.6" stroke-dasharray="4 3" /><path d="M20 20h24m-20-3-4 3 4 3m16-6 4 3-4 3" stroke={LIGHT} fill="none" stroke-width="1.8" /></Drawing>,

  // ─── What a layout's frame shows at the top and bottom ───
  frameStandard: slide(<><Bar x={12} y={8} w={12} h={2} /><Bar x={12} y={18} w={26} /><Bar x={12} y={23} w={20} /><Bar x={46} y={31} w={6} h={2} /></>),
  frameTitle: slide(<><Bar x={12} y={8} w={12} h={2} /><Bar x={12} y={18} w={34} h={5} opacity={0.85} /><Bar x={12} y={31} w={18} h={2} /></>),
  frameChapter: slide(<><Bar x={12} y={8} w={12} h={2} /><Bar x={42} y={8} w={10} h={2} fill={TEAL} opacity={1} /><Bar x={12} y={18} w={26} h={5} opacity={0.85} /><Bar x={46} y={31} w={6} h={2} /></>),
  frameNone: slide(<><Bar x={12} y={16} w={30} /><Bar x={12} y={21} w={24} /></>),

  // ─── Light or dark ───
  lookLight: slide(<><Title /><Lines /></>), lookDark: dark(<><Bar x={13} y={9} w={24} h={4} fill={PAPER} opacity={0.9} /><Bar x={13} y={18} w={34} fill={PAPER} /><Bar x={13} y={23} w={28} fill={PAPER} /></>),

  // ─── Parts of a diagram ───
  shapeBox: slide(<rect x="19" y="12" width="26" height="16" rx="1" fill={TEAL} />), shapeRound: slide(<rect x="19" y="12" width="26" height="16" rx="7" fill={TEAL} />),
  shapeEllipse: slide(<ellipse cx="32" cy="20" rx="14" ry="9" fill={TEAL} />), shapeDiamond: slide(<path d="M32 9 47 20 32 31 17 20z" fill={TEAL} />), shapeText: slide(<Words y={25} size={13} fill={TEAL}>Aa</Words>),

  // ─── Boxes ───
  note: boxed('#2563eb', 'i'), tip: boxed('#15803d', '✓'), important: boxed('#7c3aed', '!'), warning: boxed('#b45309', '!'), caution: boxed('#b91c1c', '×'),
  definition: boxed('#4f46e5', '≔'), lemma: boxed('#4f46e5', 'L'), corollary: boxed('#4f46e5', '⇒'), proof: boxed('#4f46e5', '□'), example: boxed('#0d9488', 'e'), remark: boxed('#57534e', '…'),

  // ─── Charts, by the id of their dataview ───
  dumbbell: slide([[12, 16, 40], [20, 22, 46], [28, 14, 32]].map(([y, a, b]) => <g key={y}><path d={`M${a} ${y}h${b - a}`} stroke={GREY} stroke-width="2" /><circle cx={a} cy={y} r="2.8" fill={GREY} /><circle cx={b} cy={y} r="2.8" fill={TEAL} /></g>)),
  heatmap: slide([0, 1, 2].flatMap(row => [0, 1, 2, 3, 4].map(column => <rect key={`${row}${column}`} x={13 + column * 7.8} y={9 + row * 7.6} width="6.8" height="6.6" fill={TEAL} opacity={[[0.2, 0.5, 0.9, 0.4, 0.2], [0.4, 1, 0.6, 0.3, 0.7], [0.15, 0.35, 0.5, 0.8, 1]][row][column]} />))),
  scatter: slide([[16, 27], [21, 23], [25, 26], [29, 19], [34, 21], [38, 15], [43, 17], [47, 11]].map(([x, y], i) => <circle key={x} cx={x} cy={y} r="2.3" fill={i % 3 ? TEAL : GREY} />)),
  dataview: slide(<><path d="M13 30V10m0 20h38" stroke={INK} opacity="0.5" stroke-width="1.6" /><circle cx="24" cy="22" r="4" fill={TEAL} /><rect x="33" y="14" width="7" height="13" fill={GREY} /></>),
}
Object.assign(pictures, { bar: pictures.chart, line: pictures.linechart, stat: pictures.figures, table: pictures.numbers })

