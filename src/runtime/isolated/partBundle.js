// The code of a part as its frame gets it: every module it needs, with what
// each import stands for, so that the frame asks for nothing (frame.jsx).
// Compiled here, because the frame has no way to fetch a compiler.

/** One file of code, written against Preact, as a module of a bundle. */
export async function compilePart(source, { file = 'part.jsx', url = '' } = {}) {
  const { transform } = await import('sucrase')
  return transform(source.replaceAll('import.meta.url', JSON.stringify(url)), { transforms: ['jsx', 'imports'], jsxRuntime: 'automatic', jsxImportSource: 'preact', production: true, disableESTransforms: true, filePath: file }).code
}

/** The bundle of a single file that imports only what mdeck gives: { entry, bundle }. */
export async function singlePart(name, source) {
  const entry = `${name}.jsx`
  try { return { entry, bundle: { [entry]: { code: await compilePart(source, { file: entry }), imports: {} } } } } catch (error) { throw new Error(`The code has a mistake: ${error.message}`) }
}

export const importsOf = code => [...code.matchAll(/\brequire\s*\(\s*(["'])([^"'\n]+)\1\s*\)/g)].map(([, , name]) => name)
