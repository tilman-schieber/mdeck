// The start page in the browser (server.js serves it).
const $ = id => document.getElementById(id)

async function request(path, body) {
  const response = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`)
  return data
}

function fail(error) {
  $('error').textContent = error instanceof TypeError ? 'mdeck has stopped. Start it again in the terminal.' : error.message
  $('error').hidden = false
}

async function choose(body) {
  const buttons = document.querySelectorAll('button')
  $('error').hidden = true
  for (const button of buttons) button.disabled = true
  try { location.replace((await request('/start', body)).url) }
  catch (error) { fail(error); for (const button of buttons) button.disabled = false }
}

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
