// Regenerates the precache list and cache version in sw.js.
// Run after adding, removing or changing files: node tools/build-sw.mjs
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const skip = new Set(['.git', '.github', 'tests', 'tools', 'node_modules', 'sw.js', 'README.md'])

async function walk(dir) {
  const out = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (skip.has(entry.name) || entry.name.startsWith('.')) continue
    const path = join(dir, entry.name)
    out.push(...(entry.isDirectory() ? await walk(path) : [path]))
  }
  return out
}

const files = (await walk(root)).map(p => relative(root, p).split(sep).join('/')).sort()
const hash = createHash('sha256')
for (const file of files) hash.update(file).update(await readFile(join(root, file)))
const version = hash.digest('hex').slice(0, 12)

const swPath = join(root, 'sw.js')
const sw = await readFile(swPath, 'utf8')
const list = ['./', ...files.filter(f => f !== 'index.html')].map(f => `  '${f}',`).join('\n')
const next = sw
  .replace(/const VERSION = '.*?'/, `const VERSION = '${version}'`)
  .replace(/const PRECACHE = \[[\s\S]*?\n\]/, `const PRECACHE = [\n${list}\n]`)
await writeFile(swPath, next)
console.log(`sw.js: ${files.length} files, version ${version}`)
