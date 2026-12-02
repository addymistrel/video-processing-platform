import { readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';

import type { Storage } from '@platform/storage';

const UPLOAD_CONCURRENCY = 4;

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.ts': 'video/mp2t',
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
};

interface UploadDirectoryOptions {
  readonly storage: Storage;
  readonly bucket: string;
  readonly prefix: string;
  readonly directory: string;
}

function contentTypeFor(fileName: string): string {
  return CONTENT_TYPES[extname(fileName).toLowerCase()] ?? 'application/octet-stream';
}

async function uploadDirectory(options: UploadDirectoryOptions): Promise<number> {
  const files = await readdir(options.directory);
  const queue = [...files];
  const upload = async (): Promise<void> => {
    for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
      await options.storage.uploadFile(
        options.bucket,
        `${options.prefix}/${file}`,
        join(options.directory, file),
        contentTypeFor(file),
      );
    }
  };

  await Promise.all(Array.from({ length: Math.min(UPLOAD_CONCURRENCY, files.length) }, upload));

  return files.length;
}

export { contentTypeFor, uploadDirectory };

export type { UploadDirectoryOptions };
