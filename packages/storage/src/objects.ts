import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';

import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NoSuchKey,
  NotFound,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import type { StorageContext } from './storage-context.js';

const DEFAULT_GET_URL_TTL_SECONDS = 3600;
const DELETE_BATCH_SIZE = 1000;
const UPLOAD_PART_SIZE_BYTES = 16 * 1024 * 1024;
const UPLOAD_QUEUE_SIZE = 4;

interface ObjectInfo {
  readonly sizeBytes: number;
  readonly contentType: string | undefined;
}

interface PresignGetOptions {
  readonly bucket: string;
  readonly key: string;
  readonly expiresInSeconds?: number;
  readonly downloadFilename?: string;
}

async function headObject(
  context: StorageContext,
  bucket: string,
  key: string,
): Promise<ObjectInfo | null> {
  try {
    const result = await context.client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));

    return { sizeBytes: result.ContentLength ?? 0, contentType: result.ContentType };
  } catch (error) {
    if (error instanceof NotFound || error instanceof NoSuchKey) {
      return null;
    }

    throw error;
  }
}

async function getObjectStream(
  context: StorageContext,
  bucket: string,
  key: string,
): Promise<Readable> {
  const result = await context.client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));

  if (!result.Body) {
    throw new Error(`Object ${bucket}/${key} has no body`);
  }

  return result.Body as Readable;
}

async function downloadToFile(
  context: StorageContext,
  bucket: string,
  key: string,
  filePath: string,
): Promise<void> {
  const body = await getObjectStream(context, bucket, key);

  await pipeline(body, createWriteStream(filePath));
}

async function uploadFile(
  context: StorageContext,
  bucket: string,
  key: string,
  filePath: string,
  contentType: string,
): Promise<void> {
  const upload = new Upload({
    client: context.client,
    partSize: UPLOAD_PART_SIZE_BYTES,
    queueSize: UPLOAD_QUEUE_SIZE,
    params: {
      Bucket: bucket,
      Key: key,
      Body: createReadStream(filePath),
      ContentType: contentType,
    },
  });

  await upload.done();
}

interface PutObjectOptions {
  readonly bucket: string;
  readonly key: string;
  readonly body: Readable;
  readonly contentLength: number;
  readonly contentType: string;
}

async function putObject(context: StorageContext, options: PutObjectOptions): Promise<void> {
  await context.client.send(
    new PutObjectCommand({
      Bucket: options.bucket,
      Key: options.key,
      Body: options.body,
      ContentLength: options.contentLength,
      ContentType: options.contentType,
    }),
  );
}

function attachmentDisposition(filename: string): string {
  const fallback = filename.replace(/[^\x20-\x7e]|["\\]/g, '_');

  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

function presignGetUrl(context: StorageContext, options: PresignGetOptions): Promise<string> {
  const disposition = options.downloadFilename
    ? attachmentDisposition(options.downloadFilename)
    : undefined;

  return getSignedUrl(
    context.signer,
    new GetObjectCommand({
      Bucket: options.bucket,
      Key: options.key,
      ResponseContentDisposition: disposition,
    }),
    { expiresIn: options.expiresInSeconds ?? DEFAULT_GET_URL_TTL_SECONDS },
  );
}

async function deleteObject(context: StorageContext, bucket: string, key: string): Promise<void> {
  await context.client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

async function listKeys(
  context: StorageContext,
  bucket: string,
  prefix: string,
): Promise<string[]> {
  const keys: string[] = [];
  let continuationToken: string | undefined;

  do {
    const page = await context.client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    );

    keys.push(...(page.Contents ?? []).flatMap((item) => (item.Key ? [item.Key] : [])));
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);

  return keys;
}

async function deletePrefix(
  context: StorageContext,
  bucket: string,
  prefix: string,
): Promise<number> {
  const keys = await listKeys(context, bucket, prefix);

  for (let start = 0; start < keys.length; start += DELETE_BATCH_SIZE) {
    const batch = keys.slice(start, start + DELETE_BATCH_SIZE);

    await context.client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: batch.map((key) => ({ Key: key })), Quiet: true },
      }),
    );
  }

  return keys.length;
}

async function pingBucket(context: StorageContext, bucket: string): Promise<void> {
  await context.client.send(new HeadBucketCommand({ Bucket: bucket }));
}

export {
  deleteObject,
  deletePrefix,
  downloadToFile,
  getObjectStream,
  headObject,
  listKeys,
  pingBucket,
  presignGetUrl,
  putObject,
  uploadFile,
};

export type { ObjectInfo, PresignGetOptions, PutObjectOptions };
