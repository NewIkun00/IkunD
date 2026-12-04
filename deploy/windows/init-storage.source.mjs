import { readFile } from 'node:fs/promises'

import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  PutBucketCorsCommand
} from '@aws-sdk/client-s3'
const secrets = JSON.parse(
  await readFile(new URL('./secrets/service-secrets.json', import.meta.url), 'utf8')
)
const client = new S3Client({
  endpoint: 'http://127.0.0.1:8333',
  region: 'us-east-1',
  forcePathStyle: true,
  credentials: { accessKeyId: secrets.s3AccessKey, secretAccessKey: secrets.s3Secret }
})
let lastError
for (let attempt = 0; attempt < 20; attempt++) {
  try {
    for (const bucket of ['openpencil']) {
      try {
        await client.send(new HeadBucketCommand({ Bucket: bucket }))
      } catch (error) {
        if (error.$metadata?.httpStatusCode !== 404 && error.name !== 'NotFound') throw error
        await client.send(new CreateBucketCommand({ Bucket: bucket }))
      }
      await client.send(
        new PutBucketCorsCommand({
          Bucket: bucket,
          CORSConfiguration: {
            CORSRules: [
              {
                AllowedOrigins: [
                  'http://127.0.0.1:18787',
                  'http://127.0.0.1:4173',
                  'http://localhost:18787',
                  'http://localhost:4173'
                ],
                AllowedMethods: ['GET', 'PUT', 'HEAD', 'POST', 'DELETE'],
                AllowedHeaders: ['*'],
                ExposeHeaders: ['ETag', 'Content-Length', 'Content-Range', 'x-amz-meta-sha256'],
                MaxAgeSeconds: 300
              }
            ]
          }
        })
      )
    }
    console.log('Object storage buckets and local CORS are ready')
    client.destroy()
    process.exit(0)
  } catch (error) {
    lastError = error
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
}
client.destroy()
console.error('Object storage setup failed:', lastError?.name ?? 'unknown_error')
process.exitCode = 1
