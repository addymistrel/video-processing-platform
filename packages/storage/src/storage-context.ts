import { S3Client } from '@aws-sdk/client-s3';

interface StorageConfig {
  readonly endpoint: string;
  readonly publicEndpoint: string;
  readonly region: string;
  readonly accessKey: string;
  readonly secretKey: string;
  readonly forcePathStyle: boolean;
  readonly buckets: StorageBuckets;
}

interface StorageBuckets {
  readonly originals: string;
  readonly processed: string;
  readonly thumbnails: string;
}

interface StorageContext {
  readonly client: S3Client;
  readonly signer: S3Client;
  readonly buckets: StorageBuckets;
}

function buildClient(config: StorageConfig, endpoint: string): S3Client {
  return new S3Client({
    endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
  });
}

function createStorageContext(config: StorageConfig): StorageContext {
  return {
    client: buildClient(config, config.endpoint),
    signer: buildClient(config, config.publicEndpoint),
    buckets: config.buckets,
  };
}

export { createStorageContext };

export type { StorageBuckets, StorageConfig, StorageContext };
