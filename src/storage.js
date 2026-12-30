import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Photo storage: put / get / delete. Objects are never publicly addressable; the app serves them. */
export async function createStorage(config) {
  if (config.storage === 's3') {
    const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = await import('@aws-sdk/client-s3');
    const client = new S3Client({ region: config.s3.region, endpoint: config.s3.endpoint, forcePathStyle: Boolean(config.s3.endpoint) });
    const Bucket = config.s3.bucket;
    return {
      put: (Key, Body, ContentType) => client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType })),
      get: async (Key) => Buffer.from(await (await client.send(new GetObjectCommand({ Bucket, Key }))).Body.transformToByteArray()),
      delete: (Key) => client.send(new DeleteObjectCommand({ Bucket, Key })),
    };
  }
  const root = join(config.dataDir, 'photos');
  await mkdir(root, { recursive: true });
  return {
    put: (key, body) => writeFile(join(root, key), body),
    get: (key) => readFile(join(root, key)),
    delete: (key) => rm(join(root, key), { force: true }),
  };
}
