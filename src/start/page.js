// The start page in the browser (server.js serves it).
const $ = id => document.getElementById(id)

const request = (path, body) => body ? send(path, 'application/json', JSON.stringify(body)) : answer(fetch(path))
const send = (path, type, body) => answer(fetch(path, { method: 'POST', headers: { 'Content-Type': type }, body }))

async function answer(reply) {
  const response = await reply
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`)
  return data
}

function fail(error) {
  $('error').textContent = error instanceof TypeError ? 'mdeck has stopped. Start it again in the terminal.' : error.message
  $('error').hidden = false
}

// Keeps the page still while a talk is made; `make` ends by leaving the page.
async function busy(make) {
  const buttons = document.querySelectorAll('button')
  $('error').hidden = true
  for (const button of buttons) button.disabled = true
  try { await make() }
  catch (error) { fail(error); for (const button of buttons) button.disabled = false }
}

const choose = body => busy(async () => { location.replace((await request('/start', body)).url) })

const MAX_BYTES = 512 * 1024 * 1024

const isDeck = file => /\.(mdeck|zip)$/i.test(file.name)
// Shows one section alone, or all as they were.
const only = id => { for (const section of document.querySelectorAll('section')) section.hidden = id ? section.id !== id : ['done', 'code'].includes(section.id) || (section.id === 'open' && !$('talks').children.length) }
let asked = null

const importFile = (file, trusted = false) => busy(async () => {
  if (file.size > MAX_BYTES) throw new Error(`This file is larger than 512 MB.${isDeck(file) ? '' : ' In PowerPoint, File, then Compress Pictures makes it smaller.'}`)
  $('pptx').textContent = 'Reading the slides…'
  try {
    const { url, slides, left, code } = await send(`/import?name=${encodeURIComponent(file.name)}${trusted ? '&trusted' : ''}`, 'application/octet-stream', file)
    if (!url && code) {
      asked = file
      only('code')
      for (const button of document.querySelectorAll('button')) button.disabled = false
      return $('code-title').focus()
    }
    // The editor looks for slides that are too full (App.jsx).
    const target = isDeck(file) ? url : `${url}${url.includes('?') ? '&' : '?'}imported`
    if (!left.length) return location.replace(target)
    // What needs a look is shown before the editor takes this page's place.
    only('done')
    if (isDeck(file)) $('done-text').textContent = 'Have a look at this:'
    $('done-title').textContent = `Your talk is ready, with ${slides} ${slides === 1 ? 'slide' : 'slides'}`
    $('left').append(...left.map(line => { const li = document.createElement('li'); li.textContent = line; return li }))
    $('edit').href = target
    $('done-title').focus()
  } finally { $('pptx').textContent = 'Choose a file' }
})

$('trust').addEventListener('click', () => importFile(asked, true))
$('distrust').addEventListener('click', () => { asked = null; only(null) })
$('pptx').addEventListener('click', () => $('pptx-file').click())
$('pptx-file').addEventListener('change', event => { const [file] = event.target.files; event.target.value = ''; if (file) importFile(file) })
const dropping = event => event.dataTransfer?.types.includes('Files') && $('done').hidden && $('code').hidden && !$('pptx').disabled
addEventListener('dragover', event => { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); document.body.classList.toggle('is-dropping', Boolean(dropping(event))) })
addEventListener('dragleave', event => { if (!event.relatedTarget) document.body.classList.remove('is-dropping') })
addEventListener('drop', event => {
  document.body.classList.remove('is-dropping')
  if (!event.dataTransfer?.files.length) return
  event.preventDefault()
  if (dropping(event)) importFile(event.dataTransfer.files[0])
})

function item(title, text, body) {
  const li = document.createElement('li'), button = document.createElement('button'), strong = document.createElement('strong')
  strong.textContent = title
  button.append(strong, text)
  button.addEventListener('click', () => choose(body))
  li.append(button)
  return li
}

$('new').addEventListener('submit', event => {
  event.preventDefault()
  const form = new FormData(event.currentTarget)
  choose({ action: 'new', title: form.get('title'), author: form.get('author'), outline: form.get('outline') })
})

try {
  const { folder, talks, examples } = await request('/talks')
  $('folder').textContent = folder
  $('open').hidden = !talks.length
  $('talks').append(...talks.map(talk => item(talk.title, `${talk.file} · ${talk.slides} ${talk.slides === 1 ? 'slide' : 'slides'}`, { action: 'open', file: talk.file })))
  $('examples').append(...examples.map(example => item(example.title, example.description, { action: 'example', id: example.id })))
} catch (error) { fail(error) }
