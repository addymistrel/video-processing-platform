import type { Readable } from 'node:stream';

import type { CompletedPart, PartUrlOptions, UploadPartOptions } from './multipart.js';
import {
  abortMultipartUpload,
  completeMultipartUpload,
  createMultipartUpload,
  presignUploadPart,
  uploadPart,
} from './multipart.js';
import type { ObjectInfo, PresignGetOptions, PutObjectOptions } from './objects.js';
import {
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
} from './objects.js';
import type { StorageBuckets, StorageConfig } from './storage-context.js';
import { createStorageContext } from './storage-context.js';

interface Storage {
  readonly buckets: StorageBuckets;
  readonly createMultipartUpload: (
    bucket: string,
    key: string,
    contentType: string,
  ) => Promise<string>;
  readonly presignUploadPart: (options: PartUrlOptions) => Promise<string>;
  readonly uploadPart: (options: UploadPartOptions) => Promise<string>;
  readonly putObject: (options: PutObjectOptions) => Promise<void>;
  readonly completeMultipartUpload: (
    bucket: string,
    key: string,
    uploadId: string,
    parts: readonly CompletedPart[],
  ) => Promise<void>;
  readonly abortMultipartUpload: (bucket: string, key: string, uploadId: string) => Promise<void>;
  readonly presignGetUrl: (options: PresignGetOptions) => Promise<string>;
  readonly headObject: (bucket: string, key: string) => Promise<ObjectInfo | null>;
  readonly getObjectStream: (bucket: string, key: string) => Promise<Readable>;
  readonly downloadToFile: (bucket: string, key: string, filePath: string) => Promise<void>;
  readonly uploadFile: (
    bucket: string,
    key: string,
    filePath: string,
    contentType: string,
  ) => Promise<void>;
  readonly deleteObject: (bucket: string, key: string) => Promise<void>;
  readonly deletePrefix: (bucket: string, prefix: string) => Promise<number>;
  readonly listKeys: (bucket: string, prefix: string) => Promise<string[]>;
  readonly ping: () => Promise<void>;
  readonly close: () => void;
}

function createStorage(config: StorageConfig): Storage {
  const context = createStorageContext(config);

  return {
    buckets: context.buckets,
    createMultipartUpload: (bucket, key, contentType) =>
      createMultipartUpload(context, bucket, key, contentType),
    presignUploadPart: (options) => presignUploadPart(context, options),
    uploadPart: (options) => uploadPart(context, options),
    putObject: (options) => putObject(context, options),
    completeMultipartUpload: (bucket, key, uploadId, parts) =>
      completeMultipartUpload(context, { bucket, key, uploadId, parts }),
    abortMultipartUpload: (bucket, key, uploadId) =>
      abortMultipartUpload(context, bucket, key, uploadId),
    presignGetUrl: (options) => presignGetUrl(context, options),
    headObject: (bucket, key) => headObject(context, bucket, key),
    getObjectStream: (bucket, key) => getObjectStream(context, bucket, key),
    downloadToFile: (bucket, key, filePath) => downloadToFile(context, bucket, key, filePath),
    uploadFile: (bucket, key, filePath, contentType) =>
      uploadFile(context, bucket, key, filePath, contentType),
    deleteObject: (bucket, key) => deleteObject(context, bucket, key),
    deletePrefix: (bucket, prefix) => deletePrefix(context, bucket, prefix),
    listKeys: (bucket, prefix) => listKeys(context, bucket, prefix),
    ping: () => pingBucket(context, context.buckets.originals),
    close: () => {
      context.client.destroy();
      context.signer.destroy();
    },
  };
}

export { createStorage };

export type { Storage };
