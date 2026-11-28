/**
 * 本机媒体上云的类型化接口。默认关闭；无凭据时必须明确失败，不写假文件。
 */
export type CloudMediaUploadResult =
  | { ok: true; uri: string; bucket: string; objectKey: string }
  | { ok: false; message: string };

export type CloudMediaUploadInput = {
  objectKey: string
  body: Buffer | Uint8Array
  contentType?: string
};

export type CloudMediaStore = {
  ready(): boolean
  upload(input: CloudMediaUploadInput): Promise<CloudMediaUploadResult>
};

function missingCredentialsMessage() {
  return '未配置对象存储凭据（需要 STORAGE_S3_ACCESS_KEY_ID、STORAGE_S3_SECRET_ACCESS_KEY、STORAGE_S3_BUCKET），无法上传。';
}

export function hasCloudStorageCredentials(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    (env.STORAGE_S3_ACCESS_KEY_ID || env.S3_ACCESS_KEY_ID) &&
      (env.STORAGE_S3_SECRET_ACCESS_KEY || env.S3_SECRET_ACCESS_KEY) &&
      (env.STORAGE_S3_BUCKET || env.S3_BUCKET)
  );
}

export function createCloudMediaStore(env: NodeJS.ProcessEnv = process.env): CloudMediaStore {
  return {
    ready() {
      return hasCloudStorageCredentials(env);
    },
    async upload(input) {
      if (!hasCloudStorageCredentials(env)) {
        return { ok: false, message: missingCredentialsMessage() };
      }
      try {
        const storage = (await import('@workspace/storage')) as {
          getS3Config: () => { bucket: string } | null
          s3Put: (
            cfg: { bucket: string },
            objectKey: string,
            body: Buffer,
            contentType?: string
          ) => Promise<string>
        };
        const cfg = storage.getS3Config();
        if (!cfg) return { ok: false, message: missingCredentialsMessage() };
        const uri = await storage.s3Put(cfg, input.objectKey, Buffer.from(input.body), input.contentType);
        return { ok: true, uri, bucket: cfg.bucket, objectKey: input.objectKey };
      } catch (error) {
        return {
          ok: false,
          message: error instanceof Error ? error.message : '对象存储上传失败。',
        };
      }
    },
  };
}
