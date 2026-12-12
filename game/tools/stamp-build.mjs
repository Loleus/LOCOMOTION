#!/usr/bin/env node
/** Bump the build identity in one place and mirror it to public/build.json.
 *
 *  `game/src/game/build.ts` holds BUILD_ID and `game/public/build.json` holds
 *  the value the server reports; main.tsx force-reloads a stale tab when the
 *  two differ.  They are only useful if they actually change on every release,
 *  and by hand they drifted: the stamp said 50i29 for six sessions while
 *  STATUS.md was already at 50i35, so the browser had no way to notice the
 *  update and the self-heal never fired.
 *
 *  Usage: node tools/stamp-build.mjs [id]
 *         (no argument = read the newest marker from tools/STATUS.md)
 */
import {readFileSync, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..')

function latestSession() {
  const status = readFileSync(join(root, 'tools/STATUS.md'), 'utf8')
  const found = [...status.matchAll(/\b(5\d+i\d+)\b/g)].map(m => m[1])
  if (found.length === 0) throw new Error('no 5xiNN marker in tools/STATUS.md')
  // Compare numerically: 50i35 > 50i9.
  const rank = s => {
    const [, major, minor] = s.match(/(\d+)i(\d+)/)
    return Number(major) * 10000 + Number(minor)
  }
  found.sort((a, b) => rank(a) - rank(b))
  return found[found.length - 1]
}

const id = process.argv[2] ?? latestSession()
if (!/^\d+i\d+$/.test(id)) throw new Error(`bad build id: ${id}`)

const buildTs = join(root, 'game/src/game/build.ts')
const jsonPath = join(root, 'game/public/build.json')

const tsSource = readFileSync(buildTs, 'utf8')
const updated = tsSource.replace(/export const BUILD_ID = '[^']*'/,
  `export const BUILD_ID = '${id}'`)
if (updated === tsSource && !tsSource.includes(`'${id}'`)) {
  throw new Error('BUILD_ID line not found in game/src/game/build.ts')
}
writeFileSync(buildTs, updated)

writeFileSync(jsonPath, `{ "v": "${id}" }\n`)

console.log(`build stamp: ${id} (build.ts + public/build.json)`)
