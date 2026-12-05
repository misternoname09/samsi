import { AppError } from '../utils/AppError.js';

/**
 * Implémentation S3 / S3-compatible (AWS S3, Cloudflare R2, Scaleway, MinIO)
 * du contrat StorageProvider.
 *
 * Pour l'activer en production :
 * 1. `npm install -w backend @aws-sdk/client-s3`
 * 2. Définir STORAGE_DRIVER=s3 et S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY (et S3_ENDPOINT si besoin).
 */
export class S3Storage {
  constructor({ bucket, region, endpoint, accessKeyId, secretAccessKey }) {
    if (!bucket || !region) {
      throw new Error('Configuration S3 incomplète : S3_BUCKET et S3_REGION sont requis.');
    }
    this.bucket = bucket;
    this.options = {
      region,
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
      return response.Body;
    } catch (err) {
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
