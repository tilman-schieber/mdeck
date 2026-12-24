// mdeck edit: forms and a live preview, saving into the file.
import { resolve } from 'path'
import { BACKUP_DIR } from '../../build/editorPlugin.js'
import { createEditorServer } from '../../build/editorServer.js'
import { atTerminal, openStartPage } from '../startPage.js'
import { present } from './run.js'
import { c, ok, tip } from '../ui.js'

export default async function edit(context) {
  const { hasFlag, hasInput, portOption, requireInput, registryFor, onPort } = context
  if (!hasInput() && atTerminal()) return openStartPage({ editor: true, open: !hasFlag('--no-open'), run: file => present(context, file, { open: false }) })
  const input = requireInput('edit')
  const abs = resolve(input)
  registryFor(input)
  const port = portOption()
  const server = await createEditorServer(abs, { port: port ?? 5173, strictPort: !!port, open: !hasFlag('--no-open') })
  await onPort(port, () => server.listen())
  server.printUrls()
  console.log()
  ok(`Editing ${c.cyan}${abs}${c.reset}`)
  tip(`Changes are saved to the file as you type. Before the first change, a copy goes to ${BACKUP_DIR}/ beside it.\n`)
}
