import {
  CopyObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY
  );
}

function createR2Client(): S3Client {
  const accountId = process.env.R2_ACCOUNT_ID!;
  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
}

export async function readR2(zone: string, key: string) {
  const Bucket = zone === "published" ? process.env.R2_PUBLISHED_BUCKET || "playforge-published"
    : process.env.R2_QUARANTINE_BUCKET || "playforge-quarantine";
  const { Body } = await createR2Client().send(new GetObjectCommand({ Bucket, Key: key }));
  return Body ? Buffer.from(await Body.transformToByteArray()) : null;
}

export async function putR2Quarantine(
  storageKey: string,
  body: Buffer,
  contentType: string
): Promise<void> {
  if (!isR2Configured()) {
    throw new Error("Cloudflare R2 is not configured");
  }
  const bucket = process.env.R2_QUARANTINE_BUCKET || "playforge-quarantine";
  const client = createR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: storageKey,
      Body: body,
      ContentType: contentType,
    })
  );
}

export async function promoteR2ToPublished(storageKey: string): Promise<void> {
  if (!isR2Configured()) {
    throw new Error("Cloudflare R2 is not configured");
  }
  const quarantineBucket = process.env.R2_QUARANTINE_BUCKET || "playforge-quarantine";
  const publishedBucket = process.env.R2_PUBLISHED_BUCKET || "playforge-published";
  const client = createR2Client();
  await client.send(
    new CopyObjectCommand({
      Bucket: publishedBucket,
      CopySource: `${quarantineBucket}/${encodeURIComponent(storageKey)}`,
      Key: storageKey,
    })
  );
}

export async function createR2PresignedDownloadUrl(
  storageKey: string,
  fileName: string,
  ttlSeconds = 120
): Promise<string> {
  if (!isR2Configured()) {
    throw new Error("Cloudflare R2 is not configured");
  }
  const publishedBucket = process.env.R2_PUBLISHED_BUCKET || "playforge-published";
  const client = createR2Client();
  const cmd = new GetObjectCommand({
    Bucket: publishedBucket,
    Key: storageKey,
    ResponseContentDisposition: `attachment; filename="${fileName}"`,
  });
  return getSignedUrl(client, cmd, { expiresIn: Math.max(10, Math.min(900, ttlSeconds)) });
}
