#!/usr/bin/env node
/* Generates dist/sw.js for ANY vite build output: walks the folder, hashes
   every file into a build version and fills scripts/templates/sw.js with the
   FULL precache list — the game is completely offline after install.
   Run automatically by `npm run build` (and by scripts/build.mjs). */
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TEMPLATE = path.join(ROOT, 'scripts', 'templates', 'sw.js')

async function walk(dir) {
  const out = []
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...(await walk(p)))
    else out.push(p)
  }
  return out
}

const rel = (base, file) => path.relative(base, file).split(path.sep).join('/')

export async function generateSw(distDir, { log = () => {} } = {}) {
  const files = (await walk(distDir)).map((f) => rel(distDir, f)).filter((f) => f !== 'sw.js' && f !== 'pwa-register.js').sort()
  const hash = crypto.createHash('sha256')
  for (const f of files) {
    hash.update(f)
    hash.update(await fs.readFile(path.join(distDir, f)))
  }
  const version = hash.digest('hex').slice(0, 12)
  const template = await fs.readFile(TEMPLATE, 'utf8')
  const sw = template.replace('__BUILD__', version).replace('__PRECACHE__', JSON.stringify(files.map((f) => './' + f)))
  await fs.writeFile(path.join(distDir, 'sw.js'), sw)
  const total = (await Promise.all(files.map((f) => fs.stat(path.join(distDir, f))))).reduce((s, st) => s + st.size, 0)
  log(`  + service worker: cache locobots-${version}, ${files.length} precached files (${(total / 1024 / 1024).toFixed(2)} MB)`)
  return version
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = path.join(ROOT, 'dist')
  await generateSw(dist, { log: console.log })
}
