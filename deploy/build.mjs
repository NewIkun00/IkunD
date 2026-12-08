import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const commands = [
  ['install', '--frozen-lockfile'],
  ['run', '--filter', '@open-pencil/html-engine', 'build:wasm'],
  ['run', 'build:packages'],
  ['run', 'build:cloud'],
  ['build', 'deploy/windows/backup.source.mjs', '--target=node', '--outfile=deploy/windows/backup.mjs'],
  ['run', '--filter', '@open-pencil/cloud', 'build:standalone'],
  [
    'build',
    'deploy/windows/init-storage.source.mjs',
    '--target=node',
    '--outfile=deploy/windows/init-storage.mjs'
  ]
]
for (const args of commands) {
  console.log('bun ' + args.join(' '))
  const result = spawnSync('bun', args, { cwd: root, stdio: 'inherit', shell: false })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
console.log('IkunD frontend: dist-cloud/; backend: packages/cloud/dist-standalone/')
