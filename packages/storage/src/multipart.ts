import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import type { StorageContext } from './storage-context.js';

const DEFAULT_PART_URL_TTL_SECONDS = 3600;

interface CompletedPart {
  readonly partNumber: number;
  readonly etag: string;
}

interface PartUrlOptions {
  readonly bucket: string;
  readonly key: string;
  readonly uploadId: string;
  readonly partNumber: number;
  readonly expiresInSeconds?: number;
}

async function createMultipartUpload(
  context: StorageContext,
  bucket: string,
  key: string,
  contentType: string,
): Promise<string> {
  const result = await context.client.send(
    new CreateMultipartUploadCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
  );

  if (!result.UploadId) {
    throw new Error('Object storage did not return a multipart upload id');
  }

  return result.UploadId;
}

function presignUploadPart(context: StorageContext, options: PartUrlOptions): Promise<string> {
  const command = new UploadPartCommand({
    Bucket: options.bucket,
    Key: options.key,
    UploadId: options.uploadId,
    PartNumber: options.partNumber,
  });

  return getSignedUrl(context.signer, command, {
    expiresIn: options.expiresInSeconds ?? DEFAULT_PART_URL_TTL_SECONDS,
  });
}

async function completeMultipartUpload(
  context: StorageContext,
  options: Omit<PartUrlOptions, 'partNumber' | 'expiresInSeconds'> & {
    readonly parts: readonly CompletedPart[];
  },
): Promise<void> {
  const sorted = [...options.parts].sort((a, b) => a.partNumber - b.partNumber);

  await context.client.send(
    new CompleteMultipartUploadCommand({
      Bucket: options.bucket,
      Key: options.key,
      UploadId: options.uploadId,
      MultipartUpload: { Parts: sorted.map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })) },
    }),
  );
}

async function abortMultipartUpload(
  context: StorageContext,
  bucket: string,
  key: string,
  uploadId: string,
): Promise<void> {
  await context.client.send(
    new AbortMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId: uploadId }),
  );
}

export { abortMultipartUpload, completeMultipartUpload, createMultipartUpload, presignUploadPart };

export type { CompletedPart, PartUrlOptions };
