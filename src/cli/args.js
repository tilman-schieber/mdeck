// Parse the entire command before it can start a server or change any files.
const value = 'value', flag = 'flag', optional = 'optional'
const common = { '--port': value, '--no-open': flag }
const output = { '--output': value, '-o': '--output', '--no-drawings': flag, '--no-results': flag }
const commands = {
  new: { max: 0 },
  import: { max: 1 },
  run: { ...common, '--network': flag, '--server': optional, '--no-server': flag, max: 1 },
  rehearse: { ...common, '--network': flag, '--server': optional, '--no-server': flag, max: 1 },
  edit: { ...common, max: 1 },
  design: { ...common, max: 1 },
  themes: { '--local': flag, '--force': flag, '--check': flag, '--output': value, '-o': '--output', max: 4 },
  palettes: { '--local': flag, '--force': flag, max: 4 },
  build: { ...output, '--single-file': flag, '--launchers': flag, '--reader': flag, '--notes': flag, '--no-polls': flag, '--slide': value, max: 1 },
  send: { ...output, '--notes': flag, '--no-polls': flag, '--no-pdf': flag, '--slide': value, max: 1 },
  pdf: { ...output, '--no-polls': flag, '--slide': value, max: 1 },
  pack: { '--output': value, '-o': '--output', max: 1 },
  preview: { ...common, max: 1 },
  check: { '--strict': flag, '--render': flag, max: 1 },
  snapshot: { ...output, '--slide': value, '--dark': flag, '--light': flag, '--sheet': flag, max: 1 },
  list: { '--json': flag, max: 2 },
  starter: { max: 2 },
  docs: { ...common, '--build': flag, '--output': value, '-o': '--output', max: 1 },
  server: { '--port': value, '--host': optional, '--check': optional, '--decks': value, '--editor': value, max: 0 },
  publish: { '--no-drawings': flag, '--no-results': flag, '--slide': value, '--server': value, '--name': value, '--notes': flag, '--no-polls': flag, '--remove': flag, '--replace': flag, max: 1 },
  skill: { '--print': flag, '--install': 'list', '--project': flag, max: 0 },
  results: { '--output': value, '-o': '--output', '--summary': flag, '--json': flag, max: 1 },
}

export function validateServerOrigin(address, option = '--server') {
  let url
  try { url = new URL(address) } catch {}
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error(`${option} needs an http:// or https:// server origin, for example https://slides.example.org`)
}

const MAX_SLIDE = 10000

// Slide numbers from "3", "3,5" or "2-4": in order, each once.
export function parseSlideNumbers(text) {
  const raw = String(text ?? '')
  if (!raw.trim()) return []
  const parts = raw.split(',').map(part => part.trim()).filter(Boolean)
  if (!parts.length) throw new Error(`--slide takes slide numbers such as 3, 3,5 or 2-4, not "${raw}"`)
  const seen = new Set()
  for (const part of parts) {
    const range = /^(\d+)(?:-(\d+))?$/.exec(part)
    if (!range) throw new Error(`--slide takes slide numbers such as 3, 3,5 or 2-4, not "${part}"`)
    const [from, to] = [Number(range[1]), Number(range[2] ?? range[1])]
    if (!from || to < from || to > MAX_SLIDE) throw new Error(`--slide takes slide numbers from 1 to ${MAX_SLIDE}, with the smaller one first: not "${part}"`)
    for (let n = from; n <= to; n++) seen.add(n)
  }
  return [...seen]
}

export function parseArgs(command, argv) {
  const schema = commands[command]
  if (!schema) throw new Error(`Unknown command: "${command}"`)
  const options = {}, positionals = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--') { positionals.push(...argv.slice(i + 1)); break }
    if (!arg.startsWith('-')) { positionals.push(arg); continue }
    const at = arg.indexOf('=')
    let name = at < 0 ? arg : arg.slice(0, at)
    const inline = at < 0 ? undefined : arg.slice(at + 1)
    let type = schema[name]
    if (type?.startsWith('--')) { name = type; type = schema[name] }
    if (!type) throw new Error(`Unknown option for mdeck ${command}: ${name}`)
    if (Object.hasOwn(options, name)) throw new Error(`Option ${name} was given more than once`)
    if (type === flag) {
      if (inline !== undefined) throw new Error(`${name} does not take a value`)
      options[name] = true
    } else if (type === 'list') {
      const items = inline === undefined ? [] : [inline]
      while (argv[i + 1] && !argv[i + 1].startsWith('-')) items.push(argv[++i])
      if (!items.length || items.some(item => !item)) throw new Error(`${name} needs at least one assistant`)
      options[name] = items
    } else {
      let given = inline
      const next = argv[i + 1]
      if (given === undefined && next && !next.startsWith('-') && (type === value || name === '--host' || !/\.(md|mdeck)$/i.test(next))) given = argv[++i]
      if (given === undefined && type === optional) given = null
      else if (!given) throw new Error(`${name} needs a value`)
      options[name] = given
    }
  }
  if (positionals.length > schema.max) throw new Error(`Too many arguments for mdeck ${command}: ${positionals.slice(schema.max).join(' ')}`)
  if (options['--port'] !== undefined) {
    const port = Number(options['--port'])
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Choose a port number between 1 and 65535.')
    options['--port'] = port
  }
  if (typeof options['--server'] === 'string') {
    validateServerOrigin(options['--server'])
  }
  if (command === 'server' && options['--check'] !== undefined) {
    if (options['--port'] !== undefined || options['--host'] !== undefined || options['--editor'] !== undefined) throw new Error('--check tests a running server and starts none: leave out --port, --host and --editor')
    if (typeof options['--check'] === 'string') validateServerOrigin(options['--check'], '--check')
  }
  if (command === 'publish' && options['--replace'] && options['--remove']) throw new Error('Choose --replace or --remove')
  if (command === 'build' && options['--notes'] && !options['--reader']) throw new Error('--notes requires --reader for mdeck build')
  if (command === 'build' && options['--no-polls'] && !options['--reader']) throw new Error('--no-polls requires --reader for mdeck build')
  if (command === 'build' && options['--launchers'] && options['--single-file']) throw new Error('--launchers is only available for folders, not with --single-file.')
  if (command === 'list' && positionals.length === 2 && !['layouts', 'themes', 'palettes', 'dataviews'].includes(positionals[0])) throw new Error('Use mdeck list [layouts|themes|palettes|dataviews] [slides.md]')
  if (command === 'snapshot' && options['--dark'] && options['--light']) throw new Error('Choose --dark or --light')
  if (command === 'skill' && options['--print'] && options['--install']) throw new Error('Choose --print or --install')
  if (command === 'results' && options['--summary'] && options['--json']) throw new Error('Choose --summary (CSV) or --json')
  if (command === 'results' && options['--json'] && /\.csv$/i.test(options['--output'] ?? '')) throw new Error('--json writes JSON: name the file .json, or leave --json out for CSV')
  if (command === 'results' && options['--summary'] && /\.json$/i.test(options['--output'] ?? '')) throw new Error('--summary writes CSV: name the file .csv, or use --json')
  return { options, positionals }
}
