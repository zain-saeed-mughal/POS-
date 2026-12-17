/** Bundles the tests and runs them inside Electron's own Node, with the same SQLite build the app uses. */
import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import electron from 'electron'

mkdirSync('.tmp', { recursive: true })
await build({ entryPoints: ['tests/pos.test.ts'], outfile: '.tmp/pos.test.cjs', bundle: true, platform: 'node', format: 'cjs', external: ['better-sqlite3', 'electron'], alias: { '@shared': './src/shared' } })
const r = spawnSync(electron, ['--test-reporter=spec', '.tmp/pos.test.cjs'], { stdio: 'inherit', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
process.exit(r.status ?? 1)
