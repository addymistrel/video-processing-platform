import type { StorageEnv } from './config-from-env.js';
import { storageConfigFromEnv } from './config-from-env.js';

import type { Storage } from './create-storage.js';
import { createStorage } from './create-storage.js';

import type { CompletedPart, PartUrlOptions, UploadPartOptions } from './multipart.js';

import {
  hlsPrefix,
  masterPlaylistKey,
  originalObjectKey,
  renditionFileKey,
  renditionPlaylistKey,
  renditionPrefix,
  sanitizeFilename,
  thumbnailObjectKey,
} from './object-keys.js';

import type { ObjectInfo, PresignGetOptions, PutObjectOptions } from './objects.js';

import type { StorageBuckets, StorageConfig } from './storage-context.js';

export {
  createStorage,
  hlsPrefix,
  masterPlaylistKey,
  originalObjectKey,
  renditionFileKey,
  renditionPlaylistKey,
  renditionPrefix,
  sanitizeFilename,
  storageConfigFromEnv,
  thumbnailObjectKey,
};

export type {
  CompletedPart,
  ObjectInfo,
  PartUrlOptions,
  PresignGetOptions,
  PutObjectOptions,
  Storage,
  StorageBuckets,
  StorageConfig,
  StorageEnv,
  UploadPartOptions,
};
