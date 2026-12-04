import { randomBytes } from 'node:crypto'
import { readFile, writeFile, access } from 'node:fs/promises'

const directory = new URL('./', import.meta.url)
const envFile = new URL('.env', directory)
try {
  await access(envFile)
  throw new Error(
    'Existing .env found; preserve it and its matching s3.json. No secrets were replaced.'
  )
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}
const secret = () => randomBytes(32).toString('hex')
const accessKey = 'ikund-' + randomBytes(8).toString('hex')
const s3Secret = secret()
const environment =
  [
    'BETTER_AUTH_SECRET=' + secret(),
    'POSTGRES_PASSWORD=' + secret(),
    'S3_ACCESS_KEY_ID=' + accessKey,
    'S3_SECRET_ACCESS_KEY=' + s3Secret
  ].join('\n') + '\n'
let config = await readFile(
  new URL('../windows/config/openpencil-cloud.toml', import.meta.url),
  'utf8'
)
config = config.replace('host = "127.0.0.1"\nport = 1025', 'host = "mailpit"\nport = 1025')
await writeFile(new URL('openpencil-cloud.toml', directory), config)
await writeFile(
  new URL('s3.json', directory),
  JSON.stringify(
    {
      identities: [
        {
          name: 'ikund',
          credentials: [{ accessKey, secretKey: s3Secret }],
          actions: ['Admin', 'Read', 'Write', 'List', 'Tagging']
        }
      ]
    },
    null,
    2
  ),
  { mode: 0o600 }
)
await writeFile(envFile, environment, { mode: 0o600 })
console.log('Created private Docker settings; no administrator account or password was shipped.')
