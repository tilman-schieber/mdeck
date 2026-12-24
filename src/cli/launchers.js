// The files that present a built folder, put beside it (mdeck build --launchers).
import { chmod, writeFile } from 'fs/promises'
import { resolve } from 'path'
import { presenterLaunchers } from '../build/launcherTexts.js'

export async function writePresenterLaunchers(outDir, htmlFilename) {
  for (const [name, text] of Object.entries(presenterLaunchers(htmlFilename))) await writeFile(resolve(outDir, name), text, 'utf-8')
  await chmod(resolve(outDir, 'present.sh'), 0o755)
}
