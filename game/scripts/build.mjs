#!/usr/bin/env node
/*
 * LOCOBOTS build orchestrator (the revolve_dev pattern).
 *
 *   node scripts/build.mjs                 -> all targets
 *   node scripts/build.mjs pwa             -> offline PWA
 *   node scripts/build.mjs poki crazygames -> several platforms
 *
 * Targets:
 *   pwa         multi-file build, FULLY precached by a service worker
 *               (installed = playable forever with zero network), silent
 *               updates applied only in the menu
 *   poki        single HTML file + Poki SDK v2
 *   crazygames  single HTML file + CrazyGames SDK v3
 *   yandex      single HTML file + Yandex Games SDK v2 (/sdk.js)
 *   gryfek      single HTML file, no SDK (no public SDK for developers)
 *   itch        single HTML file, no SDK (itch.io HTML5 embed)
 *
 * Output: builds/<target>/ and builds/<target>.zip (ready to upload).
 * The plain developer build stays `npm run build` (-> dist/ + generated sw.js).
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { ZipArchive } from 'archiver'
import { generateSw } from './gen-sw.mjs'

// woff2 and png are already compressed — recompressing them only burns time
const ALREADY_COMPRESSED = /\.(woff2|png)$/i

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BUILDS = path.join(ROOT, 'builds')

const TARGETS = {
  pwa: { type: 'pwa', title: 'PWA (offline, silent updates)' },
  poki: { type: 'platform', title: 'Poki', sdk: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js' },
  crazygames: { type: 'platform', title: 'CrazyGames', sdk: 'https://sdk.crazygames.com/crazygames-sdk-v3.js' },
  yandex: { type: 'platform', title: 'Yandex Games', sdk: '/sdk.js' },
  gryfek: { type: 'platform', title: 'Gryfek', sdk: null },
  itch: { type: 'platform', title: 'itch.io', sdk: null },
}

// Addresses that may appear in the output without the game loading anything
// from the network: XML namespaces, React's error-decoder links, and the
// credit link (it only opens when the player clicks it). The PWA build
// THROWS when anything outside this whitelist appears — installed, it must
// run with zero network, so nothing may ever interrupt play.
const ALLOWED_URL_PREFIXES = [
  'http://www.w3.org/',
  'https://www.w3.org/',
  'https://react.dev/errors/',
  'https://reactjs.org/',
  'https://loleus.github.io/',
]
const URL_RE = /https?:\/\/[^\s"'`<>)\\]+/g

const log = (msg) => console.log(msg)
const warn = (msg) => console.warn(`  ⚠ ${msg}`)
const fmt = (bytes) => (bytes / 1024 / 1024).toFixed(2) + ' MB'

async function walk(dir) {
  const out = []
  for (const entry of await fsp.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...(await walk(p)))
    else out.push(p)
  }
  return out
}

const rel = (base, file) => path.relative(base, file).split(path.sep).join('/')

async function scanExternalUrls(dir) {
  const hits = new Map()
  for (const file of await walk(dir)) {
    if (!/\.(html|js|css|json|webmanifest|svg)$/.test(file)) continue
    const text = await fsp.readFile(file, 'utf8')
    for (const match of text.matchAll(URL_RE)) {
      const url = match[0]
      if (ALLOWED_URL_PREFIXES.some((p) => url.startsWith(p))) continue
      const list = hits.get(url) ?? []
      list.push(rel(dir, file))
      hits.set(url, list)
    }
  }
  return hits
}

function zip(srcDir, zipPath) {
  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(zipPath)
    const archive = new ZipArchive({ zlib: { level: 9, memLevel: 9 } })
    out.on('close', resolve)
    archive.on('error', reject)
    archive.pipe(out)
    archive.directory(srcDir, false)
    archive.finalize()
  })
}

async function runVite(name, outDir, singlefile) {
  await build({
    configFile: false,
    root: ROOT,
    mode: name, // import.meta.env.MODE -> picks the platform SDK adapter
    base: './',
    logLevel: 'warn',
    plugins: [react(), ...(singlefile ? [viteSingleFile()] : [])],
    build: {
      outDir,
      emptyOutDir: true,
      target: 'es2019',
      chunkSizeWarningLimit: 550,
      assetsInlineLimit: singlefile ? undefined : 0,
    },
  })
}

async function finishPlatform(name, dir, cfg) {
  const indexPath = path.join(dir, 'index.html')
  let html = await fsp.readFile(indexPath, 'utf8')

  if (cfg.sdk) {
    html = html.replace('</head>', `  <script src="${cfg.sdk}"></script>\n  </head>`)
    log(`  + SDK script: ${cfg.sdk}`)
  }
  // platform portals host their own build: no service worker, no manifest install
  await fsp.rm(path.join(dir, 'sw.js'), { force: true })
  await fsp.writeFile(indexPath, html)

  // the game files (gfx, fonts, icons) ship alongside the single HTML file
  const localRefs = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((u) => !/^(https?:|data:|#|\/sdk\.js$)/.test(u))
  if (localRefs.length) warn(`local file references remain: ${localRefs.join(', ')}`)

  const external = await scanExternalUrls(dir)
  for (const [url, files] of external) {
    log(`  i external URL (not loaded automatically): ${url} in ${files.join(', ')}`)
  }

  await zip(dir, path.join(BUILDS, `${name}.zip`))
}

async function finishPWA(dir) {
  // 1. NOTHING may be loaded from the internet — a PWA build with an
  //    unexpected external URL is a bug, not a warning
  const external = await scanExternalUrls(dir)
  if (external.size) {
    const list = [...external].map(([u, f]) => `${u} (${f.join(', ')})`).join('\n  ')
    throw new Error(`PWA build references external URLs - it must be fully local:\n  ${list}`)
  }

  // 2. full precache + version (hash of every file)
  const version = await generateSw(dir, { log })

  // 3. zip the whole folder
  await zip(dir, path.join(BUILDS, 'pwa.zip'))
  return version
}

async function buildTarget(name) {
  const cfg = TARGETS[name]
  const dir = path.join(BUILDS, name)
  const started = Date.now()

  log(`\n▶ ${cfg.title} [${name}]`)
  await runVite(name, dir, cfg.type === 'platform')

  if (cfg.type === 'pwa') await finishPWA(dir)
  else await finishPlatform(name, dir, cfg)

  const zipPath = path.join(BUILDS, `${name}.zip`)
  const zipSize = fs.statSync(zipPath).size
  log(`  ✓ builds/${name}.zip (${fmt(zipSize)}) in ${((Date.now() - started) / 1000).toFixed(1)}s`)
}

const usage = () =>
  console.log(
    [
      'Usage: node scripts/build.mjs <target...>',
      `Targets: ${Object.keys(TARGETS).join(' | ')} | all`,
      'Example: node scripts/build.mjs pwa poki',
    ].join('\n'),
  )

const requested = process.argv.slice(2).filter((a) => !a.startsWith('--'))
if (process.argv.slice(2).includes('--help') || requested.length === 0) {
  usage()
  process.exit(requested.length ? 0 : 1)
}
const names = requested.includes('all') ? Object.keys(TARGETS) : requested

for (const n of names) {
  if (!TARGETS[n]) {
    console.error(`Unknown target "${n}". Available: ${Object.keys(TARGETS).join(', ')}, all`)
    process.exit(1)
  }
}

// Stamp the public JSON and bundled BUILD_ID before every build entrypoint,
// including platform/PWA builds that bypass npm's `prebuild` lifecycle.
const stamp = spawnSync(process.execPath, [path.join(ROOT, 'tools/stamp-build.mjs')], { stdio: 'inherit' })
if (stamp.status !== 0) throw new Error('Stamping build identity failed.')

await fsp.mkdir(BUILDS, { recursive: true })
if (names.length === 1) {
  await buildTarget(names[0])
} else {
  // EVERY target in its own process (woozle-c64): sequential vite builds in
  // one process accumulate memory, and one target's failure must not break
  // the remaining ones
  const self = fileURLToPath(import.meta.url)
  for (const name of names) {
    const run = spawnSync(process.execPath, [self, name], { stdio: 'inherit' })
    if (run.status !== 0) throw new Error(`Building target "${name}" failed.`)
  }
}
log(`\nDone. Upload the ZIP files from builds/ to each platform.`)
