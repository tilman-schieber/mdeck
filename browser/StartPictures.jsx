// The choices of how to start a talk (DeckMenu.jsx) and how to share it
// (ShareMenu.jsx), each with a drawing.
export const Card = ({ picture, title, text, run }) => <button class="start-card" onClick={run}>
  {picture}<span class="start-words"><span class="start-title">{title}</span><span class="muted">{text}</span></span>
</button>

const Drawing = ({ children }) => <svg class="start-drawing" viewBox="0 0 160 84" aria-hidden="true">{children}</svg>
const TEAL = '#0d9488', PAPER = '#f4f1e8', INK = '#1b1a17', POWERPOINT = '#c2410c'
const Bars = ({ x, y, widths, fill = INK }) => widths.map((width, i) => <rect key={i} x={x} y={y + i * 9} width={width} height="4" rx="2" fill={fill} opacity="0.55" />)
// A sheet with a folded corner.
const Sheet = ({ x, fill = PAPER, children }) => <g transform={`translate(${x} 10)`}><path d="M5 0h29l14 14v45a5 5 0 0 1-5 5H5a5 5 0 0 1-5-5V5a5 5 0 0 1 5-5z" fill={fill} /><path d="M34 0l14 14H38a4 4 0 0 1-4-4z" fill={INK} opacity="0.25" />{children}</g>
const Arrow = () => <path d="M69 42h18m-6-6 6 6-6 6" fill="none" stroke="#a8a8a8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />

export const NewPicture = () => <Drawing>
  <rect x="43" y="6" width="90" height="54" rx="5" fill={PAPER} opacity="0.25" />
  <rect x="35" y="14" width="90" height="54" rx="5" fill={PAPER} />
  <rect x="45" y="25" width="44" height="7" rx="3.5" fill={INK} opacity="0.8" />
  <Bars x={45} y={40} widths={[32, 24]} />
  <circle cx="121" cy="62" r="14" fill={TEAL} /><path d="M121 55v14m-7-7h14" stroke="#fff" stroke-width="3" stroke-linecap="round" />
</Drawing>

export const PowerPointPicture = () => <Drawing>
  <Sheet x={12}><rect x="8" y="22" width="32" height="32" rx="4" fill={POWERPOINT} /><path d="M19 47V29h6a5.5 5.5 0 0 1 0 11h-6" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" /></Sheet>
  <Arrow />
  <rect x="96" y="25" width="56" height="35" rx="4" fill={PAPER} />
  <rect x="102" y="31" width="26" height="5" rx="2.5" fill={INK} opacity="0.8" />
  <Bars x={102} y={42} widths={[16, 12]} />
  <path d="M130 54v-7m7 7V41m7 13V36" stroke={TEAL} stroke-width="5" />
</Drawing>

export const FilePicture = () => <Drawing>
  <Sheet x={56}><rect x="6" y="22" width="36" height="24" rx="3" fill={TEAL} /><path d="M14 28v12m6-12v12m-9-8h12m-12 4h12" stroke={PAPER} stroke-width="2.4" stroke-linecap="round" /><path d="M29 32h8m-8 5h5" stroke={PAPER} stroke-width="2.4" stroke-linecap="round" /><rect x="6" y="52" width="22" height="4" rx="2" fill={INK} opacity="0.55" /></Sheet>
</Drawing>

export const FolderPicture = () => <Drawing>
  <path d="M36 18a5 5 0 0 1 5-5h24l8 9h46a5 5 0 0 1 5 5v42a5 5 0 0 1-5 5H41a5 5 0 0 1-5-5z" fill="#0f766e" />
  <rect x="48" y="20" width="64" height="40" rx="3" fill={PAPER} />
  <Bars x={56} y={27} widths={[36, 24]} />
  <path d="M36 40h88v29a5 5 0 0 1-5 5H41a5 5 0 0 1-5-5z" fill="#14b8a6" />
  <path d="m52 51 7 6-7 6m12 0h12" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
</Drawing>

export const SendPicture = () => <Drawing>
  <rect x="28" y="16" width="76" height="52" rx="5" fill={PAPER} />
  <path d="m30 20 36 27 36-27" fill="none" stroke={INK} stroke-opacity="0.55" stroke-width="3" stroke-linejoin="round" />
  <circle cx="116" cy="56" r="15" fill={TEAL} /><path d="M108 56h15m-6-6 6 6-6 6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
</Drawing>

export const PdfPicture = () => <Drawing>
  <Sheet x={56}><rect x="-8" y="26" width="42" height="20" rx="3" fill={POWERPOINT} /><text x="13" y="41" text-anchor="middle" font-size="13" font-weight="700" fill="#fff">PDF</text><rect x="8" y="52" width="26" height="4" rx="2" fill={INK} opacity="0.55" /></Sheet>
</Drawing>

export const LinkPicture = () => <Drawing>
  <rect x="26" y="14" width="108" height="56" rx="5" fill={PAPER} /><path d="M26 28V19a5 5 0 0 1 5-5h98a5 5 0 0 1 5 5v9z" fill={TEAL} />
  <circle cx="34" cy="21" r="2" fill="#fff" /><circle cx="41" cy="21" r="2" fill="#fff" /><rect x="50" y="18" width="76" height="6" rx="3" fill="#fff" opacity="0.8" />
  <path d="M76 53l8-8m-11 3-5 5a6 6 0 0 0 8 8l5-5m-2-13 5-5a6 6 0 0 1 8 8l-5 5" fill="none" stroke={INK} stroke-opacity="0.8" stroke-width="3.2" stroke-linecap="round" />
</Drawing>
