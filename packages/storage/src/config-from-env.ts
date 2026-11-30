import type { StorageConfig } from './storage-context.js';

interface StorageEnv {
  readonly S3_ENDPOINT: string;
  readonly S3_PUBLIC_ENDPOINT: string;
  readonly S3_REGION: string;
  readonly S3_ACCESS_KEY: string;
  readonly S3_SECRET_KEY: string;
  readonly S3_FORCE_PATH_STYLE: boolean;
  readonly S3_BUCKET_ORIGINALS: string;
  readonly S3_BUCKET_PROCESSED: string;
  readonly S3_BUCKET_THUMBNAILS: string;
}

function storageConfigFromEnv(env: StorageEnv): StorageConfig {
  return {
    endpoint: env.S3_ENDPOINT,
    publicEndpoint: env.S3_PUBLIC_ENDPOINT,
    region: env.S3_REGION,
    accessKey: env.S3_ACCESS_KEY,
    secretKey: env.S3_SECRET_KEY,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    buckets: {
      originals: env.S3_BUCKET_ORIGINALS,
      processed: env.S3_BUCKET_PROCESSED,
      thumbnails: env.S3_BUCKET_THUMBNAILS,
    },
  };
}

export { storageConfigFromEnv };

export type { StorageEnv };
