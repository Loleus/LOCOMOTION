import assert from 'node:assert/strict'
import {readdirSync, readFileSync, statSync} from 'node:fs'
import {join} from 'node:path'

// The product must never depend on the research tooling.  The emulator,
// the oracles and the audits live in ../tools and test/ only; the game
// itself is a plain TypeScript engine that knows nothing about a 6502.
//
// This guards the rule the maintainer stated: the remake must stay smooth
// and self-contained, and anyone who wants the emulator can run it
// separately from tools/.

const FORBIDDEN = [
  'emu6502',
  'c64_core_oracle',
  'c64_route_oracle',
  'c64_startup_order',
  'child_process',
  'spawnSync',
]

function walk(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out.push(...walk(path))
    else if (/\.(ts|tsx)$/.test(name)) out.push(path)
  }
  return out
}

const files = walk('src')
assert.ok(files.length > 10, `only ${files.length} source files walked`)

let checked = 0
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  for (const needle of FORBIDDEN) {
    // The single allowed mention is the comment in Engine.ts that
    // explains the decimal counter; a bare word in prose is not a
    // dependency.  Imports and require() calls are.
    const line = text.split('\n').find(l => l.includes(needle))
    if (!line) continue
    const isImport = /import|require\(|from\s+['"]/.test(line)
    assert.ok(!isImport,
      `${file} imports the research tooling: ${line.trim()}`)
  }
  checked++
}

// tools/ must stay out of the TypeScript build.
const tsconfig = readFileSync('tsconfig.json', 'utf8')
assert.match(tsconfig, /"exclude":\s*\[[^\]]*"tools"/,
  'tsconfig.json no longer excludes tools/')

// The game loop must keep the frame-locked recovery that trades turbo
// pace for smoothness on a slow machine, and the interpolation alpha.
const loop = readFileSync('src/game/useGameLoop.ts', 'utf8')
for (const needle of ['speedMultiplier', 'tickN < 8', 'alpha']) {
  assert.ok(loop.includes(needle),
    `useGameLoop.ts lost ${needle}: the loop would stop pacing smoothly`)
}

console.log(`product is self-contained: ${checked} source files, no research tooling, ` +
  `tools/ excluded from the build, turbo paced smoothly`)
