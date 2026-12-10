import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';

import { UPLOAD_FIELD_NAME } from '@platform/contracts';
import { AppError, PayloadTooLargeError, ValidationError } from '@platform/errors';
import type { Request, Response } from 'express';
import multer from 'multer';

import type { ReceivedFile } from './upload-service.js';

interface ReceiveOptions {
  readonly tempDir: string;
  readonly maxFiles: number;
  readonly maxFileBytes: number;
}

type FileReceiver = (req: Request, res: Response) => Promise<ReceivedFile[]>;

const VIDEO_TYPE = /^video\/[\w.+-]+$/i;
const MAX_TEXT_FIELDS = 5;

function toHttpError(error: unknown, options: ReceiveOptions): unknown {
  if (!(error instanceof multer.MulterError)) {
    return error;
  }

  if (error.code === 'LIMIT_FILE_SIZE') {
    return new PayloadTooLargeError({
      message: `Each file must be at most ${options.maxFileBytes} bytes`,
    });
  }

  if (error.code === 'LIMIT_FILE_COUNT') {
    return new ValidationError({ message: `At most ${options.maxFiles} files per request` });
  }

  return new ValidationError({
    message: `Send the videos as multipart/form-data in the "${UPLOAD_FIELD_NAME}" field`,
    details: { reason: error.code },
  });
}

function toReceivedFiles(req: Request): ReceivedFile[] {
  const files = Array.isArray(req.files) ? req.files : [];

  return files.map((file) => ({
    path: file.path,
    originalName: file.originalname,
    contentType: file.mimetype,
    sizeBytes: file.size,
  }));
}

function createMiddleware(options: ReceiveOptions): ReturnType<multer.Multer['array']> {
  mkdirSync(options.tempDir, { recursive: true });

  return multer({
    storage: multer.diskStorage({
      destination: options.tempDir,
      filename: (_req, _file, done) => done(null, randomUUID()),
    }),
    limits: {
      files: options.maxFiles,
      fileSize: options.maxFileBytes,
      fields: MAX_TEXT_FIELDS,
    },
    fileFilter: (_req, file, done) => {
      if (VIDEO_TYPE.test(file.mimetype)) {
        done(null, true);
        return;
      }

      done(new ValidationError({ message: `${file.originalname} is not a video file` }));
    },
  }).array(UPLOAD_FIELD_NAME, options.maxFiles);
}

function createFileReceiver(options: ReceiveOptions): FileReceiver {
  const middleware = createMiddleware(options);

  return (req, res) =>
    new Promise((resolve, reject) => {
      middleware(req, res, (error?: unknown) => {
        const files = toReceivedFiles(req);

        if (error) {
          void Promise.all(files.map((file) => rm(file.path, { force: true })));
          reject(error instanceof AppError ? error : toHttpError(error, options));
          return;
        }

        if (files.length === 0) {
          reject(
            new ValidationError({ message: `Attach at least one video in "${UPLOAD_FIELD_NAME}"` }),
          );
          return;
        }

        resolve(files);
      });
    });
}

export { createFileReceiver };

export type { FileReceiver, ReceiveOptions };
