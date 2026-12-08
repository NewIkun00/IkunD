import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, readFile, writeFile, cp, readdir, lstat } from 'node:fs/promises'
import { resolve, join, relative, isAbsolute } from 'node:path'
import { pipeline } from 'node:stream/promises'

import {
  S3Client,
  ListObjectsV2Command,
  GetObjectCommand,
  PutObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
  GetBucketCorsCommand,
  PutBucketCorsCommand
} from '@aws-sdk/client-s3'

// Run through backup.ps1 for a quiescent snapshot. Never log credentials or signed URLs.
const [mode, backupArg, databaseTarget, bucketTarget] = process.argv.slice(2)
const root = resolve(process.env.IKUND_BACKEND_ROOT || '')
const backup = resolve(backupArg || '')
const bucket = process.env.S3_BUCKET || 'openpencil'
const sourceDB = new URL(process.env.DATABASE_URL)
const client = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION || 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY
  }
})
const sha = () => createHash('sha256')
async function hashFile(path) {
  const hash = sha()
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}
function child(file) {
  const path = resolve(backup, file)
  const rel = relative(backup, path)
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw Error('Invalid backup path')
  return path
}
async function runPg(program, args) {
  await new Promise((done, reject) => {
    const child = spawn(join(root, 'tools/postgres/pgsql/bin', program + '.exe'), args, {
      env: {
        ...process.env,
        PGPASSWORD: sourceDB.password
          ? decodeURIComponent(sourceDB.password)
          : process.env.PGPASSWORD
      },
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true
    })
    // Do not echo connection strings or SQL payloads. The exit code is sufficient here.
    child.stderr.resume()
    child.on('error', reject)
    child.on('exit', (code) =>
      code === 0 ? done() : reject(Error(program + ' failed (' + code + ')'))
    )
  })
}
const pgArgs = [
  '-h',
  sourceDB.hostname,
  '-p',
  sourceDB.port || '5432',
  '-U',
  decodeURIComponent(sourceDB.username)
]
async function objects() {
  const result = []
  let token
  do {
    const page = await client.send(
      new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token })
    )
    for (const item of page.Contents || [])
      result.push({ key: item.Key, size: item.Size, etag: item.ETag })
    if (page.IsTruncated && !page.NextContinuationToken) throw Error('Incomplete object listing')
    token = page.NextContinuationToken
  } while (token)
  return result.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
}
async function inventory(path = backup) {
  const files = []
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const full = join(path, entry.name)
    if (entry.isSymbolicLink()) throw Error('Backup contains symbolic links')
    if (entry.isDirectory()) files.push(...(await inventory(full)))
    else if (entry.isFile() && entry.name !== 'manifest.json') {
      files.push({
        path: relative(backup, full).replaceAll('\\', '/'),
        size: (await lstat(full)).size,
        sha256: await hashFile(full)
      })
    }
  }
  return files
}
async function verify() {
  const manifest = JSON.parse(await readFile(join(backup, 'manifest.json'), 'utf8'))
  if (
    manifest.format !== 'ikund-backup-v1' ||
    !Array.isArray(manifest.files) ||
    !Array.isArray(manifest.objects)
  )
    throw Error('Unsupported manifest')
  const files = await inventory()
  if (files.length !== manifest.files.length) throw Error('Backup file count differs')
  const actual = new Map(files.map((file) => [file.path, file]))
  const seen = new Set()
  for (const file of manifest.files) {
    if (seen.has(file.path)) throw Error('Duplicate manifest file')
    seen.add(file.path)
    child(file.path)
    const found = actual.get(file.path)
    if (!found || found.size !== file.size || found.sha256 !== file.sha256)
      throw Error('Backup checksum mismatch: ' + file.path)
  }
  if (
    !actual.has('database.dump') ||
    !actual.has('config/openpencil-cloud.toml') ||
    !actual.has('secrets/service-secrets.json')
  )
    throw Error('Incomplete database/configuration backup')
  const keys = new Set()
  for (const object of manifest.objects) {
    if (
      typeof object.key !== 'string' ||
      keys.has(object.key) ||
      object.file !== 'objects/' + sha().update(object.key).digest('hex')
    )
      throw Error('Invalid object manifest')
    const file = actual.get(object.file)
    if (!file || file.size !== object.size) throw Error('Missing object')
    keys.add(object.key)
  }
  if (files.filter((file) => file.path.startsWith('objects/')).length !== keys.size)
    throw Error('Object inventory differs')
  await runPg('pg_restore', ['--list', child('database.dump')])
  return manifest
}
try {
  if (
    !backupArg ||
    !process.env.IKUND_BACKEND_ROOT ||
    !['backup', 'verify', 'restore'].includes(mode)
  )
    throw Error('Use backup.ps1 / restore.ps1')
  if (mode === 'backup') {
    if (process.env.IKUND_WRITES_STOPPED !== '1')
      throw Error('Stop Cloud writes through backup.ps1 first')
    await mkdir(backup, { recursive: false })
    await mkdir(child('objects'))
    const listed = await objects()
    await runPg('pg_dump', [
      ...pgArgs,
      '-d',
      decodeURIComponent(sourceDB.pathname.slice(1)),
      '-Fc',
      '-f',
      child('database.dump')
    ])
    const exported = []
    for (const item of listed) {
      const file = 'objects/' + sha().update(item.key).digest('hex')
      const object = await client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: item.key,
          IfMatch: item.etag
        })
      )
      if (!object.Body || object.ContentLength !== item.size)
        throw Error('Object changed during backup')
      await pipeline(object.Body, createWriteStream(child(file), { flags: 'wx' }))
      exported.push({
        key: item.key,
        size: item.size,
        file,
        contentType: object.ContentType,
        metadata: object.Metadata
      })
    }
    // Immutable objects referenced by the dump must remain stable across the whole export.
    if (JSON.stringify(listed) !== JSON.stringify(await objects()))
      throw Error('Storage changed during backup; snapshot was not marked complete')
    let cors = null
    try {
      cors = (await client.send(new GetBucketCorsCommand({ Bucket: bucket }))).CORSRules || null
    } catch (error) {
      if (error.name !== 'NoSuchCORSConfiguration') throw error
    }
    await cp(join(root, 'config'), child('config'), {
      recursive: true,
      errorOnExist: true
    })
    await cp(join(root, 'secrets'), child('secrets'), {
      recursive: true,
      errorOnExist: true
    })
    const manifest = {
      format: 'ikund-backup-v1',
      createdAt: new Date().toISOString(),
      database: decodeURIComponent(sourceDB.pathname.slice(1)),
      bucket,
      objects: exported,
      cors,
      files: await inventory(),
      note: 'Cloud writes stopped; logical PostgreSQL dump + complete S3 objects. Secrets included; keep private.'
    }
    await writeFile(join(backup, 'manifest.json'), JSON.stringify(manifest, null, 2), {
      flag: 'wx'
    })
    await verify()
    console.log(
      JSON.stringify({
        complete: true,
        backup,
        objects: exported.length,
        files: manifest.files.length
      })
    )
  } else if (mode === 'verify') {
    const manifest = await verify()
    console.log(
      JSON.stringify({
        verified: true,
        objects: manifest.objects.length,
        files: manifest.files.length
      })
    )
  } else {
    const manifest = await verify()
    // Non-overwriting restore only. Distinct names are also required for isolated drills.
    if (
      !/^[a-z][a-z0-9_]{2,62}$/.test(databaseTarget || '') ||
      databaseTarget === manifest.database ||
      databaseTarget === sourceDB.pathname.slice(1)
    )
      throw Error('Choose a new, distinct database name')
    if (
      !/^[a-z][a-z0-9-]{2,62}$/.test(bucketTarget || '') ||
      bucketTarget === manifest.bucket ||
      bucketTarget === bucket
    )
      throw Error('Choose a new, distinct bucket name')
    let exists = false
    try {
      await client.send(new HeadBucketCommand({ Bucket: bucketTarget }))
      exists = true
    } catch (error) {
      if (error.$metadata?.httpStatusCode !== 404) throw error
    }
    if (exists) throw Error('Target bucket already exists; nothing overwritten')
    // createdb refuses an existing database, including an empty one.
    await runPg('createdb', [...pgArgs, databaseTarget])
    await client.send(new CreateBucketCommand({ Bucket: bucketTarget }))
    for (const object of manifest.objects) {
      const expected = manifest.files.find((file) => file.path === object.file)
      await client.send(
        new PutObjectCommand({
          Bucket: bucketTarget,
          Key: object.key,
          Body: createReadStream(child(object.file)),
          ContentLength: object.size,
          ContentType: object.contentType,
          Metadata: object.metadata
        })
      )
      const downloaded = await client.send(
        new GetObjectCommand({ Bucket: bucketTarget, Key: object.key })
      )
      const digest = sha()
      for await (const chunk of downloaded.Body) digest.update(chunk)
      if (digest.digest('hex') !== expected.sha256) throw Error('Restored object checksum mismatch')
    }
    if (manifest.cors)
      await client.send(
        new PutBucketCorsCommand({
          Bucket: bucketTarget,
          CORSConfiguration: { CORSRules: manifest.cors }
        })
      )
    await runPg('pg_restore', [
      ...pgArgs,
      '-d',
      databaseTarget,
      '--single-transaction',
      '--no-owner',
      '--no-privileges',
      child('database.dump')
    ])
    console.log(
      JSON.stringify({
        restored: true,
        database: databaseTarget,
        bucket: bucketTarget,
        objects: manifest.objects.length
      })
    )
    console.log(
      'Point an isolated Cloud instance at these targets. Configuration/secrets remain in the backup; live configuration was not changed.'
    )
  }
} catch (error) {
  // SDK errors can contain endpoint details; print only an error name and our own safe messages.
  console.error(error?.$metadata ? 'Object storage operation failed: ' + error.name : error.message)
  process.exitCode = 1
} finally {
  client.destroy()
}
