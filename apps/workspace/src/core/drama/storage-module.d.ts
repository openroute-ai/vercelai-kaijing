declare module "@workspace/storage" {
  export function getS3Config(): { bucket: string } | null
  export function s3Put(
    cfg: { bucket: string },
    objectKey: string,
    body: Buffer,
    contentType?: string
  ): Promise<string>
}
