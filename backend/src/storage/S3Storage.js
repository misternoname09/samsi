import { Readable } from 'node:stream';
import { AppError } from '../utils/AppError.js';

/**
 * Implémentation S3 / S3-compatible (Cloudflare R2, AWS S3, Scaleway, MinIO)
 * du contrat StorageProvider.
 *
 * Activation sur Render / Railway (Cloudflare R2 gratuit — 10 Go) :
 * - STORAGE_DRIVER=s3
 * - S3_BUCKET=samsi-fichiers
 * - S3_REGION=auto
 * - S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
 * - S3_ACCESS_KEY_ID=...
 * - S3_SECRET_ACCESS_KEY=...
 */
export class S3Storage {
  constructor({ bucket, region, endpoint, accessKeyId, secretAccessKey }) {
    const resolvedRegion = region || (endpoint?.includes('r2.cloudflarestorage.com') ? 'auto' : undefined);
    if (!bucket || !resolvedRegion) {
      throw new Error('Configuration S3/R2 incomplète : S3_BUCKET et S3_REGION sont requis.');
    }
    this.bucket = bucket;
    this.options = {
      region: resolvedRegion,
      ...(endpoint && { endpoint, forcePathStyle: true }),
      ...(accessKeyId &&
        secretAccessKey && {
          credentials: { accessKeyId, secretAccessKey },
        }),
    };
    this._sdkPromise = null;
    this._client = null;
  }

  async _getSdkAndClient() {
    if (!this._sdkPromise) {
      this._sdkPromise = import('@aws-sdk/client-s3').catch(() => {
        throw new Error(
          'Le paquet @aws-sdk/client-s3 est requis pour STORAGE_DRIVER=s3 (installez-le avec `npm install -w backend @aws-sdk/client-s3`).',
        );
      });
    }
    const sdk = await this._sdkPromise;
    if (!this._client) {
      this._client = new sdk.S3Client(this.options);
    }
    return { sdk, client: this._client };
  }

  async save({ key, buffer, contentType }) {
    const { sdk, client } = await this._getSdkAndClient();
    await client.send(
      new sdk.PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      }),
    );
    return key;
  }

  async getStream(key) {
    const { sdk, client } = await this._getSdkAndClient();
    try {
      const response = await client.send(
        new sdk.GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      if (response.Body && typeof response.Body.pipe === 'function') {
        return response.Body;
      }
      if (response.Body && typeof response.Body.transformToWebStream === 'function') {
        return Readable.fromWeb(response.Body.transformToWebStream());
      }
      throw AppError.notFound('Flux fichier indisponible dans le stockage objet.');
    } catch (err) {
      if (err instanceof AppError) throw err;
      if (err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404) {
        throw AppError.notFound('Fichier introuvable dans le stockage objet.');
      }
      throw err;
    }
  }

  async delete(key) {
    const { sdk, client } = await this._getSdkAndClient();
    await client.send(
      new sdk.DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }
}
