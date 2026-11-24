import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Global, Injectable, Module, OnModuleInit } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AppConfig } from '../../config/app-config.js';

export interface StoredObject {
  sizeBytes: number;
  contentType: string | undefined;
  sha256Base64: string | undefined;
}

/**
 * Private object storage. Clients upload directly with short-lived presigned PUTs that are bound
 * to the exact content type and SHA-256 of the file; the server never proxies file bodies.
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly s3: S3Client;
  /** Signs URLs against the endpoint devices can reach (may differ from the internal one). */
  private readonly signer: S3Client;
  readonly bucket: string;

  constructor(
    private readonly config: AppConfig,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(StorageService.name);
    const base: S3ClientConfig = {
      region: config.get('S3_REGION'),
      forcePathStyle: config.get('S3_FORCE_PATH_STYLE'),
      ...(config.get('S3_ACCESS_KEY_ID') && config.get('S3_SECRET_ACCESS_KEY')
        ? {
            credentials: {
              accessKeyId: config.get('S3_ACCESS_KEY_ID')!,
              secretAccessKey: config.get('S3_SECRET_ACCESS_KEY')!,
            },
          }
        : {}),
    };
    const endpoint = config.get('S3_ENDPOINT');
    this.s3 = new S3Client({ ...base, ...(endpoint ? { endpoint } : {}) });
    const publicEndpoint = config.get('S3_PUBLIC_ENDPOINT') ?? endpoint;
    this.signer = new S3Client({ ...base, ...(publicEndpoint ? { endpoint: publicEndpoint } : {}) });
    this.bucket = config.get('S3_PRIVATE_BUCKET');
  }

  async onModuleInit(): Promise<void> {
    if (!this.config.get('S3_AUTO_CREATE_BUCKET')) return;
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.s3.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.logger.info({ bucket: this.bucket }, 'Created development bucket');
      } catch (err) {
        this.logger.warn({ err: (err as Error).message }, 'Object storage unavailable; uploads will fail');
      }
    }
  }

  async presignUpload(key: string, contentType: string, sha256Base64: string, expiresInSeconds: number): Promise<string> {
    return getSignedUrl(
      this.signer,
      new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType, ChecksumSHA256: sha256Base64 }),
      {
        expiresIn: expiresInSeconds,
        signableHeaders: new Set(['content-type', 'x-amz-checksum-sha256']),
        // Keep the checksum as a signed header so the store rejects any other bytes.
        unhoistableHeaders: new Set(['x-amz-checksum-sha256']),
      },
    );
  }

  async presignDownload(key: string, expiresInSeconds: number, filename: string): Promise<string> {
    return getSignedUrl(
      this.signer,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentDisposition: `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, '_')}"`,
      }),
      { expiresIn: expiresInSeconds },
    );
  }

  /** Returns null when the object does not exist. */
  async stat(key: string): Promise<StoredObject | null> {
    try {
      const head = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key, ChecksumMode: 'ENABLED' }));
      return { sizeBytes: head.ContentLength ?? 0, contentType: head.ContentType, sha256Base64: head.ChecksumSHA256 };
    } catch (err) {
      if ((err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
      throw err;
    }
  }

  async readPrefix(key: string, bytes: number): Promise<Buffer> {
    const res = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: `bytes=0-${bytes - 1}` }));
    return Buffer.from((await res.Body?.transformToByteArray()) ?? []);
  }

  async remove(key: string): Promise<void> {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

@Global()
@Module({ providers: [StorageService], exports: [StorageService] })
export class StorageModule {}
